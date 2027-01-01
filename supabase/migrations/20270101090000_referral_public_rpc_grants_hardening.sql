-- These partner-facing RPCs are called from public pages with the anon key.
-- Their own high-entropy portal token is the authorization credential.
-- Signed-in users do not need a second execution path.
revoke execute on function public.referral_partner_portal_get(text) from authenticated;
revoke execute on function public.referral_partner_save_payout_profile(text, jsonb) from authenticated;
revoke execute on function public.referral_partner_submit_lead(text, jsonb) from authenticated;
revoke execute on function public.referral_code_is_active(text) from authenticated;

-- Agreement documents are intentionally public; retain anon access but remove
-- the unnecessary authenticated grant.
revoke execute on function public.get_active_business_partner_agreement() from authenticated;
revoke execute on function public.get_active_referral_agreement() from authenticated;
