import { describe, it, expect } from 'vitest';
import { ApiError, createApi, rolesFromToken } from './api';
import { parseConfig } from './config';

const config = parseConfig({
  catalogueApiUrl: 'https://cat.example.net/',
  loanApiUrl: 'https://loan.example.net',
  auth0Domain: 'tenant.example.auth0.com',
  auth0ClientId: 'client',
  auth0Audience: 'https://deviceloan.api',
});

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}
const headers = (init: RequestInit) => init.headers as Record<string, string>;

describe('createApi', () => {
  it('should list devices without a token, with a correlation id', async () => {
    const { fetchFn, calls } = fakeFetch(200, [{ id: 'dm-001' }]);
    const api = createApi(config, async () => 'tok', fetchFn);
    expect(await api.listDevices()).toEqual([{ id: 'dm-001' }]);
    expect(calls[0].url).toBe('https://cat.example.net/api/devices');
    expect(headers(calls[0].init).authorization).toBeUndefined();
    expect(headers(calls[0].init)['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('should reserve with the token, the idempotency key and a JSON body', async () => {
    const { fetchFn, calls } = fakeFetch(201, { loan: { id: 'loan-1' } });
    const api = createApi(config, async () => 'tok', fetchFn);
    expect(await api.reserve('dm-001', 'key-123')).toEqual({ id: 'loan-1' });
    const { url, init } = calls[0];
    expect(url).toBe('https://loan.example.net/api/loans');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"modelId":"dm-001"}');
    expect(headers(init)).toMatchObject({ authorization: 'Bearer tok', 'idempotency-key': 'key-123', 'content-type': 'application/json' });
  });

  it('should turn a service error into an ApiError with its code and message', async () => {
    const { fetchFn } = fakeFetch(403, { error: { code: 'forbidden', message: 'Your role does not allow this action.' } });
    const api = createApi(config, async () => 'tok', fetchFn);
    await expect(api.collect('loan-1')).rejects.toMatchObject({ status: 403, code: 'forbidden', message: 'Your role does not allow this action.' });
  });

  it('should report an unreachable service plainly', async () => {
    const api = createApi(config, async () => 'tok', (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch);
    await expect(api.listLoans()).rejects.toBeInstanceOf(ApiError);
    await expect(api.listLoans()).rejects.toMatchObject({ code: 'network_error' });
  });
});

describe('rolesFromToken', () => {
  const token = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.s`;
  it('should read the namespaced roles claim', () => {
    expect(rolesFromToken(token({ 'https://deviceloan.api/roles': ['staff'] }), 'https://deviceloan.api')).toEqual(['staff']);
  });
  it('should give no roles for a missing claim or a malformed token', () => {
    expect(rolesFromToken(token({}), 'https://deviceloan.api')).toEqual([]);
    expect(rolesFromToken('garbage', 'https://deviceloan.api')).toEqual([]);
  });
});

describe('parseConfig', () => {
  it('should trim trailing slashes from service URLs', () => {
    expect(config.catalogueApiUrl).toBe('https://cat.example.net');
  });
  it('should name every missing setting', () => {
    expect(() => parseConfig({ catalogueApiUrl: 'x' })).toThrow('loanApiUrl, auth0Domain, auth0ClientId, auth0Audience');
  });
});
