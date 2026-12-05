-- =====================================================================
--  DÉ(V)AULT — skema database
--  Cara pakai: Supabase → SQL Editor → New query → tempel SEMUA isi file
--  ini → klik "Run". Cukup sekali; aman juga bila dijalankan ulang
--  (misalnya setelah ada pembaruan file ini). Data Anda tidak terhapus.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Isu besar (gender, dekolonialisasi, dll.) ----------
create table if not exists themes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  description text default '',
  color       text default '#2a4068',
  created_at  timestamptz default now()
);

-- ---------- Bacaan (buku, artikel, bab) + catatan bacaan ----------
create table if not exists books (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title          text not null,
  author         text default '',
  year           text default '',
  kind           text default 'buku',
  theme_ids      uuid[] default '{}',
  file_path      text,
  file_name      text,
  file_size      bigint,
  text_status    text default 'none',   -- none | processing | ok | no_text | error
  page_count     int,
  reading_status text default 'belum',  -- belum | sedang | selesai
  argument       text default '',       -- argumen utama penulis
  findings       text default '',       -- temuan
  critique       text default '',       -- kritik saya
  quotes         text default '',       -- kutipan penting
  notes          text default '',       -- catatan lain
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);
-- Gambar sampul (ditambahkan belakangan; aman bila dijalankan ulang)
alter table books add column if not exists cover_path text;
-- Identitas lengkap bacaan (penerbit, edisi, ISBN/DOI, dll.)
alter table books add column if not exists meta jsonb default '{}'::jsonb;
-- Tanggal selesai dibaca (untuk hitungan bacaan per tahun/bulan)
alter table books add column if not exists finished_at date;
-- Jenis file (pdf/epub/mobi/text) dan tautan file di Google Drive dsb.
alter table books add column if not exists file_kind text;
alter table books add column if not exists file_link text;

-- ---------- Potongan teks buku (untuk menu Cari Isi, dan Diskusi bila diaktifkan) ----------
create table if not exists book_chunks (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id     uuid not null references books(id) on delete cascade,
  chunk_index int  not null,
  page_from   int,
  page_to     int,
  content     text not null,
  fts         tsvector generated always as (to_tsvector('simple', content)) stored
);
create index if not exists book_chunks_fts  on book_chunks using gin (fts);
create index if not exists book_chunks_book on book_chunks (book_id, chunk_index);

-- ---------- Tugas & deadline ----------
create table if not exists tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  description text default '',
  due_at      timestamptz,
  priority    text default 'sedang',  -- rendah | sedang | tinggi
  status      text default 'belum',   -- belum | proses | selesai
  theme_id    uuid references themes(id) on delete set null,
  created_at  timestamptz default now()
);

-- ---------- Jadwal mingguan (template berulang) ----------
create table if not exists schedule_slots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day_of_week int not null check (day_of_week between 0 and 6),  -- 0 = Minggu
  start_time  time not null,
  end_time    time,
  activity    text not null,
  target      text default '',
  created_at  timestamptz default now()
);

-- ---------- Sesi belajar per tanggal (kalender) ----------
create table if not exists study_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  start_time  time,
  end_time    time,
  title       text not null,
  notes       text default '',
  done        boolean default false,
  created_at  timestamptz default now()
);

-- ---------- Target belajar ----------
create table if not exists targets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  description text default '',
  due_date    date,
  progress    int default 0 check (progress between 0 and 100),
  status      text default 'aktif',   -- aktif | tercapai | ditunda
  created_at  timestamptz default now()
);

-- ---------- Kerangka berpikir ----------
create table if not exists frameworks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  content     text default '',
  theme_ids   uuid[] default '{}',
  book_ids    uuid[] default '{}',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
-- Peta pikiran (pohon gagasan) untuk tiap kerangka
alter table frameworks add column if not exists mindmap jsonb;

