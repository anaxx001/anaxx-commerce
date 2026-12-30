-- Record the agreement acceptance timestamp using the database clock.
create or replace function public.validate_referral_application_agreement()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_body text;
begin
 select body into v_body from public.referral_agreement_versions where version=new.agreement_version and is_active=true;
 if v_body is null or new.agreement_text_snapshot is distinct from v_body or new.agreement_accepted_at is null or new.agreement_accepted_at>now() then
  raise exception 'You must review and accept the current Referral Partner Agreement before applying.';
 end if;
 new.agreement_accepted_at:=now();
 return new;
end;
$$;
revoke all on function public.validate_referral_application_agreement() from public;
