# Fitur tugas: Pengajuan Laundry dengan enam kondisi UI

> Dokumen tugas. Perilaku dan jeda simulasi di bawah berlaku untuk mode demo (`EXPO_PUBLIC_API_MODE=demo`). Mode default memakai backend REST, lihat [HowToRun.md](../../HowToRun.md).

Fitur ini menggunakan **React Context + external store/controller (`useSyncExternalStore`)** secara konsisten dengan aplikasi React Native yang sudah ada. Riverpod adalah pilihan untuk Flutter; pada proyek ini tes komponen React Native berperan sebagai widget test. State berubah karena operasi repository asinkron, bukan sekadar pergantian tampilan manual.

| Kondisi wajib | Perilaku nyata | Bukti browser |
|---|---|---|
| Initial loading | Spinner saat repository memuat data; form belum dapat dipakai | [01-initial-loading.jpg](01-initial-loading.jpg) |
| Data berhasil dimuat | Kuota, pengajuan terbaru, dan form tampil | [02-loaded.jpg](02-loaded.jpg) |
| Empty state | Penghuni baru tanpa order melihat pesan kosong dan form aktif | [03-empty.jpg](03-empty.jpg) |
| Error + retry | Kegagalan repository menampilkan pesan dan **Coba lagi** yang mengulang request | [04-load-error.jpg](04-load-error.jpg) |
| Validasi form | Pesan dekat input; berat tidak valid tidak memanggil repository | [05-validation.jpg](05-validation.jpg) |
| Submit loading | Spinner, tombol disabled/busy, input dikunci; guard controller mencegah dua request | [06-submitting.jpg](06-submitting.jpg) |

Tambahan: kegagalan submit mempertahankan input dengan **Coba kirim lagi**; keberhasilan memperbarui kuota/order, mengunci pengajuan yang sudah dikirim, dan menyediakan **Lihat detail laundry** serta **Buat pengajuan lagi**. Data tetap tersedia setelah logout. Operasi yang masih menunggu dibatalkan ketika halaman dilepas; sesi dan kuota diperiksa kembali sebelum penyimpanan.

### Cara memperagakan kondisi

1. Jalankan `npm run web`, masuk demo penghuni, lalu **Ajukan laundry**. Jeda layanan 1,5 detik memperlihatkan loading sebelum data berhasil dimuat.
2. Masukkan `0`, kosong, teks, nilai negatif, lebih dari dua desimal, atau lebih dari sisa kuota, lalu **Kirim pengajuan** untuk memperlihatkan validasi. Nilai `2,5` dan `2.5` diterima.
3. Pada panel **Uji kondisi layanan** di bagian bawah, tekan **Coba gagal muat data**. Setelah error, tekan **Coba lagi** dan data akan dimuat kembali.
4. Isi berat valid lalu tekan **Coba gagal kirim pengajuan**. Input tetap tersedia setelah kegagalan; tekan **Coba kirim lagi** untuk mengirim. Selama loading coba tekan lagi: tidak ada pengajuan ganda.
5. Untuk empty state, logout, buat akun penghuni baru dengan data contoh melalui Registrasi, lalu buka **Ajukan laundry**. Akun baru memiliki nol order dan kuota 10 kg.

Panel kegagalan hanya muncul pada mode development (`npm start`/`npm run web`), dan setiap tombol mengatur satu kegagalan di repository untuk request berikutnya. Panel tidak muncul pada bundle produksi. Pada mode demo, jeda dan kegagalan merupakan simulasi layanan.

### Bukti tampilan enam kondisi

Screenshot berikut diambil dari aplikasi yang berjalan di browser pada 2 Oktober 2026, bukan dari mockup atau HP/emulator. Error muat berhasil dipulihkan melalui retry; pengajuan valid 2,5 kg tersimpan sekali dan mengubah kuota Alya dari 6,5 menjadi 4 kg. Empty state berasal dari akun sementara Sari Demo yang baru diregistrasikan.

![Initial loading](01-initial-loading.jpg)
![Data berhasil dimuat](02-loaded.jpg)
![Empty state](03-empty.jpg)
![Error dengan tombol retry](04-load-error.jpg)
![Validasi berat](05-validation.jpg)
![Loading submit dan tombol terkunci](06-submitting.jpg)

Bukti tambahan: [gagal submit dengan input tetap tersedia](07-submit-error.jpg) dan [submit berhasil setelah retry](08-submit-success.jpg). Pada akun Sari, kegagalan tidak menambah order atau mengurangi kuota; retry menyimpan satu order 1 kg sehingga tersisa 9 kg.
