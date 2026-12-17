// Suppress Node.js deprecation warnings
process.removeAllListeners('warning');
const originalEmitWarning = process.emitWarning.bind(process);
(process as any).emitWarning = function(warning: string | Error, options?: NodeJS.EmitWarningOptions) {
  if (warning && typeof warning === 'object' && 'name' in warning && warning.name === 'DeprecationWarning') {
    if ('message' in warning && typeof warning.message === 'string' && warning.message.includes('url.parse()')) {
      return;
    }
  }
  return originalEmitWarning(warning, options);
};

import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { createHash } from 'node:crypto';
import express from 'express';
import { gunzipSync, gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { deskSnapshotFromPublicHeatmaps } from './app/core/market-desk/market-desk-fallback';

/** Minimal CSV split that respects double-quoted fields (names with commas). */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Full Kite instruments CSV is ~9MB — over Vercel’s serverless response limit.
 * Keep desk-relevant rows only (NFO index opts/futs, MCX Crude + Nat Gas, NSE EQ/indices).
 * Client still decompresses gzip via decompressIfGzip (no Content-Encoding header).
 * Keep in sync with slimTradingInstruments() on the client.
 */
function slimTradingInstrumentsCsv(csv: string): string {
  const lines = csv.split(/\r?\n/);
  if (lines.length < 2) {
    return csv;
  }
  const out: string[] = [lines[0]!];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (!line) {
      continue;
    }
    const cols = splitCsvLine(line);
    if (cols.length < 12) {
      continue;
    }
    const sym = (cols[2] ?? '').trim().toUpperCase();
    const name = (cols[3] ?? '').trim().toUpperCase();
    const itype = (cols[9] ?? '').trim().toUpperCase();
    const exchange = (cols[11] ?? '').trim().toUpperCase();

    if (exchange === 'NFO' && (itype === 'CE' || itype === 'PE' || itype === 'FUT')) {
      if (sym.startsWith('BANKNIFTY') || name === 'BANKNIFTY') {
        out.push(line);
        continue;
      }
      if (
        (sym.startsWith('NIFTY') || name === 'NIFTY') &&
        !sym.startsWith('NIFTYNXT') &&
        !sym.startsWith('FINNIFTY') &&
        !sym.startsWith('MIDCPNIFTY')
      ) {
        out.push(line);
        continue;
      }
    }
    if (exchange === 'MCX') {
      if (sym.includes('CRUDE') || name.includes('CRUDE')) {
        out.push(line);
        continue;
      }
      // Natural Gas Mini (Trade Desk + Experiments) — was missing; proxy dropped all NG rows.
      if (
        sym.includes('NATGAS') ||
        name.includes('NATGAS') ||
        sym.includes('NATURALGAS') ||
        name.includes('NATURALGAS')
      ) {
        out.push(line);
        continue;
      }
    }
    if (exchange === 'NSE') {
      if (itype === 'EQ' || itype === 'BE' || itype === 'IDX') {
        out.push(line);
        continue;
      }
      if (sym === 'NIFTY 50' || sym === 'NIFTY BANK') {
        out.push(line);
      }
    }
    if (exchange === 'BSE' && (sym === 'SENSEX' || name === 'SENSEX')) {
      out.push(line);
      continue;
    }
    if (exchange === 'BFO' && (itype === 'CE' || itype === 'PE' || itype === 'FUT')) {
      if (sym.startsWith('SENSEX50') || name === 'SENSEX50') {
        continue;
      }
      if (sym.startsWith('BANKEX') || name === 'BANKEX') {
        continue;
      }
      if (sym.startsWith('SENSEX') || name === 'SENSEX') {
        out.push(line);
      }
    }
  }
  return `${out.join('\n')}\n`;
}

const KITE_API_BASE_URL = 'https://api.kite.trade';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

/**
 * Vercel rewrites /foo?request_token=… → /api and often clears req.query.
 * Pull the token from originalUrl / forwarded headers as well.
 */
