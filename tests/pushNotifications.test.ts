import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApiServer } from '../server/app';
import { memoryLogger } from '../server/logger';
import { expoPushSender, type PushMessage, type PushResult, type PushSender } from '../server/push';
import { createSeed } from '../src/features/laundry/data/seed';
import type { KeyValueStorage } from '../src/features/laundry/data/localLaundryStorage';
import type { LaundryOrder } from '../src/features/laundry/domain/models';
import { isExpoPushToken } from '../src/features/laundry/domain/readyNotice';
import { ReadyNotifier, type PushLink } from '../src/features/laundry/state/ReadyNotifier';
import type { Notifier } from '../src/shared/services/notifier';

const now = new Date('2026-10-10T03:00:00Z');
const PHONE_A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const PHONE_B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';
const tick = () => new Promise((done) => setImmediate(done));

// ---------- Server: token terdaftar + push saat Selesai ----------
function fakeSender(answer: (messages: PushMessage[]) => PushResult[] | Promise<PushResult[]> = (m) => m.map(() => ({ status: 'ok' }))) {
  const batches: PushMessage[][] = [];
  const sender: PushSender = { send: async (messages) => { batches.push(messages); return answer(messages); } };
  return { sender, batches };
}
async function start(options: Parameters<typeof createApiServer>[0]) {
  const server = createApiServer({ clock: () => now, allowHeaderAuth: true, ...options });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, who: string, role: 'resident' | 'admin', body?: unknown) => {
    const response = await fetch(`${base}${path}`, {
      method, headers: { 'Content-Type': 'application/json', 'X-User-Id': who, 'X-User-Role': role },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as Record<string, any> };
  };
  return { server, call };
}
async function finishOrder(call: Awaited<ReturnType<typeof start>>['call'], owner: string) {
  const created = await call('POST', '/api/orders', owner, 'resident', { weight: '2', notes: '' });
  const id = encodeURIComponent(created.body.order.id);
  await call('PATCH', `/api/orders/${id}/status`, 'admin-demo', 'admin', { expectedStatus: 'diterima', target: 'diproses' });
  const done = await call('PATCH', `/api/orders/${id}/status`, 'admin-demo', 'admin', { expectedStatus: 'diproses', target: 'selesai' });
  return { id: created.body.order.id as string, done };
}

test('push: order menjadi Selesai mengirim push ke HP pemiliknya, sekali, dengan pesan yang sama seperti notifikasi lokal', async () => {
  const { sender, batches } = fakeSender();
  const { server, call } = await start({ pushSender: sender });
  try {
    assert.equal((await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A })).status, 200);
    assert.equal((await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A })).status, 200, 'daftar ulang aman');
    const { id, done } = await finishOrder(call, 'resident-demo');
    assert.equal(done.status, 200);
    await tick();
    assert.equal(batches.length, 1, 'diterima -> diproses tidak mengirim push, selesai mengirim sekali');
    assert.deepEqual(batches[0], [{
      to: PHONE_A, title: 'Laundry siap diambil', body: `Cucian 2 kg (${id}) sudah selesai. Silakan ambil di petugas.`,
      sound: 'default', channelId: 'default', priority: 'high', data: { type: 'order-ready', orderId: id },
    }]);
    // Penghuni lain tanpa token: tidak ada push.
    await finishOrder(call, 'resident-other');
    await tick();
    assert.equal(batches.length, 1);
  } finally { server.close(); }
});

test('push: admin tidak bisa mendaftar, token tidak valid ditolak, metode lain 405', async () => {
  const { server, call } = await start({ pushSender: fakeSender().sender });
  try {
    assert.equal((await call('PUT', '/api/push-token', 'admin-demo', 'admin', { token: PHONE_A })).status, 403);
    for (const token of ['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[x]; rm -rf', 42, null]) {
      assert.equal((await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token })).status, 422, String(token));
    }
    assert.equal((await call('GET', '/api/push-token', 'resident-demo', 'resident')).status, 405);
    assert.equal(isExpoPushToken('ExpoPushToken[abc-DEF_123]'), true);
  } finally { server.close(); }
});

test('push: token pindah ke akun yang masuk terakhir di HP itu; hanya pemiliknya yang bisa mencabut', async () => {
  const { sender, batches } = fakeSender();
  const { server, call } = await start({ pushSender: sender });
  try {
    await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A });
    await call('PUT', '/api/push-token', 'resident-other', 'resident', { token: PHONE_A }); // ganti akun di HP yang sama
    await finishOrder(call, 'resident-demo');
    await tick();
    assert.equal(batches.length, 0, 'pemilik lama tidak lagi menerima push di HP itu');
    // Pemilik lama tidak bisa mencabut token yang sekarang milik akun lain.
    await call('DELETE', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A });
    await finishOrder(call, 'resident-other');
    await tick();
    assert.deepEqual(batches.map((b) => b.map((m) => m.to)), [[PHONE_A]]);
    // Pemilik baru mencabut (notifikasi dimatikan / keluar): tidak ada push lagi.
    assert.equal((await call('DELETE', '/api/push-token', 'resident-other', 'resident', { token: PHONE_A })).status, 200);
    await finishOrder(call, 'resident-other');
    await tick();
    assert.equal(batches.length, 1);
  } finally { server.close(); }
});

