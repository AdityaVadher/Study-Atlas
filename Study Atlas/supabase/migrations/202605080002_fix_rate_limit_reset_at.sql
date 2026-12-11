-- Fix ambiguity between the rate_limits.reset_at column and the function output column.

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
  delete from public.rate_limits rl
  where rl.reset_at <= now() - interval '1 hour';

  insert into public.rate_limits as rl (key, count, reset_at, updated_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds), now())
  on conflict (key) do update set
    count = case
      when rl.reset_at <= now() then 1
      else rl.count + 1
    end,
    reset_at = case
      when rl.reset_at <= now() then now() + make_interval(secs => p_window_seconds)
      else rl.reset_at
    end,
    updated_at = now()
  returning rl.count, rl.reset_at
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
