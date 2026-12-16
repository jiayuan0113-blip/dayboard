-- Dayboard 同步表：每个用户一行，整份数据存成 JSON。
-- 在 Supabase 控制台 SQL Editor 里整段执行一次即可。
create table if not exists public.dayboard_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  device     text,
  updated_at timestamptz not null default now()
);

alter table public.dayboard_state enable row level security;

-- 只能读写自己的那一行
drop policy if exists "own row" on public.dayboard_state;
create policy "own row" on public.dayboard_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 打开实时推送，另一台设备改了这边秒同步
alter publication supabase_realtime add table public.dayboard_state;
