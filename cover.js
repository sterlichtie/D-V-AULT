// Mengambil gambar sampul buku dari katalog publik (Google Books, Open Library)
// lewat server, karena browser tidak boleh membaca gambar dari situs lain secara langsung.
// Hanya alamat dari situs katalog yang diizinkan, agar fungsi ini tidak bisa dipakai
// untuk mengambil alamat sembarangan.
const ALLOWED = ['books.google.com', 'books.googleusercontent.com', 'covers.openlibrary.org', 'archive.org'];
const MAX_BYTES = 5 * 1024 * 1024;

function allowed(u) {
  return u.protocol === 'https:' && ALLOWED.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
}

export default async function handler(req, res) {
  let url;
  try {
    url = new URL(new URL(req.url, 'http://localhost').searchParams.get('u') || '');
  } catch {
    res.status(400).json({ error: 'Alamat gambar tidak valid.' });
    return;
  }
  if (!allowed(url)) {
    res.status(400).json({ error: 'Alamat gambar tidak diizinkan.' });
    return;
  }
  try {
    let r;
    for (let hop = 0; hop < 5; hop += 1) {
      r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'DEVAULT-cover/1.0' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        url = new URL(r.headers.get('location'), url);
        if (!allowed(url)) { res.status(400).json({ error: 'Pengalihan ke alamat yang tidak diizinkan.' }); return; }
        continue;
      }
      break;
    }
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) {
      res.status(404).json({ error: 'Sampul tidak ditemukan.' });
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    // Open Library memberi gambar 1x1 piksel (±800 byte) bila sampul tidak ada.
    if (buf.length < 2000 || buf.length > MAX_BYTES) {
      res.status(404).json({ error: 'Sampul tidak ditemukan.' });
      return;
    }
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(buf);
  } catch {
    res.status(502).json({ error: 'Gagal mengambil sampul.' });
  }
}