function extractKiteRequestToken(req: express.Request): string {
  const fromQuery = req.query?.['request_token'];
  if (typeof fromQuery === 'string' && fromQuery.trim()) {
    return fromQuery.trim();
  }
  if (Array.isArray(fromQuery) && fromQuery[0]) {
    return String(fromQuery[0]).trim();
  }

  const candidates = [
    String(req.originalUrl || ''),
    String(req.url || ''),
    String(req.headers['x-forwarded-uri'] || ''),
    String(req.headers['x-invoke-path'] || ''),
    // Vercel sometimes sends only the query string here.
    String(req.headers['x-invoke-query'] || '')
      ? `/?${String(req.headers['x-invoke-query'])}`
      : '',
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const qIndex = raw.indexOf('?');
      const query = qIndex >= 0 ? raw.slice(qIndex + 1) : raw.includes('=') ? raw : '';
      if (!query) continue;
      const token = new URLSearchParams(query).get('request_token')?.trim() || '';
      if (token) {
        return token;
      }
    } catch {
      /* ignore */
    }
  }
  return '';
}

function requestPathname(req: express.Request): string {
  const raw = String(
    req.headers['x-forwarded-uri'] ||
      req.originalUrl ||
      req.url ||
      '/',
  );
  try {
    const path = raw.startsWith('http')
      ? new URL(raw).pathname
      : raw.split('?')[0] || '/';
    return path;
  } catch {
    return String(req.path || '/');
  }
}

/**
 * Kite OAuth returns with ?request_token=…
 * SSR has no localStorage — Angular auth guards bounce to /login.
 * Force a public /kite-callback hop and mirror the token into a cookie.
 */
app.use((req, res, next) => {
  try {
    const token = extractKiteRequestToken(req);
    if (!token) {
      next();
      return;
    }
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.append(
      'Set-Cookie',
      `palagai_pending_kite_request_token=${encodeURIComponent(token)}; Path=/; Max-Age=900; SameSite=Lax${secure ? '; Secure' : ''}`,
    );
    const path = requestPathname(req);
    // Already on public callback — let Angular render it.
    if (path === '/kite-callback' || path.endsWith('/kite-callback')) {
      next();
      return;
    }
    // Any other path (/, /api, /dashboard/get-token, …) → public callback (never SSR /login).
    res.redirect(302, `/kite-callback?request_token=${encodeURIComponent(token)}`);
    return;
  } catch {
    /* ignore */
  }
  next();
});

const angularApp = new AngularNodeAppEngine();

function asFormRecord(body: unknown): Record<string, string> {
  if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if (value == null) {
      continue;
    }
    out[key] = Array.isArray(value) ? String(value[0] ?? '') : String(value);
  }
  return out;
}

function buildSessionTokenBody(fields: Record<string, string>): string {
  const apiKey = fields['api_key']?.trim() ?? '';
  const requestToken = fields['request_token']?.trim() ?? '';
  const apiSecret = fields['api_secret']?.trim() ?? '';
  let checksum = fields['checksum']?.trim() ?? '';

  // Prefer server-side checksum whenever api_secret is present (avoids client/proxy mismatches).
  if (apiKey && requestToken && apiSecret) {
    checksum = createHash('sha256')
      .update(`${apiKey}${requestToken}${apiSecret}`, 'utf8')
      .digest('hex');
  }

  const params = new URLSearchParams();
  params.set('api_key', apiKey);
  params.set('request_token', requestToken);
  params.set('checksum', checksum);
  return params.toString();
}

const kiteApiRouter = express.Router();
kiteApiRouter.use(express.urlencoded({ extended: false }));
kiteApiRouter.use((req, _res, next) => {
  // Vercel sometimes leaves a raw querystring on req.body.
  if (typeof req.body === 'string' && req.body.includes('=')) {
    req.body = Object.fromEntries(new URLSearchParams(req.body));
  }
  next();
});

