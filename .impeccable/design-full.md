---
name: LaundryAlert
description: Status laundry dan sisa kuota kos dalam satu papan yang tenang.
colors:
  detergent-blue: "#2458CE"
  detergent-blue-soft: "#EAF0FF"
  quota-track: "#CEDBFC"
  board-background: "#F4F6FA"
  surface: "#FFFFFF"
  ink: "#19253B"
  muted-ink: "#56657B"
  hairline: "#DCE3EF"
  danger: "#B42318"
  danger-soft: "#FFF0ED"
  success: "#167247"
  success-soft: "#E0F5EA"
  success-line: "#B5DFC7"
  caution: "#805000"
  caution-soft: "#FFF3D6"
  neutral-soft: "#EDF0F5"
  inverse: "#19253B"
  on-inverse: "#FFFFFF"
  on-inverse-action: "#A9C2FF"
  scrim: "rgba(25, 37, 59, 0.5)"
  status-diterima-bg: "#EAF0FF"
  status-diterima-fg: "#2458CE"
  status-diproses-bg: "#FFF3D6"
  status-diproses-fg: "#805000"
  status-selesai-bg: "#E0F5EA"
  status-selesai-fg: "#167247"
  status-diambil-bg: "#EDF0F5"
  status-diambil-fg: "#56657B"
typography:
  display:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 700
  headline:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
  title:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 700
  body:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  label:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
  caption:
    fontFamily: "Roboto, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
rounded:
  track: "4px"
  sm: "10px"
  md: "16px"
  lg: "24px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.detergent-blue}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.detergent-blue-soft}"
    textColor: "{colors.detergent-blue}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
    height: "48px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.detergent-blue}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
    height: "48px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "12px"
    height: "50px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "16px"
  card-quota:
    backgroundColor: "{colors.detergent-blue-soft}"
    rounded: "{rounded.md}"
    padding: "16px"
  status-badge-diterima:
    backgroundColor: "{colors.status-diterima-bg}"
    textColor: "{colors.status-diterima-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  status-badge-diproses:
    backgroundColor: "{colors.status-diproses-bg}"
    textColor: "{colors.status-diproses-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  status-badge-selesai:
    backgroundColor: "{colors.status-selesai-bg}"
    textColor: "{colors.status-selesai-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  status-badge-diambil:
    backgroundColor: "{colors.status-diambil-bg}"
    textColor: "{colors.status-diambil-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  queue-filter-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  queue-filter-chip-selected:
    backgroundColor: "{colors.inverse}"
    textColor: "{colors.on-inverse}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  queue-action:
    backgroundColor: "{colors.detergent-blue-soft}"
    textColor: "{colors.detergent-blue}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "48px"
    width: "120px"
  snackbar:
    backgroundColor: "{colors.inverse}"
    textColor: "{colors.on-inverse}"
    rounded: "{rounded.sm}"
    padding: "0 4px 0 16px"
    height: "52px"
  confirm-sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "12px 16px 24px"
  caution-note:
    backgroundColor: "{colors.caution-soft}"
    textColor: "{colors.caution}"
    rounded: "{rounded.sm}"
    padding: "12px"
---

# Design System: LaundryAlert

Sumber kebenaran di kode: `src/shared/theme/theme.ts` (token `theme` dan gaya bersama `ui`) serta komponen di `src/shared/components/`. Dokumen ini mencatat sistem yang sudah ada; ia tidak mendefinisikan gaya baru.

## Overview

**Creative North Star: "Papan Status Kos"**

LaundryAlert dirancang seperti papan pengumuman yang rapi di lobi kos: penghuni melirik, langsung tahu status cuciannya dan sisa kuotanya, lalu pergi. Tidak ada yang perlu ditafsirkan dan tidak ada hiasan yang bersaing dengan informasi. Setiap layar adalah tumpukan kartu putih di atas latar abu kebiruan yang sangat terang, dan hanya dua hal yang boleh berteriak: warna status dan angka sisa kuota.

