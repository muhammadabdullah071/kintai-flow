import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role } from '../../domain/value-objects/types';

export interface AccessTokenPayload {
  sub: string; // userId
  tenantId: string;
  role: Role;
  storeIds: string[];
}

export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  expiresIn: string,
): string {
  return jwt.sign(payload, secret, {
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret) as jwt.JwtPayload & AccessTokenPayload;
  return {
    sub: decoded.sub,
    tenantId: decoded.tenantId,
    role: decoded.role,
    storeIds: Array.isArray(decoded.storeIds) ? decoded.storeIds : [],
  };
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function hashPasswordBcrypt(plain: string, rounds = 12): Promise<string> {
  return bcrypt.hash(plain, rounds);
}

export async function verifyPasswordBcrypt(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