kiteApiRouter.use(async (req, res) => {
  const targetUrl = `${KITE_API_BASE_URL}${req.url}`;
  const headers: Record<string, string> = {
    'X-Kite-Version': '3',
  };

  if (typeof req.headers.authorization === 'string') {
    headers['Authorization'] = req.headers.authorization;
  }

  const init: RequestInit = {
    method: req.method,
    headers,
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const fields = asFormRecord(req.body);
    const isSessionToken =
      req.url === '/session/token' || req.url.startsWith('/session/token?');

    init.body = isSessionToken
      ? buildSessionTokenBody(fields)
      : new URLSearchParams(fields).toString();
  }

  try {
    const kiteResponse = await fetch(targetUrl, init);

    if (req.method === 'GET' && req.url.startsWith('/instruments')) {
      const buffer = Buffer.from(await kiteResponse.arrayBuffer());
      let csv = '';
      try {
        csv = gunzipSync(buffer).toString('utf-8');
      } catch {
        csv = buffer.toString('utf-8');
      }
      if (kiteResponse.status >= 400 || !csv.includes('instrument_token')) {
        res.status(kiteResponse.status).type('text/csv').send(csv);
        return;
      }
      // Slim + gzip so the payload fits Vercel (~200KB) and mobile localStorage.
      const slim = slimTradingInstrumentsCsv(csv);
      const gz = gzipSync(Buffer.from(slim, 'utf-8'));
      res.status(200);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Length', String(gz.length));
      // Intentionally omit Content-Encoding — Angular decompressIfGzip handles magic bytes.
      res.end(gz);
      return;
    }

    const responseText = await kiteResponse.text();
    let responseBody: unknown = responseText;

    try {
      responseBody = JSON.parse(responseText);
    } catch {
      // Keep raw text when Kite does not return JSON.
    }

    res.status(kiteResponse.status).send(responseBody);
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'Failed to reach Kite API.',
    });
  }
});

app.use('/api/kite', kiteApiRouter);

/**
 * Forward order APIs to DigitalOcean Palagai-Order-API (static egress IP).
 * Browser stays same-origin HTTPS; Kite sees the droplet IP.
 */
const ORDER_BACKEND_BASE = (
  process.env['ORDER_BACKEND_URL'] || 'http://168.144.28.89:3000'
).replace(/\/$/, '');

const orderKiteRouter = express.Router();
orderKiteRouter.use(express.urlencoded({ extended: false }));
orderKiteRouter.use(express.json());
orderKiteRouter.use((req, _res, next) => {
  if (typeof req.body === 'string' && req.body.includes('=')) {
    req.body = Object.fromEntries(new URLSearchParams(req.body));
  }
  next();
});

orderKiteRouter.use(async (req, res) => {
  const targetUrl = `${ORDER_BACKEND_BASE}/api/kite${req.url}`;
  const headers: Record<string, string> = {
    'X-Kite-Version': '3',
  };
  if (typeof req.headers.authorization === 'string') {
    headers['Authorization'] = req.headers.authorization;
  }

  const init: RequestInit = {
    method: req.method,
    headers,
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const fields = asFormRecord(req.body);
    init.body = new URLSearchParams(fields).toString();
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const responseText = await upstream.text();
    let responseBody: unknown = responseText;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      // keep text
    }
    res.status(upstream.status).send(responseBody);
  } catch (err) {
    console.error('[order-kite proxy]', err);
    res.status(502).json({
      status: 'error',
      message: `Failed to reach order backend at ${ORDER_BACKEND_BASE}`,
    });
  }
});

app.use('/api/order-kite', orderKiteRouter);

/**
 * Forward Momentum Portfolio Manager (/momentum) and P/L records (/pnl) to the same Order-API droplet.
 * Same-origin in prod (avoids mixed content); local ng serve uses proxy.conf.json.
 */