Ini aplikasi kerja (mode Operate) untuk Android, dibangun dengan Expo/React Native. Kepadatannya sedang: satu kolom, jarak lega 12–24, target sentuh besar karena dipakai sambil berdiri atau berjalan. Karakter komponennya tenang dan jelas: datar, bergaris tepi tipis, tanpa bayangan dan tanpa animasi dekoratif. Seluruh teks di layar berbahasa Indonesia.

Penghuni didahulukan. Layar admin memakai token, kartu, badge, dan tombol yang sama dengan penghuni. Yang berbeda hanya tata letaknya, karena petugas bekerja di meja serah terima dengan satu tangan: header antrean sendiri, kartu antrean yang lebih ringkas, aksi utama yang menempel di bawah layar, dan konfirmasi berupa sheet dari bawah. Itu pola kerja, bukan gaya "dasbor" yang terpisah.

**Key Characteristics:**
- Satu aksen saja, Biru Deterjen, untuk aksi dan kuota.
- Datar sepenuhnya: kedalaman dari garis tepi 1px dan latar tonal, bukan bayangan.
- Warna non-biru hanya berarti sesuatu: status laundry, kesalahan, atau keberhasilan.
- Sisa kuota adalah angka terbesar di aplikasi.
- Font sistem dengan hierarki tebal-tipis yang sederhana.

## Colors

Palet dingin dan tenang: netral kebiruan dengan satu biru jenuh sebagai suara utama, ditambah empat pasangan warna status yang lembut.

### Primary
- **Biru Deterjen** (`detergent-blue`): tombol utama, teks tombol sekunder dan ghost, angka sisa kuota, isi bilah kuota, tanda centang tahap yang sudah lewat, judul merek di layar login, serta tautan "Lihat detail ›". Biru yang bersih seperti sabun cuci.
- **Biru Deterjen Lembut** (`detergent-blue-soft`): latar tombol sekunder dan latar kartu kuota, satu-satunya kartu yang tidak putih.
- **Jalur Kuota** (`quota-track`): rel kosong di bawah bilah kuota; hanya dipakai di sana.

### Neutral
- **Latar Papan** (`board-background`): latar setiap layar, tempat kartu-kartu ditempel.
- **Permukaan** (`surface`): kartu, kolom input, header navigasi, dan teks di atas tombol biru.
- **Tinta** (`ink`): semua judul dan teks isi.
- **Tinta Redup** (`muted-ink`): keterangan, tanggal, ID pesanan, petunjuk input, placeholder, dan ikon tab yang tidak aktif.
- **Garis Rambut** (`hairline`): garis tepi 1px pada kartu, input, dan tombol sekunder.
- **Tirai** (`scrim`): Tinta dengan opasitas 50%, dipakai untuk meredupkan layar di belakang dialog dan sheet konfirmasi. Hanya dipakai di sana.
- **Abu Lembut** (`neutral-soft`): latar pemberitahuan offline/sinkronisasi admin, ubin nomor kamar di sheet konfirmasi, dan badge Diambil.
- **Tinta Terbalik** (`inverse`, `on-inverse`, `on-inverse-action`): Tinta dipakai sebagai latar, dengan teks putih. Hanya untuk dua hal di admin: snackbar dan chip filter yang terpilih. Aksi di snackbar ("Urungkan") memakai biru muda `on-inverse-action` agar terbaca di atas Tinta.

### Semantic
- **Bahaya** (`danger`) di atas **Bahaya Lembut** (`danger-soft`): blok pesan kesalahan (`ui.error`), misalnya validasi gagal, data gagal dimuat, atau perubahan offline ditolak server. Garis tepi kartu antrean yang gagal tersimpan juga memakai Bahaya.
- **Sukses** (`success`) dan **Sukses Lembut** (`success-soft`): konfirmasi berhasil ("Pengajuan berhasil dikirim", "Notifikasi laundry selesai aktif", "Status Diproses tersimpan."). Di Progress Timeline admin, titik tahap yang sudah lewat berwarna Sukses dan garis penghubungnya `success-line`.
- **Waspada** (`caution`) di atas **Waspada Lembut** (`caution-soft`): sama dengan pasangan Diproses. Dipakai hanya untuk catatan "Status ini tidak bisa dikembalikan" di sheet konfirmasi.

