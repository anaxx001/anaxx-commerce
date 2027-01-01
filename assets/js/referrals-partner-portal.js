(function(){
"use strict";
var db=window.AnaxxDB&&window.AnaxxDB.getClient(),params=new URLSearchParams(location.search),token=params.get("access")||"",tokenHash="";
var $=function(id){return document.getElementById(id);};
function showMessage(id,text,ok){var e=$(id);e.textContent=text;e.className="portal-message show "+(ok?"ok":"bad");}
function value(id){return ($(id).value||"").trim();}
function hex(buffer){return Array.from(new Uint8Array(buffer)).map(function(b){return b.toString(16).padStart(2,"0");}).join("");}
async function digest(s){if(!window.crypto||!crypto.subtle)throw new Error("Secure browser cryptography is unavailable. Open this link in an updated browser.");return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
function setBusy(id,on,label){var b=$(id);b.disabled=on;b.textContent=on?"Saving…":label;}
function money(amount,currency){try{return new Intl.NumberFormat(undefined,{style:"currency",currency:currency||"NGN",maximumFractionDigits:2}).format(Number(amount||0));}catch(e){return String(currency||"")+" "+Number(amount||0).toLocaleString();}}
function shortDate(value){return value?new Date(value).toLocaleDateString():"—";}
function renderPartnerActivity(data){
 var referrals=Array.isArray(data.referrals)?data.referrals:[],requests=Array.isArray(data.payout_requests)?data.payout_requests:[],payouts=Array.isArray(data.payout_history)?data.payout_history:[],hasProfile=!!data.payout_profile;
 var latest={};requests.forEach(function(r){if(!latest[r.lead_id]||new Date(r.requested_at)>new Date(latest[r.lead_id].requested_at))latest[r.lead_id]=r;});
 var paid={};payouts.forEach(function(p){paid[p.lead_id]=true;});
 function totals(rows,field){var groups={};rows.forEach(function(x){var c=x.currency||"NGN";groups[c]=(groups[c]||0)+Number(x[field]||0);});return Object.keys(groups).sort().map(function(c){return money(groups[c],c);}).join(" · ")||"—";}
 var approved=referrals.filter(function(x){return x.commission_status==="approved"&&!paid[x.id];});
 var earned=referrals.filter(function(x){return Number(x.commission_amount||0)>0;});
 var summary=$("partner-commission-summary");
 if(summary)summary.innerHTML="<strong>"+referrals.length+"</strong> introductions · <strong>"+referrals.filter(function(x){return x.status==="converted";}).length+"</strong> converted · Approved for withdrawal: <strong>"+escapeHtml(totals(approved,"commission_amount"))+"</strong> · Paid: <strong>"+escapeHtml(totals(payouts,"amount"))+"</strong>";
 var activity=$("referral-activity");
 if(activity)activity.innerHTML=referrals.length?'<table class="portal-table"><thead><tr><th>Business</th><th>Submitted</th><th>Stage</th><th>Project fee</th><th>Commission</th><th>Commission status</th><th>Action</th></tr></thead><tbody>'+referrals.map(function(r){
  var req=latest[r.id],isPaid=!!paid[r.id]||r.commission_status==="paid",canRequest=r.status==="converted"&&r.commission_status==="approved"&&!isPaid;
  var action=isPaid?"Paid":(canRequest?(req&&(req.status==="submitted"||req.status==="approved")?"Request "+req.status.replace("_"," "):(!hasProfile?"Register payout details":'<button class="portal-btn" type="button" data-request-payout="'+escapeHtml(r.id)+'">Request payout</button>')):"—");
  var commission=Number(r.commission_amount||0)>0?money(r.commission_amount,r.currency):"—";
  return "<tr><td><strong>"+escapeHtml(r.business_name)+"</strong><small>"+escapeHtml(r.country||"")+"</small></td><td>"+shortDate(r.created_at)+"</td><td>"+escapeHtml(r.status)+"</td><td>"+(Number(r.agreed_project_fee||0)>0?money(r.agreed_project_fee,r.currency):"—")+"</td><td>"+commission+(Number(r.commission_rate||0)>0?"<small>"+Math.round(Number(r.commission_rate)*100)+"%</small>":"")+"</td><td>"+escapeHtml(String(r.commission_status||"not eligible").replace(/_/g," "))+"</td><td>"+action+"</td></tr>";
 }).join("")+"</tbody></table>":'<div class="portal-note">You have not submitted any business introductions yet.</div>';
 var reqBox=$("partner-payout-requests");
 if(reqBox)reqBox.innerHTML=requests.length?'<table class="portal-table"><thead><tr><th>Business</th><th>Amount</th><th>Requested</th><th>Due by</th><th>Status / update</th><th>Completed</th></tr></thead><tbody>'+requests.map(function(r){return "<tr><td>"+escapeHtml(r.business_name)+"</td><td>"+money(r.amount,r.currency)+"</td><td>"+shortDate(r.requested_at)+"</td><td>"+shortDate(r.payout_due_at)+"</td><td>"+escapeHtml(r.status.replace(/_/g," "))+(r.partner_message?"<small>"+escapeHtml(r.partner_message)+"</small>":"")+"</td><td>"+shortDate(r.paid_at)+"</td></tr>";}).join("")+"</tbody></table>":'<div class="portal-note">No payout requests yet. Once a commission is approved and your payout details are registered, you can request it from Referral activity.</div>';
 var history=$("partner-payout-history");
 if(history)history.innerHTML=payouts.length?'<table class="portal-table"><thead><tr><th>Business</th><th>Amount paid</th><th>Date paid</th><th>Reference</th></tr></thead><tbody>'+payouts.map(function(p){return "<tr><td>"+escapeHtml(p.business_name)+"</td><td>"+money(p.amount,p.currency)+"</td><td>"+shortDate(p.paid_at)+"</td><td>"+escapeHtml(p.payment_reference||"—")+"</td></tr>";}).join("")+"</tbody></table>":'<div class="portal-note">No completed payouts have been recorded yet.</div>';
}
async function requestPayout(leadId){
 var button=document.querySelector('[data-request-payout="' + String(leadId) + '"]');
 if(button){button.disabled=true;button.textContent="Submitting…";}
 try{
  var r=await db.rpc("referral_partner_request_payout",{p_token_hash:tokenHash,p_lead_id:leadId});
  if(r.error)throw r.error;
 }catch(e){
  showMessage("partner-payout-request-message",e.message||"We couldn't submit this payout request.",false);
  if(button&&button.isConnected){button.disabled=false;button.textContent="Request payout";}
  return;
 }
 showMessage("partner-payout-request-message","Your payout request has been submitted. Anaxx Commerce will review it and update its status here.",true);
 try{
  var fresh=await db.rpc("referral_partner_portal_get",{p_token_hash:tokenHash});
  if(fresh.error)throw fresh.error;
  renderPartnerActivity(fresh.data||{});
 }catch(refreshError){
  if(window.console)console.warn("Payout request was submitted, but the portal activity could not be refreshed:",refreshError);
  if(button&&button.isConnected){button.disabled=false;button.textContent="Request payout";}
 }
}
async function init(){
 try{
  if(!token||!/^[a-f0-9]{64}$/i.test(token))throw new Error("Invalid link.");
  if(!db)throw new Error("The portal is temporarily unavailable.");
  tokenHash=await digest(token.toLowerCase());
  var r=await db.rpc("referral_partner_portal_get",{p_token_hash:tokenHash});
  if(r.error)throw r.error;
  var data=r.data||{},p=data.partner||{};
  renderPartnerActivity(data);
  $("portal-loading").classList.add("portal-hidden");$("portal-content").classList.remove("portal-hidden");document.querySelectorAll("[data-portal-page]").forEach(function(el){el.setAttribute("data-portal-active",el.getAttribute("data-portal-page")==="overview"?"true":"false");});$("portal-content").addEventListener("click",function(e){var request=e.target.closest("[data-request-payout]");if(request){requestPayout(request.getAttribute("data-request-payout"));return;}var tab=e.target.closest("[data-portal-tab]");if(!tab)return;var page=tab.getAttribute("data-portal-tab");document.querySelectorAll("[data-portal-tab]").forEach(function(b){b.classList.toggle("active",b===tab);});document.querySelectorAll("[data-portal-page]").forEach(function(el){el.setAttribute("data-portal-active",el.getAttribute("data-portal-page")===page?"true":"false");});});
  $("partner-name").textContent="Welcome, "+p.full_name;
  $("partner-code").textContent="Referral code: "+p.referral_code;
  $("partner-rate").textContent="Commission: "+Math.round(Number(p.commission_rate)*100)+"%";
  $("partner-state").textContent="Status: "+p.status;
  if(p.status!=="active"){var n=$("partner-status-note");n.textContent="Your partner account is paused. You can update your payout details, but new business introductions are currently disabled.";n.classList.remove("portal-hidden");n.classList.add("paused");$("lead-submit").disabled=true;}
  var profile=data.payout_profile;
  if(profile){$("payout-summary").innerHTML="<strong>Saved payout profile:</strong><br>"+escapeHtml(profile.provider_name)+" · "+escapeHtml(profile.payout_method==="bank"?"Bank account":profile.payout_method==="mobile_money"?"Mobile money":"Payment platform")+"<br>"+escapeHtml(profile.country)+" · "+escapeHtml(profile.currency)+"<br>Account holder: "+escapeHtml(profile.account_holder_name)+"<br><small>Updated "+new Date(profile.updated_at).toLocaleString()+". Full account details are protected and not shown here.</small>";$("pay-country").value=profile.country||"";$("pay-method").value=profile.payout_method||"bank";$("pay-provider").value=profile.provider_name||"";$("pay-holder").value=profile.account_holder_name||"";$("pay-currency").value=profile.currency||"";}
  $("lead-form").addEventListener("submit",submitLead);$("payout-form").addEventListener("submit",savePayout);
 }catch(e){$("portal-loading").classList.add("portal-hidden");$("portal-invalid").classList.remove("portal-hidden");$("portal-invalid").querySelector("p").textContent=e.message||"This private link is unavailable.";}
}
function escapeHtml(s){return String(s||"").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
async function submitLead(e){
 e.preventDefault();if(!$("lead-consent").checked){showMessage("lead-message","Confirm that the business has agreed to be contacted.",false);return;}
 setBusy("lead-submit",true,"Submit introduction");
 try{
  var payload={business_name:value("lead-business"),contact_name:value("lead-contact"),country:value("lead-country"),email:value("lead-email"),whatsapp:value("lead-whatsapp"),website:value("lead-website"),notes:value("lead-notes"),contact_permission_confirmed:true};
  var r=await db.rpc("referral_partner_submit_lead",{p_token_hash:tokenHash,p_payload:payload});if(r.error)throw r.error;
  $("lead-form").reset();showMessage("lead-message","Your introduction has been submitted successfully. Anaxx Commerce will review it and handle the follow-up.",true);
  try{var fresh=await db.rpc("referral_partner_portal_get",{p_token_hash:tokenHash});if(fresh.error)throw fresh.error;renderPartnerActivity(fresh.data||{});}catch(refreshError){if(window.console)console.warn("Introduction was submitted, but partner activity could not be refreshed:",refreshError);}
 }catch(e2){showMessage("lead-message",e2.message||"We couldn't submit this introduction.",false);}
 finally{setBusy("lead-submit",false,"Submit introduction");}
}
async function savePayout(e){
 e.preventDefault();setBusy("payout-submit",true,"Save payout details");
 try{
  var currency=value("pay-currency").toUpperCase(),country=value("pay-country").toUpperCase(),method=value("pay-method");if(["NGN","KES","GHS","AED","SAR","USD","EUR","ZAR"].indexOf(currency)<0)throw new Error("Choose one of the supported payout currencies.");if(["NG","KE","GH","AE","SA","ZA"].indexOf(country)<0)throw new Error("Choose one of the supported countries.");
  var payload={country:country,payout_method:method,provider_name:value("pay-provider"),account_holder_name:value("pay-holder"),account_identifier:value("pay-identifier"),currency:currency,bank_code:method==="bank"?value("pay-bank-code"):"",swift_bic:method==="bank"?value("pay-swift"):"",additional_instructions:value("pay-notes")};
  var r=await db.rpc("referral_partner_save_payout_profile",{p_token_hash:tokenHash,p_payload:payload});if(r.error)throw r.error;
  $("pay-identifier").value="";showMessage("payout-message","Your payout details have been securely saved. The full account identifier is hidden from this portal after submission.",true);
  $("payout-summary").textContent="Payout profile saved. Updated "+new Date().toLocaleString()+".";
  var refreshed=await db.rpc("referral_partner_portal_get",{p_token_hash:tokenHash});if(!refreshed.error)renderPartnerActivity(refreshed.data||{});
 }catch(e2){showMessage("payout-message",e2.message||"We couldn't save your payout details.",false);}
 finally{setBusy("payout-submit",false,"Save payout details");}
}
init();
})();