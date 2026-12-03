-- Admin logs: activity (automatic from the database), errors (sent by the app),
-- Pocket AI (ai_messages_log) and Bank SMS (sms_inbox). Additive only.
create table if not exists public.app_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid, -- no link to auth.users, so deleting a user never fails because of a log line
  kind text not null check (kind in ('activity','error')),
  action text not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists app_logs_kind_time_idx on public.app_logs(kind, created_at desc);
create index if not exists app_logs_user_time_idx on public.app_logs(user_id, created_at desc);
alter table public.app_logs enable row level security;
-- Users can only add their own log lines; nobody reads them directly (admins use admin_logs()).
drop policy if exists app_logs_insert_own on public.app_logs;
create policy app_logs_insert_own on public.app_logs for insert to authenticated
  with check (user_id = auth.uid() and kind in ('activity','error'));

-- Small, safe log line from the app (errors, sign-in). Text is trimmed so nobody can flood it.
create or replace function public.log_event(p_kind text, p_action text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_kind not in ('activity','error') then return; end if;
  -- at most 60 lines a minute per user
  if (select count(*) from public.app_logs where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 60 then return; end if;
  insert into public.app_logs(user_id, kind, action, detail)
  values (auth.uid(), p_kind, left(coalesce(p_action,''), 120), coalesce(p_detail,'{}'::jsonb));
end $$;
revoke all on function public.log_event(text,text,jsonb) from public, anon;
grant execute on function public.log_event(text,text,jsonb) to authenticated;

-- Automatic activity lines when people add, change or delete their data.
create or replace function public.log_row_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb; uid uuid; what text;
begin
  r := to_jsonb(coalesce(new, old));
  uid := nullif(r->>'user_id','')::uuid;
  if uid is null then return null; end if;
  what := case tg_table_name
    when 'transactions' then 'transaction' when 'financial_accounts' then 'account'
    when 'debts' then 'debt' when 'budgets' then 'budget' when 'savings_goals' then 'goal'
    when 'recurring_payments' then 'bill' when 'loans_given' then 'loan' else tg_table_name end;
  begin
    insert into public.app_logs(user_id, kind, action, detail) values (uid, 'activity',
      lower(tg_op) || ' ' || what,
      jsonb_strip_nulls(jsonb_build_object(
        'id', r->>'id',
        'name', coalesce(r->>'description', r->>'name', r->>'person', r->>'category'),
        'type', r->>'type',
        'amount', coalesce(r->>'amount', r->>'original_amount', r->>'target_amount'),
        'date', coalesce(r->>'transaction_date', r->>'month'))));
  exception when others then null; -- a log line must never block saving data
  end;
  return null;
end $$;
revoke all on function public.log_row_activity() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['transactions','financial_accounts','debts','budgets','savings_goals','recurring_payments','loans_given'] loop
    execute format('drop trigger if exists %I on public.%I', t||'_activity_log', t);
    -- account balances change with every transaction, so for accounts only adding and deleting is logged
    execute format('create trigger %I after insert or %s delete on public.%I for each row execute function public.log_row_activity()', t||'_activity_log', case when t='financial_accounts' then '' else 'update or' end, t);
  end loop;
end $$;

-- New account = a "signed up" line.
create or replace function public.log_signup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin insert into public.app_logs(user_id, kind, action, detail) values (new.id, 'activity', 'signed up', '{}'::jsonb);
  exception when others then null; end;
  return null;
end $$;
revoke all on function public.log_signup() from public, anon, authenticated;
drop trigger if exists profiles_signup_log on public.profiles;
create trigger profiles_signup_log after insert on public.profiles for each row execute function public.log_signup();

-- One list for the Admin "Logs" page. Owners and super admins only.
create or replace function public.admin_logs(p_kind text, p_limit int default 100, p_before timestamptz default null, p_q text default null)
returns table(at timestamptz, user_id uuid, who text, action text, detail jsonb)
language plpgsql stable security definer set search_path = public as $$
declare lim int := least(greatest(coalesce(p_limit,100),1),500); q text := nullif(trim(coalesce(p_q,'')),'');
begin
  if not public.is_forma_admin() then raise exception 'Not allowed'; end if;
  if p_kind in ('activity','error') then
    return query select l.created_at, l.user_id, public.pocket_display_name(l.user_id), l.action, l.detail
      from public.app_logs l
      where l.kind = p_kind and (p_before is null or l.created_at < p_before)
        and (q is null or public.pocket_display_name(l.user_id) ilike '%'||q||'%' or l.action ilike '%'||q||'%' or l.detail::text ilike '%'||q||'%')
      order by l.created_at desc limit lim;
  elsif p_kind = 'ai' then
    return query select a.created_at, a.user_id, public.pocket_display_name(a.user_id), coalesce(a.kind,'message'),
        jsonb_build_object('message', a.message, 'drafts', a.drafts)
      from public.ai_messages_log a
      where (p_before is null or a.created_at < p_before)
        and (q is null or public.pocket_display_name(a.user_id) ilike '%'||q||'%' or a.message ilike '%'||q||'%')
      order by a.created_at desc limit lim;
  elsif p_kind = 'sms' then
    return query select s.created_at, s.user_id, public.pocket_display_name(s.user_id), s.status,
        jsonb_strip_nulls(jsonb_build_object('sender', s.sender, 'type', s.txn_type, 'amount', s.amount, 'merchant', s.merchant,
          'read', s.amount is not null, 'body', left(s.body, 160)))
      from public.sms_inbox s
      where (p_before is null or s.created_at < p_before)
        and (q is null or public.pocket_display_name(s.user_id) ilike '%'||q||'%' or s.sender ilike '%'||q||'%' or s.merchant ilike '%'||q||'%')
      order by s.created_at desc limit lim;
  end if;
end $$;
revoke all on function public.admin_logs(text,int,timestamptz,text) from public, anon;
grant execute on function public.admin_logs(text,int,timestamptz,text) to authenticated;

-- Keep 90 days of activity and error lines.
create or replace function public.app_logs_prune()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if random() < 0.01 then begin delete from public.app_logs where created_at < now() - interval '90 days'; exception when others then null; end; end if;
  return null;
end $$;
revoke all on function public.app_logs_prune() from public, anon, authenticated;
drop trigger if exists app_logs_prune_trg on public.app_logs;
create trigger app_logs_prune_trg after insert on public.app_logs for each statement execute function public.app_logs_prune();