### Status
Empat pasangan latar/teks, satu untuk tiap tahap `diterima → diproses → selesai → diambil`: **Diterima** biru (sama dengan Biru Deterjen), **Diproses** kuning kunyit, **Selesai** hijau (sama dengan Sukses), **Diambil** abu (sama dengan Tinta Redup). `StatusBadge.tsx` mengekspor pasangan ini sebagai `STATUS_COLORS`, yang nilainya diambil dari `theme`.

**The One Blue Rule.** Biru Deterjen hanya untuk hal yang bisa diketuk dan untuk kuota. Teks biasa, judul, dan dekorasi tidak pernah biru, dengan dua pengecualian: judul merek di layar login, dan tahap berikutnya di Progress Timeline admin (cincin dan labelnya biru karena tahap itulah yang dijalankan tombol aksi di bawah layar).

**The Status Owns Color Rule.** Selain biru, warna hanya boleh muncul bila membawa makna: tahap status, kesalahan, atau keberhasilan. Tidak ada warna dekoratif.

## Typography

**Display Font:** font sistem (Roboto di Android, dengan fallback `system-ui, sans-serif`)
**Body Font:** font sistem yang sama
**Label/Mono Font:** `monospace` hanya untuk baris log di layar Log diagnostik

**Character:** Satu keluarga huruf, hierarki dibangun dari ukuran dan ketebalan saja. Judul tebal (700), isi reguler, label tombol semi-tebal (600).

### Hierarchy
- **Display** (700, 32): hanya angka sisa kuota di kartu kuota.
- **Headline** (700, 26; `ui.title`): judul layar ("Riwayat laundry", "Ajukan laundry", "Antrean" di header antrean admin) dan berat cucian di detail laundry penghuni. Nama penghuni di detail admin memakai 24/700, dan judul sheet konfirmasi 22/700; keduanya tetap di bawah Headline.
- **Title** (700, 19; `ui.subtitle`): judul kartu dan bagian ("Laundry aktif", "Form pengajuan", "Perkembangan"), serta berat di kartu laundry penghuni. Nama di kartu antrean admin memakai 17/700 agar lebih banyak kartu muat di layar.
- **Body** (400, 16, tinggi baris 24; `ui.body`): teks isi, nama dan kamar penghuni, catatan, pesan status.
- **Label** (600, 16): teks tombol dan label di atas kolom input.
- **Caption** (400, 13, tinggi baris 20; `ui.muted`): tanggal, ID, keterangan, petunjuk. Badge status memakai ukuran ini dengan ketebalan 700. Label kartu kuota memakai huruf kapital ("SISA KUOTA · …").

Teks pada tombol dan input dibatasi `maxFontSizeMultiplier={1.6}` agar tetap muat saat ukuran font sistem diperbesar.

**The Quota Speaks Loudest Rule.** Ukuran Display (32/700) hanya untuk sisa kuota. Tidak ada angka atau judul lain yang boleh menyainginya.

## Layout

- **Satu kolom di dalam `Screen`:** konten dapat digulir, dengan lebar maksimum 880 dan posisi di tengah. Padding sekaligus jarak antarbagian: 16 di layar sempit (<360), 24 di ponsel biasa, 32 di layar lebar (≥768).
- **`CardList`:** daftar kartu laundry satu kolom, menjadi dua kolom (masing-masing 48,5%) pada lebar ≥768.
- **Di dalam kartu:** jarak antarelemen 12 (`spacing.md`). Baris (`ui.row`) menaruh dua elemen di kedua ujung, misalnya berat di kiri dan badge di kanan.
- **Navigasi penghuni:** tab bawah dengan dua tujuan (Beranda, Riwayat), tinggi 72 + inset bawah. Pengajuan, detail, dan log dibuka di atasnya sebagai layar tumpuk. **Navigasi admin:** hanya tumpukan layar, tanpa tab.
- **Layar admin (Antrean dan Detail laundry)** tidak memakai `Screen`. Susunannya tiga lapis: bagian atas, daftar yang bisa digulir di atas `board-background` (padding 16, jarak 12, lebar maksimum 880), lalu Bottom Bar yang menempel di bawah. Antrean menggambar header-nya sendiri (header tumpukan disembunyikan); Detail laundry memakai header tumpukan "Detail laundry". Di Antrean, daftar diberi ruang 96 di bawah supaya snackbar tidak menutupi aksi di kartu terakhir.
- **Inset sistem:** `SafeAreaView` (kiri, kanan, bawah; ditambah atas di Antrean admin) dan `KeyboardAvoidingView` menjaga konten tetap di luar bilah sistem dan keyboard. Di admin, `SafeAreaView` berlatar `surface` supaya area inset menyatu dengan header dan Bottom Bar.

