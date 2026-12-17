import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DemoStore } from '../../src/features/laundry/data/demoStore';
import { DEMO_EMAILS, DEMO_PASSWORD } from '../../src/config/constants';
import type { LaundryOrder } from '../../src/features/laundry/domain/models';
import type { AdminRepository } from '../../src/features/admin/domain/adminRepository';
import { AdminStatusController, UNDO_MS } from '../../src/features/admin/state/AdminStatusController';
import { AdminStatusView, conflictLine } from '../../src/features/admin/presentation/AdminStatusView';
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
}
function fixture(orderId: string | null = 'LA-1001') {
  const store = new DemoStore(() => new Date('2026-10-02T03:00:00Z'));
  store.login(DEMO_EMAILS.admin, DEMO_PASSWORD);
  const orders = store.visibleOrders();
  const repository: jest.Mocked<AdminRepository> = { load: jest.fn(), update: jest.fn(), confirmPickup: jest.fn(), subscribe: jest.fn((_listener: (orders: readonly LaundryOrder[]) => void) => () => {}) };
  const controller = new AdminStatusController(repository, orderId);
  return { controller, repository, orders };
}
async function loaded(orderId: string | null = 'LA-1001', empty = false) {
  const setup = fixture(orderId);
  setup.repository.load.mockResolvedValue(empty ? [] : setup.orders);
  const onOpenOrder = jest.fn();
  await render(<AdminStatusView controller={setup.controller} onOpenOrder={onOpenOrder} />);
  await act(async () => { await setup.controller.load(); });
  return { ...setup, onOpenOrder };
}
describe('Admin status — component/widget states', () => {
  test('initial loading: spinner tampil sebelum form tersedia', async () => {
    const { controller, repository } = fixture();
    const request = deferred<readonly LaundryOrder[]>(); repository.load.mockReturnValue(request.promise);
    await render(<AdminStatusView controller={controller} />);
    await act(async () => { void controller.load(); });
    expect(screen.getByLabelText('Sedang memuat antrean admin')).toBeOnTheScreen();
    expect(screen.queryByText(/Tahap berikutnya/)).toBeNull();
    controller.dispose();
  });
  test('loaded: detail dan satu aksi tahap berikutnya tampil, tanpa pilihan status yang salah', async () => {
    await loaded();
    expect(screen.getByText('Kelola status laundry')).toBeOnTheScreen();
    expect(screen.getByText('Tahap berikutnya: Diproses')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tandai Diproses' })).toBeOnTheScreen();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });
  test('empty: antrean tanpa order', async () => {
    await loaded(null, true);
    expect(screen.getByText('Tidak ada laundry aktif')).toBeOnTheScreen();
  });
  test('filter kosong dan membuka order bekerja dari data nyata', async () => {
    const { onOpenOrder, repository, controller, orders } = await loaded(null);
    await fireEvent.press(screen.getByRole('button', { name: /^Buka detail: Kamar B-102, Alya Putri, 2 kg, Diterima/ }));
    expect(onOpenOrder).toHaveBeenCalledWith('LA-1001');
    repository.load.mockResolvedValue(orders.filter((order) => order.status !== 'diterima'));
    await act(async () => { await controller.load(); });
    await fireEvent.press(screen.getByRole('button', { name: 'Diterima, 0 laundry' }));
    expect(screen.getByText('Tidak ada laundry diterima')).toBeOnTheScreen();
  });
  test('antrean: default Aktif tanpa Sudah diambil, urut per tahap, satu hitungan', async () => {
    await loaded(null);
    expect(screen.getByRole('button', { name: 'Aktif, 3 laundry' })).toHaveProp('accessibilityState', { selected: true });
    expect(screen.getByRole('button', { name: 'Sudah diambil, 1 laundry' })).toBeOnTheScreen();
    expect(screen.getByText('3 laundry aktif · per tahap, terlama di atas')).toBeOnTheScreen();
    expect(screen.getAllByText('Kamar B-102 · Alya Putri')).toHaveLength(2);
    expect(screen.getByText('Kamar B-103 · Bima Pratama')).toBeOnTheScreen();
    const order = screen.getAllByRole('button', { name: /^Buka detail:/ }).map((card) => card.props.accessibilityLabel as string);
    expect(order.map((label) => /Diterima|Diproses|Selesai|Sudah diambil/.exec(label)![0])).toEqual(['Diterima', 'Diproses', 'Selesai']);
  });
  describe('antrean: Tandai dari kartu', () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });
    const waitUndo = () => act(async () => { await jest.advanceTimersByTimeAsync(UNDO_MS); });
    test('menunggu jeda Urungkan, lalu mengirim satu tahap tanpa membuka detail', async () => {
      const { repository, orders, onOpenOrder } = await loaded(null);
      repository.update.mockResolvedValue({ ...orders.find((order) => order.id === 'LA-1001')!, status: 'diproses' });
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
      expect(screen.getByText('Ditandai Diproses. Dikirim sebentar lagi.')).toBeOnTheScreen();
      expect(repository.update).not.toHaveBeenCalled();
      await waitUndo();
      expect(repository.update).toHaveBeenCalledWith({ orderId: 'LA-1001', expectedStatus: 'diterima', target: 'diproses' }, expect.any(AbortSignal));
      expect(onOpenOrder).not.toHaveBeenCalled();
      expect(screen.getByText('Kamar B-102 · Alya Putri: status Diproses tersimpan.')).toBeOnTheScreen();
      // LA-1001 now offers its own next stage, alongside LA-1003.
      expect(screen.getAllByRole('button', { name: 'Tandai Selesai' })).toHaveLength(2);
    });
    test('Urungkan dalam jeda tidak mengirim apa pun', async () => {
      const { repository } = await loaded(null);
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Urungkan' }));
      await waitUndo();
      expect(repository.update).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Tandai Diproses' })).toBeEnabled();
    });
    test('satu kartu menyimpan tidak mengunci kartu lain', async () => {
      const { repository } = await loaded(null);
      repository.update.mockReturnValue(deferred<LaundryOrder>().promise);
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
      await waitUndo();
      expect(screen.getByRole('button', { name: 'Menyimpan status...' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Tandai Selesai' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Muat ulang data admin' })).toBeDisabled();
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Selesai' }));
      expect(screen.getByText('Tandai Selesai?')).toBeOnTheScreen();
    });
    test('gagal tersimpan: error di kartunya, Coba lagi langsung mengirim tanpa jeda', async () => {
      const { repository, orders } = await loaded(null);
      repository.update.mockRejectedValueOnce(new Error('Server sibuk.')).mockResolvedValueOnce({ ...orders.find((order) => order.id === 'LA-1001')!, status: 'diproses' });
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
      await waitUndo();
      expect(screen.getByText('Belum tersimpan. Server sibuk.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi: Tandai Diproses' }));
      await act(async () => {});
      expect(repository.update).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Kamar B-102 · Alya Putri: status Diproses tersimpan.')).toBeOnTheScreen();
    });
    test('keluar dari antrean dalam jeda tetap mengirim perubahan', async () => {
      const { repository, controller } = await loaded(null);
      repository.update.mockReturnValue(deferred<LaundryOrder>().promise);
      await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
      controller.dispose();
      expect(repository.update).toHaveBeenCalledWith({ orderId: 'LA-1001', expectedStatus: 'diterima', target: 'diproses' }, expect.any(AbortSignal));
    });
  });
  test('konflik offline menyebut kamar dan penghuni, ID hanya sebagai cadangan', () => {
    const { orders } = fixture();
    expect(conflictLine({ orderId: 'LA-1003', target: 'selesai', message: 'Status sudah diubah petugas lain.' }, orders))
      .toBe('Kamar B-103 · Bima Pratama: perubahan ke Selesai ditolak. Status sudah diubah petugas lain.');
    expect(conflictLine({ orderId: 'LA-9999', target: 'diproses', message: 'Laundry tidak ditemukan.' }, orders))
      .toBe('Laundry LA-9999: perubahan ke Diproses ditolak. Laundry tidak ditemukan.');
  });
  test('antrean: Tandai Selesai dari kartu tetap meminta konfirmasi', async () => {
    const { repository } = await loaded(null);
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Selesai' }));
    expect(screen.getByText('Tandai Selesai?')).toBeOnTheScreen();
    expect(screen.getByText(/Bima Pratama · Kamar B-103 akan diberi tahu/)).toBeOnTheScreen();
    expect(repository.update).not.toHaveBeenCalled();
  });
  test('error muat dan retry memanggil repository lagi', async () => {
    const { controller, repository, orders } = fixture();
    repository.load.mockRejectedValueOnce(new Error('Antrean gagal dimuat.')).mockResolvedValueOnce(orders);
    await render(<AdminStatusView controller={controller} />);
    await act(async () => { await controller.load(); });
    expect(screen.getByText('Data admin gagal dimuat')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Tahap berikutnya: Diproses')).toBeOnTheScreen();
    expect(repository.load).toHaveBeenCalledTimes(2);
  });
  test('submit loading mengunci aksi, retry/load dan double tap hanya satu request', async () => {
    const { repository, controller, orders } = await loaded();
    const request = deferred<LaundryOrder>(); repository.update.mockReturnValue(request.promise);
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
    const sending = screen.getByRole('button', { name: 'Menyimpan status...' });
    expect(sending).toBeDisabled();
    expect(sending).toHaveProp('accessibilityState', { disabled: true, busy: true });
    expect(screen.getByRole('button', { name: 'Muat ulang data admin' })).toBeDisabled();
    await fireEvent.press(sending);
    await act(async () => { await controller.requestAdvance(); await controller.submit(); await controller.load(); controller.setTarget('selesai'); });
    expect(repository.update).toHaveBeenCalledTimes(1);
    expect(repository.load).toHaveBeenCalledTimes(1);
    expect(repository.update).toHaveBeenCalledWith({ orderId: 'LA-1001', expectedStatus: 'diterima', target: 'diproses' }, expect.any(AbortSignal));
    await act(async () => { request.resolve({ ...orders.find((o) => o.id === 'LA-1001')!, status: 'diproses' }); });
    expect(screen.getByText(/Status Diproses tersimpan/)).toBeOnTheScreen();
    // The next stage is offered right away, and it asks before notifying the resident.
    expect(screen.getByRole('button', { name: 'Tandai Selesai' })).toBeEnabled();
  });
  test('gagal submit menampilkan error di samping aksi dan retry berhasil', async () => {
    const { repository, orders } = await loaded();
    repository.update.mockRejectedValueOnce(new Error('Status belum tersimpan.')).mockResolvedValueOnce({ ...orders.find((order) => order.id === 'LA-1001')!, status: 'diproses' });
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Diproses' }));
    expect(await screen.findByText('Status belum tersimpan.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Coba kirim lagi' }));
    expect(await screen.findByText(/Status Diproses tersimpan/)).toBeOnTheScreen();
    expect(repository.update).toHaveBeenCalledTimes(2);
    expect(repository.update).toHaveBeenLastCalledWith({ orderId: 'LA-1001', expectedStatus: 'diterima', target: 'diproses' }, expect.any(AbortSignal));
  });
  test('Selesai meminta konfirmasi: Batal tidak mengirim, konfirmasi mengirim satu request', async () => {
    const { repository, orders } = await loaded('LA-1003');
    repository.update.mockResolvedValue({ ...orders.find((order) => order.id === 'LA-1003')!, status: 'selesai' });
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Selesai' }));
    expect(screen.getByText('Tandai Selesai?')).toBeOnTheScreen();
    expect(screen.getByText(/akan diberi tahu cuciannya siap diambil\. Status tidak bisa dikembalikan\./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Batal' }));
    expect(screen.queryByText('Tandai Selesai?')).toBeNull();
    expect(repository.update).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Selesai' }));
    const buttons = screen.getAllByRole('button', { name: 'Tandai Selesai' });
    await act(async () => { await fireEvent.press(buttons[buttons.length - 1]); });
    expect(repository.update).toHaveBeenCalledTimes(1);
    expect(repository.update).toHaveBeenCalledWith({ orderId: 'LA-1003', expectedStatus: 'diproses', target: 'selesai' }, expect.any(AbortSignal));
    expect(screen.queryByText('Tandai Selesai?')).toBeNull();
    expect(screen.getByText(/Status Selesai tersimpan\. Pemberitahuan tersedia untuk penghuni\./)).toBeOnTheScreen();
  });
  test('Sudah diambil juga meminta konfirmasi penyerahan', async () => {
    const { repository } = await loaded('LA-1002');
    await fireEvent.press(screen.getByRole('button', { name: 'Tandai Sudah diambil' }));
    expect(screen.getByText('Tandai Sudah diambil?')).toBeOnTheScreen();
    expect(screen.getByText(/sudah diserahkan\. Status tidak bisa dikembalikan\./)).toBeOnTheScreen();
    expect(repository.update).not.toHaveBeenCalled();
  });
  test('order tidak ditemukan tidak menampilkan form', async () => {
    await loaded('missing');
    expect(screen.getByText('Laundry tidak ditemukan')).toBeOnTheScreen();
    expect(screen.queryByText(/Tahap berikutnya/)).toBeNull();
  });
  test('status final tidak dapat diubah', async () => {
    await loaded('LA-1004');
    expect(screen.getByText('Laundry sudah diambil. Tidak ada perubahan status berikutnya.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Tandai/ })).toBeNull();
  });
});
