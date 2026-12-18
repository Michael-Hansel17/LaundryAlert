# Checklist MVP — LaundryAlert

Lingkup mengikuti "Daftar Fitur Inti" dan "Kriteria Aplikasi Dinyatakan Berhasil" di [docs/product-brief.md](docs/product-brief.md). Cara menjalankan: [HowToRun.md](HowToRun.md).

**Hasil pengujian otomatis** (`npm run typecheck && npm test`): TypeScript lulus, **180 tes logika/backend PASSED**, **42 tes UI PASSED** (total 222).
Legenda: ✅ lulus · 🟡 lulus sebagian / ada batasan · ❌ belum.

## A. Fitur inti MVP

| # | Fitur | Implementasi | Unit test | Uji manual (browser) |
|---|---|---|---|---|
| 1 | Autentikasi: login, register, logout | Backend `/api/auth/*`, kata sandi di-hash (scrypt), token HMAC bertanda tangan, sesi tersimpan | ✅ `tests/auth.test.ts` (6) | ✅ login, validasi form kosong, sesi pulih setelah reload |
| 2 | Input pengajuan laundry | Form berat + catatan + foto → `POST /api/orders` | ✅ `apiLaundry`, `laundryRepository`, UI `laundrySubmission` | ✅ pengajuan 1,5 kg tersimpan di server |
| 3 | Admin ubah status 4 tahap | `PATCH /api/orders/:id/status`, hanya maju satu tahap, hanya admin | ✅ `mvpFlow` (alur 4 tahap, status basi, loncat, akses penghuni) | ✅ Diterima → Diproses tersimpan di server |
| 4 | Notifikasi saat Selesai | Notifikasi lokal (prompt izin sekali di Android/iOS, opt-in lewat kartu, sekali per order) + kartu di Beranda + polling 15 detik. Kode push Expo/FCM sudah disiapkan untuk pengembangan lanjutan (aktif setelah kredensial FCM dipasang) | ✅ `advancedFeatures` (7 tes notifikasi), `pushNotifications` (11 tes), `mvpFlow` | 🟡 kondisi izin ditolak terverifikasi; push belum aktif karena FCM belum dipasang ([docs/push-notifications.md](docs/push-notifications.md)) |
| 5 | Kuota bulanan 10 kg | Dihitung di klien dan divalidasi ulang oleh server | ✅ `demoStore`, `apiLaundry`, `mvpFlow` | ✅ kuota 6,5 → 5 kg setelah pengajuan |
| 6 | Riwayat laundry | `GET /api/orders` per pengguna | ✅ `mvpFlow` (penghuni hanya melihat miliknya) | ✅ |
| 7 | Dashboard admin | Antrean semua penghuni + filter status | ✅ `adminStatus` (UI), `adminRepository`, `mvpFlow` | ✅ antrean menampilkan pengajuan penghuni |
| 8 | Edit dan hapus pengajuan | `PUT`/`DELETE`, hanya pemilik, hanya status Diterima | ✅ `mvpFlow`, `laundryCrud` (UI), `localPersistence` | 🟡 diuji pada tugas persistence sebelumnya (mode lokal); lewat backend diuji otomatis |

## B. Advanced feature (minimal 3)

| Fitur | Manfaat bagi pengguna | Izin / pembatalan yang ditangani | Status |
|---|---|---|---|
| **Autentikasi** (server, hash, token, sesi tersimpan) | Hanya pemilik akun yang melihat dan mengubah cucian; peran admin tidak bisa dipalsukan klien; tidak perlu login ulang setiap buka aplikasi | Sandi salah, email ganda, token palsu/kedaluwarsa → pesan jelas, token kedaluwarsa otomatis keluar | ✅ 6 tes + manual |
| **Notifikasi lokal** | Penghuni tahu cucian selesai tanpa bertanya ke petugas | Belum diminta / diblokir / ditutup tanpa memilih / tidak didukung; bisa dimatikan; pesan tidak diulang | ✅ 3 tes + 🟡 manual (lihat A4) |
| **Kamera** (foto cucian) | Bukti kondisi pakaian saat diantar, mengurangi selisih saat pengambilan | Izin ditolak (bisa/tidak bisa diminta lagi), dibatalkan, foto terlalu besar, perangkat tanpa kamera; pengajuan tetap bisa dikirim tanpa foto | ✅ 9 tes + 🟡 manual (lihat catatan) |

## C. Kondisi UI