Skala jarak: 4 · 8 · 12 · 16 · 24 · 32.

## Elevation & Depth

Sistem ini sepenuhnya datar. Tidak ada `shadow` atau `elevation` di kode. Lapisan di atas layar hanya ada empat: dialog konfirmasi dan sheet konfirmasi (dipisahkan dengan tirai `scrim`), menu lainnya (panel putih bergaris tepi `hairline`, tanpa tirai), dan snackbar (dibedakan oleh latar Tinta, bukan bayangan). Header antrean dan Bottom Bar dipisahkan dari daftar dengan garis `hairline` 1px. Selain itu, kedalaman muncul dari dua lapis saja: kartu putih (`surface`) bergaris tepi 1px `hairline` di atas `board-background`, dan sesekali latar tonal biru lembut (kartu kuota, tombol sekunder). Umpan balik saat ditekan memakai opasitas, bukan bayangan atau perubahan posisi: kartu laundry 0,7, tombol yang ditekan atau dinonaktifkan 0,55.

**The Flat Board Rule.** Tidak ada bayangan, termasuk saat ditekan atau sebagai sorotan. Kalau sebuah elemen perlu dibedakan, ubah latarnya ke tingkat tonal atau beri garis tepi, jangan diangkat.

## Shapes

Sudut membulat sedang dan konsisten. Kontrol kecil seperti tombol, input, badge status, dan blok kesalahan memakai 10 (`rounded.sm`). Kartu memakai 16 (`rounded.md`). Bilah kuota memakai 4 (`rounded.track`), sesuai tingginya yang 8. Foto cucian di detail laundry penghuni memakai 8 (di detail admin 10). Garis tepi selalu 1px, kecuali cincin titik tahap di Progress Timeline (2px). `rounded.lg` (24) dipakai untuk sudut atas sheet dan panel kamera pemindai QR. Bentuk pil penuh (`rounded.pill`) hanya untuk chip filter antrean, pil status di detail admin, dan tombol ikon bulat 48 di header.

## Components

### Buttons
Tenang dan jelas: blok penuh selebar wadah. Ikon depan opsional (`icon`, glyph MaterialCommunityIcons 22 berwarna sama dengan label) hanya bila ikon itu mempercepat pengenalan aksi, saat ini QR pada "Pindai QR pengambilan" dan "Pindai QR penghuni saja". Saat memuat, spinner menggantikan ikon.
- **Shape:** sudut 10, tinggi minimum 48, padding 12 × 16, label 16/600 di tengah.
- **Primary:** latar Biru Deterjen, teks putih. Hanya satu per area keputusan ("Masuk", "+ Ajukan laundry", "Kirim pengajuan", "Coba lagi").
- **Secondary:** latar Biru Deterjen Lembut, garis tepi `hairline`, teks biru. Dipakai untuk aksi pendamping ("Masuk demo admin", "Edit pengajuan", "Lihat semua riwayat").
- **Ghost:** tanpa latar, teks biru. Dipakai untuk aksi ringan atau berisiko rendah ("Belum punya akun? Daftar", "Hapus pengajuan", "Log", "Keluar").
- **Pressed / Disabled:** opasitas 0,55. **Loading:** spinner, dan label berganti ke teks proses ("Memproses...", "Mengirim pengajuan...").