test('push: token yang tidak terdaftar lagi di Expo dihapus; layanan push mati tidak menggagalkan perubahan status', async () => {
  const { logger, entries } = memoryLogger();
  let mode: 'dead' | 'down' = 'dead';
  const { sender, batches } = fakeSender((messages) => {
    if (mode === 'down') throw new Error('getaddrinfo ENOTFOUND exp.host');
    return messages.map((m) => m.to === PHONE_A ? { status: 'unregistered' } : { status: 'ok' });
  });
  const { server, call } = await start({ pushSender: sender, logger });
  try {
    await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A });
    await call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_B });
    await finishOrder(call, 'resident-demo');
    await tick();
    assert.deepEqual(batches[0].map((m) => m.to), [PHONE_A, PHONE_B]);
    mode = 'down';
    const { done } = await finishOrder(call, 'resident-demo');
    assert.equal(done.status, 200, 'admin tetap berhasil mengubah status');
    await tick();
    assert.deepEqual(batches[1].map((m) => m.to), [PHONE_B], 'token mati sudah dihapus');
    assert.ok(entries.some((e) => e.level === 'error' && e.msg === 'Push laundry selesai gagal dikirim'));
    assert.ok(entries.some((e) => e.msg === 'Push laundry selesai dikirim' && e.removed === 1));
  } finally { server.close(); }
});

test('push: token tersimpan di file dan dipakai lagi setelah server restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'la-push-'));
  const pushTokensFile = join(dir, 'push-tokens.json');
  try {
    const first = await start({ pushTokensFile, pushSender: fakeSender().sender });
    await first.call('PUT', '/api/push-token', 'resident-demo', 'resident', { token: PHONE_A });
    first.server.close();
    assert.deepEqual(JSON.parse(readFileSync(pushTokensFile, 'utf8')), { 'resident-demo': [PHONE_A] });
    const { sender, batches } = fakeSender();
    const second = await start({ pushTokensFile, pushSender: sender });
    try {
      await finishOrder(second.call, 'resident-demo');
      await tick();
      assert.deepEqual(batches.map((b) => b.map((m) => m.to)), [[PHONE_A]]);
    } finally { second.server.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------- Pengirim Expo ----------
test('expoPushSender: kirim per 100 pesan, baca tiket, DeviceNotRegistered dikenali, HTTP gagal dilempar', async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const sender = expoPushSender({
    accessToken: 'secret-access', endpoint: 'http://push.test/send',
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      const chunk = JSON.parse(String(init?.body)) as PushMessage[];
      return new Response(JSON.stringify({ data: chunk.map((m) => m.to.endsWith('9]') ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } : m.to.endsWith('8]') ? { status: 'error', message: 'MessageRateExceeded' } : { status: 'ok', id: 'x' }) }));
    },
  });
  const messages = Array.from({ length: 150 }, (_, index) => ({ to: `ExponentPushToken[t${index === 149 ? 9 : index === 148 ? 8 : 0}]`, title: 't', body: 'b' }));
  const results = await sender.send(messages);
  assert.equal(requests.length, 2);
  assert.equal(JSON.parse(String(requests[0].init?.body)).length, 100);
  assert.equal((requests[0].init?.headers as Record<string, string>).Authorization, 'Bearer secret-access');
  assert.equal(results.length, 150);
  assert.deepEqual(results.at(-1), { status: 'unregistered' });
  assert.deepEqual(results.at(-2), { status: 'error', message: 'MessageRateExceeded' });
  assert.equal(results.filter((r) => r.status === 'ok').length, 148);
  const failing = expoPushSender({ fetchImpl: async () => new Response('oops', { status: 500 }) });
  await assert.rejects(failing.send(messages.slice(0, 1)), /500/);
});

// ---------- Aplikasi: ReadyNotifier dengan push ----------
function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
}
function grantedNotifier() {
  const sent: string[] = [];
  const notifier: Notifier = { getPermission: async () => 'granted', requestPermission: async () => 'granted', notify: async (_t, body) => { sent.push(body); return true; } };
  return { notifier, sent };
}
function fakePush(token: string | null, options: { failRegister?: boolean } = {}) {
  const calls: string[] = [];
  let device = token;
  const link: PushLink = {
    deviceToken: async () => device,
    register: async (t) => { calls.push(`register ${t}`); if (options.failRegister) throw new Error('Tidak dapat terhubung ke server.'); },
    unregister: async (t) => { calls.push(`unregister ${t}`); },
  };
  return { link, calls, setDevice: (t: string | null) => { device = t; } };
}
const order = (id: string, status: LaundryOrder['status']): LaundryOrder => ({ ...createSeed(now).orders[0], id, status });

