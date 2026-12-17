import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { createSeed } from '../src/features/laundry/data/seed';
import { OrdersGateway } from '../src/features/laundry/data/ordersGateway';
import { cachedPhoto, clearPhotoCache, rememberPhoto } from '../src/features/laundry/data/photoCache';
import type { User } from '../src/features/auth/domain/models';
import type { LaundryOrder } from '../src/features/laundry/domain/models';

// Photos travel only through GET /api/orders/:id/photo; lists and order responses carry hasPhoto.
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const resident = { 'X-User-Id': 'resident-demo', 'X-User-Role': 'resident', 'Content-Type': 'application/json' };
const other = { 'X-User-Id': 'resident-other', 'X-User-Role': 'resident' };
const admin = { 'X-User-Id': 'admin-demo', 'X-User-Role': 'admin' };

async function withServer(options: Parameters<typeof createApiServer>[0], run: (base: string) => Promise<void>) {
  const seed = createSeed(new Date());
  const server = createApiServer({ seedAccounts: seed.accounts, seed: seed.orders, allowHeaderAuth: true, ...options });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}
const submitWithPhoto = async (base: string) => {
  const response = await fetch(`${base}/api/orders`, { method: 'POST', headers: resident, body: JSON.stringify({ weight: '1', photoUri: PHOTO }) });
  assert.equal(response.status, 201);
  return (await response.json() as { order: LaundryOrder }).order;
};

test('foto: pengajuan dan daftar hanya membawa hasPhoto, fotonya lewat endpoint sendiri', () => withServer({}, async (base) => {
  const created = await submitWithPhoto(base);
  assert.equal(created.hasPhoto, true);
  assert.equal(created.photoUri, undefined);

  for (const headers of [resident, admin]) {
    const list = await (await fetch(`${base}/api/orders`, { headers })).json() as { orders: LaundryOrder[] };
    const listed = list.orders.find((order) => order.id === created.id)!;
    assert.equal(listed.hasPhoto, true);
    assert.equal(listed.photoUri, undefined);
    assert.ok(!JSON.stringify(list).includes('base64'));
  }

  // Status changes by the admin do not send the photo back either.
  const patched = await (await fetch(`${base}/api/orders/${created.id}/status`, { method: 'PATCH', headers: admin, body: JSON.stringify({ expectedStatus: 'diterima', target: 'diproses' }) })).json() as { order: LaundryOrder };
  assert.equal(patched.order.photoUri, undefined);
  assert.equal(patched.order.hasPhoto, true);

  const own = await fetch(`${base}/api/orders/${created.id}/photo`, { headers: resident });
  assert.equal(own.status, 200);
  assert.deepEqual(await own.json(), { photoUri: PHOTO });
  assert.equal((await fetch(`${base}/api/orders/${created.id}/photo`, { headers: admin })).status, 200);
}));

test('foto: penghuni lain ditolak, pesanan tanpa foto 404, metode lain 405', () => withServer({}, async (base) => {
  const created = await submitWithPhoto(base);
  assert.equal((await fetch(`${base}/api/orders/${created.id}/photo`, { headers: other })).status, 403);
  const none = await fetch(`${base}/api/orders/LA-1001/photo`, { headers: resident });
  assert.equal(none.status, 404);
  assert.equal((await none.json() as { message: string }).message, 'Laundry ini tidak memiliki foto.');
  assert.equal((await fetch(`${base}/api/orders/${created.id}/photo`, { method: 'DELETE', headers: resident })).status, 405);
}));

test('foto: disimpan sebagai file terpisah, ikut terhapus, dan tetap ada setelah server dimulai ulang', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'laundry-photo-'));
  const file = join(dir, 'orders.json');
  try {
    let id = '';
    let removed = '';
    await withServer({ file }, async (base) => {
      id = (await submitWithPhoto(base)).id;
      removed = (await submitWithPhoto(base)).id;
      assert.equal((await fetch(`${base}/api/orders/${removed}`, { method: 'DELETE', headers: resident })).status, 200);
    });
    assert.ok(!readFileSync(file, 'utf8').includes('base64'), 'orders.json must not hold photos');
    assert.deepEqual(readdirSync(join(dir, 'photos')), [`${id}.txt`]);

    await withServer({ file }, async (base) => {
      assert.deepEqual(await (await fetch(`${base}/api/orders/${id}/photo`, { headers: resident })).json(), { photoUri: PHOTO });
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('foto: orders.json lama dengan foto di dalamnya dipindahkan sekali saat server dimulai', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'laundry-photo-'));
  const file = join(dir, 'orders.json');
  try {
    const old = { ...createSeed(new Date()).orders[0], photoUri: PHOTO };
    writeFileSync(file, JSON.stringify([old]));
    await withServer({ file }, async (base) => {
      const list = await (await fetch(`${base}/api/orders`, { headers: resident })).json() as { orders: LaundryOrder[] };
      assert.equal(list.orders[0].hasPhoto, true);
      assert.equal(list.orders[0].photoUri, undefined);
      assert.deepEqual(await (await fetch(`${base}/api/orders/${old.id}/photo`, { headers: resident })).json(), { photoUri: PHOTO });
    });
    assert.ok(!readFileSync(file, 'utf8').includes('base64'));
    assert.ok(existsSync(join(dir, 'photos', `${old.id}.txt`)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('foto: OrdersGateway.photo mengambil foto dan menolak respons yang bukan foto', async () => {
  const user = { id: 'resident-demo', role: 'resident' } as User;
  await withServer({}, async (base) => {
    const created = await submitWithPhoto(base);
    assert.equal(await new OrdersGateway(base, user).photo(created.id, new AbortController().signal), PHOTO);
  });
  const broken = new OrdersGateway('http://x', user, { fetchImpl: async () => new Response(JSON.stringify({ photoUri: 'javascript:alert(1)' })) });
  await assert.rejects(broken.photo('LA-1', new AbortController().signal), /Foto dari server tidak dapat dibaca/);
});

test('foto: cache di aplikasi menyimpan 12 foto terakhir yang dipakai', () => {
  clearPhotoCache();
  for (let i = 0; i < 12; i += 1) rememberPhoto(`LA-${i}`, PHOTO);
  assert.equal(cachedPhoto('LA-0'), PHOTO); // used again: now the most recent
  rememberPhoto('LA-12', PHOTO);
  assert.equal(cachedPhoto('LA-1'), undefined); // the least recently used one left
  assert.equal(cachedPhoto('LA-0'), PHOTO);
  clearPhotoCache();
  assert.equal(cachedPhoto('LA-0'), undefined);
});
