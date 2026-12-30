create or replace function public.enforce_referral_founding_allocation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_limit integer; v_count integer;
begin
 if new.commission_rate < 0.30 and new.is_founding_partner then new.is_founding_partner:=false; end if;
 if new.is_founding_partner and new.status in ('active','paused') then
  select coalesce(founding_partner_limit,10) into v_limit
  from public.referral_programme_settings where id=1 for update;
  v_limit:=coalesce(v_limit,10);
  select count(*) into v_count from public.referrers
  where is_founding_partner is true and status in ('active','paused') and id is distinct from new.id;
  if v_count>=v_limit then
   raise exception 'The founding-partner allocation is full. Increase the limit or approve this applicant as a standard partner.';
  end if;
 end if;
 return new;
end; $$;