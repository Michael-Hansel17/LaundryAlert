import { useState } from 'react';
import { pendingStatusChanges } from '../features/admin/hooks/useAdminStatus';
import { useAuth } from '../features/auth/hooks/useAuth';
import { Button } from '../shared/components/Button';
import { ConfirmDialog } from '../shared/components/ConfirmDialog';

// Signing out keeps an admin's offline changes on this device, but nothing is sent until that admin signs in again.
export function LogoutButton() {
  const { signOut, user } = useAuth();
  const [pending, setPending] = useState(0);
  const leave = () => { setPending(0); void signOut(); };
  return <>
    <Button title="Keluar" variant="ghost" onPress={() => {
      const count = user?.role === 'admin' ? pendingStatusChanges(user.id) : 0;
      if (count > 0) setPending(count); else leave();
    }} />
    <ConfirmDialog visible={pending > 0} title="Keluar sekarang?"
      message={`${pending} perubahan status belum terkirim ke server. Perubahan tetap tersimpan di perangkat ini, tapi baru dikirim saat kamu masuk lagi sebagai admin. Sampai saat itu penghuni belum melihat statusnya.`}
      confirmTitle="Keluar" cancelTitle="Tetap masuk" onConfirm={leave} onCancel={() => setPending(0)} />
  </>;
}