### Cards / Containers
- **Corner Style:** 16.
- **Background:** `surface`; kartu kuota memakai `detergent-blue-soft`.
- **Shadow Strategy:** tidak ada (lihat Elevation & Depth).
- **Border:** 1px `hairline`.
- **Internal Padding:** 16, jarak antarelemen 12.

### Inputs / Fields
- **Style:** latar putih, garis tepi 1px `hairline`, sudut 10, padding 12, tinggi minimum 50 (100 untuk multibaris). Teks 16 berwarna Tinta, placeholder berwarna Tinta Redup.
- **Label:** di atas kolom (16/600). Petunjuk opsional di bawahnya (Caption).
- **Error:** pesan ditampilkan sebagai blok `ui.error` (teks Bahaya di atas Bahaya Lembut, sudut 10) di bawah form, bukan sebagai perubahan warna garis tepi.

### Status Badge
Label tahap berbentuk pil kecil: Caption 13/700, padding 4 × 8, sudut 10, lebar mengikuti isi. Warna diambil dari pasangan token Status. Badge ada di kanan atas kartu laundry dan di atas berat pada detail laundry.

### Quota Card (signature)
Kartu biru lembut di Beranda: label kapital "SISA KUOTA · bulan · WIB" (Caption), sisa kuota dalam Display biru, bilah kemajuan setinggi 8 (isi Biru Deterjen di atas Jalur Kuota), lalu kalimat "Terpakai x dari y bulan ini." Ini satu-satunya kartu yang tidak putih.

### Laundry Card (signature)
Kartu milik penghuni (`LaundryCard`) yang bisa diketuk. Baris atas berisi berat (Title) dan badge status. Di bawahnya tanggal (Caption), lalu ID di kiri dan "Lihat detail ›" biru di kanan. Saat ditekan, opasitasnya turun ke 0,7. Admin tidak memakai kartu ini lagi; lihat Queue Card.

### Queue Card (admin, signature)
Satu kantong cucian di Antrean (`QueueCard` di `AdminStatusView.tsx`). Kartu putih biasa (`rounded.md`, garis tepi `hairline`, padding 16) dengan dua kolom:
- **Kiri, area ketuk ke detail:** nama penghuni (17/700, satu baris), "Kamar <no> · <berat>" (15, Tinta Redup), lalu badge status dan tanggal antar singkat ("17 Des, 23.14", Caption; tahun hanya ada di detail). Badge tahap Selesai berbunyi "Siap diambil", karena itu yang perlu diketahui petugas. Label pembaca layar mengikuti urutan baca: "Buka detail: Kamar B-102, Alya Putri, 2 kg, Diproses, diantar <tanggal>".
- **Kanan, satu aksi:** tombol tonal setinggi 48 dan selebar minimal 120 (latar `detergent-blue-soft`, tanpa garis tepi, label 16/700 biru) berisi satu kata kerja: **Proses** (ke Diproses), **Selesaikan** (ke Selesai), **Serahkan** (ke Sudah diambil). Tombol ini di luar area ketuk, jadi mengetuknya tidak membuka detail. Tahap tujuannya disebut di petunjuk pembaca layar ("Tandai Diproses untuk Kamar B-102").

Setiap kartu menyimpan sendiri-sendiri, jadi satu permintaan yang lambat tidak mengunci kartu lain. Keadaannya:
- **Jeda Urungkan / menyimpan:** garis tepi kartu menjadi Biru Deterjen, badge langsung menunjukkan tahap tujuan, dan tombol berganti menjadi teks "Menyimpan..." (Tinta Redup, tidak bisa diketuk). Urungkan ada di Snackbar, bukan di kartu.
- **Gagal:** garis tepi Bahaya, blok `ui.error` "Belum tersimpan. …" di bawah baris kartu, dan tombol menjadi "Coba lagi", yang langsung mengirim tanpa jeda.

