# Catatan penggunaan AI dan review mahasiswa

### Prompt yang digunakan dalam percakapan ini

Pengguna memberikan tugas berikut dan meminta audit beserta bukti:

> Terapkanlah 2 fitur untuk mengimplementasikan state managemnet.
> Contohnya: Proses Booking
>
> Tugas Anda adalah membuat satu feature Flutter yang menerapkan state management, form, dan validasi secara nyata. Feature wajib memiliki minimal enam kondisi UI: initial loading, data berhasil dimuat, empty state, error state dengan tombol retry, validasi input pada form, serta loading saat proses submit agar pengguna tidak dapat melakukan double tap.
>
> Gunakan state management yang konsisten, misalnya Riverpod, dan pisahkan tanggung jawab antara widget, notifier/use case, serta repository. Sertakan widget test untuk setiap state utama dan dokumentasikan hasilnya dengan screenshot atau video singkat. Anda boleh menggunakan Codex atau Gemini untuk membantu membuat boilerplate, test, atau melakukan review kode, tetapi Anda tetap wajib memahami, menjelaskan, dan bertanggung jawab atas kode yang dikumpulkan; cantumkan prompt AI yang digunakan serta bagian kode yang Anda periksa atau perbaiki sendiri.

Klarifikasi pengguna, persis seperti dikirim:

> tidak mewajibkan flutter. apakah bearti langkah selanjutnya adalah membuat fitur kedua? jika ya apa fitur kedua yang kamu sarankan

Codex menyarankan melengkapi fitur Kelola Status Laundry untuk Admin dengan enam kondisi UI, View → Controller → Repository, tes, screenshot, serta dokumentasi prompt dan review. Persetujuan pelaksanaan pengguna:

> kerjakan

Catatan ini merekam prompt yang tersedia dalam percakapan ini; prompt pembuatan kode sebelumnya yang tidak tersedia tidak direkonstruksi sebagai kutipan asli.

### Bagian yang dibuat dan diperiksa oleh Codex

Codex membuat repository/controller/view admin, menyambungkan kedua halaman admin, menambahkan tes, merekam screenshot, serta memperbarui dokumentasi. Pemeriksaan mencakup guard sebelum await, form disabled saat pending, retry yang memanggil repository, kegagalan tanpa commit, abort saat unmount, validasi transisi, pemeriksaan ulang sesi/status, dan data penghuni setelah admin menyelesaikan order. React Context serta DemoStore yang sudah ada dipertahankan agar state management konsisten. Hook useAdminQueue yang tidak dipakai lagi dihapus. Mock subscription tes diperbaiki agar tanda tangan parameternya sesuai kontrak TypeScript; fixture final diperbaiki sesuai seed nyata.
