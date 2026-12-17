import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../server/app';
import { ApiLaundryRepository } from '../src/features/laundry/data/apiLaundryRepository';
import { DemoStore } from '../src/features/laundry/data/demoStore';
import { DemoLaundryRepository } from '../src/features/laundry/data/demoLaundryRepository';
import type { KeyValueStorage } from '../src/features/laundry/data/localLaundryStorage';
import { OrdersGateway } from '../src/features/laundry/data/ordersGateway';
import { cachedPhoto } from '../src/features/laundry/data/photoCache';
import { MAX_PHOTO_CHARS } from '../src/features/laundry/domain/orderValidation';
import { createSeed } from '../src/features/laundry/data/seed';
import { LaundrySubmissionController } from '../src/features/laundry/state/LaundrySubmissionController';
import { ReadyNotifier } from '../src/features/laundry/state/ReadyNotifier';
import type { LaundryOrder } from '../src/features/laundry/domain/models';
import type { Notifier, NotifyPermission } from '../src/shared/services/notifier';
import { createPhotoPicker, toPhotoResult, type PhotoPicker, type PhotoResult } from '../src/shared/services/photoPicker';

const now = new Date('2026-10-10T03:00:00Z');
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

// ---------- Kamera ----------
const fakeModule = (permission: { granted: boolean; canAskAgain: boolean }, result: unknown) => ({
  requestCameraPermissionsAsync: async () => permission,
  launchCameraAsync: async () => result,
  launchImageLibraryAsync: async () => result,
}) as unknown as Parameters<typeof createPhotoPicker>[0];

test('kamera: izin diberikan + foto diambil menjadi data URI', async () => {
  const picker = createPhotoPicker(fakeModule({ granted: true, canAskAgain: true }, { canceled: false, assets: [{ uri: 'file:///a.jpg', width: 4000, height: 3000 }] }), async () => '/9j/4AAQSkZJRg==');
  assert.deepEqual(await picker.takePhoto(), { status: 'ok', uri: PHOTO });
});

test('kamera: izin ditolak tidak membuka kamera dan menyampaikan canAskAgain', async () => {
  const denied = createPhotoPicker(fakeModule({ granted: false, canAskAgain: false }, { canceled: false, assets: [] }));
  assert.deepEqual(await denied.takePhoto(), { status: 'denied', canAskAgain: false });
});

test('kamera: dibatalkan, foto terlalu besar, dan kegagalan perangkat ditangani', async () => {
  const picked = { canceled: false as const, assets: [{ uri: 'file:///a.jpg', width: 4000, height: 3000 } as never] };
  assert.deepEqual(await toPhotoResult({ canceled: true, assets: null }), { status: 'cancelled' });
  assert.deepEqual(await toPhotoResult(picked, async () => 'A'.repeat(MAX_PHOTO_CHARS)), { status: 'too-large' });
  assert.equal((await toPhotoResult({ canceled: false, assets: [] })).status, 'error');
  assert.equal((await toPhotoResult(picked, async () => undefined)).status, 'error');
  assert.equal((await toPhotoResult(picked, async () => { throw new Error('out of memory'); })).status, 'error');
  const broken = createPhotoPicker({ requestCameraPermissionsAsync: async () => { throw new Error('no camera'); } } as never);
  assert.equal((await broken.takePhoto()).status, 'error');
});

test('kamera: foto yang masih terlalu besar diperkecil lagi sampai muat', async () => {
  const sides: number[] = [];
  const result = await toPhotoResult({ canceled: false, assets: [{ uri: 'file:///a.jpg', width: 4000, height: 3000 } as never] },
    async (_asset, { maxSide }) => { sides.push(maxSide); return maxSide > 800 ? 'A'.repeat(MAX_PHOTO_CHARS) : 'QUJD'; });
  assert.deepEqual(result, { status: 'ok', uri: 'data:image/jpeg;base64,QUJD' });
  assert.deepEqual(sides, [1024, 800]);
});

function controllerWith(result: PhotoResult) {
  const store = new DemoStore(() => now);
  store.login('penghuni@laundryalert.test', 'demo123');
  const picker: PhotoPicker = { takePhoto: async () => result, pickFromLibrary: async () => result };
  return { store, controller: new LaundrySubmissionController(new DemoLaundryRepository(store, 'resident-demo', 1), picker) };
}