Proses memakai jeda Urungkan 4 detik sebelum dikirim. Selesaikan dan Serahkan selalu membuka Confirm Sheet lebih dulu, lalu langsung dikirim. Kalau admin meninggalkan antrean selama jeda, perubahannya tetap dikirim.

### Queue Filter Chips (admin)
Satu baris chip yang bisa digeser mendatar di dalam header antrean: Aktif, Diterima, Diproses, Selesai, Sudah diambil. Tidak ada chip "Semua", karena Aktif ditambah Sudah diambil sudah mencakup seluruh daftar. Antrean dibuka di Aktif. Setiap chip berbentuk pil setinggi 40 (target sentuh 48 lewat `hitSlop`), garis tepi `hairline` 1px di atas `surface`, label 15/600 Tinta, dan jumlah Caption 700 Tinta Redup. Chip terpilih berlatar Tinta (`inverse`) dengan label putih, dan jumlahnya ada di lencana kecil putih berteks Tinta. Tidak ada ikon. Di bawah header ada satu baris Caption, "<n> laundry <filter> · terlama di atas". Urutannya mengikuti tahap paling awal, lalu waktu antar yang paling lama.

### Progress List (penghuni)
Di detail laundry penghuni, empat tahap ditampilkan berurutan. Tahap yang sudah tercatat diberi centang biru, label semi-tebal, dan waktunya. Tahap yang belum diberi nomor abu dan teks "Menunggu tahap sebelumnya". Daftar ini tidak pernah menampilkan perkiraan waktu.

### Progress Timeline (admin)
Kartu "Perkembangan" di Detail laundry admin: empat tahap pada satu rel vertikal. Titik bergaris tengah 24:
- **Sudah lewat:** lingkaran Sukses berisi centang putih, label 16/700 Tinta, dan waktunya (Caption). Garis ke tahap berikutnya berwarna `success-line` bila tahap berikutnya juga sudah lewat.
- **Tahap berikutnya:** cincin Biru Deterjen 2px dengan titik biru di tengah, label biru, keterangan "Tahap berikutnya".
- **Belum:** cincin `hairline` 2px, label reguler Tinta Redup, keterangan "Menunggu tahap sebelumnya".

Garis penghubung lainnya `hairline`, lebar 2. Seperti Progress List, tidak pernah ada perkiraan waktu.

### Order Summary (admin)
Kartu atas Detail laundry admin: pil status (pil penuh, titik 8 dan label 14/700 dari pasangan token Status; Selesai berbunyi "Selesai · siap diambil") di kiri dan ID pesanan (Caption) di kanan; nama penghuni 24/700 dan "Kamar <no>" di bawahnya; garis `hairline`; lalu Berat dan Diantar berdampingan (label Caption, nilai 16/700), Catatan, dan foto bila ada.

### Bottom Bar (admin)
Strip putih yang menempel di bawah layar admin, dipisahkan dari daftar dengan garis `hairline` di atasnya, padding 12/16/16. Isinya satu aksi utama:
- **Antrean:** tombol primary "Pindai QR pengambilan" dengan ikon QR.
- **Detail laundry:** baris Caption "Tahap berikutnya: **<tahap>**" (tahap tebal Tinta), untuk Selesai ditambah "Penghuni akan diberi tahu cuciannya siap diambil.", lalu tombol primary "Tandai <tahap>" yang mengisi sisa lebar. Untuk tahap Sudah diambil, di kirinya ada tombol ikon tonal 48 (QR, `detergent-blue-soft`, sudut 10) yang membuka pemindai. Pesan gagal muncul sebagai `ui.error` di atas baris itu, dan tombolnya menjadi "Coba kirim lagi". Setelah tahap terakhir, bar hanya berisi "Laundry sudah diambil. Tidak ada perubahan status berikutnya." (Tinta Redup).

Admin tidak pernah diberi pilihan status, karena status hanya boleh maju satu tahap. Hasil simpan di Detail laundry tampil di atas Order Summary sebagai strip `success-soft` berteks Sukses dengan ikon centang, atau strip `neutral-soft` berteks Tinta bila perubahan disimpan di perangkat saat offline.

