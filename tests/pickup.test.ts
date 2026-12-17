import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { DEMO_EMAILS, DEMO_PASSWORD } from '../src/config/constants';
import { ApiAdminRepository } from '../src/features/admin/data/apiAdminRepository';
import { DemoStore } from '../src/features/laundry/data/demoStore';
import { OrdersGateway } from '../src/features/laundry/data/ordersGateway';
import { createSeed } from '../src/features/laundry/data/seed';
import type { LaundryOrder } from '../src/features/laundry/domain/models';
import { validOrder } from '../src/features/laundry/domain/orderValidation';
import { assignPickupCode, formatPickupCode, isPickupCode, newPickupCode, parsePickupInput, pickupPayload, withoutPickupCode } from '../src/features/laundry/domain/pickup';
import { transitionOrder } from '../src/features/laundry/domain/rules';

const now = new Date('2026-10-10T03:00:00Z');
const signal = () => new AbortController().signal;
const seed = () => createSeed(now);
const ready = (orders: readonly LaundryOrder[]) => orders.find((order) => order.status === 'selesai')!;

test('kode pengambilan: 6 karakter tanpa huruf/angka yang mirip (0, O, 1, I, L)', () => {
  for (let i = 0; i < 200; i += 1) {
    const code = newPickupCode();
    assert.ok(isPickupCode(code), code);
    assert.doesNotMatch(code, /[01OIL]/);
  }
  assert.equal(formatPickupCode('K7Q4M2'), 'K7Q 4M2');
});

test('isi QR dan ketikan petugas dibaca jadi kode yang sama; teks lain ditolak', () => {
  assert.equal(parsePickupInput(pickupPayload('K7Q4M2')), 'K7Q4M2');
  for (const typed of ['K7Q4M2', 'k7q 4m2', ' K7Q-4M2 ', 'LaundryAlert:Pickup:K7Q4M2']) assert.equal(parsePickupInput(typed), 'K7Q4M2', typed);
  for (const bad of ['', 'K7Q4M', 'K7Q4M22', 'K7Q4M0', 'https://contoh.com', 'laundryalert:pickup:']) assert.equal(parsePickupInput(bad), null, bad);
});

test('kode hanya diberikan saat Selesai, unik di antara cucian yang menunggu, dan hilang setelah diambil', () => {
  const orders = seed().orders;
  const waiting = orders.find((order) => order.status === 'diterima')!;
  assert.equal(assignPickupCode(waiting, orders), waiting);
  const finished = transitionOrder(transitionOrder(waiting, 'diproses', now.toISOString()), 'selesai', now.toISOString());
  // A random source that first returns the code already in use must not reuse it.
  let calls = 0;
  // Indices of K, 7, Q, 4, M, 2 in the code alphabet.
  const clashing = () => (calls++ < 6 ? ([9, 28, 13, 25, 10, 23][calls - 1] + 0.5) / 31 : 0.5);
  assert.equal(ready(orders).pickupCode, 'K7Q4M2');
  const coded = assignPickupCode(finished, orders, clashing);
  assert.ok(isPickupCode(coded.pickupCode));
  assert.notEqual(coded.pickupCode, 'K7Q4M2');
  assert.equal(assignPickupCode(coded, orders), coded, 'kode yang sudah ada tidak diganti');
  const collected = transitionOrder(coded, 'diambil', now.toISOString());
  assert.equal(collected.pickupCode, undefined);
  assert.equal(withoutPickupCode(coded).pickupCode, undefined);
});

test('validasi model: kode pengambilan yang rusak ditolak', () => {
  const order = ready(seed().orders);
  assert.ok(validOrder(order));
  assert.ok(!validOrder({ ...order, pickupCode: 'abc' }));
  assert.ok(!validOrder({ ...order, pickupCode: 123 }));
});

async function startServer(options: Parameters<typeof createApiServer>[0] = {}) {
  const server = createApiServer({ clock: () => now, seed: seed().orders, allowHeaderAuth: true, ...options });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const accounts = seed().accounts;
  const as = (index: number) => new OrdersGateway(baseUrl, accounts[index].user);
  return { server, baseUrl, resident: as(0), other: as(2), admin: as(1) };
}
const post = (baseUrl: string, code: unknown, role: 'admin' | 'resident' = 'admin') => fetch(`${baseUrl}/api/pickups`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': role === 'admin' ? 'admin-demo' : 'resident-demo', 'X-User-Role': role },
  body: JSON.stringify({ code }),
});

