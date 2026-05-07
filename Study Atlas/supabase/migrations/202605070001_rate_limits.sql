-- Durable auth rate limiting for Study Atlas.
-- Apply from Supabase Dashboard > SQL Editor or with the Supabase CLI.

create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists rate_limits_reset_at_idx on public.rate_limits(reset_at);

alter table public.rate_limits enable row level security;

create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  ok boolean,
  remaining integer,
  reset_at timestamptz,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_reset_at timestamptz;
begin
  delete from public.rate_limits
  where reset_at <= now() - interval '1 hour';

  insert into public.rate_limits as rate_limits (key, count, reset_at, updated_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds), now())
  on conflict (key) do update set
    count = case
      when rate_limits.reset_at <= now() then 1
      else rate_limits.count + 1
    end,
    reset_at = case
      when rate_limits.reset_at <= now() then now() + make_interval(secs => p_window_seconds)
      else rate_limits.reset_at
    end,
    updated_at = now()
  returning rate_limits.count, rate_limits.reset_at
  into v_count, v_reset_at;

  return query select
    v_count <= p_limit,
    greatest(p_limit - v_count, 0),
    v_reset_at,
    greatest(ceil(extract(epoch from (v_reset_at - now())))::integer, 1);
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
