# Riwayat verifikasi

> Catatan lama pada tanggalnya masing-masing; angka tes sudah tidak berlaku. Jumlah tes terkini ada di [checklist_mvp.md](../checklist_mvp.md).

## 9 Oktober 2026 (local persistence)

Verifikasi 9 Oktober 2026: TypeScript lulus, **33 tes logika/persistence + 32 tes UI lulus**, demo browser create → refresh → edit → tutup/buka browser → delete → refresh lulus. [Hasil demo](local-persistence/browser-demo-results.txt) dan enam screenshot tersedia. Uji tutup/buka pada HP/emulator belum dilakukan. Gunakan akun demo yang sama setelah restart; akun registrasi sementara dan sesi login tetap tidak dipersist.

## Hasil verifikasi — 2 Oktober 2026

TypeScript dan tes diperiksa kembali setelah fitur admin ditambahkan. Expo Doctor, audit dependensi, ekspor native, dan pengujian viewport 390 × 844 di bawah berasal dari pemeriksaan prototype sebelumnya; belum diulang untuk perubahan admin ini.

| Pemeriksaan | Hasil |
|---|---|
| `npm run typecheck` | Lulus, tanpa kesalahan TypeScript |
| `npm test` | 97 tes lulus: 62 logika/backend + 35 komponen/widget |
| `expo install --check` | Dependensi sesuai SDK |
| Expo Doctor | 21/21 pemeriksaan lulus |
| Ekspor Android/iOS/web | Berhasil; bundle native dikompilasi dengan Hermes |
| UI browser pada viewport 390 × 844 | Login dua peran, pengajuan/validasi, kuota, filter admin, pembaruan hingga selesai, pemberitahuan, detail, riwayat, registrasi, dan login kembali berhasil |
| UI browser — fitur state management, 1280 × 720 | Loading, loaded, empty, error/retry, validasi, submit loading, gagal submit/retry, sukses/detail diuji; enam screenshot utama dan dua tambahan tersimpan di `docs/state-management/` |
| HP / emulator | Belum diuji. `adb` dan Java tidak ditemukan pada PATH sesi ini; pengujian emulator tidak dijalankan |

Percobaan awal di sandbox membatasi akses registry npm, informasi pengguna Windows untuk tsx, dan eksekusi Hermes. Instalasi serta pemeriksaan kemudian berhasil setelah dijalankan dengan izin di luar sandbox. Ini batas lingkungan pemeriksaan, bukan kebutuhan untuk menjalankan aplikasi sehari-hari sebagai administrator.

Browser menampilkan peringatan deprecation `pointerEvents` dari dependensi navigasi dan peringatan pencatatan touch pada sesi otomatis; tidak ada error runtime pada alur yang diuji. Audit dependensi terbaru melaporkan 12 temuan (8 moderate, 4 high, tanpa critical), termasuk rantai alat Expo/xcode/uuid dan Expo CLI/code-signing/node-forge. Saran otomatis npm menurunkan Expo ke SDK 44, sehingga tidak diterapkan karena tidak cocok dengan SDK 57. Dependensi tetap mengikuti versi resmi Expo yang diverifikasi; hasil audit ini belum diselesaikan dalam pekerjaan fitur.

![Contoh pemberitahuan selesai dan kuota pada pratinjau browser](prototype-demo.jpg)

Struktur dan batas integrasi ada dalam [ARCHITECTURE.md](../ARCHITECTURE.md).
