import type { ReactElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { clearPhotoCache } from '../../src/features/laundry/data/photoCache';
import type { LaundryOrder } from '../../src/features/laundry/domain/models';
import { OrderPhoto, PhotoLoaderProvider } from '../../src/features/laundry/presentation/OrderPhoto';

// The backend mode: lists carry hasPhoto and the photo is fetched when the detail shows it.
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const mockPhoto = jest.fn<Promise<string>, [string, AbortSignal]>();
const withLoader = (element: ReactElement) => <PhotoLoaderProvider value={mockPhoto}>{element}</PhotoLoaderProvider>;
const order = (extra: Partial<LaundryOrder>): LaundryOrder => ({
  id: 'LA-1', userId: 'resident-demo', userName: 'Alya', roomNumber: 'B-102', estimatedWeightKg: 2, notes: '',
  submittedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', status: 'diterima',
  statusHistory: [{ status: 'diterima', at: '2026-12-01T00:00:00.000Z' }], ...extra,
});

beforeEach(() => { clearPhotoCache(); mockPhoto.mockReset(); });

describe('Foto cucian di layar detail', () => {
  test('foto dari server: tampil "Memuat foto..." lalu gambarnya, dan tidak diunduh ulang', async () => {
    let finish!: (uri: string) => void;
    mockPhoto.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const view = await render(withLoader(<OrderPhoto order={order({ hasPhoto: true })} />));
    expect(screen.getByText('Memuat foto...')).toBeOnTheScreen();
    await act(async () => { finish(PHOTO); });
    expect(screen.getByLabelText('Foto cucian')).toBeOnTheScreen();
    expect(mockPhoto).toHaveBeenCalledTimes(1);
    expect(mockPhoto.mock.calls[0][0]).toBe('LA-1');

    // Mounted again (new key): served from the cache, no second download.
    await view.rerender(withLoader(<OrderPhoto key="again" order={order({ hasPhoto: true })} />));
    expect(screen.getByLabelText('Foto cucian')).toBeOnTheScreen();
    expect(mockPhoto).toHaveBeenCalledTimes(1);
  });

  test('gagal dimuat: pesan dan tombol muat ulang, lalu berhasil', async () => {
    mockPhoto.mockRejectedValueOnce(new Error('Tidak dapat terhubung ke server.')).mockResolvedValueOnce(PHOTO);
    await render(withLoader(<OrderPhoto order={order({ hasPhoto: true })} />));
    expect(await screen.findByText('Foto belum bisa dimuat. Tidak dapat terhubung ke server.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Muat ulang foto'));
    expect(await screen.findByLabelText('Foto cucian')).toBeOnTheScreen();
    expect(mockPhoto).toHaveBeenCalledTimes(2);
  });

  test('foto inline (mode demo) tampil tanpa permintaan, pesanan tanpa foto tidak menampilkan apa pun', async () => {
    const view = await render(withLoader(<OrderPhoto order={order({ photoUri: PHOTO })} />));
    expect(screen.getByLabelText('Foto cucian')).toBeOnTheScreen();
    await view.rerender(withLoader(<OrderPhoto order={order({})} />));
    expect(screen.queryByLabelText('Foto cucian')).not.toBeOnTheScreen();
    expect(screen.queryByText('Memuat foto...')).not.toBeOnTheScreen();
    expect(mockPhoto).not.toHaveBeenCalled();
  });

  test('tanpa pemuat foto (mode demo), hasPhoto saja tidak menampilkan apa pun', async () => {
    await render(<OrderPhoto order={order({ hasPhoto: true })} />);
    expect(screen.queryByText('Memuat foto...')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Foto cucian')).not.toBeOnTheScreen();
  });
});
