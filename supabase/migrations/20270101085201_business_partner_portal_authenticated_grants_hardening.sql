-- Restrict token-based business partner portal RPCs to the anonymous role.
-- Partners authenticate with high-entropy private links, not Supabase user sessions.
-- Keep anon EXECUTE because the public partner portal calls these RPCs without login.
-- Remove authenticated EXECUTE because signed-in users do not need this alternate access path.

revoke execute on function public.business_partner_portal_get(text) from authenticated;
revoke execute on function public.business_partner_request_payout(text, uuid) from authenticated;
revoke execute on function public.business_partner_save_payout_profile(text, jsonb) from authenticated;
revoke execute on function public.business_partner_submit_referral(text, jsonb) from authenticated;
