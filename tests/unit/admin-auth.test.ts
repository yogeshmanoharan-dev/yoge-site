import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { describe, expect, it, vi } from 'vitest';
import {
  beginOAuth,
  createSession,
  endSession,
  getAdminConfig,
  getGitHubIdentity,
  hashSessionToken,
  loginOrigin,
  readSession,
  sessionSeconds,
  verifyOAuthState,
} from '../../src/lib/admin/auth';

const dbStub = {
  prepare: () => {
    throw new Error('Unexpected database lookup');
  },
};
const settings = {
  APP_ENV: 'local',
  DB: dbStub,
  PUBLIC_SITE_URL: 'http://127.0.0.1:4321',
  SESSION_SECRET: 'synthetic-local-auth-test-secret-32-bytes',
  ADMIN_GITHUB_USER_IDS: '42',
  GITHUB_CLIENT_ID: 'test-client',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
};
const config = getAdminConfig(settings)!;
const now = Date.parse('2026-11-28T12:00:00.000Z');

describe('admin OAuth', () => {
  it('requires credentials, an exact numeric allowlist, and a trusted canonical origin', () => {
    expect(loginOrigin(config)).toBe('http://localhost:4321');
    expect(config.ADMIN_GITHUB_USER_IDS.has('42')).toBe(true);
    expect(getAdminConfig({ ...settings, ADMIN_GITHUB_USER_IDS: 'owner' })).toBeUndefined();
    expect(getAdminConfig({ ...settings, GITHUB_CLIENT_SECRET: '' })).toBeUndefined();
    expect(getAdminConfig({ ...settings, APP_ENV: 'preview' })).toBeUndefined();
  });

  it('binds the callback to a signed, ten-minute state and a fresh SHA-256 proof key', async () => {
    const first = await beginOAuth(config, now);
    const second = await beginOAuth(config, now);
    const state = first.url.searchParams.get('state')!;
    const verifier = await verifyOAuthState(config.SESSION_SECRET, first.cookie, state, now);
    expect(verifier).toBeTruthy();
    expect(second.url.searchParams.get('state')).not.toBe(state);
    expect(first.url.searchParams.get('code_challenge_method')).toBe('S256');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier!));
    expect(first.url.searchParams.get('code_challenge')).toBe(
      Buffer.from(digest).toString('base64url'),
    );
    expect(first.url.searchParams.get('redirect_uri')).toBe('http://localhost:4321/admin/callback');
    expect(first.url.searchParams.has('scope')).toBe(false);
    expect(
      await verifyOAuthState(
        config.SESSION_SECRET,
        first.cookie,
        second.url.searchParams.get('state'),
        now,
      ),
    ).toBeNull();
    expect(
      await verifyOAuthState(config.SESSION_SECRET, first.cookie, state, now + 600_000),
    ).toBeNull();
    expect(
      await verifyOAuthState('another-local-test-secret', first.cookie, state, now),
    ).toBeNull();
  });

  it('reads identity from the authenticated GitHub user response', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'local-fake', token_type: 'bearer' }))
      .mockResolvedValueOnce(Response.json({ id: 42, login: 'test-account' }));
    expect(await getGitHubIdentity(config, 'test-code', 'test-verifier', send)).toBe('42');
    const [tokenUrl, tokenOptions] = send.mock.calls[0]!;
    expect(tokenUrl).toBe('https://github.com/login/oauth/access_token');
    expect((tokenOptions!.body as URLSearchParams).get('code_verifier')).toBe('test-verifier');
    const [profileUrl, profileOptions] = send.mock.calls[1]!;
    expect(profileUrl).toBe('https://api.github.com/user');
    expect(new Headers(profileOptions!.headers).get('Authorization')).toBe('Bearer local-fake');
  });
});

it('persists only session hashes, rejects other IDs, renews active owners, and revokes on logout', async () => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: 'wrangler.jsonc',
    persist: false,
    remoteBindings: false,
    envFiles: [],
  });
  try {
    const DB = proxy.env.DB;
    const dbConfig = getAdminConfig({ ...settings, DB })!;
    const sql = readFileSync(
      new URL('../../migrations/0000_backend_core.sql', import.meta.url),
      'utf8',
    );
    await DB.batch(sql.split('--> statement-breakpoint').map((s) => DB.prepare(s.trim())));
    expect(await createSession(dbConfig, '420', 'Unit test browser', now)).toBeNull();
    expect(await DB.prepare('SELECT count(*) FROM admin_sessions').first('count(*)')).toBe(0);
    const session = await createSession(dbConfig, '42', 'Unit test browser', now);
    expect(session).toBeTruthy();
    const token = session!.token;
    const stored = await DB.prepare('SELECT * FROM admin_sessions').first();
    expect(stored?.id_hash).toBe(await hashSessionToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored?.user_agent_hash).not.toBe('Unit test browser');
    expect((await readSession(dbConfig, token, now))?.admin).toEqual({
      userId: '42',
      lastLogin: null,
    });
    expect(
      await readSession({ ...dbConfig, ADMIN_GITHUB_USER_IDS: new Set(['99']) }, token, now),
    ).toBeNull();
    const second = await createSession(dbConfig, '42', 'Unit test browser', now + 1000);
    expect((await readSession(dbConfig, second!.token, now + 1000))?.admin.lastLogin).toBe(
      new Date(now).toISOString(),
    );
    const renewalTime = now + 4 * 24 * 60 * 60 * 1000;
    expect((await readSession(dbConfig, token, renewalTime))?.renewal?.getTime()).toBe(
      renewalTime + sessionSeconds * 1000,
    );
    expect(await readSession(dbConfig, token, renewalTime + sessionSeconds * 1000)).toBeNull();
    await endSession(dbConfig, token, '42');
    expect(await readSession(dbConfig, token, renewalTime)).toBeNull();
    expect(
      await DB.prepare("SELECT count(*) FROM audit_log WHERE action='logout'").first('count(*)'),
    ).toBe(1);
  } finally {
    await proxy.dispose();
  }
}, 30_000);