test('server: hanya penghuni pemilik yang menerima kode; petugas tidak pernah', async () => {
  const { server, resident, other, admin } = await startServer();
  try {
    assert.equal(ready(await resident.list(signal())).pickupCode, 'K7Q4M2');
    assert.ok((await admin.list(signal())).every((order) => order.pickupCode === undefined));
    assert.ok((await other.list(signal())).every((order) => order.pickupCode === undefined));
    // An order the admin moves to Selesai gets a fresh code, visible to its resident only.
    await admin.updateStatus('LA-1003', 'diproses', 'selesai', signal());
    const marked = (await admin.list(signal())).find((order) => order.id === 'LA-1003')!;
    assert.equal(marked.status, 'selesai');
    assert.equal(marked.pickupCode, undefined);
    const own = (await other.list(signal())).find((order) => order.id === 'LA-1003')!;
    assert.ok(isPickupCode(own.pickupCode));
    assert.notEqual(own.pickupCode, 'K7Q4M2');
  } finally { server.close(); }
});

test('server: QR yang benar menyerahkan cucian sekali saja; kode salah, rusak, atau dari penghuni ditolak', async () => {
  const { server, baseUrl, resident, admin } = await startServer();
  try {
    assert.equal((await post(baseUrl, 'ZZZZZZ')).status, 404);
    assert.equal((await post(baseUrl, 'bukan kode')).status, 422);
    assert.equal((await post(baseUrl, 'K7Q4M2', 'resident')).status, 403);
    assert.equal(ready(await resident.list(signal())).status, 'selesai', 'percobaan gagal tidak mengubah apa pun');

    const collected = await admin.confirmPickup(pickupPayload('K7Q4M2'), signal());
    assert.equal(collected.status, 'diambil');
    assert.equal(collected.pickupCode, undefined);
    assert.equal(collected.pickedUpAt, now.toISOString());
    const after = (await resident.list(signal())).find((order) => order.id === collected.id)!;
    assert.equal(after.status, 'diambil');
    assert.equal(after.pickupCode, undefined);

    const again = await post(baseUrl, 'K7Q4M2');
    assert.equal(again.status, 404);
    assert.match((await again.json() as { message: string }).message, /sudah diambil/);
  } finally { server.close(); }
});

test('server: data lama berstatus Selesai tanpa kode mendapat kode saat server dinyalakan', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'laundry-pickup-'));
  const file = join(dir, 'orders.json');
  writeFileSync(file, JSON.stringify(seed().orders.map(withoutPickupCode)));
  const { server, resident } = await startServer({ file });
  try {
    assert.ok(isPickupCode(ready(await resident.list(signal())).pickupCode));
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('repository admin: pengambilan tercatat di store; tanpa koneksi muncul pesan jelas dan tidak diantrekan', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const store = new DemoStore(() => now);
    store.login(DEMO_EMAILS.admin, DEMO_PASSWORD);
    const user = store.getSnapshot().user!;
    const repository = new ApiAdminRepository(store, new OrdersGateway(baseUrl, user), user.id);
    await repository.load(signal());
    const collected = await repository.confirmPickup('K7Q 4M2', signal());
    assert.equal(store.visibleOrders().find((order) => order.id === collected.id)!.status, 'diambil');

    const offline = new ApiAdminRepository(store, new OrdersGateway('http://127.0.0.1:1', user, { timeoutMs: 2000 }), user.id);
    await assert.rejects(offline.confirmPickup('K7Q4M2', signal()), /perlu online/);
  } finally { server.close(); }
});

test('mode demo tanpa server: penghuni melihat kode, petugas menyerahkan dengan kode itu', () => {
  const store = new DemoStore(() => now);
  store.login(DEMO_EMAILS.resident, DEMO_PASSWORD);
  const code = ready(store.visibleOrders()).pickupCode!;
  store.logout();
  store.login(DEMO_EMAILS.admin, DEMO_PASSWORD);
  assert.throws(() => store.confirmPickup('ZZZZZZ'), /tidak dikenali/);
  assert.throws(() => store.confirmPickup('halo'), /bukan kode/);
  assert.equal(store.confirmPickup(code.toLowerCase()).status, 'diambil');
  assert.throws(() => store.confirmPickup(code), /sudah diambil/);
  // Marking another order Selesai in demo mode gives it a code too.
  store.updateStatus('LA-1003', 'selesai');
  assert.ok(isPickupCode(store.visibleOrders().find((order) => order.id === 'LA-1003')!.pickupCode));
});
