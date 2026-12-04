# Risiko keamanan: izin perangkat, penyimpanan sensitif, dan log

Status: **selesai**. Satu risiko dipilih untuk tiap kategori. Ketiganya sudah diperbaiki di kode, diuji otomatis, dan dicatat di sini.

| No | Kategori | Risiko | Status | Bukti |
|---|---|---|---|---|
| 1 | Izin perangkat | Izin mikrofon (`RECORD_AUDIO`) diminta walau tidak ada fitur yang memakainya | Selesai | [app.json](../../app.json), [manifest-sesudah.txt](manifest-sesudah.txt), tes `risiko 1` |
| 2 | Penyimpanan sensitif | Token sesi disimpan sebagai teks biasa di AsyncStorage | Selesai | [sessionToken.ts](../../src/features/auth/data/sessionToken.ts), tes `risiko 2` |
| 3 | Log | Email penghuni tercatat utuh di log yang disimpan dan bisa dibagikan | Selesai | [logger.ts](../../src/shared/services/logger.ts), tes `risiko 3` |

Tes regresi ketiga risiko ada di [tests/securityRisks.test.ts](../../tests/securityRisks.test.ts) dan ikut berjalan di `npm test` serta CI. Hasil terakhir: [test-results.txt](test-results.txt).

---

## 1. Izin perangkat: mikrofon tanpa kebutuhan

| | |
|---|---|
| Fitur | Ajukan Laundry → lampirkan foto cucian (kamera / galeri), `src/shared/services/photoPicker.ts` |
| Pemicu | Aplikasi dipasang dari APK. `app.json` mendeklarasikan `android.permission.RECORD_AUDIO`, dan plugin `expo-image-picker` juga menambahkannya secara bawaan (untuk rekam video). Aplikasi hanya mengambil foto (`mediaTypes: ['images']`). |
| Data / akses yang terpapar | Akses mikrofon perangkat. Izin ini tercantum di halaman izin aplikasi dan dapat diberikan pengguna, padahal tidak dipakai. Jika kelak ada pustaka atau kode yang merekam suara, aksesnya sudah tersedia. |
| Dampak | Melanggar prinsip *least privilege*, menurunkan kepercayaan pengguna, dan bisa ditandai saat peninjauan Play Store. |

**Perbaikan** (`app.json`):

- `android.permissions: ["android.permission.RECORD_AUDIO"]` dihapus.
- `android.blockedPermissions: ["android.permission.RECORD_AUDIO"]` ditambahkan, sehingga manifest mendapat `tools:node="remove"` dan izin ini tidak bisa masuk lagi lewat pustaka lain.
- Plugin `expo-image-picker` diberi `"microphonePermission": false`.

**Bukti**: [manifest-sesudah.txt](manifest-sesudah.txt) adalah hasil `npx expo config --type introspect`. `RECORD_AUDIO` hanya muncul dengan `tools:node="remove"`. Izin kamera tetap diminta saat pertama kali tombol kamera ditekan, sedangkan galeri memakai pemilih sistem tanpa izin.

## 2. Penyimpanan sensitif: token sesi dalam teks biasa

| | |
|---|---|
| Fitur | Masuk / daftar akun dan pemulihan sesi saat aplikasi dibuka lagi (`useAuth.ts`, `DemoProvider.tsx`) |
| Pemicu | Login atau registrasi berhasil dalam mode API (`EXPO_PUBLIC_API_MODE=http`). `saveSessionToken()` menulis token ke AsyncStorage dengan kunci `@laundryalert/session/v1`. |
| Data / akses yang terpapar | Token Bearer yang ditandatangani server. Pemegang token dapat memanggil seluruh API atas nama pengguna, termasuk akun admin yang bisa mengubah status pesanan semua penghuni, sampai token kedaluwarsa. AsyncStorage di Android adalah berkas SQLite tanpa enkripsi. Berkas itu terbaca pada perangkat yang di-root, lewat `adb backup`, atau lewat cadangan cloud Android karena `allowBackup` bawaannya `true`. |
| Dampak | Pengambilalihan sesi tanpa perlu kata sandi. |

**Perbaikan**:

- `src/features/auth/data/sessionToken.ts`: di Android/iOS token disimpan dengan `expo-secure-store`, yaitu Android Keystore atau iOS Keychain, dienkripsi, dengan opsi `WHEN_UNLOCKED_THIS_DEVICE_ONLY`.
- Migrasi: token lama yang masih ada di AsyncStorage dipindah ke secure store saat aplikasi dibuka, lalu salinan teks biasanya dihapus. Pengguna tidak perlu login ulang setelah update.
- Logout dan sesi kedaluwarsa menghapus token di kedua tempat.
- `app.json`: `android.allowBackup: false`, sehingga data aplikasi (pesanan lokal, log) tidak ikut cadangan cloud atau `adb backup`.

**Sisa risiko**: versi web tidak punya secure store, jadi token tetap di `localStorage` dan bisa dibaca bila halaman terkena XSS. Web hanya dipakai untuk demo. Untuk produksi web, sesi sebaiknya memakai cookie `HttpOnly`.

## 3. Log: email penghuni tercatat utuh

| | |
|---|---|
| Fitur | Log diagnostik (`src/shared/services/logger.ts`) dan layar **Log** dengan tombol "Bagikan log" (`DiagnosticsScreen.tsx`) |
| Pemicu | Setiap login atau registrasi, berhasil maupun gagal. `useAuth.ts` mencatat `{ email }`, misalnya `Masuk gagal {"email":"penghuni@laundryalert.test"}`. Pesan error server seperti "Email … sudah terdaftar" juga tersimpan apa adanya. |
| Data / akses yang terpapar | Alamat email penghuni (data pribadi), bersama waktu dan hasil login. Log disimpan permanen di AsyncStorage (`@laundryalert/logs/v1`, 500 entri terakhir), dicerminkan ke console atau `adb logcat`, dan dapat dibagikan sebagai teks ke aplikasi lain. Layar Log juga bisa dibuka sebelum login, jadi siapa pun yang memegang HP dapat melihat email pengguna sebelumnya. |
| Dampak | Kebocoran data pribadi dan bahan untuk menebak akun (*credential stuffing* atau *phishing*). |

**Perbaikan**:

- `logger.ts` menambahkan `maskEmails()`. Setiap alamat email di data, pesan, pesan error, dan *stack trace* diubah menjadi `pe***@laundryalert.test` sebelum disimpan, dicetak ke console, atau diekspor. Dua huruf awal dan domain masih cukup untuk membedakan akun saat debugging.
- Redaksi yang sudah ada (sandi, token, `Authorization`, foto base64) tetap berlaku.

Contoh setelah perbaikan:

```
2026-12-04T00:00:00.000Z WARN  [auth] Masuk gagal {"email":"pe***@laundryalert.test","error":"Email atau kata sandi tidak sesuai."}
```

**Sisa risiko**: log server (`server/app.ts`, "Login gagal") masih mencatat email lengkap ke berkas di mesin server. Berkas itu tidak berada di perangkat pengguna dan dihapus otomatis setelah 14 hari, jadi tidak termasuk risiko yang dipilih di sini.

---

## Cara memeriksa ulang

```bash
npm run typecheck
npm test                                    # termasuk tests/securityRisks.test.ts
npx expo config --type introspect           # RECORD_AUDIO harus bertanda tools:node="remove"
```

`expo-secure-store` adalah modul native, jadi APK perlu dibangun ulang (`npm run build:apk`) agar perubahan nomor 2 aktif di HP.
