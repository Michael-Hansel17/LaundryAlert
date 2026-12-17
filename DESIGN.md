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

<!-- impeccable:design-map -->
Name: LaundryAlert
Colors: primary: detergent-blue #2458CE; neutral: board-background #F4F6FA; semantic: danger #B42318; status: status-diterima-bg #EAF0FF; primary: detergent-blue-soft #EAF0FF (+23 more in the sidecar)
Fonts: Roboto (display, headline, title, body, label, caption)
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 24px, xxl 32px
Radius: track 4px, sm 10px, md 16px, lg 24px, pill 999px
North Star: "Papan Status Kos"
Rules:
- The One Blue Rule. Biru Deterjen hanya untuk hal yang bisa diketuk dan untuk kuota.
- The Status Owns Color Rule. Selain biru, warna hanya boleh muncul bila membawa makna: tahap status, kesalahan, atau keberhasilan.
- The Quota Speaks Loudest Rule. Ukuran Display (32/700) hanya untuk sisa kuota.
- The Flat Board Rule. Tidak ada bayangan, termasuk saat ditekan atau sebagai sorotan.
Don't:
- Don't tambahkan bayangan atau `elevation` pada elemen apa pun (The Flat Board Rule).
- Don't tulis hex baru langsung di komponen.
- Don't pakai biru untuk menandai status selain Diterima, atau untuk teks yang tidak bisa diketuk.
- Don't pakai ukuran 32/700 untuk apa pun selain sisa kuota.
- Don't beri layar admin gaya visual sendiri.
- Don't pakai Tinta sebagai latar selain untuk Snackbar dan chip filter terpilih.
- Don't pasang label kecil (kicker) di atas judul layar.
- Don't tampilkan perkiraan waktu selesai di mana pun, termasuk di Progress List.
Do:
- Do ambil warna, jarak, ukuran huruf, dan sudut dari `theme` dan gaya `ui` di `src/shared/theme/theme.ts`.
- Do jaga setiap target sentuh minimal 48 tinggi (tombol 48, input 50).
- Do bangun keadaan baru (memuat, gagal, kosong, offline) dengan pola State Cards: kartu, judul, penjelasan, lalu satu aksi.
- Do tampilkan kesalahan sebagai blok `ui.error` dengan `accessibilityRole="alert"`, dan status yang tidak darurat dengan live region `polite`.
- Do gunakan pasangan token Status setiap kali tahap laundry ditampilkan.
- Do tulis semua teks layar dalam bahasa Indonesia.
- Do beri jeda Urungkan lewat Snackbar untuk aksi satu-ketuk di daftar yang bisa digulir, dan simpan konfirmasi untuk aksi yang memberi tahu penghuni atau menutup pesanan.
- (+2 more)
Map: src/shared/theme/theme.ts
Map: src/shared/components/
Full: .impeccable/design-full.md (read a section when you need its detail)
