import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { PickupScanView } from '../../src/features/admin/presentation/PickupScanView';
import { createSeed } from '../../src/features/laundry/data/seed';
import type { LaundryOrder } from '../../src/features/laundry/domain/models';
import { PickupQrCard } from '../../src/features/laundry/presentation/PickupQrCard';

const orders = createSeed(new Date('2026-10-02T03:00:00Z')).orders;
const ready = orders.find((order) => order.status === 'selesai')!;

describe('QR pengambilan — penghuni', () => {
  test('cucian Selesai menampilkan QR dan kode yang mudah dibaca', async () => {
    await render(<PickupQrCard order={ready} />);
    expect(screen.getByText('Cucian siap diambil')).toBeOnTheScreen();
    expect(screen.getByLabelText(`Kode QR pengambilan laundry ${ready.id}`)).toBeOnTheScreen();
    expect(screen.getByText('K7Q 4M2')).toBeOnTheScreen();
  });

  test('sedang diproses: petunjuk di mana QR akan muncul, tanpa QR', async () => {
    await render(<PickupQrCard order={orders.find((o) => o.status === 'diproses')!} />);
    expect(screen.getByText(/QR pengambilan muncul di sini begitu cucian selesai/)).toBeOnTheScreen();
    expect(screen.queryByText('Cucian siap diambil')).not.toBeOnTheScreen();
  });

  test('sudah diambil atau tanpa kode: kartu tidak tampil', async () => {
    await render(<PickupQrCard order={orders.find((o) => o.status === 'diambil')!} />);
    expect(screen.queryByText(/QR/)).not.toBeOnTheScreen();
    await screen.rerender(<PickupQrCard order={{ ...ready, pickupCode: undefined }} />);
    expect(screen.queryByText('Cucian siap diambil')).not.toBeOnTheScreen();
  });
});

describe('Pindai QR — petugas', () => {
  // Stand-in for the camera: a button that "scans" the given text while scanning is allowed.
  function mount(confirm: jest.Mock) {
    return render(<PickupScanView confirm={confirm} renderScanner={(onScan) => <>
      <Text>{onScan ? 'kamera aktif' : 'kamera dijeda'}</Text>
      {onScan && <Pressable accessibilityRole="button" onPress={() => { onScan('laundryalert:pickup:K7Q4M2'); onScan('laundryalert:pickup:K7Q4M2'); }}><Text>scan qr</Text></Pressable>}
      {onScan && <Pressable accessibilityRole="button" onPress={() => onScan('https://contoh.com')}><Text>scan qr lain</Text></Pressable>}
    </>} />);
  }
  const collected: LaundryOrder = { ...ready, status: 'diambil', pickupCode: undefined };

  test('QR valid: dicek sekali walau kamera membaca berulang, lalu sheet serah terima tampil', async () => {
    let resolve!: (order: LaundryOrder) => void;
    const confirm = jest.fn(() => new Promise<LaundryOrder>((r) => { resolve = r; }));
    await mount(confirm);
    await fireEvent.press(screen.getByText('scan qr'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith('K7Q4M2');
    expect(screen.getByText('kamera dijeda')).toBeOnTheScreen();
    await act(async () => { resolve(collected); });
    expect(screen.getByText('Cucian diserahkan')).toBeOnTheScreen();
    expect(screen.getByText('Status diubah ke Sudah diambil')).toBeOnTheScreen();
    for (const value of [ready.roomNumber, ready.userName, ready.id, '1,5 kg']) expect(screen.getByText(value)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Pindai berikutnya'));
    expect(screen.queryByText('Cucian diserahkan')).not.toBeOnTheScreen();
    expect(screen.getByText('kamera aktif')).toBeOnTheScreen();
  });

  test('QR yang bukan kode LaundryAlert ditolak tanpa memanggil server', async () => {
    const confirm = jest.fn();
    await mount(confirm);
    await fireEvent.press(screen.getByText('scan qr lain'));
    expect(screen.getByText('Bukan QR pengambilan')).toBeOnTheScreen();
    expect(confirm).not.toHaveBeenCalled();
  });

  test('kode tidak dikenali server: sheet dengan saran, lalu pindai lagi atau pindah ke ketik kode', async () => {
    const confirm = jest.fn().mockRejectedValue(new Error('Kode tidak dikenali atau cucian ini sudah diambil.'));
    await mount(confirm);
    await fireEvent.press(screen.getByText('scan qr'));
    expect(await screen.findByText('Kode tidak dikenali')).toBeOnTheScreen();
    expect(screen.getByText('Minta penghuni memuat ulang QR di HP-nya')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Pindai lagi'));
    expect(screen.getByText('kamera aktif')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('scan qr'));
    await fireEvent.press(await screen.findByText('Ketik kode manual'));
    expect(screen.getByLabelText('Kode pengambilan')).toBeOnTheScreen();
  });

  test('gagal karena koneksi: pesan dari server tampil apa adanya', async () => {
    const confirm = jest.fn().mockRejectedValue(new Error('Tidak ada koneksi ke server. Pengambilan lewat QR perlu online.'));
    await mount(confirm);
    await fireEvent.press(screen.getByText('scan qr'));
    expect(await screen.findByText('Pengambilan belum tercatat')).toBeOnTheScreen();
    expect(screen.getByText(/Tidak ada koneksi ke server/)).toBeOnTheScreen();
  });

  test('tab Ketik kode: hanya huruf/angka, tombol aktif setelah 6 karakter', async () => {
    const confirm = jest.fn().mockResolvedValue(collected);
    await mount(confirm);
    await fireEvent.press(screen.getByRole('tab', { name: 'Ketik kode' }));
    const input = screen.getByLabelText('Kode pengambilan');
    await fireEvent.changeText(input, 'k7q 4m');
    expect(screen.getByText('5/6')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Konfirmasi pengambilan' })).toBeDisabled();
    await fireEvent.changeText(input, 'k7q-4m2');
    expect(screen.getByText('6/6')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Konfirmasi pengambilan' }));
    expect(confirm).toHaveBeenCalledWith('K7Q4M2');
    expect(await screen.findByText('Cucian diserahkan')).toBeOnTheScreen();
  });
});
