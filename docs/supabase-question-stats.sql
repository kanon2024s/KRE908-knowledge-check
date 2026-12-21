-- みんなの正答率機能用のテーブルとビュー
-- Supabaseダッシュボードの SQL Editor で、このファイルの中身をそのまま実行してください。

create table if not exists public.question_results (
  id bigint generated always as identity primary key,
  question_id integer not null,
  is_correct boolean not null,
  difficulty text,
  anonymous_id text,
  created_at timestamptz not null default now()
);

alter table public.question_results enable row level security;

-- 匿名ユーザー（anonキー）からの記録と読み取りを許可する
drop policy if exists "anon can insert question_results" on public.question_results;
create policy "anon can insert question_results"
  on public.question_results
  for insert
  to anon
  with check (true);

drop policy if exists "anon can select question_results" on public.question_results;
create policy "anon can select question_results"
  on public.question_results
  for select
  to anon
  using (true);

-- 問題ごとの集計ビュー（アプリはこちらを読む）
create or replace view public.question_stats as
select
  question_id,
  count(*)::bigint as total,
  sum(case when is_correct then 1 else 0 end)::bigint as correct
from public.question_results
group by question_id;
