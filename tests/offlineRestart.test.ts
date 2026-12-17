// Issue #4 from the audit: an admin who reopens the app without a connection could not reach the offline
// status queue, because the session was only restored after the server confirmed it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { signToken } from '../server/auth';
import { ApiAdminRepository } from '../src/features/admin/data/apiAdminRepository';
import { StatusSyncEngine } from '../src/features/admin/data/statusSync';
import { restoreSession } from '../src/features/auth/data/restoreSession';
import {
  clearSessionToken, loadSessionUser, saveSessionUser, setTokenStores, tokenExpiry, type TokenStore,
} from '../src/features/auth/data/sessionToken';
import type { User } from '../src/features/auth/domain/models';
import { DemoStore } from '../src/features/laundry/data/demoStore';
import { LAUNDRY_STORAGE_KEY, type KeyValueStorage } from '../src/features/laundry/data/localLaundryStorage';
import { ApiError } from '../src/features/laundry/data/orderDto';
import { OrdersGateway } from '../src/features/laundry/data/ordersGateway';
import { createSeed } from '../src/features/laundry/data/seed';

const now = new Date('2026-10-02T03:00:00Z');
const seed = createSeed(now);
const admin = seed.accounts.find((account) => account.user.role === 'admin')!.user;
const resident = seed.accounts[0].user;
const signal = () => new AbortController().signal;
const TOKEN = signToken(admin.id, 'secret', now.getTime(), 60_000);

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
}
const restore = (verify: () => Promise<User>, saved: unknown = admin, token: string | null = TOKEN) => restoreSession({
  loadToken: async () => token, verify, loadUser: async () => saved, expiry: tokenExpiry, now: now.getTime(),
});
const offline = () => Promise.reject(new ApiError('network', 'Tidak dapat terhubung ke server.'));

// ---------- Memulihkan sesi saat aplikasi dibuka ----------
test('restore: tanpa token tetap ke layar masuk; server online memakai jawaban server', async () => {
  assert.deepEqual(await restore(offline, admin, null), { kind: 'none' });
  const renamed = { ...admin, name: 'Petugas Baru' };
  assert.deepEqual(await restore(async () => renamed), { kind: 'online', token: TOKEN, user: renamed });
});

test('restore: tanpa koneksi atau server 5xx memakai profil tersimpan', async () => {
  assert.deepEqual(await restore(offline), { kind: 'offline', token: TOKEN, user: admin });
  assert.deepEqual(await restore(() => Promise.reject(new ApiError('timeout', 'Server tidak merespons.'))), { kind: 'offline', token: TOKEN, user: admin });
  assert.deepEqual(await restore(() => Promise.reject(new ApiError('http', 'Server sibuk.', 503))), { kind: 'offline', token: TOKEN, user: admin });
});

test('restore: token ditolak server (401) berarti masuk ulang, bukan mode offline', async () => {
  assert.deepEqual(await restore(() => Promise.reject(new ApiError('http', 'Sesi tidak valid.', 401))), { kind: 'rejected' });
});

test('restore: offline tidak dipakai bila token kedaluwarsa, profil tidak ada/rusak, atau jawaban server 4xx lain', async () => {
  const expired = signToken(admin.id, 'secret', now.getTime() - 120_000, 60_000);
  assert.equal((await restore(offline, admin, expired)).kind, 'unavailable');
  assert.equal((await restore(offline, admin, 'bukan-token')).kind, 'unavailable');
  assert.equal((await restore(offline, null)).kind, 'unavailable');
  assert.equal((await restore(offline, { id: 'x', role: 'superadmin' })).kind, 'unavailable');
  assert.equal((await restore(() => Promise.reject(new ApiError('http', 'Tidak ditemukan.', 404)))).kind, 'unavailable');
});

test('tokenExpiry membaca waktu kedaluwarsa dari token server', () => {
  assert.equal(tokenExpiry(TOKEN), now.getTime() + 60_000);
  assert.equal(tokenExpiry('rusak.sekali'), null);
});

test('profil akun disimpan untuk dibuka offline dan dihapus saat keluar', async () => {
  const memory = (): TokenStore & { value: string | null } => {
    const box = { value: null as string | null, get: async () => box.value, set: async (v: string) => { box.value = v; }, remove: async () => { box.value = null; } };
    return box;
  };
  const user = memory();
  setTokenStores({ store: memory(), user });
  try {
    await saveSessionUser(admin);
    assert.deepEqual(await loadSessionUser(), admin);
    await clearSessionToken();
    assert.equal(user.value, null);
    assert.equal(await loadSessionUser(), null);
  } finally { setTokenStores(null); }
});

