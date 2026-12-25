-- =====================================================================
-- ub Studio: Supabase setup
-- Supabase Dashboard > SQL Editor > New query mein poora paste karke "Run" karein.
-- Dobara run karna safe hai (sab kuch "if not exists" / "or replace" hai).
-- =====================================================================

-- ---------- 1. Admin list ----------
-- Sirf is table mein jo user hoga wohi website edit kar sakega.
-- (Auth mein koi aur signup kar bhi le to bhi edit nahi kar sakta.)
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;   -- koi policy nahi: direct access band

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()); $$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- 2. Tables ----------
-- Page ke text / images / links (key = jaise "home.hero.title")
create table if not exists public.site_content (
  key        text primary key,
  value      text not null default '',
  updated_at timestamptz not null default now()
);

-- Portfolio tiles
create table if not exists public.portfolio (
  id          bigint generated always as identity primary key,
  sort_order  int     not null default 0,
  brand_label text    not null default '',
  brand_style text    not null default 'serif' check (brand_style in ('serif','sans')),
  highlight   boolean not null default false,
  line1       text    not null default '',
  line2       text    not null default '',
  client      text    not null default '',
  tag         text    not null default '',
  image_url   text    not null default '',
  link_url    text    not null default '',
  is_visible  boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Testimonials
create table if not exists public.testimonials (
  id         bigint generated always as identity primary key,
  sort_order int  not null default 0,
  quote      text not null,
  author     text not null,
  role       text not null default '',
  is_visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- Contact form leads
create table if not exists public.leads (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null check (char_length(name)  between 1 and 120),
  email      text not null check (char_length(email) between 3 and 200),
  phone      text not null check (char_length(phone) between 3 and 40),
  profession text check (char_length(profession) <= 80),
  message    text check (char_length(message) <= 3000),
  status     text not null default 'new' check (status in ('new','contacted','closed')),
  notes      text,
  source     text default 'website'
);

-- ---------- 3. Row Level Security ----------
alter table public.site_content enable row level security;
alter table public.portfolio    enable row level security;
alter table public.testimonials enable row level security;
alter table public.leads        enable row level security;

-- Public visitors: sirf padh sakte hain (portfolio / testimonials mein sirf visible rows)
drop policy if exists "public read content"      on public.site_content;
drop policy if exists "public read portfolio"    on public.portfolio;
drop policy if exists "public read testimonials" on public.testimonials;
create policy "public read content"      on public.site_content for select to anon, authenticated using (true);
create policy "public read portfolio"    on public.portfolio    for select to anon, authenticated using (is_visible or public.is_admin());
create policy "public read testimonials" on public.testimonials for select to anon, authenticated using (is_visible or public.is_admin());

-- Admin: sab kuch
drop policy if exists "admin write content"      on public.site_content;
drop policy if exists "admin write portfolio"    on public.portfolio;
drop policy if exists "admin write testimonials" on public.testimonials;
drop policy if exists "admin manage leads"       on public.leads;
create policy "admin write content"      on public.site_content for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write portfolio"    on public.portfolio    for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write testimonials" on public.testimonials for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin manage leads"       on public.leads        for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Leads: visitors sirf NAYI lead insert kar sakte hain, kisi ki lead padh nahi sakte
drop policy if exists "anyone can submit a lead" on public.leads;
create policy "anyone can submit a lead" on public.leads
  for insert to anon, authenticated
  with check (status = 'new' and notes is null);

-- Table permissions (RLS in ke upar kaam karti hain)
grant select on public.site_content, public.portfolio, public.testimonials to anon, authenticated;
grant insert, update, delete on public.site_content, public.portfolio, public.testimonials to authenticated;
grant insert on public.leads to anon;
grant select, insert, update, delete on public.leads to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ---------- 4. Image storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
        allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif'];

drop policy if exists "admin upload media" on storage.objects;
drop policy if exists "admin update media" on storage.objects;
drop policy if exists "admin delete media" on storage.objects;
drop policy if exists "admin list media"   on storage.objects;
create policy "admin upload media" on storage.objects for insert to authenticated with check (bucket_id = 'site-media' and public.is_admin());
create policy "admin update media" on storage.objects for update to authenticated using (bucket_id = 'site-media' and public.is_admin());
create policy "admin delete media" on storage.objects for delete to authenticated using (bucket_id = 'site-media' and public.is_admin());
create policy "admin list media"   on storage.objects for select to authenticated using (bucket_id = 'site-media' and public.is_admin());

-- Starter portfolio tiles (sirf tab insert hotay hain jab table khali ho)
insert into public.portfolio (sort_order, brand_label, brand_style, highlight, line1, line2, image_url)
select * from (values
  (10, 'Esquire', 'serif', false, 'MEDICAL', 'PROFESSIONALS', 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?q=80&w=800&auto=format&fit=crop'),
  (20, 'DAZED', 'sans', false, 'EDUCATIONAL', 'PROFESSIONAL', 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?q=80&w=800&auto=format&fit=crop'),
  (30, 'BEHIND THE BLINDS', 'sans', false, 'ATTENDENT', 'ACADEMIC AGENCY', 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?q=80&w=800&auto=format&fit=crop'),
  (40, 'WIO-CY', 'serif', true, 'LEGAL SPHERE', 'TO UNCHART', 'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?q=80&w=800&auto=format&fit=crop'),
  (50, 'Freeding', 'serif', false, 'WELLING GF', 'CONTRACTING PLAIDS', 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?q=80&w=800&auto=format&fit=crop'),
  (60, 'GLASS', 'sans', false, 'STRATEGIC', 'CONSULTING', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=800&auto=format&fit=crop'),
  (70, 'VESTAL', 'serif', false, 'CREATIVE', 'FREELANCE BRAND', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop'),
  (80, 'ELLE', 'sans', false, 'SURGICAL', 'CLINIC PRACTICE', 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?q=80&w=800&auto=format&fit=crop'),
  (90, 'CULTURE', 'sans', true, 'ACADEMIC', 'EXCELLENCE', 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=800&auto=format&fit=crop'),
  (100, '1883', 'serif', false, 'EXECUTIVE', 'BUSINESS COACH', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=800&auto=format&fit=crop')
) as v(sort_order, brand_label, brand_style, highlight, line1, line2, image_url)
where not exists (select 1 from public.portfolio);

insert into public.testimonials (sort_order, quote, author, role)
select * from (values
  (10, 'ub Studio didn''t just build a website; they engineered a complete digital identity that immediately positioned me as a premium choice in my city. My patient inquiries doubled within two months.', 'Dr. Salman Ahmad', 'Orthopedic Surgeon')
) as v(sort_order, quote, author, role)
where not exists (select 1 from public.testimonials);

-- ---------- 5. Apne aap ko admin banayen ----------
-- Pehle Supabase Dashboard > Authentication > Users > "Add user" se apna email + password banayen,
-- phir neeche apna email likh kar yeh akeli statement run karein:
--
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'YOUR_EMAIL@gmail.com'
-- on conflict do nothing;
