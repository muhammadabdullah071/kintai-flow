import crypto from 'crypto';
import { AppEnv } from '../config/env';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
}

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKENINFO_ENDPOINT = 'https://oauth2.googleapis.com/tokeninfo';

export function getGoogleOAuthConfig(env: AppEnv): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri:
      env.GOOGLE_REDIRECT_URI?.trim() || `${env.API_BASE_URL.replace(/\/+$/, '')}/api/v1/auth/google/callback`,
  };
}

export function generateOAuthState(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function safeStateEquals(expected: string, actual: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildGoogleAuthorizeUrl(config: GoogleOAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
}

export async function exchangeGoogleCode(
  config: GoogleOAuthConfig,
  code: string,
): Promise<GoogleTokenResponse> {
  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!res.ok) {
    throw new Error(`Google token exchange failed with status ${res.status}`);
  }
  const body = (await res.json()) as GoogleTokenResponse;
  if (!body.id_token) {
    throw new Error('Google token response did not include an id_token');
  }
  return body;
}

export async function verifyGoogleIdToken(idToken: string, clientId: string): Promise<GoogleIdentity> {
  if (!idToken || idToken.split('.').length !== 3) {
    throw new Error('Malformed Google ID token');
  }
  const res = await fetch(`${GOOGLE_TOKENINFO_ENDPOINT}?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) {
    throw new Error(`Google token verification failed with status ${res.status}`);
  }
  const claims = (await res.json()) as Record<string, unknown>;

  const iss = typeof claims.iss === 'string' ? claims.iss : '';
  if (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') {
    throw new Error('Google ID token issuer mismatch');
  }
  if (claims.aud !== clientId) {
    throw new Error('Google ID token audience mismatch');
  }
  const exp = typeof claims.exp === 'number' ? claims.exp : Number(claims.exp);
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) {
    throw new Error('Google ID token expired');
  }
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!emailVerified || !email || !email.includes('@')) {
    throw new Error('Google account email is not verified');
  }
  const sub = typeof claims.sub === 'string' ? claims.sub : '';
  if (!sub) {
    throw new Error('Google ID token is missing subject');
  }
  const name = typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : email.split('@')[0];
  return { sub, email, name };
}
