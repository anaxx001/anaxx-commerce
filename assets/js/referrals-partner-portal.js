(function(){
"use strict";
var db=window.AnaxxDB&&window.AnaxxDB.getClient(),params=new URLSearchParams(location.search),token=params.get("access")||"",tokenHash="";
var $=function(id){return document.getElementById(id);};
function showMessage(id,text,ok){var e=$(id);e.textContent=text;e.className="portal-message show "+(ok?"ok":"bad");}
function value(id){return ($(id).value||"").trim();}
function hex(buffer){return Array.from(new Uint8Array(buffer)).map(function(b){return b.toString(16).padStart(2,"0");}).join("");}
async function digest(s){if(!window.crypto||!crypto.subtle)throw new Error("Secure browser cryptography is unavailable. Open this link in an updated browser.");return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
function setBusy(id,on,label){var b=$(id);b.disabled=on;b.textContent=on?"Saving…":label;}
async function init(){
 try{
  if(!token||!/^[a-f0-9]{64}$/i.test(token))throw new Error("Invalid link.");
  if(!db)throw new Error("The portal is temporarily unavailable.");
  tokenHash=await digest(token.toLowerCase());
  var r=await db.rpc("referral_partner_portal_get",{p_token_hash:tokenHash});
  if(r.error)throw r.error;
  var data=r.data||{},p=data.partner||{};
  $("portal-loading").classList.add("portal-hidden");$("portal-content").classList.remove("portal-hidden");document.querySelectorAll("[data-portal-page]").forEach(function(el){el.setAttribute("data-portal-active",el.getAttribute("data-portal-page")==="overview"?"true":"false");});$("portal-content").addEventListener("click",function(e){var tab=e.target.closest("[data-portal-tab]");if(!tab)return;var page=tab.getAttribute("data-portal-tab");document.querySelectorAll("[data-portal-tab]").forEach(function(b){b.classList.toggle("active",b===tab);});document.querySelectorAll("[data-portal-page]").forEach(function(el){el.setAttribute("data-portal-active",el.getAttribute("data-portal-page")===page?"true":"false");});});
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
 }catch(e2){showMessage("payout-message",e2.message||"We couldn't save your payout details.",false);}
 finally{setBusy("payout-submit",false,"Save payout details");}
}
init();
})();