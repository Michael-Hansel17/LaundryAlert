# Fitur tugas kedua: Kelola Status Laundry untuk Admin

> Dokumen tugas. Perilaku dan jeda simulasi di bawah berlaku untuk mode demo (`EXPO_PUBLIC_API_MODE=demo`). Mode default memakai backend REST, lihat [HowToRun.md](../../HowToRun.md).

Fitur Pengajuan Laundry dan Kelola Status Laundry sama-sama menggunakan React Context + external store/controller (`useSyncExternalStore`). Tidak ada kewajiban Flutter pada tugas ini; tes komponen React Native menjadi padanan widget test.

- UI: `src/features/admin/presentation/AdminStatusView.tsx`, dipakai oleh halaman antrean dan detail.
- Notifier/use case: `src/features/admin/state/AdminStatusController.ts`, menangani load, filter, pilihan status, validasi, retry, sukses, pembatalan, dan guard double tap.
- Kontrak repository: `src/features/admin/domain/adminRepository.ts`.
- Repository simulasi: `src/features/admin/data/demoAdminRepository.ts`, operasi asinkron dengan jeda 1,5 detik dan subscription ke DemoStore bersama. Sesi/peran dan status awal diperiksa ulang sebelum commit. Transisi harus maju tepat satu tahap.

| Kondisi wajib | Perilaku | Bukti browser |
|---|---|---|
| Initial loading | Spinner sebelum antrean/form dapat digunakan | [01-initial-loading.png](01-initial-loading.png) |
| Data berhasil dimuat | Daftar order, filter, detail dan form pilihan status | [02-loaded.png](02-loaded.png) |
| Empty state | Pesan Tidak ada pengajuan ketika hasil filter kosong | [03-empty.png](03-empty.png) |
| Error + retry | Pesan gagal muat; Coba lagi menjalankan request baru | [04-load-error.png](04-load-error.png) |
| Validasi form | Pilihan kosong, status tetap/mundur/lompatan ditolak sebelum request | [05-validation.png](05-validation.png) |
| Submit loading | Spinner, pilihan radio/tombol dikunci; controller mencegah request ganda | [06-submitting.png](06-submitting.png) |

Bukti tambahan: [gagal simpan dengan pilihan tetap tersedia](07-submit-error.png), [retry berhasil](08-submit-success.png), dan [pemberitahuan pada penghuni](09-resident-notice.png). Screenshot berasal dari browser pada 2 Oktober 2026, bukan HP/emulator. Empty state merupakan hasil filter yang benar-benar kosong setelah order Diterima diubah menjadi Diproses, bukan manipulasi tampilan.

### Langkah reproduksi

1. Jalankan `npm run web`. Pada instalasi/profil browser baru, seed awal terdiri dari empat order. Setelah pernah dipakai, reload penuh mempertahankan order lokal terakhir. Masuk demo admin: loading muncul, lalu antrean tampil.
2. Pada panel development tekan Coba gagal muat admin, tunggu error, lalu Coba lagi. Antrean pulih dari request repository berikutnya.
3. Buka LA-1001. Tunggu loading detail, lalu tekan Simpan status tanpa pilihan untuk melihat validasi. Pilih Selesai lalu simpan: lompatan dari Diterima ditolak. Pilih Diproses untuk transisi sah.
4. Dengan Diproses dipilih, tekan Coba gagal simpan status. Selama pending, pilihan dan tombol dikunci. Setelah error, pilihan tetap tersimpan. Tekan Coba kirim lagi. Status menjadi Diproses sekali, timeline bertambah satu tahap.
5. Kembali ke antrean, pilih filter Diterima. Hasilnya kosong karena order seed satu-satunya dengan status tersebut sudah berubah.
6. Pilih Semua, buka LA-1001, pilih Selesai dan Simpan status. Setelah sukses, kembali, logout, lalu masuk demo penghuni. Order selesai dan pemberitahuan baru terlihat; kuota tidak berubah karena perubahan status.
7. Untuk tahap berikutnya, pilih status tujuan baru setelah sukses. Laundry berstatus Sudah diambil tidak menampilkan form lagi. Muat ulang membersihkan pilihan/error form. Panel kegagalan tidak muncul pada build produksi.

### Tes dan hasil

- [Tes UI admin](../../tests/ui/adminStatus.test.tsx): loading, loaded, empty, filter/navigasi, load error/retry, pilihan kosong, tiga transisi invalid, submit loading/double tap, submit error/retry, order hilang, dan status final.
- [Tes repository/controller admin](../../tests/adminRepository.test.ts): load retry, double tap dengan store nyata, subscription, pemberitahuan selesai sekali, submit retry tanpa penulisan saat gagal, abort, sesi berubah, status berubah selama request, akses penghuni, transisi tidak sah, serta order hilang.
- Output verifikasi akhir: [test-results.txt](test-results.txt).
- Saat menyusun tes, fixture status final sempat menunjuk LA-1003 (Diproses). Fixture diperbaiki menjadi LA-1004 (Sudah diambil), lalu semua tes UI lulus. Ini koreksi tes oleh Codex.
- Repository memiliki jeda/error simulasi, tetapi perubahan order kini dipersist ke AsyncStorage. Restart/reload memuat data lokal terakhir. Pembatasan peran aplikasi belum menggantikan keamanan backend.
