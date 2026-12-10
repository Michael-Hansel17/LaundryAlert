// Issue #5: status changes made while offline are kept on the device and synced when the network returns.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { ApiAdminRepository } from '../src/features/admin/data/apiAdminRepository';
import { StatusSyncEngine, statusOutboxKey } from '../src/features/admin/data/statusSync';
import { AdminStatusController } from '../src/features/admin/state/AdminStatusController';
import { DemoStore } from '../src/features/laundry/data/demoStore';
import type { KeyValueStorage } from '../src/features/laundry/data/localLaundryStorage';
import { OrdersGateway } from '../src/features/laundry/data/ordersGateway';
import { createSeed } from '../src/features/laundry/data/seed';

const now = new Date('2026-10-02T03:00:00Z');
const ORDER = 'LA-1001'; // seed: status diterima
const signal = () => new AbortController().signal;

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
}

async function setup(storage = memoryStorage()) {
  const seed = createSeed(now);
  const admin = seed.accounts.find((account) => account.user.role === 'admin')!.user;
  const server = createApiServer({ clock: () => now, seed: seed.orders, allowHeaderAuth: true });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const net = { online: true };
  const fetchImpl = (url: string, init?: RequestInit) => net.online ? fetch(url, init) : Promise.reject(new TypeError('fetch failed'));
  const gateway = () => new OrdersGateway(baseUrl, admin, { fetchImpl, timeoutMs: 2000 });
  const store = await DemoStore.open(memoryStorage(), () => now);
  store.signInRemote(admin);
  const engine = new StatusSyncEngine(store, gateway(), storage, admin.id, { clock: () => now, retryMs: 60_000 });
  const repository = new ApiAdminRepository(store, gateway(), admin.id, engine);
  // Server view through a connection that is always up (another admin / the truth on the server).
  const serverOrder = async (id = ORDER) => (await new OrdersGateway(baseUrl, admin).list(signal())).find((o) => o.id === id)!;
  return { server, net, gateway, store, engine, repository, storage, admin, serverOrder };
}
const local = (store: DemoStore, id = ORDER) => store.getSnapshot().orders.find((o) => o.id === id)!;

test('offline: perubahan status disimpan di perangkat lalu terkirim saat koneksi kembali', async () => {
  const t = await setup();
  try {
    await t.repository.load(signal());
    t.net.online = false;
    const order = await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    assert.equal(order.status, 'diproses');
    assert.equal(local(t.store).status, 'diproses', 'langsung terlihat di perangkat');
    assert.equal(t.repository.isPending(ORDER), true);
    assert.equal(JSON.parse(t.storage.data.get(statusOutboxKey(t.admin.id))!).changes.length, 1, 'antrean tersimpan di storage');
    assert.equal((await t.serverOrder()).status, 'diterima', 'server belum tahu');

    assert.equal((await t.engine.flush()).offline, true, 'masih offline: tetap di antrean');
    assert.equal(t.engine.getSnapshot().pending.length, 1);

    t.net.online = true;
    const result = await t.engine.flush();
    assert.deepEqual(result, { sent: 1, conflicts: 0, remaining: 0, offline: false });
    assert.equal((await t.serverOrder()).status, 'diproses');
    assert.equal(t.repository.isPending(ORDER), false);
    assert.equal(JSON.parse(t.storage.data.get(statusOutboxKey(t.admin.id))!).changes.length, 0);
  } finally { t.server.close(); }
});

test('offline: beberapa perubahan berurutan pada order yang sama dikirim sesuai urutan', async () => {
  const t = await setup();
  try {
    await t.repository.load(signal());
    t.net.online = false;
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    t.net.online = true; // perubahan lama masih menunggu: yang baru harus antre di belakangnya
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diproses', target: 'selesai' }, signal());
    assert.equal(t.engine.getSnapshot().pending.length, 2);
    assert.equal((await t.engine.flush()).sent, 2);
    const remote = await t.serverOrder();
    assert.equal(remote.status, 'selesai');
    assert.deepEqual(remote.statusHistory.map((h) => h.status), ['diterima', 'diproses', 'selesai']);
  } finally { t.server.close(); }
});

