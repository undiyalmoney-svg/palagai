export const PENDING_ANGEL_CALLBACK_KEY = 'palagai_pending_angel_callback';
export const PENDING_ANGEL_PREPARE_KEY = 'palagai_pending_angel_prepare';

export interface AngelCallbackTokens {
  authToken: string;
  feedToken: string;
  refreshToken: string;
  state: string;
}

export interface AngelPrepare {
  accountId: string;
  apiKey: string;
  label: string;
}

function readJson<T>(key: string): T | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const raw = JSON.stringify(value);
    sessionStorage.setItem(key, raw);
    localStorage.setItem(key, raw);
  } catch {
    /* SSR / blocked storage */
  }
}

export function stashAngelPrepare(row: AngelPrepare): void {
  writeJson(PENDING_ANGEL_PREPARE_KEY, {
    accountId: row.accountId,
    apiKey: row.apiKey,
    label: row.label || '',
  });
}

export function peekAngelPrepare(): AngelPrepare | null {
  const row = readJson<AngelPrepare>(PENDING_ANGEL_PREPARE_KEY);
  if (!row?.accountId) return null;
  return row;
}

export function stashAngelCallback(row: AngelCallbackTokens): void {
  if (!row.authToken) return;
  writeJson(PENDING_ANGEL_CALLBACK_KEY, {
    authToken: row.authToken,
    feedToken: row.feedToken || '',
    refreshToken: row.refreshToken || '',
    state: row.state || '',
  });
}

export function peekAngelCallback(): AngelCallbackTokens | null {
  const row = readJson<AngelCallbackTokens>(PENDING_ANGEL_CALLBACK_KEY);
  if (!row?.authToken) return null;
  return row;
}

export function consumeAngelCallback(): AngelCallbackTokens | null {
  const row = peekAngelCallback();
  try {
    sessionStorage.removeItem(PENDING_ANGEL_CALLBACK_KEY);
    localStorage.removeItem(PENDING_ANGEL_CALLBACK_KEY);
  } catch {
    /* ignore */
  }
  return row;
}

export function captureAngelCallbackFromLocation(href = typeof location !== 'undefined' ? location.href : ''): AngelCallbackTokens | null {
  if (!href) return null;
  try {
    const url = new URL(href, 'https://palagai.app');
    const authToken = url.searchParams.get('auth_token')?.trim() || '';
    if (!authToken) return null;
    const row: AngelCallbackTokens = {
      authToken,
      feedToken: url.searchParams.get('feed_token')?.trim() || '',
      refreshToken: url.searchParams.get('refresh_token')?.trim() || '',
      state: url.searchParams.get('state')?.trim() || '',
    };
    stashAngelCallback(row);
    return row;
  } catch {
    return null;
  }
}
