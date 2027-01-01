begin;
-- Individual partner access is token-based. The browser portal uses the anon client;
-- signed-in authenticated sessions do not need these token RPCs.
revoke execute on function public.referral_partner_portal_get(text) from authenticated;
revoke execute on function public.referral_partner_request_payout(text,uuid) from authenticated;
grant execute on function public.referral_partner_portal_get(text) to anon;
grant execute on function public.referral_partner_request_payout(text,uuid) to anon;
commit;