-- ---------- Bab / bagian bacaan (status baca & catatan per bab) ----------
create table if not exists chapters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id     uuid not null references books(id) on delete cascade,
  idx         int not null default 0,
  title       text not null default '',
  author      text default '',
  pages       text default '',
  loc         int,
  status      text not null default 'belum' check (status in ('belum','sedang','selesai')),
  finished_at date,
  summary     text default '',
  argument    text default '',
  critique    text default '',
  quotes      text default '',
  notes       text default '',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
create index if not exists chapters_book on chapters (book_id, idx);

-- ---------- Diskusi dengan Claude ----------
create table if not exists conversations (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null default 'Diskusi baru',
  book_ids     uuid[] default '{}',
  framework_id uuid references frameworks(id) on delete set null,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);

create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  role            text not null check (role in ('user','assistant')),
  content         text not null,
  sources         jsonb default '[]',
  created_at      timestamptz default now()
);
create index if not exists messages_conv on messages (conversation_id, created_at);

-- ---------- KEAMANAN: setiap baris hanya bisa dibaca/diubah pemiliknya ----------
do $$
declare t text;
begin
  foreach t in array array['themes','books','book_chunks','tasks','schedule_slots',
                           'study_sessions','targets','frameworks','conversations','messages','chapters']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "hanya pemilik" on %I', t);
    execute format('create policy "hanya pemilik" on %I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- Pencarian potongan teks berdasarkan kata kunci ----------
create or replace function search_chunks(keywords text[], filter_book_ids uuid[], max_results int default 16)
returns table (book_id uuid, chunk_index int, page_from int, page_to int, content text, rank real)
language sql stable security invoker
as $$
  with q as (
    select to_tsquery('simple',
             string_agg(quote_literal(lower(k)) || ':*', ' | ')) as query
    from unnest(keywords) as k
    where length(trim(k)) > 1
  )
  select c.book_id, c.chunk_index, c.page_from, c.page_to, c.content,
         ts_rank_cd(c.fts, q.query) as rank
  from book_chunks c, q
  where q.query is not null
    and c.book_id = any (filter_book_ids)
    and c.fts @@ q.query
  order by rank desc
  limit max_results;
$$;

-- ---------- Pencarian isi bacaan (menu "Cari Isi") ----------
-- Mendukung: kata biasa (semua kata harus ada), "frasa persis", or, dan -kata (pengecualian).
create or replace function search_library(q text, filter_book_ids uuid[] default null, max_results int default 50)
returns table (book_id uuid, chunk_index int, page_from int, page_to int, snippet text, rank real)
language sql stable security invoker
as $$
  with query as (
    select websearch_to_tsquery('simple', q) as tsq
  ),
  top as (
    select c.book_id, c.chunk_index, c.page_from, c.page_to, c.content,
           ts_rank_cd(c.fts, query.tsq) as rank, query.tsq
    from book_chunks c, query
    where c.fts @@ query.tsq
      and (filter_book_ids is null or c.book_id = any (filter_book_ids))
    order by rank desc
    limit max_results
  )
  select book_id, chunk_index, page_from, page_to,
         ts_headline('simple', content, tsq,
           'StartSel="[[", StopSel="]]", MaxWords=40, MinWords=15, MaxFragments=2, FragmentDelimiter=" … "') as snippet,
         rank
  from top
  order by rank desc;
$$;

-- ---------- Tempat menyimpan file PDF (privat) ----------
insert into storage.buckets (id, name, public)
values ('books', 'books', false)
on conflict (id) do nothing;

drop policy if exists "rb baca file sendiri"   on storage.objects;
drop policy if exists "rb unggah file sendiri" on storage.objects;
drop policy if exists "rb ubah file sendiri"   on storage.objects;
drop policy if exists "rb hapus file sendiri"  on storage.objects;

create policy "rb baca file sendiri" on storage.objects for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "rb unggah file sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "rb ubah file sendiri" on storage.objects for update to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "rb hapus file sendiri" on storage.objects for delete to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);

-- Selesai. Jika muncul "Success. No rows returned", berarti berhasil.