// ---------- Antrean admin setelah aplikasi dibuka ulang tanpa koneksi ----------
async function startServer() {
  const server = createApiServer({ clock: () => now, seed: seed.orders, allowHeaderAuth: true });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const net = { online: true };
  const fetchImpl = (url: string, init?: RequestInit) => net.online ? fetch(url, init) : Promise.reject(new TypeError('fetch failed'));
  return { server, baseUrl, net, gateway: (user: User) => new OrdersGateway(baseUrl, user, { fetchImpl, timeoutMs: 2000 }) };
}
// One "app run": the store and the outbox read from the device storage, as on a fresh start.
async function openApp(device: KeyValueStorage, user: User, gateway: (user: User) => OrdersGateway) {
  const store = await DemoStore.open(device, () => now);
  store.signInRemote(user);
  const engine = new StatusSyncEngine(store, gateway(user), device, user.id, { clock: () => now, retryMs: 60_000 });
  return { store, engine, repository: new ApiAdminRepository(store, gateway(user), user.id, engine) };
}

test('admin membuka ulang aplikasi tanpa koneksi: antrean memakai salinan perangkat dan terkirim saat online', async () => {
  const t = await startServer();
  const device = memoryStorage();
  try {
    const first = await openApp(device, admin, t.gateway);
    await first.repository.load(signal());
    assert.equal(first.store.serverCopyFor(), admin.id);

    // App closed; reopened with no connection.
    t.net.online = false;
    const second = await openApp(device, admin, t.gateway);
    const orders = await second.repository.load(signal());
    assert.equal(second.repository.isOffline(), true);
    assert.equal(orders.length, seed.orders.length);
    const changed = await second.repository.update({ orderId: 'LA-1001', expectedStatus: 'diterima', target: 'diproses' }, signal());
    assert.equal(changed.status, 'diproses');
    assert.equal(second.repository.isPending('LA-1001'), true);

    t.net.online = true;
    assert.equal((await second.engine.flush()).sent, 1);
    const onServer = (await new OrdersGateway(t.baseUrl, admin).list(signal())).find((order) => order.id === 'LA-1001')!;
    assert.equal(onServer.status, 'diproses');
  } finally { t.server.close(); }
});

test('salinan perangkat milik penghuni (atau data seed) tidak pernah dipakai sebagai antrean offline admin', async () => {
  const t = await startServer();
  const device = memoryStorage();
  try {
    // Fresh install: only seed data on the device.
    t.net.online = false;
    await assert.rejects((await openApp(device, admin, t.gateway)).repository.load(signal()), /Tidak dapat terhubung/);

    // A resident used this device last: the stored list is theirs.
    t.net.online = true;
    const residentStore = await DemoStore.open(device, () => now);
    residentStore.signInRemote(resident);
    await residentStore.replaceOrders(await new OrdersGateway(t.baseUrl, resident).list(signal()));
    assert.equal(residentStore.serverCopyFor(), resident.id);

    t.net.online = false;
    await assert.rejects((await openApp(device, admin, t.gateway)).repository.load(signal()), /Tidak dapat terhubung/);
  } finally { t.server.close(); }
});

test('penanda pemilik salinan tersimpan, ikut perubahan per pesanan, dan file lama tanpa penanda tetap terbaca', async () => {
  const device = memoryStorage();
  const store = await DemoStore.open(device, () => now);
  assert.equal(store.serverCopyFor(), undefined);
  store.signInRemote(admin);
  await store.replaceOrders(seed.orders);
  await store.upsertRemoteOrder({ ...seed.orders[0], notes: 'diubah' });
  assert.equal(JSON.parse(device.data.get(LAUNDRY_STORAGE_KEY)!).syncedFor, admin.id);
  assert.equal((await DemoStore.open(device, () => now)).serverCopyFor(), admin.id);

  const old = memoryStorage();
  old.data.set(LAUNDRY_STORAGE_KEY, JSON.stringify({ version: 1, orders: [], sequence: 0 }));
  assert.equal((await DemoStore.open(old, () => now)).serverCopyFor(), undefined);
  old.data.set(LAUNDRY_STORAGE_KEY, JSON.stringify({ version: 1, orders: [], sequence: 0, syncedFor: 42 }));
  await assert.rejects(DemoStore.open(old, () => now), /tidak valid/);
});