test('konflik: server sudah berubah, perubahan offline dibuang dan data server yang dipakai', async () => {
  const t = await setup();
  try {
    await t.repository.load(signal());
    t.net.online = false;
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diproses', target: 'selesai' }, signal());
    // Sementara itu admin lain sudah memajukan order ini di server.
    const other = new OrdersGateway(`http://127.0.0.1:${(t.server.address() as AddressInfo).port}`, t.admin);
    await other.updateStatus(ORDER, 'diterima', 'diproses', signal());
    await other.updateStatus(ORDER, 'diproses', 'selesai', signal());
    await other.updateStatus(ORDER, 'selesai', 'diambil', signal());

    t.net.online = true;
    const result = await t.engine.flush();
    assert.equal(result.conflicts, 1);
    assert.equal(result.remaining, 0, 'perubahan lanjutan dari order yang sama ikut dibuang');
    assert.equal(t.engine.getSnapshot().conflicts[0].orderId, ORDER);
    assert.match(t.engine.getSnapshot().conflicts[0].message, /Status sudah berubah/);
    assert.equal(local(t.store).status, 'diambil', 'perangkat mengikuti server');
    assert.equal((await t.serverOrder()).status, 'diambil');
    t.engine.dismissConflicts();
    assert.equal(t.engine.getSnapshot().conflicts.length, 0);
  } finally { t.server.close(); }
});

test('offline: memuat ulang menampilkan salinan perangkat; sebelum ada data server tetap error', async () => {
  const t = await setup();
  try {
    t.net.online = false;
    await assert.rejects(t.repository.load(signal()), /Tidak dapat terhubung/, 'data seed tidak boleh tampil sebagai data offline');
    t.net.online = true;
    await t.repository.load(signal());
    t.net.online = false;
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    const orders = await t.repository.load(signal());
    assert.equal(t.repository.isOffline(), true);
    assert.equal(orders.find((o) => o.id === ORDER)!.status, 'diproses');
    t.net.online = true;
    const fresh = await t.repository.load(signal());
    assert.equal(t.repository.isOffline(), false);
    assert.equal(t.engine.getSnapshot().pending.length, 0, 'load mengirim antrean lebih dulu');
    assert.equal(fresh.find((o) => o.id === ORDER)!.status, 'diproses');
  } finally { t.server.close(); }
});

test('antrean bertahan setelah aplikasi ditutup dan terkirim pada sesi berikutnya', async () => {
  const storage = memoryStorage();
  const t = await setup(storage);
  try {
    await t.repository.load(signal());
    t.net.online = false;
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    // "Restart": engine baru membaca antrean dari storage yang sama.
    const restarted = new StatusSyncEngine(t.store, t.gateway(), storage, t.admin.id, { clock: () => now });
    await restarted.ready();
    assert.equal(restarted.hasPending(ORDER), true);
    t.net.online = true;
    assert.equal((await restarted.flush()).sent, 1);
    assert.equal((await t.serverOrder()).status, 'diproses');
  } finally { t.server.close(); }
});

test('server 5xx menahan antrean untuk dicoba lagi; logout menghentikan pengiriman', async () => {
  const t = await setup();
  try {
    await t.repository.load(signal());
    t.net.online = false;
    await t.repository.update({ orderId: ORDER, expectedStatus: 'diterima', target: 'diproses' }, signal());
    t.net.online = true;
    t.store.logout();
    assert.equal((await t.engine.flush()).remaining, 1, 'admin lain / keluar: antrean tidak dikirim atau dibuang');
    t.store.signInRemote(t.admin);
    const failing = new StatusSyncEngine(t.store, (() => { const g = t.gateway(); g.failNext(); return g; })(), t.storage, t.admin.id, { clock: () => now });
    const result = await failing.flush();
    assert.equal(result.remaining, 1);
    assert.equal(result.conflicts, 0, '503 bukan konflik');
    assert.equal((await failing.flush()).sent, 1);
  } finally { t.server.close(); }
});

test('admin controller: pesan antrean dan jumlah perubahan tertunda', async () => {
  const t = await setup();
  try {
    const controller = new AdminStatusController(t.repository, ORDER, t.engine);
    const disconnect = controller.connect();
    await controller.load();
    t.net.online = false;
    controller.setTarget('diproses');
    await controller.submit();
    let state = controller.getSnapshot();
    assert.equal(state.submitStatus, 'success');
    assert.equal(state.queued, true);
    assert.equal(state.pendingCount, 1);
    assert.equal(state.orders.find((o) => o.id === ORDER)!.status, 'diproses');
    t.net.online = true;
    await t.engine.flush();
    state = controller.getSnapshot();
    assert.equal(state.pendingCount, 0);
    assert.equal(state.queued, false);
    disconnect();
  } finally { t.server.close(); }
});
