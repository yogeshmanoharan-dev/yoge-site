import { z } from 'zod';

const encoder = new TextEncoder();
const randomValue = /^[A-Za-z0-9_-]{43}$/;
const positiveIds = z
  .string()
  .trim()
  .regex(/^[1-9]\d*(?:\s*,\s*[1-9]\d*)*$/);
const config = z
  .object({
    APP_ENV: z.enum(['local', 'preview', 'production']),
    DB: z.custom<D1Database>((db) => !!db && typeof (db as D1Database).prepare === 'function'),
    PUBLIC_SITE_URL: z.url(),
    ADMIN_GITHUB_USER_IDS: positiveIds.transform((raw) => new Set(raw.split(/\s*,\s*/))),
    SESSION_SECRET: z.string().min(32),
    GITHUB_CLIENT_ID: z.string().trim().min(1),
    GITHUB_CLIENT_SECRET: z.string().trim().min(1),
  })
  .refine((env) => {
    const url = new URL(env.PUBLIC_SITE_URL);
    return (
      url.origin === env.PUBLIC_SITE_URL &&
      (url.protocol === 'https:' ||
        (env.APP_ENV === 'local' &&
          url.protocol === 'http:' &&
          ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))
    );
  });

export type AdminConfig = z.infer<typeof config>;
export interface AdminIdentity {
  userId: string;
  lastLogin: string | null;
}
export const getAdminConfig = (raw: unknown) => config.safeParse(raw).data;
export const sessionCookie = '__Host-yoge_session';
export const oauthCookie = '__Host-yoge_oauth';
export const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: true, path: '/' } as const;
export const oauthSeconds = 600;
export const sessionSeconds = 7 * 24 * 60 * 60;

function base64url(bytes: ArrayBuffer | Uint8Array) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
const nonce = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = (value: string) => crypto.subtle.digest('SHA-256', encoder.encode(value));
const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
export const hashSessionToken = async (value: string) => hex(await sha256(value));

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export function loginOrigin(env: AdminConfig) {
  const base = new URL(env.PUBLIC_SITE_URL);
  if (env.APP_ENV === 'local' && ['127.0.0.1', '[::1]'].includes(base.hostname))
    base.hostname = 'localhost';
  return base.origin;
}

export async function beginOAuth(env: AdminConfig, now = Date.now()) {
  const state = nonce();
  const verifier = nonce();
  const body = [state, verifier, now + oauthSeconds * 1000].join('.');
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(env.SESSION_SECRET),
    encoder.encode('oauth:' + body),
  );
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: loginOrigin(env) + '/admin/callback',
    state,
    code_challenge_method: 'S256',
    code_challenge: base64url(await sha256(verifier)),
    allow_signup: 'false',
  }).toString();
  return { url, cookie: body + '.' + hex(signature) };
}

const transaction = z.tuple([
  z.string().regex(randomValue),
  z.string().regex(randomValue),
  z.string().regex(/^\d{13}$/),
  z.string().regex(/^[0-9a-f]{64}$/),
]);

export async function verifyOAuthState(
  secret: string,
  cookie: string | undefined,
  state: string | null,
  now = Date.now(),
) {
  if (!cookie || cookie.length > 200) return null;
  const parsed = transaction.safeParse(cookie.split('.'));
  if (!parsed.success) return null;
  const [expected, verifier, expiry, signature] = parsed.data;
  if (state !== expected || Number(expiry) <= now) return null;
  const signatureBytes = Uint8Array.from(signature.match(/../g)!, (pair) =>
    Number.parseInt(pair, 16),
  );
  const verified = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    signatureBytes,
    encoder.encode('oauth:' + [expected, verifier, expiry].join('.')),
  );
  return verified ? verifier : null;
}

const accessToken = z.object({
  access_token: z.string().min(1).max(4096),
  token_type: z.string().toLowerCase().pipe(z.literal('bearer')),
});
const identity = z.object({ id: z.number().int().positive() });
export const oauthCode = z.string().min(1).max(512);

