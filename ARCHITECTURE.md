# Arsitektur LaundryAlert — Implementasi Prototype

## Status saat ini

**Expo SDK 58 + React Native + TypeScript strict**, **React Navigation 7**, React Context, dan StyleSheet. Tidak memakai Expo Router, Firebase SDK, React Query, atau Zustand. Kode push "laundry selesai" lewat Expo Push Service sudah disiapkan, tetapi belum aktif sampai kredensial FCM dipasang (pengembangan lanjutan, lihat [docs/push-notifications.md](docs/push-notifications.md)).

Ada dua mode, dipilih lewat `EXPO_PUBLIC_API_MODE` (`src/config/api.ts`):

- **http** (default): akun, sesi, dan order dilayani backend REST di `server/` (kata sandi di-hash scrypt, token HMAC, data file JSON). Repository: `AuthApi`, `ApiLaundryRepository`, `ApiAdminRepository`.
- **demo**: tanpa backend; `DemoStore`, `DemoLaundryRepository`, dan `DemoAdminRepository` dengan jeda dan kegagalan simulasi. Dipakai tes UI dan APK demo.

## Struktur

```text
LaundryAlert/
├── App.tsx, index.ts
├── .github/workflows/ci.yml
├── src/
│   ├── app/                # DemoProvider: merangkai store, sesi, dan data fitur
│   ├── config/             # konstanta dan mode API
│   ├── features/
│   │   ├── auth/           # domain, data, hooks, presentation
│   │   ├── laundry/        # domain, data, state, hooks, presentation
│   │   └── admin/          # domain, data, state, hooks, presentation
│   ├── navigation/
│   └── shared/             # components, hooks, presentation, services, theme, utils
├── server/                 # backend REST, auth, logger
├── scripts/                # demo local persistence
├── tests/                  # *.test.ts (logika/backend), ui/*.test.tsx
└── docs/
```

## Aturan ketergantungan

- `domain/` tidak mengimpor `data/` atau `presentation/`.
- Layar dan navigator tidak mengimpor `data/` secara langsung.
- `shared/` tidak mengimpor `data/` fitur; perangkaian dilakukan di `src/app/`.
- `server/` memakai ulang aturan dari `src/` (validasi, kuota, status, bentuk data) agar aturan hanya ditulis sekali. Server juga memakai `registerAccount` dan `createSeed` dari folder `data/`.

## Routing dan halaman

`SafeAreaProvider → DemoProvider → NavigationContainer → navigator sesuai sesi`. DemoProvider memiliki satu DemoStore selama aplikasi berjalan. Logout menghapus pengguna aktif, mempertahankan order, akun, dan pemberitahuan.

| Navigator | Route | Halaman / parameter |
|---|---|---|
| Auth native stack | `Login`, `Register` | Login dan registrasi |
| Resident native stack | `ResidentTabs` | Bottom tabs `Dashboard` (Beranda), `History` (Riwayat) |
| Resident native stack | `SubmitLaundry` | Form pengajuan |
| Resident native stack | `LaundryDetail` | Detail, `{ orderId: string }` |
| Admin native stack | `AdminDashboard` | Antrean/filter |
| Admin native stack | `AdminDetail` | Detail/tindakan status, `{ orderId: string }` |
| Ketiga stack | `Diagnostics` | Log diagnostik |

Root merender satu navigator sesuai pengguna/peran. Perubahan sesi melepas navigator sebelumnya, sehingga tombol kembali tidak membuka halaman sesi lama. Detail menerima ID, bukan salinan order; perubahan dibaca ulang dari store. Sesudah pengajuan sukses, konfirmasi tetap terlihat dan form terkunci. Tombol Lihat detail laundry mengganti route form dengan detail; Buat pengajuan lagi melakukan reset secara eksplisit. Logout tersedia pada header halaman utama.

## Model dan antarmuka layanan

Bagian ini sampai "Alur data" menjelaskan model bersama dan mode demo.

