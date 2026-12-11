import { DataSource, EntityTarget, ObjectLiteral, Repository } from 'typeorm';
import { NotFoundError } from '../../domain/errors/DomainError';
import { requestContextStore } from './RequestContextStore';

export interface TenantOwnedRecord extends ObjectLiteral {
  id: string;
  tenantId: string;
}

/**
 * Mandatory base repository for all tenant-owned tables.
 * Injects tenant_id on every read/write/update/delete and throws NotFoundError (404)
 * when a record belongs to another tenant.
 */
export class TenantScopedRepository<T extends TenantOwnedRecord> {
  protected readonly repo: Repository<T>;

  constructor(
    protected readonly dataSource: DataSource,
    entity: EntityTarget<T>,
  ) {
    this.repo = dataSource.getRepository(entity);
  }

  protected getTenantId(): string {
    return requestContextStore.require().tenantId;
  }

  async findByIdOrThrow(id: string): Promise<T> {
    const tenantId = this.getTenantId();
    const record = await this.repo
      .createQueryBuilder('e')
      .where('e.id = :id AND e.tenant_id = :tenantId', { id, tenantId })
      .getOne();
    if (!record) {
      throw new NotFoundError('errors.notFound', 'Record not found');
    }
    return record;
  }

  async listScoped(): Promise<T[]> {
    const tenantId = this.getTenantId();
    return this.repo
      .createQueryBuilder('e')
      .where('e.tenant_id = :tenantId', { tenantId })
      .getMany();
  }

  async insertScoped(partial: Omit<T, 'tenantId'>): Promise<T> {
    const tenantId = this.getTenantId();
    const entity = this.repo.create({ ...partial, tenantId } as T);
    return this.repo.save(entity);
  }

  async deleteByIdOrThrow(id: string): Promise<void> {
    const tenantId = this.getTenantId();
    const res = await this.repo
      .createQueryBuilder()
      .delete()
      .where('id = :id AND tenant_id = :tenantId', { id, tenantId })
      .execute();
    if (!res.affected) {
      throw new NotFoundError('errors.notFound', 'Record not found');
    }
  }
}
