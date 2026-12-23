-- نفّذه مرة واحدة في Supabase: SQL Editor ثم Run
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 100),
  contact text not null check (char_length(contact) <= 150),
  title text not null check (char_length(title) <= 150),
  province text not null check (province in ('all','NGZ','GZA','DYB','KYN','RFH')),
  source text not null check (char_length(source) <= 300),
  notes text check (char_length(notes) <= 1000),
  file_path text not null
);

-- الزائر يضيف فقط: لا يقرأ ولا يعدّل ولا يحذف
alter table public.submissions enable row level security;
grant insert on public.submissions to anon;
create policy "visitors can submit" on public.submissions for insert to anon with check (true);

-- مخزن خاص للملفات بحد 20 ميجابايت
insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 20971520);
create policy "visitors can upload" on storage.objects for insert to anon with check (bucket_id = 'submissions');
