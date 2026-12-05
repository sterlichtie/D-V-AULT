# Panduan Memasang DÉ(V)AULT

Panduan ini untuk Anda yang **belum pernah membuat website**. Ikuti urutannya pelan-pelan. Waktu total sekitar 30–45 menit. Anda tidak perlu menulis kode apa pun, dan **semuanya gratis**.

> Catatan: tampilan menu Supabase, Vercel, dan GitHub kadang berubah sedikit. Kalau nama tombolnya tidak persis sama, cari yang paling mirip.

---

## Sudah terpasang? Cara memperbarui ke versi baru

1. **GitHub:** unggah (timpa) file `app.js`, `style.css`, `index.html`, `supabase.sql`, `PANDUAN.md`, dan **dua file baru** `formats.js` dan `mindmap.js` ke repository Anda (Add file → Upload files → Commit changes). Vercel memasang versi baru dalam ±1 menit.
2. **Supabase:** SQL Editor → New query → tempel seluruh isi `supabase.sql` yang baru → **Run**. Ini menambah tabel bab dan beberapa kolom baru; data lama tidak terhapus. Sebelum langkah ini dijalankan, website tetap bisa dipakai, tetapi fitur bab, peta pikiran, dan tautan Drive belum aktif.
3. Muat ulang website (Ctrl+Shift+R / tarik ke bawah di HP).

---

## Gambaran singkat: website ini terdiri dari 3 bagian

Bayangkan website ini seperti perpustakaan pribadi:

| Bagian | Fungsinya | Ibaratnya | Biaya |
|---|---|---|---|
| **GitHub** | Menyimpan file kode website | Lemari arsip cetak biru | Gratis |
| **Vercel** | Menampilkan website di internet (alamat `namaanda.vercel.app`) | Gedungnya | Gratis |
| **Supabase** | Menyimpan data: catatan, jadwal, tugas, file PDF; juga mengurus login | Rak buku + satpam | Gratis |

Fitur **Diskusi dengan Claude** sengaja dimatikan. Kodenya tetap ada, jadi kalau suatu saat ingin dipakai, tinggal ikuti bagian terakhir panduan ini ("Menyalakan fitur Diskusi") tanpa mengubah kode.

---

## Yang perlu disiapkan

- Email (sebaiknya satu email untuk semua akun di bawah)
- Folder `devault` dari file zip yang saya kirim (ekstrak dulu zip-nya)

Isi folder itu:

```
devault/
├── index.html      ← halaman utama
├── app.js          ← "mesin" tampilan
├── style.css       ← tampilan/warna
├── assets/         ← bingkai lukisan, menara, kucing (wajib ikut diunggah)
├── api/
│   ├── config.js   ← memberi tahu halaman alamat Supabase
│   └── chat.js     ← penghubung ke Claude (tidak aktif sampai Anda mengisinya)
├── supabase.sql    ← resep membuat tabel database
├── vercel.json, package.json  ← pengaturan kecil untuk Vercel
└── PANDUAN.md      ← file ini
```

Siapkan juga **satu file catatan kosong** (Notepad / Notes) untuk menyalin `SUPABASE_URL` dan `SUPABASE_ANON_KEY` nanti.

---

## LANGKAH 1 — Supabase (database & login)

### 1a. Buat akun dan proyek
1. Buka **supabase.com** → **Start your project** → daftar (paling mudah pakai akun GitHub, atau email).
2. Klik **New project**.
3. Isi:
   - **Name:** `devault`
   - **Database Password:** klik *Generate*, lalu simpan di catatan Anda (jarang dipakai, tapi jangan hilang).
   - **Region:** pilih **Southeast Asia (Singapore)** supaya cepat dari Indonesia.
4. Klik **Create new project**, tunggu 1–2 menit sampai selesai.

### 1b. Buat tabel-tabel
1. Di menu kiri, klik **SQL Editor**.
2. Klik **New query** (atau tanda +).
3. Buka file `supabase.sql` dengan Notepad/TextEdit, **pilih semua** (Ctrl+A / Cmd+A), **salin**, lalu **tempel** di kotak SQL Editor.
4. Klik **Run** (kanan bawah).
5. Berhasil jika muncul **"Success. No rows returned"**.
   Jika muncul peringatan "destructive operation", klik saja konfirmasinya — file ini hanya membuat tabel dan aturan keamanan.

