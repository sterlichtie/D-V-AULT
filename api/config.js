// Memberi tahu halaman alamat Supabase dan kunci publiknya.
// Kunci "anon/publishable" memang aman dibagikan ke browser: data tetap
// dilindungi oleh aturan keamanan (RLS) di database.
export default function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    supabaseUrl,
    supabaseAnonKey,
    configured: Boolean(supabaseUrl && supabaseAnonKey),
    aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5',
  });
}