- `User`: `id`, `name`, `email`, `roomNumber`, `role`, `monthlyQuotaKg`, `createdAt`.
- `RegistrationInput`: nama, email, kamar, kata sandi, dan konfirmasi. Registrasi selalu menghasilkan penghuni.
- `LaundryOrder`: `id`, `userId`, `userName`, `roomNumber`, `estimatedWeightKg`, `notes`, `status`, `submittedAt`, `updatedAt`, `statusHistory`, opsional `completedAt`/`pickedUpAt`.
- `LaundryStatus`: `diterima | diproses | selesai | diambil`. `statusHistory` berupa daftar `{ status, at }`.
- `QuotaInfo`: `month` (`YYYY-MM` WIB), `limitKg`, `usedKg`, `remainingKg`.
- `CompletionNotice`: `id`, `orderId`, `userId`, `createdAt`; pemberitahuan dihapus hanya ketika pemilik menutupnya.
- `AdminQueueFilter`: `semua | LaundryStatus`.

Semua timestamp berupa ISO string pada prototype. DemoAccount menyimpan pasangan profil dan kata sandi simulasi secara privat dalam DemoStore, terpisah dari snapshot UI. Tidak ada berat aktual atau push token dalam model prototype karena belum dipakai.

DemoStore menyediakan `login`, `register`, `logout`, `visibleOrders`, `quota`, `submit`, `updateStatus`, dan `dismissNotice`. `getSnapshot`/`subscribe` menghubungkan perubahan store ke React melalui `useSyncExternalStore` di context. Pembaruan sinkron membuat validasi kuota dan penambahan order berjalan dalam satu tindakan. `createSeed(clock)` dan injeksi clock memungkinkan tes pergantian bulan tanpa mengubah jam komputer.

### Aturan domain

Berat menerima koma/titik hingga dua desimal dan harus positif. Kuota 10 kg menggunakan jumlah perseratus kilogram dari seluruh pengajuan pemilik pada bulan pengajuan WIB; semua status dihitung. Pengajuan melewati sisa kuota ditolak, tepat batas diterima. Tanggal antar diisi saat submit. Status hanya maju satu tahap dan hanya admin dapat mengubahnya.

Seed dibuat relatif bulan saat aplikasi dimulai: Alya memiliki 2 kg diterima, 1,5 kg selesai bulan ini, dan 4 kg sudah diambil bulan sebelumnya. Bima memiliki 3 kg diproses bulan ini. Seed selesai memuat pemberitahuan contoh. Penghuni baru memulai dengan kuota utuh dan daftar kosong.

### Pemisahan fitur Pengajuan Laundry

State management tetap memakai React Context untuk menyediakan satu DemoStore dan `useSyncExternalStore` untuk snapshot reaktif. Controller fitur menjadi notifier/use case bagi state form dan request; tidak ada framework state kedua. Riverpod tidak dipasang karena proyek memakai React Native, bukan Flutter.

| Lapisan | Tanggung jawab |
|---|---|
| `SubmitLaundryScreen` / `useLaundrySubmission` | Membuat repository/controller untuk sesi saat ini, menghubungkan subscription, cleanup saat unmount, dan routing detail |
| `SubmitLaundryView` | Render berdasarkan state, meneruskan event input/tombol, menampilkan pesan, spinner, empty state, dan retry; tidak menyimpan data atau menghitung kuota |
| `LaundrySubmissionController` | Snapshot immutable, load/retry, state form, validasi domain, guard submit sebelum await, transisi sukses/error, reset dan pembatalan |
| `LaundryRepository` | Kontrak `load(signal)`, `submit(input, signal)`, `subscribe(listener)`; mengembalikan order dan kuota penghuni |
| `DemoLaundryRepository` | Implementasi asinkron dengan jeda 1,5 detik, kegagalan sekali untuk demo, pembatasan sesi, baca/tulis/subscription DemoStore |
| `rules.ts` / `DemoStore` | Aturan berat/kuota/status dan penyimpanan bersama; validasi kuota terakhir dan penulisan order sinkron dalam satu operasi |

