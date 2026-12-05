// Penghubung ke Claude API.
// API key Claude HANYA disimpan di server (Environment Variables Vercel),
// tidak pernah dikirim ke browser. Setiap permintaan dicek dulu:
// harus login, dan (jika ALLOWED_EMAIL diisi) harus email Anda.

const MAX_CHARS = 450_000; // batas total teks per permintaan (mencegah tagihan tak terduga)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode tidak diizinkan.' });
  }

  const {
    SUPABASE_URL, SUPABASE_ANON_KEY, ANTHROPIC_API_KEY, ALLOWED_EMAIL,
    CLAUDE_MODEL, CLAUDE_FAST_MODEL,
  } = process.env;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ANTHROPIC_API_KEY) {
    return res.status(500).json({
      error: 'Pengaturan server belum lengkap. Periksa Environment Variables di Vercel (SUPABASE_URL, SUPABASE_ANON_KEY, ANTHROPIC_API_KEY), lalu Redeploy.',
    });
  }

  // 1) Pastikan yang meminta adalah pengguna yang sudah login.
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Belum login.' });

  let user;
  try {
    const r = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return res.status(401).json({ error: 'Sesi tidak valid. Silakan keluar lalu login ulang.' });
    user = await r.json();
  } catch {
    return res.status(502).json({ error: 'Tidak bisa menghubungi Supabase. Apakah proyek Supabase sedang di-pause?' });
  }

  if (ALLOWED_EMAIL) {
    const allowed = ALLOWED_EMAIL.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    if (!allowed.includes(String(user.email || '').toLowerCase())) {
      return res.status(403).json({ error: 'Akun ini tidak diizinkan memakai fitur diskusi.' });
    }
  }

  // 2) Periksa isi permintaan.
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body || {};
  const mode = body.mode === 'keywords' ? 'keywords' : 'chat';
  const system = typeof body.system === 'string' ? body.system : '';
  const messages = Array.isArray(body.messages) ? body.messages : [];

  const clean = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content }));

  if (!clean.length || clean[clean.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Pesan tidak valid.' });
  }
  const total = system.length + clean.reduce((n, m) => n + m.content.length, 0);
  if (total > MAX_CHARS) {
    return res.status(413).json({ error: 'Konteks terlalu panjang. Kurangi jumlah bacaan yang dipilih untuk diskusi ini.' });
  }

  // 3) Kirim ke Claude.
  const model = mode === 'keywords'
    ? (CLAUDE_FAST_MODEL || 'claude-haiku-5-5')
    : (CLAUDE_MODEL || 'claude-sonnet-5-5');

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: mode === 'keywords' ? 400 : 4000,
        system: system || undefined,
        messages: clean,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || `status ${r.status}`;
      let hint = '';
      if (r.status === 401) hint = ' (API key salah atau sudah dihapus)';
      if (r.status === 400 && /credit|balance/i.test(msg)) hint = ' (saldo Claude API habis — isi ulang di Claude Console)';
      if (r.status === 404) hint = ' (nama model tidak dikenal — periksa CLAUDE_MODEL)';
      if (r.status === 429) hint = ' (terlalu banyak permintaan, tunggu sebentar)';
      return res.status(502).json({ error: `Claude API menolak: ${msg}${hint}` });
    }
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return res.status(200).json({ text, usage: data.usage || null, stop_reason: data.stop_reason || null, model: data.model || model });
  } catch (e) {
    return res.status(502).json({ error: 'Gagal menghubungi Claude API. Coba lagi.' });
  }
}
