import { fireEvent, render, screen } from '@testing-library/react-native';
import { LogoutButton } from '../../src/navigation/LogoutButton';

const mockSignOut = jest.fn(async () => {});
let mockUser: { id: string; role: 'admin' | 'resident' } | null = null;
let mockPending = 0;
jest.mock('../../src/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ signOut: mockSignOut, user: mockUser }) }));
jest.mock('../../src/features/admin/hooks/useAdminStatus', () => ({ pendingStatusChanges: () => mockPending }));

beforeEach(() => { mockSignOut.mockClear(); mockUser = null; mockPending = 0; });

describe('Keluar', () => {
  test('tanpa perubahan tertunda langsung keluar', async () => {
    mockUser = { id: 'admin-demo', role: 'admin' };
    await render(<LogoutButton />);
    await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Keluar sekarang?')).toBeNull();
  });
  test('admin dengan perubahan offline tertunda diminta konfirmasi; Tetap masuk membatalkan', async () => {
    mockUser = { id: 'admin-demo', role: 'admin' }; mockPending = 2;
    await render(<LogoutButton />);
    await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));
    expect(screen.getByText('Keluar sekarang?')).toBeOnTheScreen();
    expect(screen.getByText(/^2 perubahan status belum terkirim ke server\./)).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tetap masuk' }));
    expect(screen.queryByText('Keluar sekarang?')).toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });
  test('konfirmasi Keluar tetap mengeluarkan admin', async () => {
    mockUser = { id: 'admin-demo', role: 'admin' }; mockPending = 1;
    await render(<LogoutButton />);
    await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));
    const buttons = screen.getAllByRole('button', { name: 'Keluar' });
    await fireEvent.press(buttons[buttons.length - 1]);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
  test('penghuni tidak pernah ditanya', async () => {
    mockUser = { id: 'resident-demo', role: 'resident' }; mockPending = 3;
    await render(<LogoutButton />);
    await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