test('controller foto: sukses, batal tidak mengubah foto, izin ditolak memberi petunjuk, hapus foto', async () => {
  const { controller, store } = controllerWith({ status: 'ok', uri: PHOTO });
  await controller.load();
  await controller.attachPhoto('camera');
  assert.equal(controller.getSnapshot().photo, PHOTO);
  controller.setWeight('1');
  await controller.submit();
  assert.equal(store.visibleOrders().find((o) => o.photoUri)?.photoUri, PHOTO);

  const cancelled = controllerWith({ status: 'cancelled' }); await cancelled.controller.load();
  await cancelled.controller.attachPhoto('camera');
  assert.equal(cancelled.controller.getSnapshot().photo, null);
  assert.match(cancelled.controller.getSnapshot().photoMessage!.text, /dibatalkan/);

  const denied = controllerWith({ status: 'denied', canAskAgain: false }); await denied.controller.load();
  await denied.controller.attachPhoto('camera');
  assert.equal(denied.controller.getSnapshot().photoMessage!.kind, 'error');
  assert.match(denied.controller.getSnapshot().photoMessage!.text, /pengaturan/);
  assert.match(denied.controller.getSnapshot().photoMessage!.text, /tanpa foto/);

  const ok = controllerWith({ status: 'ok', uri: PHOTO }); await ok.controller.load();
  await ok.controller.attachPhoto('library'); ok.controller.removePhoto();
  assert.equal(ok.controller.getSnapshot().photo, null);
});

test('controller foto: tanpa picker (perangkat tanpa kamera) menampilkan pesan, form tetap bisa dikirim', async () => {
  const store = new DemoStore(() => now); store.login('penghuni@laundryalert.test', 'demo123');
  const controller = new LaundrySubmissionController(new DemoLaundryRepository(store, 'resident-demo', 1));
  await controller.load();
  await controller.attachPhoto('camera');
  assert.match(controller.getSnapshot().photoMessage!.text, /tidak tersedia/);
  controller.setWeight('1'); await controller.submit();
  assert.equal(controller.getSnapshot().submitStatus, 'success');
});

test('backend: foto disimpan untuk order (hanya hasPhoto di daftar), foto palsu atau terlalu besar ditolak', async () => {
  const seed = createSeed(now);
  const server = createApiServer({ clock: () => now, seed: seed.orders, allowHeaderAuth: true });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const repo = new ApiLaundryRepository(baseUrl, seed.accounts[0].user, { clock: () => now });
    const signal = new AbortController().signal;
    const order = await repo.submit({ weight: '1', notes: '', photoUri: PHOTO }, signal);
    // Lists and order responses only say hasPhoto; the photo itself comes from GET /api/orders/:id/photo.
    assert.equal(order.photoUri, undefined);
    assert.equal(order.hasPhoto, true);
    const listed = (await repo.load(signal)).orders.find((o) => o.id === order.id)!;
    assert.equal(listed.photoUri, undefined);
    assert.equal(listed.hasPhoto, true);
    assert.equal(await new OrdersGateway(baseUrl, seed.accounts[0].user).photo(order.id, signal), PHOTO);
    assert.equal(cachedPhoto(order.id), PHOTO); // the resident just sent it: the detail screen needs no download
    await assert.rejects(repo.submit({ weight: '1', notes: '', photoUri: 'javascript:alert(1)' }, signal), /Foto tidak valid/);
    await assert.rejects(repo.submit({ weight: '1', notes: '', photoUri: `data:image/png;base64,${'A'.repeat(MAX_PHOTO_CHARS)}` }, signal), /Foto tidak valid/);
  } finally { server.close(); }
});

// ---------- Notifikasi ----------
function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
}
function fakeNotifier(initial: NotifyPermission, onRequest: NotifyPermission = 'granted') {
  const sent: string[] = [];
  let permission = initial;
  const notifier: Notifier = {
    getPermission: async () => permission,
    requestPermission: async () => { if (permission !== 'unsupported') permission = onRequest; return permission; },
    notify: async (_title, body) => { sent.push(body); return true; },
  };
  return { notifier, sent };
}
const order = (id: string, status: LaundryOrder['status']): LaundryOrder => ({ ...createSeed(now).orders[0], id, status });

test('notifikasi: state/check tidak pernah meminta izin; yang sudah selesai sebelumnya tidak diumumkan ulang', async () => {
  const { notifier, sent } = fakeNotifier('undetermined');
  const ready = new ReadyNotifier(notifier, memoryStorage(), 'k');
  assert.deepEqual(await ready.state(), { permission: 'undetermined', enabled: false });
  assert.deepEqual(await ready.check([order('A', 'selesai')]), []); // belum opt-in
  const state = await ready.enable([order('A', 'selesai')]);
  assert.equal(state.enabled, true);
  assert.deepEqual(await ready.check([order('A', 'selesai'), order('B', 'diproses')]), []);
  assert.deepEqual(await ready.check([order('A', 'selesai'), order('B', 'selesai')]), ['B']);
  assert.deepEqual(await ready.check([order('B', 'selesai')]), []); // hanya sekali
  assert.equal(sent.length, 1);
  assert.match(sent[0], /sudah selesai/);
});