### Snackbar (admin)
Strip Tinta (`inverse`) setinggi minimal 52, sudut 10, mengambang 16 di atas Bottom Bar, lebar maksimum 560, dengan live region `polite`. Teks 15 putih; nama tahap ditebalkan. Paling banyak satu aksi teks 15/700 berwarna `on-inverse-action` dengan target 48. Dipakai untuk dua hal saja:
- **Jeda Urungkan:** "B-102 ditandai **Diproses**" dengan aksi "Urungkan". Bila beberapa kartu sedang dalam jeda, yang ditampilkan adalah ketukan terbaru.
- **Hasil simpan antrean:** "Kamar B-102 · Alya Putri: status Diproses tersimpan." tanpa aksi, hilang sendiri setelah 4 detik atau saat filter diganti.

### Confirm Sheet (admin)
Konfirmasi admin untuk memajukan ke Selesai (memicu pemberitahuan ke penghuni) dan ke Sudah diambil (menutup pesanan). Muncul dari bawah supaya jawaban sudah ada di bawah ibu jari petugas: panel putih, sudut atas 24, lebar maksimum 560, pegangan abu 36 × 4, di atas tirai `scrim`. Isinya berurutan:
- judul berupa pertanyaan dalam huruf kalimat, 22/700 ("Tandai sudah diambil?", "Tandai selesai?");
- ringkasan pesanan dalam kotak bergaris `hairline` (sudut 16): ubin kamar 48 berlatar `neutral-soft`, "<nama> · Kamar <no>" (16/700), dan "<berat> · <ID>" (Caption);
- catatan Waspada dengan ikon peringatan: "Pastikan cucian sudah diserahkan." atau "Penghuni akan diberi tahu cuciannya siap diambil.", lalu "Status ini **tidak bisa dikembalikan**.";
- tombol primary "Ya, tandai <tahap>"; untuk Sudah diambil, tombol secondary "Pindai QR penghuni saja" dengan ikon QR (menutup sheet dan membuka pemindai); lalu tombol teks "Batal" berwarna Tinta.

Gestur Back, ketukan di tirai, dan "Batal" semuanya membatalkan. Tidak ada bayangan.

### Confirm Dialog
Kartu biasa (`ui.card`, lebar maksimum 480) di tengah layar, di atas tirai `scrim`, untuk konfirmasi di luar alur status admin: saat ini hanya Keluar ketika admin masih punya perubahan offline yang belum terkirim (tombol batalnya "Tetap masuk"). Isinya judul berupa pertanyaan, satu kalimat Body tentang dampaknya, tombol primary dengan kata kerja yang sama dengan pemicunya, lalu tombol ghost untuk batal. Gestur Back, ketukan di tirai, dan tombol batal semuanya membatalkan.

### State Cards
Satu pola untuk semua keadaan non-data: `ui.card` berisi judul (Title), penjelasan (Body/Caption), dan paling banyak satu atau dua tombol.
- **Memuat:** spinner biru dan keterangan ("Memuat data laundry dari server...").
- **Gagal:** judul, blok `ui.error` dengan `accessibilityRole="alert"`, dan tombol primary "Coba lagi".
- **Kosong** (`EmptyState`): judul dan satu kalimat petunjuk langkah berikutnya.
- **Notifikasi** (`NotificationCard`): ajakan mengaktifkan, keadaan aktif (judul hijau), atau tidak didukung.
- **Admin memuat / gagal muat:** sama seperti di atas ("Memuat data admin...", "Data admin gagal dimuat"), di atas `board-background`. Di Antrean, header tetap tampil, tetapi chip filter disembunyikan sampai data ada.
- **Admin offline / menunggu sinkronisasi:** bukan kartu, melainkan strip `neutral-soft` (sudut 10, padding 12) dengan ikon awan, judul 16/700 "Tidak ada koneksi ke server" atau "Menunggu sinkronisasi", dan jumlah perubahan yang belum terkirim (Caption), dengan live region `polite`.
- **Admin konflik:** "Perubahan offline ditolak server", satu blok `ui.error` per pesanan yang ditolak, keterangan bahwa data sudah diganti versi server, dan tombol secondary "Tutup pemberitahuan".