export async function getGitHubIdentity(
  env: AdminConfig,
  code: string,
  verifier: string,
  send: typeof fetch = fetch,
) {
  const token = await send('https://github.com/login/oauth/access_token', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json', 'User-Agent': 'Yoge-site-admin' },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: loginOrigin(env) + '/admin/callback',
      code,
      code_verifier: verifier,
    }),
  });
  if (!token.ok) throw new Error('GitHub token exchange failed.');
  const result = accessToken.safeParse(await token.json());
  if (!result.success) throw new Error('GitHub token exchange failed.');
  const profile = await send('https://api.github.com/user', {
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: 'Bearer ' + result.data.access_token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Yoge-site-admin',
    },
  });
  if (!profile.ok) throw new Error('GitHub identity unavailable.');
  const user = identity.safeParse(await profile.json());
  if (!user.success) throw new Error('GitHub identity unavailable.');
  return String(user.data.id);
}

export async function createSession(
  env: AdminConfig,
  userId: string,
  userAgent: string,
  now = Date.now(),
) {
  if (!env.ADMIN_GITHUB_USER_IDS.has(userId)) return null;
  const token = nonce();
  const at = new Date(now).toISOString();
  const expires = new Date(now + sessionSeconds * 1000);
  const agentHash = hex(
    await crypto.subtle.sign(
      'HMAC',
      await hmacKey(env.SESSION_SECRET),
      encoder.encode('agent:' + userAgent),
    ),
  );
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO admin_sessions (id_hash, github_user_id, created_at, expires_at, last_seen_at, user_agent_hash) VALUES (?,?,?,?,?,?)',
    ).bind(await hashSessionToken(token), userId, at, expires.toISOString(), at, agentHash),
    env.DB.prepare(
      "INSERT INTO audit_log (at,actor,action,entity,entity_id,diff_json) VALUES (?,?,'login','admin',?,'{}')",
    ).bind(at, userId, userId),
  ]);
  return { token, expires };
}

export async function readSession(env: AdminConfig, token: string, now = Date.now()) {
  if (!randomValue.test(token)) return null;
  const idHash = await hashSessionToken(token);
  const at = new Date(now).toISOString();
  const row = await env.DB.prepare(
    `SELECT s.github_user_id AS userId, s.expires_at AS expires,
    (SELECT at FROM audit_log WHERE actor=s.github_user_id AND action='login'
      AND at<s.created_at ORDER BY at DESC LIMIT 1) AS lastLogin
    FROM admin_sessions s WHERE s.id_hash=? AND s.expires_at>?`,
  )
    .bind(idHash, at)
    .first<AdminIdentity & { expires: string }>();
  if (!row || !env.ADMIN_GITHUB_USER_IDS.has(row.userId)) return null;
  let renewal: Date | null = null;
  // Refresh once half the seven-day window has elapsed to limit D1 writes.
  if (Date.parse(row.expires) - now <= sessionSeconds * 500) {
    renewal = new Date(now + sessionSeconds * 1000);
    const active = await env.DB.prepare(
      `UPDATE admin_sessions SET expires_at=MAX(expires_at,?), last_seen_at=MAX(last_seen_at,?)
      WHERE id_hash=? AND expires_at>? RETURNING expires_at`,
    )
      .bind(renewal.toISOString(), at, idHash, at)
      .first<string>('expires_at');
    if (!active) return null;
    renewal = new Date(active);
  }
  return { admin: { userId: row.userId, lastLogin: row.lastLogin }, renewal };
}

export async function endSession(env: AdminConfig, token: string, userId: string) {
  const idHash = await hashSessionToken(token);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO audit_log (actor,action,entity,entity_id,diff_json)
      SELECT github_user_id,'logout','admin',github_user_id,'{}' FROM admin_sessions WHERE id_hash=? AND github_user_id=?`,
    ).bind(idHash, userId),
    env.DB.prepare('DELETE FROM admin_sessions WHERE id_hash=? AND github_user_id=?').bind(
      idHash,
      userId,
    ),
  ]);
}