test('notifikasi: izin ditolak / ditutup / tidak didukung tidak mengaktifkan apa pun', async () => {
  for (const [initial, answer, expected] of [['undetermined', 'denied', 'denied'], ['undetermined', 'undetermined', 'undetermined'], ['unsupported', 'granted', 'unsupported']] as const) {
    const { notifier, sent } = fakeNotifier(initial, answer);
    const ready = new ReadyNotifier(notifier, memoryStorage(), 'k');
    const state = await ready.enable([]);
    assert.deepEqual(state, { permission: expected, enabled: false });
    assert.deepEqual(await ready.check([order('A', 'selesai')]), []);
    assert.equal(sent.length, 0);
  }
});

test('notifikasi: pengaturan bertahan setelah restart dan bisa dimatikan; izin dicabut menonaktifkan', async () => {
  const storage = memoryStorage();
  const first = fakeNotifier('undetermined');
  await new ReadyNotifier(first.notifier, storage, 'k').enable([]);
  const second = fakeNotifier('granted');
  const restarted = new ReadyNotifier(second.notifier, storage, 'k');
  assert.equal((await restarted.state()).enabled, true);
  assert.deepEqual(await restarted.check([order('C', 'selesai')]), ['C']);
  assert.equal((await restarted.disable()).enabled, false);
  assert.deepEqual(await restarted.check([order('D', 'selesai')]), []);
  const revoked = new ReadyNotifier(fakeNotifier('denied').notifier, storage, 'k');
  assert.equal((await revoked.state()).enabled, false);
});

// Issue #3: prompt izin muncul sekali saat pertama dipakai, tanpa harus mengetuk tombol.
function countingNotifier(initial: NotifyPermission, onRequest: NotifyPermission = 'granted') {
  const fake = fakeNotifier(initial, onRequest);
  let requests = 0;
  const notifier: Notifier = { ...fake.notifier, requestPermission: () => { requests += 1; return fake.notifier.requestPermission(); } };
  return { notifier, sent: fake.sent, requests: () => requests };
}

test('notifikasi #3: pertama dipakai → prompt sekali, diizinkan → aktif tanpa mengumumkan order lama', async () => {
  const storage = memoryStorage();
  const { notifier, sent, requests } = countingNotifier('undetermined');
  const ready = new ReadyNotifier(notifier, storage, 'k');
  const state = await ready.promptOnce([order('OLD', 'selesai')]);
  assert.deepEqual(state, { permission: 'granted', enabled: true });
  assert.equal(requests(), 1);
  assert.deepEqual(await ready.check([order('OLD', 'selesai'), order('NEW', 'selesai')]), ['NEW']);
  assert.equal(sent.length, 1);
  assert.equal(await ready.promptOnce([]), null, 'tidak diminta lagi');
  const restarted = countingNotifier('granted');
  assert.equal(await new ReadyNotifier(restarted.notifier, storage, 'k').promptOnce([]), null, 'tidak diminta lagi setelah restart');
  assert.equal(restarted.requests(), 0);
});

test('notifikasi #3: prompt ditolak atau ditutup tidak diulang otomatis; tombol kartu tetap bisa meminta', async () => {
  for (const answer of ['denied', 'undetermined'] as const) {
    const storage = memoryStorage();
    const first = countingNotifier('undetermined', answer);
    assert.deepEqual(await new ReadyNotifier(first.notifier, storage, 'k').promptOnce([]), { permission: answer, enabled: false });
    const next = countingNotifier('undetermined');
    const ready = new ReadyNotifier(next.notifier, storage, 'k');
    assert.equal(await ready.promptOnce([]), null);
    assert.equal(next.requests(), 0);
    assert.equal((await ready.enable([])).enabled, true, 'kartu "Aktifkan notifikasi" tetap meminta izin');
  }
});

test('notifikasi #3: izin sudah diblokir atau tidak didukung → tanpa dialog; pilihan lama dihormati', async () => {
  for (const permission of ['denied', 'unsupported'] as const) {
    const { notifier, requests } = countingNotifier(permission);
    assert.deepEqual(await new ReadyNotifier(notifier, memoryStorage(), 'k').promptOnce([]), { permission, enabled: false });
    assert.equal(requests(), 0);
  }
  // Pengguna yang dulu mematikan notifikasi lewat kartu (data tanpa flag prompted) tidak dinyalakan ulang.
  const storage = memoryStorage();
  await storage.setItem('k', JSON.stringify({ enabled: false, notified: [] }));
  const legacy = countingNotifier('granted');
  const ready = new ReadyNotifier(legacy.notifier, storage, 'k');
  assert.equal(await ready.promptOnce([]), null);
  assert.equal((await ready.state()).enabled, false);
});

test('notifikasi #3: refresh yang tumpang tindih hanya memunculkan satu dialog', async () => {
  const { notifier, requests } = countingNotifier('undetermined');
  const ready = new ReadyNotifier(notifier, memoryStorage(), 'k');
  const [a, b] = await Promise.all([ready.promptOnce([]), ready.promptOnce([])]);
  assert.equal(requests(), 1);
  assert.equal(a?.enabled, true);
  assert.equal(b, null);
});