| Kondisi | Layar | Status |
|---|---|---|
| Loading | Muat pengajuan, Beranda/Riwayat, antrean admin, masuk/daftar, pulihkan sesi, buka kamera | ✅ |
| Empty | Pengajuan, Beranda aktif, Riwayat, antrean admin | ✅ (UI test + `data kosong` API) |
| Error + retry | Muat dan kirim pengajuan, Beranda/Riwayat (banner Coba lagi), antrean admin, simpan status | ✅ |
| Success | Pengajuan terkirim, perubahan tersimpan, status admin tersimpan | ✅ |
| Input tidak valid | Berat (kosong, huruf, 0, >2 desimal, melebihi kuota), email/sandi/konfirmasi saat daftar, status loncat | ✅ klien dan server |
| HTTP gagal / JSON rusak | Pesan jelas, tidak ada data parsial | ✅ `apiLaundry` |

## D. Integrasi dan regresi

| Pemeriksaan | Status |
|---|---|
| UI → controller → repository → REST → file JSON | ✅ |
| Alur penghuni → admin → penghuni (Selesai + pemberitahuan) lewat backend | ✅ `mvpFlow` |
| Penyimpanan lokal (AsyncStorage) tetap berjalan; tes persistence sebelumnya masih lulus | ✅ |
| Mode `EXPO_PUBLIC_API_MODE=demo` tanpa backend | ✅ (dipakai tes UI) |
| TypeScript tanpa error | ✅ |

## D2. Release Candidate

| Item | Implementasi | Tes | Status |
|---|---|---|---|
| Log sistem saat aplikasi berjalan | Logger aplikasi (500 entri, tersimpan di perangkat, redaksi sandi/token/foto), crash handler + error boundary, layar **Log diagnostik** (filter, bagikan, hapus). Log server per hari di `server/data/logs/` dengan `reqId` yang sama seperti di aplikasi | ✅ `logger.test.ts`, `serverLogging.test.ts`, UI `diagnostics.test.tsx` | ✅ diuji di browser: login gagal/berhasil tercatat, log tetap ada setelah reload, `reqId` cocok dengan file server, sandi tidak tercatat |
| File APK | `eas.json` profil `preview` (APK, backend IP LAN) dan `preview-demo` (tanpa backend), `android.package`, cleartext HTTP untuk IP lokal, izin kamera. Panduan di HowToRun §8 | ✅ `expo config` valid, `expo-doctor` hanya melaporkan selisih versi patch yang sudah ada | 🟡 build butuh login akun Expo; APK belum dibuild atau dicoba di HP |
| Rilis Play Store | Di luar lingkup | – | – |

## E. Belum diuji / batasan

- Pemindaian QR pengambilan dengan kamera sungguhan belum diuji di HP. Yang sudah terverifikasi: matriks QR di layar identik dengan referensi library, input kode manual di web (mode demo), dan logika server/UI lewat tes otomatis (`tests/pickup.test.ts`, `tests/ui/pickup.test.tsx`).
- Kamera sungguhan (pengambilan foto) dan notifikasi sungguhan setelah izin diberikan belum diuji di browser ini; di sana pemilih foto berakhir "dibatalkan" dan izin notifikasi diblokir. Jalur izin ditolak/dibatalkan terverifikasi manual dan otomatis.
- Belum diuji di HP fisik atau emulator Android/iOS.
- Notifikasi hanya muncul saat aplikasi/tab terbuka (polling 15 detik). Pengembangan lanjutan: memasang kredensial FCM agar notifikasi tetap sampai saat aplikasi ditutup atau HP terkunci (kode push sudah siap).
- Token sesi disimpan di AsyncStorage (di web: `localStorage`). Produksi sebaiknya `expo-secure-store` dan HTTPS.
- Backend memakai file JSON dan satu proses; tanpa rate-limit atau kontrol konkurensi lintas proses.
- Dokumentasi UI (layout, keyboard, aksesibilitas, feedback): [docs/ui-quality/README.md](docs/ui-quality/README.md)
- Dokumen persistence dan API per tugas: [docs/local-persistence/README.md](docs/local-persistence/README.md), [docs/api-integration/README.md](docs/api-integration/README.md).

## F. Kualitas UI (layout, keyboard, aksesibilitas, feedback)

| Item | Implementasi | Status |
|---|---|---|
| Layout adaptif | `Screen` memusatkan konten dengan lebar maks 880 dan padding menyesuaikan lebar; `CardList` 1 kolom di HP, 2 kolom di layar ≥768; orientasi `default` | ✅ (belum diuji di perangkat fisik) |
| Keyboard-safe | `KeyboardAvoidingView` + `ScrollView` (`keyboardShouldPersistTaps`, dismiss saat scroll); Enter pindah antar input di Masuk/Daftar | ✅ |
| Aksesibilitas dasar | Label/role/state pada tombol dan input, `accessibilityHint` dari hint input, skala font dibatasi 1,6× pada tombol dan input | ✅ |
| Feedback aksi | Spinner + teks proses, form terkunci, pesan sukses/error `liveRegion` | ✅ |
