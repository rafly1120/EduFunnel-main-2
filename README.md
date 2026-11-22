# Niskala

Niskala adalah dashboard untuk staf penerimaan kampus melihat perjalanan calon mahasiswa:
**Tertarik → Mendaftar → Mengikuti Tes → Daftar Ulang → Menjadi Mahasiswa**.
Niskala dikembangkan oleh **CampusFlowFly**.

Dibuat dengan HTML, CSS, JavaScript biasa, Chart.js, jsPDF, dan Supabase (proyek EduFunnel sebelumnya).

## Status data
- Angka yang tampil adalah **data contoh** (dari Supabase contoh atau cadangan `data_funnel.json`), bukan data resmi kampus.
- Jika Supabase tidak bisa diakses, dashboard otomatis memakai `data_funnel.json` / `js/data_funnel.js`.
- File `js/amory.js` dan `js/amory_data.js` adalah sisa tema parfum Amory. Sudah **tidak dipakai** dan boleh dihapus.
- Jangan jalankan `supabase_schema.sql` di database yang sudah berisi data (ada perintah yang menghapus tabel).

## Peran Admin dan Staf
- Jalankan `supabase_roles_migration.sql` sekali melalui **Supabase → SQL Editor**. Skrip ini menambahkan profil dan kebijakan peran tanpa menghapus data.
- Setelah migrasi, ganti email contoh pada perintah `UPDATE` di bagian akhir skrip dengan email akun Anda, lalu jalankan perintah itu untuk menetapkan Admin pertama.
- Akun baru otomatis menjadi Staf. Admin dapat mengelola data harian dan mengatur peran akun lain melalui menu **Pengguna**. Staf hanya dapat melihat analisis dan menggunakan Asisten AI.
- Kebijakan database juga membatasi perubahan data harian hanya untuk Admin.

## Menjalankan
Buka folder di VS Code, klik kanan `index.html`, pilih **Open with Live Server** (butuh internet untuk Chart.js, Supabase, dan jsPDF).

---

# Catatan Teknis

Niskala menggunakan HTML, CSS, JavaScript, Chart.js, dan Supabase.

## Setup Supabase

Jika database Supabase sudah berisi data, **jangan jalankan** `supabase_schema.sql`: skrip itu menghapus dan membuat ulang tabel. Gunakan hanya pada database baru yang memang boleh diisi ulang.

Untuk database yang sudah dipakai, jalankan `supabase_roles_migration.sql` melalui **SQL Editor** untuk menambah peran Admin/Staf tanpa menghapus tabel atau data.

SQL tersebut akan membuat tabel:

- `summary_metrics`
- `funnel_sources`
- `monthly_channel_traffic`
- `daily_channel_traffic`

SQL juga mengaktifkan Row Level Security dan membuat policy `select` untuk role `anon`, sehingga dashboard frontend bisa membaca data menggunakan publishable/anon key.

## Konfigurasi Supabase

Konfigurasi ada di bagian atas `js/main.js`:

```js
const SUPABASE_URL = "https://tyjgxjawjqwerwemzkhy.supabase.co";
const SUPABASE_ANON_KEY = "isi_dengan_publishable_anon_key";
```

Project ini sudah diisi dengan URL Supabase dan publishable key. Jika memakai project lain, ganti dua nilai tersebut. Gunakan hanya publishable/anon key di frontend. Jangan memakai service role key atau secret key di file frontend.

## Setup Login User

Masuk dan pendaftaran akun memakai **Supabase Auth**.

1. Buka Supabase Dashboard.
2. Masuk ke **Authentication**.
3. Buka menu **Users** untuk melihat akun yang sudah terdaftar.
4. Jika ingin register langsung bisa login tanpa cek email, buka **Authentication > Providers > Email** lalu matikan **Confirm email**.
5. Jika **Confirm email** aktif, user harus membuka email verifikasi terlebih dahulu sebelum login.

Data email dan password tidak disimpan di `localStorage`. Session login dikelola oleh Supabase Auth.

## Menjalankan Project

Cara paling mudah:

1. Buka folder project di VS Code.
2. Install extension **Live Server** jika belum ada.
3. Klik kanan `index.html`.
4. Pilih **Open with Live Server**.

Dashboard akan mencoba mengambil data dari Supabase terlebih dahulu. Jika Supabase belum bisa diakses, query gagal, atau schema belum dijalankan, dashboard otomatis menggunakan fallback dari `data_funnel.json` atau `js/data_funnel.js`.

## Struktur Data

Data Supabase di-mapping kembali ke format lama agar UI dashboard tetap compatible:

- `summary`
- `metric_cards`
- `funnel_stages`
- `funnel_data`
- `sources`
- `monthly_channel_traffic`
- `daily_channel_traffic`

Sumber data berdasarkan filter periode:

- **Last 7 Days** memakai `daily_channel_traffic`.
- **This Month** memakai `monthly_channel_traffic` bulan terakhir.
- **This Year** memakai `summary_metrics` dan `funnel_sources`, dengan chart bulanan dari `monthly_channel_traffic`.

Dengan mapping ini, fitur lama tetap berjalan:

- metric cards
- funnel overview
- channel analysis
- monthly traffic chart
- filter periode
- filter channel
- search data
- download report

## Catatan Keamanan

- Jangan commit service role key.
- Jangan simpan secret key di JavaScript frontend.
- Publishable/anon key boleh digunakan di frontend selama policy Supabase sudah dibatasi sesuai kebutuhan.
- User authentication memakai Supabase Auth, bukan penyimpanan password manual di browser.