> File ini **aman dijalankan ulang**. **Jika Anda sudah pernah menjalankan versi lama, jalankan lagi versi ini** (ada tambahan kolom untuk sampul, identitas bacaan, dan tanggal selesai dibaca). Kalau nanti saya kirim versi baru `supabase.sql`, jalankan lagi dengan cara yang sama; data Anda tidak terhapus.

### 1c. Tutup pendaftaran umum (penting untuk keamanan)
Supaya orang lain tidak bisa membuat akun di website Anda:
1. Menu kiri → **Authentication** → **Sign In / Providers** (di beberapa versi: *Providers* atau *Settings*).
2. Matikan **Allow new users to sign up**. Simpan.

### 1d. Buat akun login Anda sendiri
1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Isi email dan kata sandi yang akan Anda pakai untuk masuk ke website.
3. Centang **Auto Confirm User**, lalu **Create user**.

### 1e. Salin dua kunci Supabase
1. Klik **Project Settings** (ikon roda gigi) → **API** (atau **Data API** / tombol **Connect** di atas).
2. Salin ke catatan Anda:
   - **Project URL** → contoh `https://abcdxyz.supabase.co` → ini `SUPABASE_URL`
   - **anon public** key (atau **publishable** key, diawali `sb_publishable_...`) → ini `SUPABASE_ANON_KEY`

> ⚠️ **Jangan** salin kunci bernama `service_role` atau `secret`. Kunci itu sangat rahasia dan tidak dipakai di sini.

---

## LANGKAH 2 — GitHub (tempat menyimpan file kode)

1. Buka **github.com** → **Sign up** → buat akun.
2. Setelah masuk, klik tombol **+** (kanan atas) → **New repository**.
3. Isi:
   - **Repository name:** `devault`
   - Pilih **Private** (supaya kode tidak terlihat publik).
   - Biarkan opsi lain kosong.
4. Klik **Create repository**.
5. Di halaman berikutnya, klik tautan **uploading an existing file**.
6. Buka folder `devault` di komputer Anda, **pilih semua isinya** (termasuk folder `api` dan `assets`), lalu **seret (drag & drop)** ke halaman GitHub.
   - Pastikan yang diseret adalah **isi** foldernya, bukan folder `devault` itu sendiri. Di GitHub nanti harus terlihat `index.html` langsung di daftar teratas, plus folder `api` dan `assets`.
   - Jika bingkai lukisan, menara, atau kucing tidak muncul di website, berarti folder `assets` belum ikut terunggah.
   - Kalau folder `api` tidak ikut (beberapa browser), klik **Add file → Create new file**, ketik nama `api/config.js`, lalu salin-tempel isinya; ulangi untuk `api/chat.js`.
7. Scroll ke bawah → klik **Commit changes**.

---

## LANGKAH 3 — Vercel (memasang website di internet)

1. Buka **vercel.com** → **Sign Up** → pilih **Hobby** (gratis) → **Continue with GitHub**.
2. Klik **Add New…** → **Project**.
3. Di daftar repository, cari `devault` → klik **Import**.
   (Kalau tidak muncul, klik *Adjust GitHub App Permissions* dan izinkan akses ke repository tersebut.)
4. Di halaman pengaturan:
   - **Framework Preset:** biarkan **Other**.
   - Buka bagian **Environment Variables**, lalu tambahkan dua baris (kiri = *Key*, kanan = *Value*):

   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL dari Langkah 1e |
   | `SUPABASE_ANON_KEY` | anon/publishable key dari Langkah 1e |

5. Klik **Deploy**. Tunggu sekitar 1 menit.
6. Setelah muncul ucapan selamat, klik gambar pratinjau atau **Continue to Dashboard** → **Visit**. Alamat website Anda seperti `devault-xxxx.vercel.app`.
7. Anda akan melihat **tampilan depan DÉ(V)AULT**. Klik **Buka vault**, lalu masuk dengan email dan kata sandi dari Langkah 1d. Ini cukup sekali per perangkat/browser; berikutnya tombol **Masuk ke vault** langsung membawa Anda ke dalam. Selesai! 🎉

**Ingin alamat yang lebih rapi?** Di Vercel: proyek Anda → **Settings** → **Domains** → ubah menjadi misalnya `devault-namaanda.vercel.app` (jika belum dipakai orang).

