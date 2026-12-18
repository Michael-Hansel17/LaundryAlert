# Push notification "Laundry selesai"

> **Status: pengembangan lanjutan.** Kode push sudah ada dan teruji, tetapi kredensial FCM belum dipasang,
> jadi aplikasi saat ini memakai notifikasi lokal (hanya muncul saat aplikasi dibuka).
> **Alasan:** FCM diperlukan agar notifikasi "Laundry selesai" tetap sampai ke HP penghuni saat aplikasi
> ditutup atau HP terkunci, sehingga penghuni tidak perlu membuka aplikasi untuk tahu cuciannya siap diambil.

Saat admin mengubah status order menjadi **Selesai**, server mengirim push ke HP pemilik order lewat
**Expo Push Service** (diteruskan ke FCM untuk Android, APNs untuk iOS). Push sampai walau aplikasi ditutup.

## Alur

```
HP penghuni                      Server (server/app.ts)                 Expo Push -> FCM/APNs
-----------                      ----------------------                 ---------------------
izin notifikasi diberikan
getExpoPushTokenAsync()  ──PUT /api/push-token { token }──>  simpan di push-tokens.json
                                 admin: PATCH .../status -> selesai
                                 jawab admin dulu, lalu kirim  ──POST──>  kirim ke HP
                                 tiket DeviceNotRegistered  <──────────  token dihapus
keluar / matikan notifikasi ──DELETE /api/push-token──>  token dicabut
```

- **Satu kali per order:** status hanya bisa menjadi Selesai sekali (dicek dengan `expectedStatus`).
- **Tidak dobel:** bila HP punya token push, aplikasi tidak lagi menampilkan notifikasi lokal untuk order yang sama.
  Saat aplikasi terbuka, push ditampilkan oleh handler foreground di `notifier.ts`.
- **Cadangan:** tanpa token (web, Expo Go di Android, APK tanpa FCM, server menolak) aplikasi tetap memakai
  notifikasi lokal + polling 15 detik seperti sebelumnya. Pendaftaran yang gagal dicoba lagi paling cepat 5 menit.
- **Ganti akun di HP yang sama:** token pindah ke akun yang mendaftar terakhir. Saat keluar, aplikasi mencabut
  token selagi sesi masih valid (paling lama menunggu 3 detik bila offline).
- Push dikirim setelah respons ke admin: layanan push yang lambat atau mati tidak menggagalkan perubahan status;
  kegagalannya tercatat di log server (`Push laundry selesai gagal dikirim`).

## Kode

| Bagian | File |
|---|---|
| Pesan bersama (judul/isi) + validasi token | `src/features/laundry/domain/readyNotice.ts` |
| Ambil token Expo di HP | `src/shared/services/pushToken.ts` |
| Daftar/cabut token ke server | `src/features/laundry/data/pushApi.ts` |
| Logika aktif/nonaktif, cadangan lokal, anti-dobel | `src/features/laundry/state/ReadyNotifier.ts` |
| Endpoint token + kirim saat Selesai | `server/app.ts` |
| Pengirim Expo Push (per 100 pesan, baca tiket) | `server/push.ts` |
| Tes | `tests/pushNotifications.test.ts` (11 tes) |

## Menyiapkan push sungguhan

Push **tidak berjalan di Expo Go (Android)** dan tidak ada di web. Perlu APK/development build.

### Android (FCM)

1. Buat proyek di [Firebase Console](https://console.firebase.google.com), tambahkan aplikasi Android dengan
   package `com.laundryalert.app`, unduh `google-services.json`.
2. Simpan di root proyek (sudah di `.gitignore`), **atau** untuk EAS unggah sebagai variabel lingkungan
   bertipe file bernama `GOOGLE_SERVICES_JSON`. `app.config.js` memasangnya ke build bila ada.
3. Di Firebase: *Project settings → Service accounts → Generate new private key*. Unggah ke EAS:
   `npx eas-cli@latest credentials` → Android → *Google Service Account* → *FCM V1*.
4. Build ulang: `npm run build:apk`.

### iOS (APNs)

EAS Build mengurus kunci APNs saat build iOS dengan akun Apple Developer (`eas build -p ios`).

### Server

Tidak perlu konfigurasi: server memanggil `https://exp.host/--/api/v2/push/send`, jadi komputer server harus
terhubung ke internet. Bila *Enhanced push security* diaktifkan di proyek Expo, set `EXPO_ACCESS_TOKEN`.
Token tersimpan di `server/data/push-tokens.json`.

## Cara uji manual

1. Jalankan `npm run api`, pasang APK hasil langkah di atas, masuk sebagai penghuni, izinkan notifikasi.
2. Log HP (layar Log) harus menampilkan *Push aktif*; log server menampilkan *Token push didaftarkan*.
3. **Tutup aplikasi** di HP.
4. Dari web/HP lain masuk sebagai admin, ubah order penghuni itu sampai **Selesai**.
5. Notifikasi "Laundry siap diambil" muncul di HP; log server: *Push laundry selesai dikirim* dengan `sent: 1`.

## Belum dikerjakan

- Membaca *push receipt* Expo (status pengiriman akhir dari FCM/APNs); saat ini hanya tiket langsung yang dibaca.
- Mengetuk notifikasi belum membuka detail order (baru membuka aplikasi).
