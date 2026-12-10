// Calls to the Catalogue and Loan services. Every request carries a fresh x-correlation-id,
// so one user action can be followed through both services' logs.
import type { AppConfig } from './config';

export type DeviceModel = { id: string; brand: string; model: string; category: string };
export type Availability = Record<string, number | null>;
export type LoanStatus = 'reserved' | 'collected' | 'returned';
export type Loan = {
  id: string;
  deviceId: string;
  modelId: string;
  studentId: string;
  status: LoanStatus;
  reservedAt: string;
  dueAt: string;
  collectedAt?: string;
  returnedAt?: string;
};

/** A failed call, with the service's error code when it sent one */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export type GetToken = () => Promise<string>;
type FetchLike = typeof fetch;

export function createApi(config: AppConfig, getToken: GetToken, fetchFn: FetchLike = (...args) => fetch(...args)) {
  async function call<T>(url: string, init: { method?: string; body?: unknown; auth: boolean; headers?: Record<string, string> }): Promise<T> {
    const headers: Record<string, string> = { 'x-correlation-id': crypto.randomUUID(), ...init.headers };
    if (init.auth) headers.authorization = `Bearer ${await getToken()}`;
    if (init.body !== undefined) headers['content-type'] = 'application/json';

    let response: Response;
    try {
      response = await fetchFn(url, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    } catch {
      throw new ApiError(0, 'network_error', 'The service could not be reached. Check your connection and try again.');
    }
    const body = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = (body as { error?: { code?: string; message?: string } } | undefined)?.error;
      throw new ApiError(response.status, error?.code ?? 'http_error', error?.message ?? `The service answered HTTP ${response.status}.`);
    }
    return body as T;
  }

  const { catalogueApiUrl: catalogue, loanApiUrl: loan } = config;
  return {
    listDevices: () => call<DeviceModel[]>(`${catalogue}/api/devices`, { auth: false }),
    getAvailability: () => call<{ availability: Availability }>(`${catalogue}/api/availability`, { auth: true }).then((b) => b.availability),
    reserve: (modelId: string, idempotencyKey: string) =>
      call<{ loan: Loan }>(`${loan}/api/loans`, { method: 'POST', body: { modelId }, auth: true, headers: { 'idempotency-key': idempotencyKey } }).then((b) => b.loan),
    listLoans: () => call<{ loans: Loan[] }>(`${loan}/api/loans`, { auth: true }).then((b) => b.loans),
    collect: (loanId: string) => call<{ loan: Loan }>(`${loan}/api/loans/${encodeURIComponent(loanId)}/collect`, { method: 'POST', auth: true }).then((b) => b.loan),
    giveBack: (loanId: string) => call<{ loan: Loan }>(`${loan}/api/loans/${encodeURIComponent(loanId)}/return`, { method: 'POST', auth: true }).then((b) => b.loan),
  };
}

export type Api = ReturnType<typeof createApi>;

/** Roles from the access token's namespaced claim. Display only: the services enforce every role check */
export function rolesFromToken(token: string, audience: string): string[] {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const roles = payload[`${audience}/roles`];
    return Array.isArray(roles) ? roles.filter((r): r is string => typeof r === 'string') : [];
  } catch {
    return [];
  }
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
