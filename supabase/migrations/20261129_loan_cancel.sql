-- Cancel a shared friend loan: one side asks, the other agrees, then the loan,
-- its payments and both sides' transactions are removed. Additive only.
alter table public.loans_given add column if not exists cancel_requested_by uuid;
alter table public.loans_given add column if not exists cancel_requested_at timestamptz;

create or replace function public.loan_cancel_request(p_loan uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.loans_given set cancel_requested_by = auth.uid(), cancel_requested_at = now()
   where id = p_loan and friend_id is not null and (user_id = auth.uid() or friend_id = auth.uid());
  if not found then raise exception 'Not found'; end if;
end $$;

create or replace function public.loan_cancel_withdraw(p_loan uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.loans_given set cancel_requested_by = null, cancel_requested_at = null
   where id = p_loan and cancel_requested_by = auth.uid();
end $$;

create or replace function public.loan_cancel_respond(p_loan uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v public.loans_given%rowtype;
begin
  select * into v from public.loans_given where id = p_loan for update;
  if not found or v.cancel_requested_by is null
     or auth.uid() not in (v.user_id, v.friend_id) or auth.uid() = v.cancel_requested_by then
    raise exception 'Not found';
  end if;
  if p_accept then
    delete from public.transactions where loan_given_id = p_loan and user_id in (v.user_id, v.friend_id);
    delete from public.loans_given where id = p_loan; -- loan_payments go with it (cascade)
  else
    update public.loans_given set cancel_requested_by = null, cancel_requested_at = null where id = p_loan;
  end if;
end $$;

create or replace function public.loan_cancel_state()
returns table(id uuid, cancel_requested_by uuid)
language sql stable security definer set search_path = public as $$
  select l.id, l.cancel_requested_by from public.loans_given l
   where l.cancel_requested_by is not null and (l.user_id = auth.uid() or l.friend_id = auth.uid())
$$;

revoke all on function public.loan_cancel_request(uuid), public.loan_cancel_withdraw(uuid), public.loan_cancel_respond(uuid, boolean), public.loan_cancel_state() from public, anon;
grant execute on function public.loan_cancel_request(uuid), public.loan_cancel_withdraw(uuid), public.loan_cancel_respond(uuid, boolean), public.loan_cancel_state() to authenticated;