`SubmissionState` memisahkan `loadStatus: loading | loaded | error` dari `submitStatus: idle | submitting | success | error`, beserta data, input, pesan validasi, pesan layanan, dan order yang berhasil dikirim. Empty state diturunkan dari `orders.length === 0` setelah load berhasil. Input tidak valid berhenti sebelum request. UI disabled serta guard controller mencegah double tap, termasuk dua pemanggilan sebelum render berikutnya. Success juga dikunci hingga reset eksplisit agar request yang sudah berhasil tidak terkirim ulang.

Setiap load membatalkan request sebelumnya dan memeriksa versi respons. Unmount membatalkan load/submit dengan AbortController; respons yang terlambat tidak memperbarui state. Repository memeriksa identitas sesi sebelum dan setelah jeda serta memvalidasi kuota kembali pada saat commit. Kegagalan submit tidak mengurangi kuota dan mempertahankan input untuk retry. Subscription memakai sumber data yang sama dengan admin dan dashboard; logout hanya menghapus sesi, bukan order.

Panel development mengatur satu kegagalan repository, kemudian menjalankan use case biasa. Error/retry benar-benar melewati Promise reject dan request berikutnya. Jeda dan error disimulasikan; tidak tersedia koneksi Firebase pada implementasi ini.

### Alur data mode demo

```mermaid
sequenceDiagram
    actor Penghuni
    participant UI as React Navigation / Halaman
    participant Controller as LaundrySubmissionController
    participant Repo as DemoLaundryRepository
    participant AdminController as AdminStatusController
    participant AdminRepo as DemoAdminRepository
    participant Store as DemoStore dalam memori
    actor Admin
    Penghuni->>UI: Ajukan berat dan catatan
    UI->>Controller: submit berat dan catatan
    Controller->>Controller: Validasi + guard → submitting
    Controller->>Repo: submit(input, signal)
    Repo->>Store: Setelah jeda → validasi kuota → order diterima
    Store-->>UI: publish snapshot → kuota/detail berubah
    Repo-->>Controller: Order baru / error
    Controller-->>UI: success / error dengan retry
    Penghuni->>UI: Logout
    Admin->>UI: Login demo admin
    UI->>AdminController: Pilih status dan submit
    AdminController->>AdminController: Validasi + guard → submitting
    AdminController->>AdminRepo: update(input, signal)
    AdminRepo->>Store: Setelah jeda → cek sesi/status → updateStatus
    Store->>Store: Tambah riwayat dan pemberitahuan pemilik
    AdminRepo-->>AdminController: Order terbaru / error
    AdminController-->>UI: success / error dengan retry
    Admin->>UI: Logout
    Penghuni->>UI: Login kembali
    Store-->>UI: Order terkini + pemberitahuan selesai
```

Perangkat berbeda tidak tersinkron. Pemberitahuan bukan push dan tidak berjalan saat aplikasi ditutup. Restart/reload penuh memuat order lokal terakhir dari AsyncStorage; seed hanya dibuat saat key belum ada. Pada mode demo, akun registrasi dan sesi hanya sementara. Pergantian bulan diperiksa ketika hook/operasi menghitung kuota kembali, tanpa timer latar belakang.

## Komponen dan verifikasi

Theme mengatur warna, typography, spacing dan radius. Button, Input, LaundryCard, StatusBadge, QuotaCard dan EmptyState dipakai pada halaman relevan; Screen menangani scrolling, safe area serta keyboard. OrderDetails berbagi ringkasan/timeline antara admin dan penghuni. Tampilan memakai bahasa Indonesia, tema terang, dan tombol minimal 44–48 px.

Tes logika/backend memakai Node test runner + tsx; tes komponen memakai Jest Expo + React Native Testing Library. Jumlah dan hasil terkini ada di [checklist_mvp.md](checklist_mvp.md). HP/emulator belum diuji.

## Pemisahan tanggung jawab: Form / validation / repository

Setiap aturan input hanya ditulis sekali dan dipakai ulang oleh layar, DemoStore, dan backend (`server/app.ts`).

