import { AsyncLocalStorage } from 'async_hooks';
import { RequestContext } from '../../domain/ports';

class RequestContextStoreImpl {
  private readonly als = new AsyncLocalStorage<RequestContext>();

  run<T>(ctx: RequestContext, fn: () => T): T {
    return this.als.run(ctx, fn);
  }

  get(): RequestContext | undefined {
    return this.als.getStore();
  }

  require(): RequestContext {
    const ctx = this.als.getStore();
    if (!ctx) {
      throw new Error('RequestContext missing outside authenticated request scope');
    }
    return ctx;
  }
}

export const requestContextStore = new RequestContextStoreImpl();
