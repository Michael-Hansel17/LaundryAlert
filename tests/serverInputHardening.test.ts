import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { createSeed } from '../src/features/laundry/data/seed';
import { DEMO_EMAILS, DEMO_PASSWORD } from '../src/config/constants';

// Requests the app never sends, but a modified client or a broken connection can:
// they must get a clear 4xx answer, never a 500 or data filed under someone else.
async function withServer(run: (base: string, auth: Record<string, string>) => Promise<void>) {
  const seed = createSeed(new Date());
  const server = createApiServer({ seed: seed.orders, seedAccounts: seed.accounts });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', body: JSON.stringify({ email: DEMO_EMAILS.resident, password: DEMO_PASSWORD }) });
    const { token } = await login.json() as { token: string };
    await run(base, { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('server: nama dan kamar pengajuan diambil dari akun, bukan dari isi permintaan', () => withServer(async (base, auth) => {
  const response = await fetch(`${base}/api/orders`, { method: 'POST', headers: auth, body: JSON.stringify({ weight: '1', userName: 'Orang Lain', roomNumber: 'Z-999' }) });
  assert.equal(response.status, 201);
  const { order } = await response.json() as { order: { userName: string; roomNumber: string } };
  assert.equal(order.userName, 'Alya Putri');
  assert.equal(order.roomNumber, 'B-102');
}));

test('server: body terlalu besar dijawab 413 dan tidak disimpan', () => withServer(async (base, auth) => {
  const response = await fetch(`${base}/api/orders`, { method: 'POST', headers: auth, body: JSON.stringify({ weight: '1', notes: 'x'.repeat(2_000_000) }) });
  assert.equal(response.status, 413);
  assert.match((await response.json() as { message: string }).message, /terlalu besar/);
  const list = await (await fetch(`${base}/api/orders`, { headers: auth })).json() as { orders: unknown[] };
  assert.equal(list.orders.length, 3); // only the seeded orders of this resident
}));

test('server: ID laundry dengan encoding rusak dijawab 400, bukan 500', () => withServer(async (base, auth) => {
  const response = await fetch(`${base}/api/orders/%E0%A4%A`, { method: 'DELETE', headers: auth });
  assert.equal(response.status, 400);
  assert.equal((await response.json() as { message: string }).message, 'ID laundry tidak valid.');
}));

test('server: catatan yang bukan teks ditolak saat membuat dan mengedit', () => withServer(async (base, auth) => {
  const created = await fetch(`${base}/api/orders`, { method: 'POST', headers: auth, body: JSON.stringify({ weight: '1', notes: { a: 1 } }) });
  assert.equal(created.status, 422);
  assert.equal((await created.json() as { message: string }).message, 'Catatan harus berupa teks.');

  const edited = await fetch(`${base}/api/orders/LA-1001`, { method: 'PUT', headers: auth, body: JSON.stringify({ weight: '1', notes: 42 }) });
  assert.equal(edited.status, 422);

  // Missing notes stay allowed and become an empty string.
  const plain = await fetch(`${base}/api/orders`, { method: 'POST', headers: auth, body: JSON.stringify({ weight: '1' }) });
  assert.equal(plain.status, 201);
  assert.equal((await plain.json() as { order: { notes: string } }).order.notes, '');
}));