async function proxyOrderBackendJson(
  upstreamPathPrefix: string,
  logLabel: string,
  req: express.Request,
  res: express.Response,
): Promise<void> {
  // Use originalUrl so Vercel/Express mount stripping cannot drop /admin/login.
  const original = String(req.originalUrl || req.url || '/');
  const qIndex = original.indexOf('?');
  const pathOnly = qIndex >= 0 ? original.slice(0, qIndex) : original;
  const query = qIndex >= 0 ? original.slice(qIndex) : '';
  let upstreamPath = pathOnly;
  if (pathOnly.startsWith('/api/auth')) {
    upstreamPath = pathOnly.replace(/^\/api\/auth/, '/auth');
  } else if (pathOnly.startsWith('/api/momentum')) {
    upstreamPath = pathOnly.replace(/^\/api\/momentum/, '/momentum');
  } else if (pathOnly.startsWith('/api/research')) {
    upstreamPath = pathOnly.replace(/^\/api\/research/, '/research');
  } else if (pathOnly.startsWith('/api/sl-buddy')) {
    upstreamPath = pathOnly.replace(/^\/api\/sl-buddy/, '/sl-buddy');
  } else if (pathOnly.startsWith('/api/heatmap')) {
    upstreamPath = pathOnly.replace(/^\/api\/heatmap/, '/heatmap');
  } else if (pathOnly.startsWith('/api/market-desk')) {
    upstreamPath = pathOnly.replace(/^\/api\/market-desk/, '/market-desk');
  } else if (pathOnly.startsWith('/api/orb-backtest')) {
    upstreamPath = pathOnly.replace(/^\/api\/orb-backtest/, '/orb-backtest');
  } else if (pathOnly.startsWith('/api/daily-profit')) {
    upstreamPath = pathOnly.replace(/^\/api\/daily-profit/, '/daily-profit');
  } else if (pathOnly.startsWith('/api/eod-desk')) {
    upstreamPath = pathOnly.replace(/^\/api\/eod-desk/, '/eod-desk');
  } else if (pathOnly.startsWith('/api/crude-live')) {
    upstreamPath = pathOnly.replace(/^\/api\/crude-live/, '/crude-live');
  } else if (pathOnly.startsWith('/api/angel-live')) {
    upstreamPath = pathOnly.replace(/^\/api\/angel-live/, '/angel-live');
  } else if (pathOnly.startsWith('/api/pnl')) {
    upstreamPath = pathOnly.replace(/^\/api\/pnl/, '/pnl');
  } else {
    const suffix = req.url === '/' ? '' : req.url;
    upstreamPath = `${upstreamPathPrefix}${suffix}`;
  }
  const targetUrl = `${ORDER_BACKEND_BASE}${upstreamPath}${query}`;
  const headers: Record<string, string> = {};
  if (typeof req.headers.authorization === 'string') {
    headers['Authorization'] = req.headers.authorization;
  }
  if (typeof req.headers['content-type'] === 'string') {
    headers['Content-Type'] = req.headers['content-type'];
  }
  if (typeof req.headers['x-vault-password'] === 'string') {
    headers['X-Vault-Password'] = req.headers['x-vault-password'];
  }
  // Browser Kite session — Angular sends this; without it GET /momentum/broker/funds 400s.
  if (typeof req.headers['x-kite-authorization'] === 'string') {
    headers['X-Kite-Authorization'] = req.headers['x-kite-authorization'];
  }
  if (typeof req.headers['x-kite-authorisation'] === 'string') {
    headers['X-Kite-Authorisation'] = req.headers['x-kite-authorisation'];
  }

  const longResearch =
    pathOnly.includes('/desk/paper') ||
    pathOnly.includes('/desk/scan') ||
    pathOnly.includes('/backtests') ||
    pathOnly.includes('/api/daily-profit') ||
    pathOnly.includes('/api/eod-desk') ||
    pathOnly.includes('/api/orb-backtest');
  const init: RequestInit = {
    method: req.method,
    headers,
    signal: AbortSignal.timeout(longResearch ? 180_000 : 55_000),
  };

  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'DELETE') {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    if (typeof req.body === 'string') {
      init.body = req.body;
    } else if (Buffer.isBuffer(req.body)) {
      init.body = req.body.toString('utf8');
    } else {
      init.body = JSON.stringify(req.body ?? {});
    }
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const responseText = await upstream.text();
    let responseBody: unknown = responseText;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      // keep text
    }
    if (
      upstream.status === 404 &&
      req.method === 'GET' &&
      pathOnly.startsWith('/api/market-desk')
    ) {
      try {
        if (pathOnly.startsWith('/api/market-desk/candles') || pathOnly.startsWith('/api/market-desk/backtest')) {
          res.status(200).send({
            status: 'ok',
            candles: [],
            result: null,
            message:
              'Historical desk data needs /market-desk on the trading server. Pull Order-API on the droplet and restart trading-backend.',
          });
          return;
        }
        const load = async (index: string) => {
          const r = await fetch(`${ORDER_BACKEND_BASE}/heatmap?index=${encodeURIComponent(index)}`, {
            signal: AbortSignal.timeout(20_000),
          });
          if (!r.ok) throw new Error(`heatmap ${index} HTTP ${r.status}`);
          return r.json();
        };
        const [nifty, bank, sensex] = await Promise.all([
          load('NIFTY50'),
          load('BANKNIFTY'),
          load('SENSEX'),
        ]);
        res.status(200).send({
          status: 'ok',
          ...deskSnapshotFromPublicHeatmaps(nifty, bank, sensex),
        });
        return;
      } catch (fallbackErr) {
        console.error('[market-desk fallback]', fallbackErr);
      }
    }
    res.status(upstream.status).send(responseBody);
  } catch (err) {
    console.error(`[${logLabel} proxy]`, err);
    res.status(502).json({
      status: 'error',
      message:
        /timeout|aborted/i.test(String((err as Error)?.name || '') + (err as Error)?.message)
          ? 'Paper timed out on the way to the trading server. First Kite fill can take a minute — wait and retry.'
          : `Failed to reach order backend at ${ORDER_BACKEND_BASE}${upstreamPathPrefix}`,
    });
  }
}

