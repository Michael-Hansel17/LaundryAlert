import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MONTHLY_QUOTA_KG } from '../src/config/constants';
import { registerAccount, type DemoAccount } from '../src/features/auth/data/authService';
import { normalizeEmail } from '../src/features/auth/domain/validation';
import type { RegistrationInput, User } from '../src/features/auth/domain/models';
import { hashPassword, signToken, verifyPassword, verifyToken } from './auth';
import { noopLogger, type ServerLogger } from './logger';
import type { PushSender } from './push';
import { isExpoPushToken, readyNotice } from '../src/features/laundry/domain/readyNotice';
import { isPhotoUri, validOrder } from '../src/features/laundry/domain/orderValidation';
import { LAUNDRY_STATUSES, type LaundryOrder, type LaundryStatus } from '../src/features/laundry/domain/models';
import { assignPickupCode, parsePickupInput, withoutPickupCode } from '../src/features/laundry/domain/pickup';
import { assertWithinQuota, calculateQuota, normalizeNotes, parseWeight, transitionOrder } from '../src/features/laundry/domain/rules';

interface ServerOptions {
  file?: string;
  clock?: () => Date;
  // Orders used when there is no saved file yet (demo data so the admin queue is not empty).
  seed?: LaundryOrder[];
  // Accounts (plain passwords are hashed on load). accountsFile persists registered accounts.
  seedAccounts?: DemoAccount[];
  accountsFile?: string;
  tokenSecret?: string;
  tokenTtlMs?: number;
  // Test-only shortcut: trust X-User-Id / X-User-Role instead of a Bearer token. Never enable in main.ts.
  allowHeaderAuth?: boolean;
  // Request / error log (server/logger.ts). Defaults to no logging.
  logger?: ServerLogger;
  // Push notifications (server/push.ts). Without a sender no push is sent (tests, offline demo).
  pushSender?: PushSender;
  // Persists the residents' push tokens ({ userId: token[] }).
  pushTokensFile?: string;
}
// A resident rarely has more phones than this; the oldest token is dropped beyond it.
const MAX_PUSH_TOKENS_PER_USER = 5;

interface StoredAccount { user: User; salt: string; hash: string }
// A request problem with its own HTTP status, answered as-is instead of a generic 500.
class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
// A request body above this is refused (413). A photo is at most MAX_PHOTO_CHARS, so this leaves room for the rest.
const MAX_BODY_CHARS = 1_000_000;
// Notes are free text; anything else (object, number, array) is refused instead of stored as "[object Object]".
function readNotes(value: unknown): string {
  if (value !== undefined && value !== null && typeof value !== 'string') throw new HttpError(422, 'Catatan harus berupa teks.');
  return normalizeNotes(value);
}
// Pickup codes are proof of handover, so they come from the OS random source rather than Math.random.
const secureRandom = () => randomBytes(4).readUInt32BE(0) / 2 ** 32;

