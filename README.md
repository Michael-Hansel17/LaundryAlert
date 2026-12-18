# LaundryAlert

Aplikasi mobile untuk penghuni kos memantau status laundry dan sisa kuota bulanan, serta untuk petugas mengubah status cucian. Prototype tugas kuliah dengan **React Native, Expo SDK 58, TypeScript, React Navigation**, dan backend REST kecil (`server/`).

## Menjalankan

Butuh Node.js 22.13 atau lebih baru.

```bash
npm ci
npm run dev
```

Backend jalan di `http://localhost:3001`, aplikasi web di `http://localhost:8081`. Akun demo, Expo Go, emulator, APK, dan skenario demo ada di [HowToRun.md](HowToRun.md).

## Status implementasi

| Status | Fitur |
|---|---|
| Sudah dibuat | Login/registrasi lewat backend, dashboard penghuni, pengajuan (+foto), detail/progres, edit/hapus, riwayat, antrean admin/filter, pembaruan status, notifikasi lokal saat Selesai (kode push Expo/FCM sudah disiapkan, belum aktif — [panduan](docs/push-notifications.md)), serah terima lewat QR, perubahan status admin saat offline, log diagnostik |
| Masih disederhanakan | Token buatan sendiri (bukan Firebase Auth), notifikasi hanya muncul saat aplikasi dibuka (FCM belum dipasang), penyimpanan backend berupa file JSON |
| Tahap berikutnya | Memasang kredensial FCM agar notifikasi "Laundry selesai" tetap sampai ke HP penghuni saat aplikasi ditutup atau HP terkunci, sehingga penghuni tidak perlu membuka aplikasi untuk tahu cuciannya siap diambil ([panduan](docs/push-notifications.md)); Firebase Authentication, Firestore, aturan akses server ([rancangan](docs/firebase-design.md)) |

Batasan dan hal yang belum diuji ada di [checklist_mvp.md](checklist_mvp.md), bagian E.

## Aturan kuota

- 10 kg per penghuni per bulan kalender (Asia/Jakarta), dihitung dari waktu pengajuan. Semua pengajuan bulan itu dihitung.
- Berat harus lebih dari nol, maksimal dua desimal (koma atau titik), dan tidak boleh melebihi sisa kuota.
- Status hanya maju satu tahap: `diterima → diproses → selesai → diambil`, dan hanya oleh admin.
- Saat status menjadi Selesai, server membuat kode pengambilan 6 karakter yang hanya dikirim ke penghuni pemilik. Admin memindai QR-nya (atau mengetik kodenya) untuk menandai Sudah diambil. Kode hanya bisa dipakai sekali.

## Tes

```bash
npm run typecheck
npm test
```

Jumlah dan cakupan tes terkini dicatat di [checklist_mvp.md](checklist_mvp.md). CI menjalankan keduanya ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Struktur dan pembagian lapisan |
| [HowToRun.md](HowToRun.md) | Cara menjalankan, demo, APK |
| [checklist_mvp.md](checklist_mvp.md) | Status fitur dan pengujian |
| [Pengajuan Laundry](docs/state-management/README.md) | Enam kondisi UI penghuni |
| [Kelola Status Admin](docs/admin-state-management/README.md) | Enam kondisi UI admin |
| [Local persistence](docs/local-persistence/README.md) | CRUD dan AsyncStorage |
| [Integrasi API](docs/api-integration/README.md) | REST backend |
| [Kualitas UI](docs/ui-quality/README.md) | Layout, keyboard, aksesibilitas |
| [CI/CD](docs/P11-CICD.md) | Pipeline |
| [Risiko keamanan](docs/security-risk/README.md) | Izin perangkat, penyimpanan sensitif, log (selesai) |
| [Kebutuhan produk](docs/product-brief.md) | Masalah, pengguna, fitur inti |
| [Riwayat verifikasi](docs/verification-history.md) | Hasil pemeriksaan lama |

## Acuan dokumentasi resmi

- [Template Expo dan blank-typescript](https://docs.expo.dev/more/create-expo/)
- [Versi SDK dan kompatibilitas Node/React Native](https://docs.expo.dev/versions/latest/)
- [React Navigation — instalasi](https://reactnavigation.org/docs/getting-started/)
- [Menjalankan Expo](https://docs.expo.dev/get-started/start-developing/)
- [Unit testing Expo dengan Jest dan React Native Testing Library](https://docs.expo.dev/develop/unit-testing/)

Diperbarui ke SDK 58 pada 26 November 2026: Expo `^58.0.0`, React `19.3.0`, React Native `0.88.1`. Dependensi native dipilih melalui `expo install`; gunakan `npm ci` untuk versi yang direkam dalam lockfile.