| Lapisan | Tanggung jawab | File |
| --- | --- | --- |
| Form (input + status UI) | Menyimpan isi kolom, merender pesan error/loading; tidak berisi aturan | `LoginScreen.tsx`, `RegisterScreen.tsx`, `SubmitLaundryView.tsx`; status bersama di `shared/hooks/useFormSubmit.ts` (busy, error, guard double-submit) |
| validation (aturan input) | Fungsi murni tanpa jaringan/penyimpanan | `auth/domain/validation.ts` (`normalizeEmail`, `validateLogin`, `validateRegistration`, `MIN_PASSWORD_LENGTH`); `laundry/domain/rules.ts` (`parseWeight`, `assertWithinQuota`, `normalizeNotes`) |
| repository (request API) | Satu-satunya tempat request HTTP dan parsing respons | `auth/data/authApi.ts` (`AuthApi`), `laundry/data/apiLaundryRepository.ts`, `admin/data/apiAdminRepository.ts` |

Alur daftar: `RegisterScreen → useFormSubmit → useAuth.signUp → validateRegistration → AuthApi.register`; backend menjalankan `registerAccount` yang memakai `validateRegistration` yang sama, lalu memeriksa email ganda.

Refactor dilakukan per langkah (tes awal lulus → pindahkan satu bagian → tes ulang → commit): validasi auth, aturan kuota/catatan, lalu hook status form. Tes: `tests/validation.test.ts`, kasus baru di `tests/demoStore.test.ts`, dan `tests/ui/authForms.test.tsx`.

## Pemisahan fitur Kelola Status Admin

`AdminDashboardScreen / AdminDetailScreen → useAdminStatus → AdminStatusController → AdminRepository → DemoAdminRepository → DemoStore`.

AdminStatusView membaca snapshot controller melalui useSyncExternalStore. Controller memiliki loadStatus, orders, filter, orderId, target, validationError, submitStatus, dan submitError. Empty state berasal dari koleksi/hasil filter yang kosong atau ID detail yang tidak ditemukan. Form memvalidasi pilihan wajib dan transisi satu tahap sebelum repository dipanggil. Guard pending bersifat sinkron; sukses menghapus pilihan dan memblokir pengiriman ulang sampai pengguna memilih tahap baru.

Load memakai AbortController dan version agar respons request lama tidak mengganti state terbaru. Submit dibatalkan saat halaman dilepas. Repository mengecek sesi admin, melakukan jeda simulasi, mengecek sesi dan expectedStatus kembali, lalu memanggil aturan domain melalui DemoStore.updateStatus. Status yang berubah selama request ditolak, sehingga request lama tidak menambah timeline atau pemberitahuan kedua. Queue yang masih terpasang ikut berubah melalui subscription.

Penggantian dengan Firebase harus memindahkan pemeriksaan status/role serta commit ke transaksi dan aturan akses backend. Jeda dan failNextLoad/failNextUpdate hanya untuk demonstrasi. Detail tes, bukti enam kondisi, dan langkah demo terdapat di [docs/admin-state-management/README.md](docs/admin-state-management/README.md).

## Tahap integrasi Firebase

Ganti credential `authService`/operasi sesi dengan Firebase Authentication; implementasikan kontrak `LaundryRepository` dengan Firestore dan subscription `onSnapshot` untuk form. Controller dan view dapat tetap dipakai. DemoAdminRepository dan dashboard penghuni juga perlu dimigrasikan dari DemoStore ke sumber backend yang sama; mengganti repository form saja belum memigrasikan seluruh aplikasi. Timestamp ISO dipetakan dari/ke Firestore Timestamp. Validasi kuota harus dipindahkan ke transaksi/layanan backend agar aman terhadap pengajuan serentak. Simulasi jeda/kegagalan development dihapus pada repository produksi.

Role admin ditetapkan oleh pengelola/backend, bukan pilihan saat registrasi. Firestore Security Rules membatasi data penghuni menurut UID dan perubahan status menurut role; validasi pada UI tidak cukup. Notifikasi produksi memerlukan token perangkat, layanan pengirim tepercaya, konfigurasi Expo/FCM, dan deduplikasi event selesai.

Rancangan Firebase awal di [docs/firebase-design.md](docs/firebase-design.md) dipertahankan sebagai referensi masa depan. Struktur folder, daftar komponen dan roadmap pada bagian tersebut **bukan implementasi prototype saat ini**. Resident List, tema gelap, berat aktual, dan React Query belum dibuat.