const momentumApiRouter = express.Router();
momentumApiRouter.use(express.json());
momentumApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/momentum', 'momentum', req, res);
});
app.use('/api/momentum', momentumApiRouter);

async function proxyOrderBackendBinary(
  upstreamPathPrefix: string,
  logLabel: string,
  req: express.Request,
  res: express.Response,
): Promise<void> {
  const original = String(req.originalUrl || req.url || '/');
  const qIndex = original.indexOf('?');
  const pathOnly = qIndex >= 0 ? original.slice(0, qIndex) : original;
  const query = qIndex >= 0 ? original.slice(qIndex) : '';
  const upstreamPath = pathOnly.replace(/^\/api\/research/, '/research');
  const targetUrl = `${ORDER_BACKEND_BASE}${upstreamPath}${query}`;
  const headers: Record<string, string> = {};
  if (typeof req.headers.authorization === 'string') {
    headers['Authorization'] = req.headers.authorization;
  }
  try {
    const upstream = await fetch(targetUrl, { method: 'GET', headers, signal: AbortSignal.timeout(55_000) });
    const buf = Buffer.from(await upstream.arrayBuffer());
    const type = upstream.headers.get('content-type') || 'application/octet-stream';
    const disposition = upstream.headers.get('content-disposition');
    res.status(upstream.status);
    res.setHeader('Content-Type', type);
    if (disposition) res.setHeader('Content-Disposition', disposition);
    res.send(buf);
  } catch (err) {
    console.error(`[${logLabel} proxy]`, err);
    res.status(502).json({
      status: 'error',
      message: `Failed to reach order backend at ${ORDER_BACKEND_BASE}${upstreamPathPrefix}`,
    });
  }
}

const researchApiRouter = express.Router();
researchApiRouter.use(express.json());
researchApiRouter.use((req, res) => {
  if (String(req.originalUrl || req.url || '').includes('export.xlsx')) {
    void proxyOrderBackendBinary('/research', 'research', req, res);
    return;
  }
  void proxyOrderBackendJson('/research', 'research', req, res);
});
app.use('/api/research', researchApiRouter);

const slBuddyApiRouter = express.Router();
slBuddyApiRouter.use(express.json());
slBuddyApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/sl-buddy', 'sl-buddy', req, res);
});
app.use('/api/sl-buddy', slBuddyApiRouter);

const heatmapApiRouter = express.Router();
heatmapApiRouter.use(express.json());
heatmapApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/heatmap', 'heatmap', req, res);
});
app.use('/api/heatmap', heatmapApiRouter);