### Navigation
Header tumpukan berlatar putih dengan garis bawah `hairline`, judul Tinta, dan aksi kanan berupa tombol ghost ("Log", "Keluar") di layar penghuni.

**Header antrean admin** digambar oleh layar itu sendiri: latar putih, garis bawah `hairline`. Baris atas setinggi 64 berisi "Antrean" (Headline) di kiri dan tiga tombol ikon bulat 48 (glyph 24 Tinta) di kanan: Muat ulang (nonaktif selama ada yang sedang disimpan), Riwayat (pindah ke filter Sudah diambil; saat aktif berlatar `detergent-blue-soft` dengan glyph biru), dan Menu lainnya (⋮). Di bawahnya baris chip filter. Tidak ada label kecil di atas judul. Header Detail laundry memakai header tumpukan dengan judul "Detail laundry", dan ⋮ hanya muncul di build development.

**Menu lainnya** adalah panel putih bergaris tepi `hairline` (sudut 16, lebar minimal 220) tepat di bawah tepi kanan header, tanpa tirai. Setiap item setinggi 48 dengan teks Body; "Keluar" berwarna Bahaya. "Log diagnostik" dan uji kegagalan hanya ada di build development. Gestur Back dan ketukan di luar panel menutupnya.

Tab bawah penghuni memakai glyph teks (⌂ Beranda, ≡ Riwayat) berukuran 24 dengan label Caption: biru saat aktif, Tinta Redup saat tidak aktif.

## Do's and Don'ts

### Do:
- **Do** ambil warna, jarak, ukuran huruf, dan sudut dari `theme` dan gaya `ui` di `src/shared/theme/theme.ts`.
- **Do** jaga setiap target sentuh minimal 48 tinggi (tombol 48, input 50).
- **Do** bangun keadaan baru (memuat, gagal, kosong, offline) dengan pola State Cards: kartu, judul, penjelasan, lalu satu aksi.
- **Do** tampilkan kesalahan sebagai blok `ui.error` dengan `accessibilityRole="alert"`, dan status yang tidak darurat dengan live region `polite`.
- **Do** gunakan pasangan token Status setiap kali tahap laundry ditampilkan.
- **Do** tulis semua teks layar dalam bahasa Indonesia.
- **Do** beri jeda Urungkan lewat Snackbar untuk aksi satu-ketuk di daftar yang bisa digulir, dan simpan konfirmasi untuk aksi yang memberi tahu penghuni atau menutup pesanan.
- **Do** minta konfirmasi lewat Confirm Sheet (alur status admin) atau Confirm Dialog (lainnya) sebelum perubahan yang tidak bisa dibatalkan dan berdampak ke penghuni. Tawarkan hanya aksi yang valid, jangan pilihan yang ditolak setelah disimpan.
- **Do** taruh satu aksi utama layar admin di Bottom Bar, dan beri tombol aksi kartu antrean satu kata kerja (Proses, Selesaikan, Serahkan).

### Don't:
- **Don't** tambahkan bayangan atau `elevation` pada elemen apa pun (The Flat Board Rule).
- **Don't** tulis hex baru langsung di komponen. Tambahkan dulu sebagai token.
- **Don't** pakai biru untuk menandai status selain Diterima, atau untuk teks yang tidak bisa diketuk.
- **Don't** pakai ukuran 32/700 untuk apa pun selain sisa kuota.
- **Don't** beri layar admin gaya visual sendiri. Admin memakai token, kartu, tombol, dan badge yang sama dengan penghuni; yang boleh berbeda hanya pola tata letak yang tercatat di sini (header antrean, Queue Card, Bottom Bar, Snackbar, Confirm Sheet).
- **Don't** pakai Tinta sebagai latar selain untuk Snackbar dan chip filter terpilih.
- **Don't** pasang label kecil (kicker) di atas judul layar.
- **Don't** tampilkan perkiraan waktu selesai di mana pun, termasuk di Progress List.