// REST backend for the MVP. Identity comes from the signed Bearer token (see auth.ts);
// X-User-Id / X-User-Role are honoured only with the test-only allowHeaderAuth option.
//   POST   /api/auth/login|register, GET /api/auth/me   (Bearer token)
//   GET    /api/orders            resident: own orders, admin: all orders
//   POST   /api/orders            resident creates an order (quota checked)
//   PUT    /api/orders/:id        resident edits own order while status = diterima
//   DELETE /api/orders/:id        resident deletes own order while status = diterima
//   GET    /api/orders/:id/photo  owner or admin: { photoUri } of an order with hasPhoto
//   PATCH  /api/orders/:id/status admin moves an order one step forward
//   POST   /api/pickups          admin hands over a finished order: { code } from the resident's QR -> diambil
//   PUT    /api/push-token       resident registers this phone's Expo push token { token }
//   DELETE /api/push-token       resident removes it again { token } (notifications off, signing out)
// Moving an order to "selesai" sends a push to the owner's registered phones (server/push.ts).
// Pickup codes are sent only to the resident who owns the order, never to staff.
export function createApiServer(options: ServerOptions = {}): Server {
  const clock = options.clock ?? (() => new Date());
  const log = options.logger ?? noopLogger;
  // Per-response facts for the request log line (error message sent, who made the request).
  const trace = new WeakMap<ServerResponse, { message?: string; userId?: string; error?: unknown }>();
  let orders: LaundryOrder[] = [];
  let sequence = 0;
  if (options.file && existsSync(options.file)) {
    const saved: unknown = JSON.parse(readFileSync(options.file, 'utf8'));
    if (Array.isArray(saved)) orders = saved.filter(validOrder);
  } else if (options.seed) {
    orders = [...options.seed];
  }
  // Photos are kept apart from the orders: lists and every order response stay small (an order only says
  // hasPhoto), and a status change does not rewrite every photo to disk. One file per photo next to orders.json.
  const photos = new Map<string, string>();
  const photoDir = options.file ? join(dirname(options.file), 'photos') : null;
  const photoFile = (orderId: string) => join(photoDir!, `${encodeURIComponent(orderId)}.txt`);
  const storePhoto = (orderId: string, uri: string) => {
    photos.set(orderId, uri);
    if (!photoDir) return;
    mkdirSync(photoDir, { recursive: true });
    writeFileSync(photoFile(orderId), uri);
  };
  const readPhoto = (orderId: string): string | undefined => {
    const cached = photos.get(orderId);
    if (cached || !photoDir || !existsSync(photoFile(orderId))) return cached;
    const uri = readFileSync(photoFile(orderId), 'utf8');
    if (!isPhotoUri(uri)) return undefined;
    photos.set(orderId, uri);
    return uri;
  };
  const deletePhoto = (orderId: string) => {
    photos.delete(orderId);
    if (photoDir) rmSync(photoFile(orderId), { force: true });
  };
  // Orders saved with the photo inline (before this split) move their photo out once.
  let movedPhotos = false;
  orders = orders.map((order) => {
    if (order.photoUri === undefined) return order;
    const { photoUri, ...rest } = order;
    storePhoto(order.id, photoUri);
    movedPhotos = true;
    return { ...rest, hasPhoto: true };
  });
  // Finished orders saved before pickup codes existed get one now, so every bag waiting for pickup has a QR.
  for (const order of [...orders]) orders = orders.map((entry) => entry.id === order.id ? assignPickupCode(entry, orders, secureRandom) : entry);
  let accounts: StoredAccount[] = [];
  if (options.accountsFile && existsSync(options.accountsFile)) {
    const saved: unknown = JSON.parse(readFileSync(options.accountsFile, 'utf8'));
    if (Array.isArray(saved)) accounts = saved as StoredAccount[];
  } else {
    accounts = (options.seedAccounts ?? []).map((account) => ({ user: account.user, ...hashPassword(account.password) }));
  }
  const secret = options.tokenSecret ?? randomBytes(32).toString('hex');
  const ttl = options.tokenTtlMs ?? 7 * 24 * 60 * 60 * 1000;
  const saveAccounts = () => {
    if (!options.accountsFile) return;
    mkdirSync(dirname(options.accountsFile), { recursive: true });
    writeFileSync(options.accountsFile, JSON.stringify(accounts, null, 2));
  };
  const save = () => {
    if (!options.file) return;
    mkdirSync(dirname(options.file), { recursive: true });
    writeFileSync(options.file, JSON.stringify(orders, null, 2));
  };
  if (movedPhotos) save();

  // Push tokens per resident. A token belongs to one account at a time: the phone that registers it
  // last decides (signing in as someone else on the same phone moves it).
  let pushTokens: Record<string, string[]> = {};
  if (options.pushTokensFile && existsSync(options.pushTokensFile)) {
    try {
      const saved: unknown = JSON.parse(readFileSync(options.pushTokensFile, 'utf8'));
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        for (const [owner, list] of Object.entries(saved)) {
          if (Array.isArray(list)) pushTokens[owner] = list.filter(isExpoPushToken);
        }
      }
    } catch { pushTokens = {}; } // a broken file only means phones register again
  }
  const savePushTokens = () => {
    if (!options.pushTokensFile) return;
    mkdirSync(dirname(options.pushTokensFile), { recursive: true });
    writeFileSync(options.pushTokensFile, JSON.stringify(pushTokens, null, 2));
  };
  const withoutToken = (token: string) => {
    const next: Record<string, string[]> = {};
    for (const [owner, list] of Object.entries(pushTokens)) {
      const kept = list.filter((entry) => entry !== token);
      if (kept.length) next[owner] = kept;
    }
    return next;
  };
  // Sent after the response: a slow or unreachable push service never delays the admin's status change.
  // The status can reach "selesai" only once per order (expectedStatus check), so each order is pushed once.
  const pushReady = (order: LaundryOrder, reqId: string) => {
    const tokens = pushTokens[order.userId] ?? [];
    if (!options.pushSender || !tokens.length) return;
    const { title, body } = readyNotice(order);
    const messages = tokens.map((to) => ({
      to, title, body, sound: 'default' as const, channelId: 'default', priority: 'high' as const,
      data: { type: 'order-ready', orderId: order.id },
    }));
    void options.pushSender.send(messages).then((results) => {
      const dead = tokens.filter((_, index) => results[index]?.status === 'unregistered');
      const failed = results.flatMap((result) => result.status === 'error' ? [result.message] : []);
      if (dead.length) { for (const token of dead) pushTokens = withoutToken(token); savePushTokens(); }
      const sent = results.filter((result) => result.status === 'ok').length;
      log.log(failed.length ? 'warn' : 'info', 'Push laundry selesai dikirim', { reqId, orderId: order.id, userId: order.userId, sent, removed: dead.length, errors: failed.length ? failed : undefined });
    }).catch((error: unknown) => {
      log.log('error', 'Push laundry selesai gagal dikirim', { reqId, orderId: order.id, userId: order.userId, error: error instanceof Error ? error.message : String(error) });
    });
  };
  const send = (res: ServerResponse, status: number, body: unknown) => {
    const message = (body as { message?: unknown } | null)?.message;
    if (status >= 400 && typeof message === 'string') trace.set(res, { ...trace.get(res), message });
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-User-Id, X-User-Role, X-Simulate-Failure, X-Request-Id',
      'Access-Control-Expose-Headers': 'X-Request-Id',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    });
    res.end(status === 204 ? undefined : JSON.stringify(body));
  };
  const readJson = (req: IncomingMessage) => new Promise<Record<string, unknown>>((resolve, reject) => {
    let data = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return; // keep draining the socket, but never buffer more than the limit
      data += chunk;
      if (data.length > MAX_BODY_CHARS) {
        tooLarge = true;
        data = '';
        reject(new HttpError(413, 'Isi permintaan terlalu besar. Gunakan foto yang lebih kecil.'));
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      try {
        const parsed: unknown = JSON.parse(data || '{}');
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
        resolve(parsed as Record<string, unknown>);
      } catch { reject(new Error('Isi permintaan bukan JSON valid.')); }
    });
    req.on('error', reject);
  });
  const resident = (userId: string) => ({ id: userId, monthlyQuotaKg: MONTHLY_QUOTA_KG }) as User;
  // Weight must fit in the quota of the month the order was submitted in.
  const checkWeight = (raw: unknown, others: LaundryOrder[], userId: string, at: string) => {
    const weight = parseWeight(String(raw ?? ''));
    assertWithinQuota(weight, calculateQuota(others, resident(userId), at).remainingKg);
    return weight;
  };

  function identify(req: IncomingMessage): StoredAccount | null {
    const bearer = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''))?.[1];
    if (bearer) {
      const id = verifyToken(bearer, secret, Date.now());
      return accounts.find((entry) => entry.user.id === id) ?? null;
    }
    const headerId = req.headers['x-user-id'];
    if (options.allowHeaderAuth && typeof headerId === 'string' && headerId) {
      const role = req.headers['x-user-role'] === 'admin' ? 'admin' : 'resident';
      return accounts.find((entry) => entry.user.id === headerId) ?? { user: { id: headerId, role } as User, salt: '', hash: '' };
    }
    return null;
  }

  return createServer(async (req, res) => {
    // X-Request-Id from the app links this line to the entry on the phone's Log screen.
    const sent = String(req.headers['x-request-id'] ?? '');
    const reqId = /^[\w-]{1,40}$/.test(sent) ? sent : randomBytes(4).toString('hex');
    res.setHeader('X-Request-Id', reqId);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const facts = trace.get(res) ?? {};
      const path = (req.url ?? '/').split('?')[0];
      if (req.method === 'OPTIONS' || path === '/api/health') return;
      const status = res.statusCode;
      log.log(status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', `${req.method} ${path} ${status}`, {
        reqId, method: req.method, path, status, ms: Number((process.hrtime.bigint() - started) / 1000n) / 1000,
        userId: facts.userId, error: facts.message, stack: facts.error instanceof Error ? facts.error.stack : undefined,
      });
    });
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'OPTIONS') return send(res, 204, null);
      if (url.pathname === '/api/health') return send(res, 200, { ok: true });
      if (url.pathname.startsWith('/api/auth/')) {
        if (req.headers['x-simulate-failure']) return send(res, 503, { message: 'Server simulasi sedang gagal. Silakan coba lagi.' });
        const session = (account: StoredAccount) => ({ token: signToken(account.user.id, secret, Date.now(), ttl), user: account.user });
        if (url.pathname === '/api/auth/login' && req.method === 'POST') {
          const input = await readJson(req);
          const account = accounts.find((entry) => entry.user.email === normalizeEmail(String(input.email ?? '')));
          if (!account || !verifyPassword(String(input.password ?? ''), account)) {
            log.log('warn', 'Login gagal', { reqId, email: normalizeEmail(String(input.email ?? '')), knownEmail: !!account });
            return send(res, 401, { message: 'Email atau kata sandi tidak sesuai.' });
          }
          trace.set(res, { ...trace.get(res), userId: account.user.id });
          return send(res, 200, session(account));
        }
        if (url.pathname === '/api/auth/register' && req.method === 'POST') {
          const input = await readJson(req);
          const form: RegistrationInput = {
            name: String(input.name ?? ''), email: String(input.email ?? ''), roomNumber: String(input.roomNumber ?? ''),
            password: String(input.password ?? ''), confirmPassword: String(input.confirmPassword ?? ''),
          };
          let created: DemoAccount;
          try {
            created = registerAccount(accounts.map((entry) => ({ user: entry.user, password: '' })), form, `user-${randomBytes(6).toString('hex')}`, clock().toISOString());
          } catch (error) { return send(res, 422, { message: (error as Error).message }); }
          const account: StoredAccount = { user: created.user, ...hashPassword(created.password) };
          accounts = [...accounts, account];
          saveAccounts();
          trace.set(res, { ...trace.get(res), userId: account.user.id });
          log.log('info', 'Akun baru terdaftar', { reqId, userId: account.user.id });
          return send(res, 201, session(account));
        }
        if (url.pathname === '/api/auth/me' && req.method === 'GET') {
          const account = identify(req);
          return account ? send(res, 200, { user: account.user }) : send(res, 401, { message: 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.' });
        }
        return send(res, 404, { message: 'Endpoint tidak ditemukan.' });
      }
      const match = /^\/api\/orders(?:\/([^/]+)(\/status|\/photo)?)?$/.exec(url.pathname);
      const pickup = url.pathname === '/api/pickups';
      const pushToken = url.pathname === '/api/push-token';
      if (!match && !pickup && !pushToken) return send(res, 404, { message: 'Endpoint tidak ditemukan.' });
      if (req.headers['x-simulate-failure']) return send(res, 503, { message: 'Server simulasi sedang gagal. Silakan coba lagi.' });
      const identity = identify(req);
      if (!identity) return send(res, 401, { message: 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.' });
      const userId = identity.user.id;
      trace.set(res, { ...trace.get(res), userId });
      const isAdmin = identity.user.role === 'admin';
      const forCaller = (order: LaundryOrder) => isAdmin ? withoutPickupCode(order) : order;

      if (pushToken) {
        if (req.method !== 'PUT' && req.method !== 'DELETE') return send(res, 405, { message: 'Metode tidak didukung.' });
        if (isAdmin) return send(res, 403, { message: 'Notifikasi push hanya untuk penghuni.' });
        const input = await readJson(req);
        if (!isExpoPushToken(input.token)) return send(res, 422, { message: 'Token push tidak valid.' });
        const token = input.token;
        if (req.method === 'DELETE') {
          // Only the account that owns the token can remove it.
          if (pushTokens[userId]?.includes(token)) { pushTokens = withoutToken(token); savePushTokens(); }
          return send(res, 200, { removed: token });
        }
        const moved = Object.entries(pushTokens).some(([owner, list]) => owner !== userId && list.includes(token));
        const known = pushTokens[userId]?.includes(token) ?? false;
        pushTokens = withoutToken(token);
        pushTokens[userId] = [...(pushTokens[userId] ?? []), token].slice(-MAX_PUSH_TOKENS_PER_USER);
        savePushTokens();
        if (!known) log.log('info', 'Token push didaftarkan', { reqId, userId, movedFromOtherAccount: moved });
        return send(res, 200, { registered: token });
      }

      if (pickup) {
        if (req.method !== 'POST') return send(res, 405, { message: 'Metode tidak didukung.' });
        if (!isAdmin) return send(res, 403, { message: 'Hanya admin yang dapat mengonfirmasi pengambilan laundry.' });
        const input = await readJson(req);
        const code = parsePickupInput(String(input.code ?? ''));
        if (!code) return send(res, 422, { message: 'Ini bukan kode pengambilan LaundryAlert.' });
        const ready = orders.find((order) => order.status === 'selesai' && order.pickupCode === code);
        if (!ready) return send(res, 404, { message: 'Kode tidak dikenali atau cucian ini sudah diambil.' });
        const collected = transitionOrder(ready, 'diambil', clock().toISOString());
        orders = orders.map((order) => order.id === ready.id ? collected : order);
        save();
        log.log('info', 'Laundry diambil lewat kode QR', { reqId, orderId: ready.id, userId });
        return send(res, 200, { order: forCaller(collected) });
      }
      const [, id, subPath] = match!;

      if (!id) {
        if (req.method === 'GET') return send(res, 200, { orders: isAdmin ? orders.map(withoutPickupCode) : orders.filter((order) => order.userId === userId) });
        if (req.method === 'POST') {
          if (isAdmin) return send(res, 403, { message: 'Admin tidak dapat membuat pengajuan laundry.' });
          const input = await readJson(req);
          const now = clock().toISOString();
          const weight = checkWeight(input.weight, orders, userId, now);
          if (input.photoUri !== undefined && input.photoUri !== null && !isPhotoUri(input.photoUri)) return send(res, 422, { message: 'Foto tidak valid atau terlalu besar. Gunakan foto JPEG/PNG/WebP yang lebih kecil.' });
          const notes = readNotes(input.notes);
          // Name and room come from the signed-in account, never from the request: a resident cannot file under another room.
          const order: LaundryOrder = {
            id: `LA-${clock().getTime()}-${++sequence}`, userId,
            userName: identity.user.name || 'Penghuni', roomNumber: identity.user.roomNumber || '-',
            estimatedWeightKg: weight, notes,
            ...(isPhotoUri(input.photoUri) ? { hasPhoto: true } : {}),
            submittedAt: now, updatedAt: now, status: 'diterima', statusHistory: [{ status: 'diterima', at: now }],
          };
          if (isPhotoUri(input.photoUri)) storePhoto(order.id, input.photoUri);
          orders = [order, ...orders];
          save();
          return send(res, 201, { order });
        }
        return send(res, 405, { message: 'Metode tidak didukung.' });
      }

      let orderId: string;
      try { orderId = decodeURIComponent(id); } catch { return send(res, 400, { message: 'ID laundry tidak valid.' }); }
      const current = orders.find((order) => order.id === orderId);
      if (!current) return send(res, 404, { message: 'Laundry tidak ditemukan.' });

      if (subPath === '/photo') {
        if (req.method !== 'GET') return send(res, 405, { message: 'Metode tidak didukung.' });
        if (!isAdmin && current.userId !== userId) return send(res, 403, { message: 'Laundry tidak ditemukan untuk akun ini.' });
        const photoUri = current.hasPhoto ? readPhoto(current.id) : undefined;
        if (!photoUri) return send(res, 404, { message: 'Laundry ini tidak memiliki foto.' });
        return send(res, 200, { photoUri });
      }

      if (subPath === '/status') {
        if (req.method !== 'PATCH') return send(res, 405, { message: 'Metode tidak didukung.' });
        if (!isAdmin) return send(res, 403, { message: 'Hanya admin yang dapat mengubah status laundry.' });
        const input = await readJson(req);
        const target = input.target as LaundryStatus;
        if (!LAUNDRY_STATUSES.includes(target)) return send(res, 422, { message: 'Status tujuan tidak dikenal.' });
        if (input.expectedStatus !== current.status) return send(res, 409, { message: 'Status sudah berubah. Muat ulang data sebelum menyimpan.' });
        let updated: LaundryOrder;
        try { updated = assignPickupCode(transitionOrder(current, target, clock().toISOString()), orders, secureRandom); } catch (error) { return send(res, 422, { message: (error as Error).message }); }
        orders = orders.map((order) => order.id === current.id ? updated : order);
        save();
        send(res, 200, { order: forCaller(updated) });
        if (updated.status === 'selesai') pushReady(updated, reqId);
        return;
      }

      // PUT / DELETE: only the owner, only while still "diterima".
      if (req.method !== 'PUT' && req.method !== 'DELETE') return send(res, 405, { message: 'Metode tidak didukung.' });
      if (isAdmin || current.userId !== userId) return send(res, 403, { message: 'Laundry tidak ditemukan untuk akun ini.' });
      if (current.status !== 'diterima') return send(res, 409, { message: 'Hanya laundry berstatus Diterima yang dapat diedit atau dihapus.' });
      if (req.method === 'DELETE') {
        orders = orders.filter((order) => order.id !== current.id);
        save();
        deletePhoto(current.id);
        return send(res, 200, { deleted: current.id });
      }
      const input = await readJson(req);
      const weight = checkWeight(input.weight, orders.filter((order) => order.id !== current.id), userId, current.submittedAt);
      const updated: LaundryOrder = { ...current, estimatedWeightKg: weight, notes: readNotes(input.notes), updatedAt: clock().toISOString() };
      orders = orders.map((order) => order.id === current.id ? updated : order);
      save();
      return send(res, 200, { order: updated });
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { message: error.message });
      const known = error instanceof Error && /JSON|Berat|kuota|Foto/.test(error.message);
      if (!known) trace.set(res, { ...trace.get(res), error });
      send(res, known ? (/JSON/.test((error as Error).message) ? 400 : 422) : 500, { message: known ? (error as Error).message : 'Terjadi kesalahan pada server.' });
    }
  });
}