const marketDeskApiRouter = express.Router();
marketDeskApiRouter.use(express.json());
marketDeskApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/market-desk', 'market-desk', req, res);
});
app.use('/api/market-desk', marketDeskApiRouter);

const orbBacktestApiRouter = express.Router();
orbBacktestApiRouter.use(express.json());
orbBacktestApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/orb-backtest', 'orb-backtest', req, res);
});
app.use('/api/orb-backtest', orbBacktestApiRouter);

const dailyProfitApiRouter = express.Router();
dailyProfitApiRouter.use(express.json());
dailyProfitApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/daily-profit', 'daily-profit', req, res);
});
app.use('/api/daily-profit', dailyProfitApiRouter);

const eodDeskApiRouter = express.Router();
eodDeskApiRouter.use(express.json());
eodDeskApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/eod-desk', 'eod-desk', req, res);
});
app.use('/api/eod-desk', eodDeskApiRouter);

const crudeLiveApiRouter = express.Router();
crudeLiveApiRouter.use(express.json());
crudeLiveApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/crude-live', 'crude-live', req, res);
});
app.use('/api/crude-live', crudeLiveApiRouter);

const angelLiveApiRouter = express.Router();
angelLiveApiRouter.use(express.json());
angelLiveApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/angel-live', 'angel-live', req, res);
});
app.use('/api/angel-live', angelLiveApiRouter);

const pnlApiRouter = express.Router();
pnlApiRouter.use(express.json());
pnlApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/pnl', 'pnl', req, res);
});
app.use('/api/pnl', pnlApiRouter);

const authApiRouter = express.Router();
authApiRouter.use(express.json());
authApiRouter.use((req, res) => {
  void proxyOrderBackendJson('/auth', 'auth', req, res);
});
app.use('/api/auth', authApiRouter);

async function proxyShop(req: express.Request, res: express.Response): Promise<void> {
  const original = String(req.originalUrl || req.url || '/');
  const qIndex = original.indexOf('?');
  const pathOnly = qIndex >= 0 ? original.slice(0, qIndex) : original;
  const query = qIndex >= 0 ? original.slice(qIndex) : '';
  const upstreamPath = pathOnly.replace(/^\/api\/shop/, '/shop');
  const targetUrl = `${ORDER_BACKEND_BASE}${upstreamPath}${query}`;
  const headers: Record<string, string> = {};
  if (typeof req.headers.authorization === 'string') {
    headers['Authorization'] = req.headers.authorization;
  }
  if (typeof req.headers['content-type'] === 'string') {
    headers['Content-Type'] = req.headers['content-type'];
  }
  const init: RequestInit = {
    method: req.method,
    headers,
    signal: AbortSignal.timeout(55_000),
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const ct = String(req.headers['content-type'] || '');
    if (ct.includes('multipart/form-data') && Buffer.isBuffer(req.body)) {
      init.body = new Uint8Array(req.body);
    } else if (typeof req.body === 'string') {
      init.body = req.body;
    } else {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      init.body = JSON.stringify(req.body ?? {});
    }
  }
  try {
    const upstream = await fetch(targetUrl, init);
    const buf = Buffer.from(await upstream.arrayBuffer());
    const type = upstream.headers.get('content-type') || 'application/octet-stream';
    const disposition = upstream.headers.get('content-disposition');
    res.status(upstream.status);
    res.setHeader('Content-Type', type);
    if (disposition) res.setHeader('Content-Disposition', disposition);
    res.send(buf);
  } catch (err) {
    console.error('[shop proxy]', err);
    res.status(502).json({
      status: 'error',
      message: `Failed to reach order backend at ${ORDER_BACKEND_BASE}/shop`,
    });
  }
}

const shopApiRouter = express.Router();
shopApiRouter.use((req, res, next) => {
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('multipart/form-data')) {
    express.raw({ type: () => true, limit: '40mb' })(req, res, next);
    return;
  }
  next();
});
shopApiRouter.use((req, res) => {
  void proxyShop(req, res);
});
app.use('/api/shop', shopApiRouter);

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
