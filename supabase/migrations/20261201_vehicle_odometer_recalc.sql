-- When a fuel or service entry is deleted (or its odometer changed), set the vehicle's
-- current odometer back to the highest reading still recorded (never below the start reading).
create or replace function public.vehicle_recalc_odometer(p_vehicle uuid)
returns void language sql security definer set search_path = public as $$
  update public.vehicles v set current_odometer = greatest(
    coalesce(v.initial_odometer,0),
    coalesce((select max(odometer) from public.vehicle_fuel_logs where vehicle_id = v.id),0),
    coalesce((select max(odometer) from public.vehicle_service_records where vehicle_id = v.id),0))
  where v.id = p_vehicle;
$$;
revoke all on function public.vehicle_recalc_odometer(uuid) from public, anon, authenticated;

create or replace function public.vehicle_odometer_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.vehicle_recalc_odometer(old.vehicle_id);
  return null;
end $$;

drop trigger if exists vehicle_fuel_logs_odometer_recalc on public.vehicle_fuel_logs;
create trigger vehicle_fuel_logs_odometer_recalc after delete or update of odometer, vehicle_id on public.vehicle_fuel_logs
  for each row execute function public.vehicle_odometer_after_change();
drop trigger if exists vehicle_service_odometer_recalc on public.vehicle_service_records;
create trigger vehicle_service_odometer_recalc after delete or update of odometer, vehicle_id on public.vehicle_service_records
  for each row execute function public.vehicle_odometer_after_change();
