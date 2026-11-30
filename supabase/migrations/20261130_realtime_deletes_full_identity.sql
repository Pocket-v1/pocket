-- Realtime delete events must carry user_id so the per-user filter matches them;
-- without this, a row deleted on one device stays visible on the others.
alter table public.transactions replica identity full;
alter table public.financial_accounts replica identity full;
alter table public.debts replica identity full;
alter table public.budgets replica identity full;
alter table public.savings_goals replica identity full;
alter table public.recurring_payments replica identity full;
alter table public.sms_inbox replica identity full;
