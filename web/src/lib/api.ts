export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3000';

const TOKEN_KEY = 'arrowfin.token';
const TRADER_KEY = 'arrowfin.trader';

export type LoggedTrader = {
  id: string;
  brokerId: string;
  displayName: string;
};

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getTrader(): LoggedTrader | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(TRADER_KEY);
  return raw ? (JSON.parse(raw) as LoggedTrader) : null;
}

export function persistSession(token: string, trader: LoggedTrader) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(TRADER_KEY, JSON.stringify(trader));
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(TRADER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ApiError(res.status, body || res.statusText);
  }
  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const api = {
  devLogin: (traderId: string) =>
    request<{ access_token: string; trader: LoggedTrader }>(
      '/api/auth/dev-login',
      { method: 'POST', body: JSON.stringify({ traderId }) },
    ),
  getMySnapshot: () => request<TraderSnapshot>('/api/snapshot/me'),
  postDevFill: (body: DevFillInput) =>
    request<Fill>('/api/dev/fills', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

// ---- shared shapes (mirror backend) ----
export type DevFillInput = {
  accountId: string;
  instrumentSymbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
};

export type Fill = {
  id: string;
  accountId: string;
  instrumentSymbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  filledAt: string;
};

export type Position = {
  instrumentSymbol: string;
  netQty: number;
  avgPrice: number;
  marketPrice: number;
  unrealizedPnlUsd: number;
  notionalUsd: number;
};

export type AccountSnapshot = {
  accountId: string;
  accountNumber: string;
  balance: number;
  positions: Position[];
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  commissionsUsd: number;
  positionsNotionalUsd: number;
  riskScore: number;
};

export type TraderSnapshot = {
  traderId: string;
  brokerId: string;
  asOf: string;
  dayStart: string;
  accounts: AccountSnapshot[];
  totals: {
    realizedPnlUsd: number;
    unrealizedPnlUsd: number;
    commissionsUsd: number;
    positionsNotionalUsd: number;
    riskScore: number;
  };
};