test('ReadyNotifier + push: aktifkan mendaftarkan HP; order selesai tidak diumumkan dua kali secara lokal', async () => {
  const { notifier, sent } = grantedNotifier();
  const push = fakePush(PHONE_A);
  const storage = memoryStorage();
  const ready = new ReadyNotifier(notifier, storage, 'k', push.link);
  await ready.enable([]);
  assert.deepEqual(push.calls, [`register ${PHONE_A}`]);
  assert.deepEqual(await ready.check([order('A', 'selesai')]), [], 'server sudah mengirim push');
  assert.equal(sent.length, 0);
  assert.deepEqual(await ready.check([order('A', 'selesai')]), []);
  assert.deepEqual(push.calls, [`register ${PHONE_A}`], 'satu kali per aplikasi dibuka');
  // Restart aplikasi: didaftarkan ulang sekali (server bisa saja sudah di-reset), order lama tidak diumumkan.
  const restarted = fakePush(PHONE_A);
  const again = new ReadyNotifier(notifier, storage, 'k', restarted.link);
  assert.deepEqual(await again.check([order('A', 'selesai')]), []);
  assert.deepEqual(restarted.calls, [`register ${PHONE_A}`]);
});

test('ReadyNotifier + push: tanpa token (web / Expo Go / tanpa FCM) tetap memakai notifikasi lokal', async () => {
  const { notifier, sent } = grantedNotifier();
  const push = fakePush(null);
  const ready = new ReadyNotifier(notifier, memoryStorage(), 'k', push.link);
  await ready.enable([]);
  assert.deepEqual(await ready.check([order('A', 'selesai')]), ['A']);
  assert.equal(sent.length, 1);
  assert.deepEqual(push.calls, []);
});

test('ReadyNotifier + push: server menolak/mati → notifikasi lokal, dicoba lagi paling cepat 5 menit', async () => {
  const { notifier, sent } = grantedNotifier();
  const push = fakePush(PHONE_A, { failRegister: true });
  let clock = 0;
  const ready = new ReadyNotifier(notifier, memoryStorage(), 'k', push.link, () => clock);
  await ready.enable([]);
  assert.deepEqual(await ready.check([order('A', 'selesai')]), ['A']);
  clock += 60_000;
  await ready.check([]);
  assert.equal(push.calls.length, 1, 'belum dicoba lagi');
  clock += 5 * 60_000;
  await ready.check([]);
  assert.equal(push.calls.length, 2, 'dicoba lagi setelah 5 menit');
  assert.equal(sent.length, 1);
});

test('ReadyNotifier + push: matikan dan keluar mencabut token; keluar tetap menyimpan pilihan untuk login berikutnya', async () => {
  const { notifier } = grantedNotifier();
  const storage = memoryStorage();
  const push = fakePush(PHONE_A);
  const ready = new ReadyNotifier(notifier, storage, 'k', push.link);
  await ready.enable([]);
  await ready.release();
  assert.deepEqual(push.calls, [`register ${PHONE_A}`, `unregister ${PHONE_A}`]);
  assert.equal(JSON.parse(storage.data.get('k')!).enabled, true);
  assert.equal(JSON.parse(storage.data.get('k')!).pushToken, undefined);
  const nextLogin = fakePush(PHONE_A);
  const relogged = new ReadyNotifier(notifier, storage, 'k', nextLogin.link);
  await relogged.check([]);
  assert.deepEqual(nextLogin.calls, [`register ${PHONE_A}`]);
  assert.equal((await relogged.disable()).enabled, false);
  assert.deepEqual(nextLogin.calls, [`register ${PHONE_A}`, `unregister ${PHONE_A}`]);
});

test('ReadyNotifier + push: token HP berganti → token lama dicabut, yang baru didaftarkan', async () => {
  const { notifier } = grantedNotifier();
  const storage = memoryStorage();
  await new ReadyNotifier(notifier, storage, 'k', fakePush(PHONE_A).link).enable([]);
  const rotated = fakePush(PHONE_B);
  await new ReadyNotifier(notifier, storage, 'k', rotated.link).check([]);
  assert.deepEqual(rotated.calls, [`unregister ${PHONE_A}`, `register ${PHONE_B}`]);
  assert.equal(JSON.parse(storage.data.get('k')!).pushToken, PHONE_B);
});