---

## Cara memakai (ringkas)

0. **Kecerahan halaman:** penggeser ☀–☾ ada di tampilan depan, di kartu bergambar di bawah menu, di tombol bulan bulat di pojok kanan bawah setiap halaman, dan di Pengaturan. 0% = terang penuh, 100% = gelap penuh; di bawah 50% mode terang makin redup, mulai 50% mode gelap makin pekat. Di tempat yang sama ada pilihan **Bayangan pada gambar buku** (nyala/mati). Pilihan diingat per perangkat. Klik tulisan **DÉ(V)AULT** di menu untuk kembali ke tampilan depan.

1. **Perpustakaan** → klik ikon **+ Isu baru** untuk membuat kelompok (Gender, Dekolonialisasi, Qur'an & Late Antiquity, dll.). Isu bisa diubah nama, deskripsi, warna, atau dihapus kapan saja (bacaannya tidak ikut terhapus). Satu bacaan boleh masuk beberapa isu.
2. **+ Tambah bacaan** → pilih file **PDF, EPUB, MOBI, TXT, atau MD** → website membaca teksnya otomatis (tunggu sampai selesai, jangan tutup tab). Untuk EPUB/MOBI, judul, penulis, tahun, penerbit, ISBN, dan sampul diisi otomatis bila tersedia — tetap periksa lagi.
   - **Simpan file di vault** (bawaan): file diunggah ke Supabase dan bisa dibuka dari perangkat mana pun.
   - **Jangan simpan file** (mis. filenya sudah ada di Google Drive): file hanya dibaca sekali di browser — teks, sampul, dan daftar isinya diambil, filenya tidak diunggah. Isi **Tautan file di Google Drive** agar tombol "Buka" bisa membukanya. Isinya tetap bisa dicari di **Cari Isi**. Kalau ingin membuka langsung di halaman/bagian tertentu, pilih "Pilih file dari perangkat" (file dibaca di browser, tidak diunggah).
   - **EPUB/MOBI** dibuka di pembaca bawaan website (tombol **Baca e-book**), lengkap dengan daftar isi, tombol ‹ ›, dan ukuran huruf.
   - **Sampul:** halaman pertama PDF otomatis dijadikan gambar sampul. Kalau halaman 1 bukan sampul (misalnya artikel jurnal), buka bacaannya → **Ganti sampul** → unggah gambar sendiri atau pilih nomor halaman PDF lain. Bacaan tanpa gambar memakai sampul buatan berwarna isu.
   - **Warna pita pembatas** di setiap buku: biru muda = belum dibaca, kuning = sedang dibaca, hijau = selesai.
3. **Ganti nama** bacaan: klik ikon pensil di samping judul. **Identitas lengkap** (penerbit, kota, edisi, jurnal, volume, halaman, ISBN/DOI, bahasa, tautan, editor, penerjemah): klik **Ubah identitas**.
4. **Bab / bagian** (di halaman bacaan): daftar bab dengan status *Belum / Sedang / Selesai*, isi ringkas tiap bab, dan catatan per bab (isi bab, argumen, kritik, kutipan, catatan lain). Cocok untuk buku yang hanya dibaca sebagian, atau antologi/kumpulan artikel (isi **Penulis bab**).
   - **Ambil dari daftar isi** mengambil bab dari daftar isi EPUB/MOBI atau *bookmark* PDF. PDF tanpa bookmark tidak punya daftar isi digital — tambahkan lewat **Tambah beberapa** (satu bab per baris: `Judul | Penulis | Halaman`).
   - Saat satu bab mulai/selesai dibaca, status buku otomatis menjadi *Sedang dibaca*; bila semua bab selesai, website menanyakan apakah buku ditandai *Selesai*.
   - Isi **Lokasi di file** (halaman PDF / bagian e-book) agar tombol **Buka** di tiap bab berfungsi dan hasil Cari Isi menampilkan nama babnya.
5. Buka bacaan → isi **Argumen utama**, **Temuan**, **Kritik saya**, **Kutipan penting**, **Catatan lain**. Tersimpan otomatis.
6. **Cari Isi** → cari kata atau frasa di dalam isi semua bacaan (termasuk yang filenya tidak disimpan di vault) (atau hanya di satu isu). Hasilnya menunjukkan halaman dan kalimat sekitarnya; tombol **Buka** membuka PDF di halaman itu.
   - `kolonialitas modernitas` → halaman yang memuat kedua kata
   - `"late antiquity"` → frasa persis
   - `hadis or hadith or hadits` → salah satu kata
   - `gender -barat` → buang hasil yang memuat "barat"
7. **Jadwal & Target** → isi jadwal mingguan; lihat kalender (deadline tugas, sesi belajar, target); atur target belajar dan kemajuannya.
8. **Tugas** → catat tugas dan deadline-nya. Beranda menampilkan deadline terdekat.
9. **Kerangka Berpikir** → dua tampilan: **Teks** dan **Peta pikiran**.
   - Di tab Peta pikiran: klik gagasan untuk memilih, **Tab** = tambah cabang, **Enter** = tambah gagasan setingkat, **klik dua kali / F2** = ubah teks, **Delete** = hapus, **Shift+Tab** = naikkan tingkat, **Alt+↑/↓** = ubah urutan, **Spasi** = lipat/buka cabang. Seret latar untuk menggeser, gulir untuk zoom.
   - **Buat dari teks** menyusun peta otomatis dari poin bertingkat di tab Teks (`1.`, `1.1`, atau `-` dengan inden). Peta yang ada akan ditimpa (website meminta konfirmasi dulu).
   - **Ekspor…**: Gambar PNG, PDF (lewat jendela cetak), OPML (bisa dibuka XMind, MindNode, dll.), atau Markdown.
10. **Hitungan bacaan:** Beranda menampilkan jumlah bacaan yang sudah dibaca, yang selesai tahun ini, yang sedang dan belum dibaca, plus grafik kecil per bulan. Saat status diubah menjadi *Selesai*, tanggal hari itu otomatis dicatat; tanggalnya bisa diubah di halaman bacaan (kolom "selesai pada").
11. **Ekspor catatan:** tombol **Ekspor catatan** ada di halaman bacaan, di Perpustakaan, dan di Pengaturan. Pilih satu bacaan, **judul tertentu** (centang), satu isu, semua, atau berdasarkan status; pilih format **Markdown (.md)**, **Word (.doc)**, atau **Cetak / simpan PDF**; lalu **Satu file gabungan** atau **Satu file per judul** (diunduh sebagai .zip, nama file = judul bacaan). Catatan per bab ikut disertakan. Catatan satu bab saja: buka bab itu → **Ekspor catatan bab**.
12. **Ekspor RIS (Zotero/Mendeley):** tombol **Ekspor RIS** di halaman bacaan, Perpustakaan, dan Pengaturan. Bab yang punya penulis sendiri bisa ikut diekspor sebagai *Book Section*. Di Zotero: File → Import… → pilih file .ris. Di Mendeley: File → Import → RIS. Hasilnya hanya selengkap identitas yang Anda isi.

---

## Keterbatasan yang perlu Anda tahu

1. **PDF hasil scan (gambar) tidak bisa dicari isinya.** Website akan memberi tanda "scan: teks tak terbaca". File tetap tersimpan dan catatan tetap bisa ditulis. Agar bisa dicari, OCR dulu (misalnya dengan Adobe Acrobat atau layanan OCR PDF), lalu ganti file lewat "Ubah identitas".
2. **Pencarian mencocokkan kata utuh**, tidak membedakan huruf besar/kecil, tetapi **membedakan diakritik** (ḥadīth ≠ hadith) dan tidak mengenali imbuhan (mencari "kolonial" tidak menemukan "kolonialisme"). Gunakan `or` untuk variasi ejaan.
3. **Nomor halaman** hasil pencarian adalah urutan halaman di file PDF, belum tentu sama dengan nomor halaman cetak. Cek ke halaman aslinya sebelum mengutip.
4. **Supabase gratis "tidur" setelah ±1 minggu tidak dipakai.** Data tidak hilang. Kalau website tiba-tiba tidak bisa memuat data, buka supabase.com → proyek Anda → **Resume project**. Supabase juga mengirim email peringatan sebelumnya.
5. **Kapasitas gratis:** file 1 GB total, database 500 MB (cukup untuk ratusan buku). Batas per file 50 MB.
6. **E-book:** MOBI ber-DRM (dibeli dari toko Kindle) dan format AZW3/KFX tidak bisa dibaca — ubah dulu ke EPUB, mis. dengan Calibre (untuk e-book tanpa DRM). E-book tidak punya nomor halaman tetap; hasil pencarian ditandai "bag." (bagian/berkas di dalam e-book), bukan halaman cetak.
7. **File yang tidak disimpan di vault:** teksnya tetap disimpan di database (agar bisa dicari) — kira-kira seukuran teks bukunya. Tombol "Buka" butuh tautan Drive atau file yang sama di perangkat Anda. Bila filenya dihapus dari Drive, catatan dan teks yang bisa dicari tetap aman.
8. **Cadangan:** Pengaturan → **Unduh cadangan (JSON)**. Lakukan rutin, misalnya sebulan sekali. (File PDF tetap tersimpan di Supabase.)

---

## Jika ada masalah

| Gejala | Penyebab & solusi |
|---|---|
| "Server belum diatur" saat membuka website | Environment Variables belum diisi atau salah ketik. Vercel → proyek → **Settings → Environment Variables** → periksa → lalu **Deployments** → titik tiga pada deploy terakhir → **Redeploy**. |
| "Tidak bisa memuat pengaturan dari /api/config" | Folder `api` tidak ikut ter-upload ke GitHub. Cek repository Anda; tambahkan `api/config.js` dan `api/chat.js`. |
| "Tabel database belum dibuat" | Langkah 1b belum dijalankan atau gagal. Ulangi: SQL Editor → tempel `supabase.sql` → Run. |
| Cari Isi: "Fungsi pencarian belum ada di database" | Jalankan ulang `supabase.sql` (Langkah 1b). |
| Login: "Email atau kata sandi salah" | Cek akun di Supabase → Authentication → Users. Pastikan statusnya *confirmed* (Langkah 1d, centang Auto Confirm). |
| Data tiba-tiba tidak muncul / koneksi gagal | Proyek Supabase sedang di-pause. Buka supabase.com → **Resume project**. |
| Muncul "Database perlu diperbarui" / fitur bab, peta pikiran, atau tautan Drive tidak aktif | Anda memakai versi baru website dengan database lama. Supabase → **SQL Editor** → tempel isi `supabase.sql` yang baru → **Run** → muat ulang website. Aman dijalankan ulang; data lama tidak terhapus. |
| Unggah PDF gagal | Ukuran > 50 MB, atau Langkah 1b belum dijalankan (bucket `books` belum ada). |

**Mengubah sesuatu di kemudian hari:** cukup ubah file di GitHub (klik file → ikon pensil → edit → *Commit changes*). Vercel otomatis memasang versi barunya dalam ±1 menit.

---

## (Opsional) Menyalakan fitur Diskusi dengan Claude

Lewati bagian ini jika Anda tidak membutuhkannya. Jika suatu saat ingin berdiskusi dengan Claude tentang bacaan dan kerangka berpikir Anda:

1. **Biaya:** Claude API berbayar per pemakaian dan **terpisah** dari langganan Claude.ai. Satu pertanyaan biasanya sekitar Rp300–Rp2.000, tergantung banyaknya bahan yang dipilih.
2. Buka **console.anthropic.com** (Claude Console) → daftar/masuk → **Billing** → isi saldo (misalnya $5) → **Limits** → pasang batas bulanan (misalnya $10).
3. **API Keys** → **Create Key** → salin kuncinya (diawali `sk-ant-...`). Kunci hanya ditampilkan sekali.
4. Di Vercel → proyek → **Settings → Environment Variables**, tambahkan:

   | Key | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | kunci dari langkah 3 |
   | `ALLOWED_EMAIL` | email login Anda (supaya hanya Anda yang bisa memakai saldo ini) |

5. **Deployments** → titik tiga pada deploy terakhir → **Redeploy**.
6. Menu **Diskusi** dan tombol "Diskusikan" / "Uji dengan Claude" akan muncul. Untuk mematikannya lagi, hapus `ANTHROPIC_API_KEY` lalu Redeploy.

Pengaturan tambahan (opsional): `CLAUDE_MODEL` (default `claude-sonnet-5-5`) dan `CLAUDE_FAST_MODEL` (default `claude-haiku-5-5`).
