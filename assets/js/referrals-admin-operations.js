(function(){
"use strict";
var db=null,view=null,referralView=null,settings=null,partners=[],profiles=[],apps=[],observer=null;
var $=function(s,r){return (r||document).querySelector(s);},all=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function toast(s){var t=$("#toast");if(t){t.textContent=s;t.classList.add("show");setTimeout(function(){t.classList.remove("show");},3500);}}
function hex(b){return Array.from(new Uint8Array(b)).map(function(x){return x.toString(16).padStart(2,"0");}).join("");}
async function hash(s){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
function randomToken(){var b=new Uint8Array(32);crypto.getRandomValues(b);return hex(b);}
function normalPhone(s){var p=String(s||"").replace(/\D/g,"");if(p.charAt(0)==="0")p="234"+p.slice(1);return p;}
function date(s){return s?new Date(s).toLocaleString():"—";}
function portalBase(){var u=String(settings&&settings.private_portal_base_url||"https://anaxx-commerce.pages.dev/referrals/partner/").trim();if(!/^https:\/\//i.test(u))throw new Error("Private portal base URL must begin with https://");return u.endsWith("/")?u:u+"/";}
function modal(title,body,actions){var old=$("#ref-ops-modal");if(old)old.remove();var w=document.createElement("div");w.id="ref-ops-modal";w.className="ref-modal-backdrop";w.innerHTML='<section class="ref-modal" role="dialog" aria-modal="true"><div class="ref-modal-head"><div><span class="ref-modal-kicker">ANAXX COMMERCE · PARTNER RELATIONS</span><h3>'+esc(title)+'</h3></div><button type="button" class="ref-modal-close" data-ops-close aria-label="Close">×</button></div><div class="ref-ops-modal-body">'+body+'</div><div class="ref-modal-actions">'+(actions||'<button type="button" class="btn btn-outline" data-ops-close>Close</button>')+'</div></section>';document.body.appendChild(w);w.addEventListener("click",function(e){if(e.target===w||e.target.closest("[data-ops-close]"))w.remove();});return w;}
function style(){if($("#ref-ops-style"))return;var s=document.createElement("style");s.id="ref-ops-style";s.textContent=".ref-ops-panel{margin-top:18px}.ref-ops-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px;padding:18px}.ref-ops-card{border:1px solid var(--line);border-radius:13px;padding:16px;background:var(--surface-2);min-width:0}.ref-ops-card h4{margin:0 0 7px;font-size:1rem}.ref-ops-card p{margin:0 0 12px;color:var(--muted);font-size:.8rem;line-height:1.5}.ref-ops-field{display:grid;gap:6px;margin:11px 0}.ref-ops-field label{font-size:.78rem;font-weight:700}.ref-ops-field input,.ref-ops-field textarea,.ref-ops-field select{width:100%;box-sizing:border-box;min-height:40px;padding:9px 11px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit;font-size:.84rem}.ref-ops-field textarea{min-height:86px;resize:vertical}.ref-ops-wide{grid-column:1/-1}.ref-ops-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}.ref-ops-table{width:100%;border-collapse:collapse;font-size:.8rem}.ref-ops-table th,.ref-ops-table td{padding:10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}.ref-ops-table th{font-size:.68rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}.ref-ops-table-wrap{overflow:auto}.ref-ops-muted{font-size:.74rem;color:var(--muted);display:block;margin-top:3px}.ref-ops-modal-body{font-size:.86rem;line-height:1.6}.ref-ops-token{display:block;overflow-wrap:anywhere;padding:12px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);font-family:monospace;font-size:.8rem}.ref-ops-help{font-size:.75rem;color:var(--muted);line-height:1.5}.ref-ops-status{display:inline-block;border:1px solid var(--line);border-radius:99px;padding:3px 8px;font-size:.7rem;color:var(--muted)}@media(max-width:760px){.ref-ops-grid{grid-template-columns:1fr;padding:12px}.ref-ops-wide{grid-column:auto}.ref-ops-table{min-width:680px}}";document.head.appendChild(s);}
function install(){
 if(!db)db=window.AnaxxDB&&window.AnaxxDB.getClient();if(!db)return;
 referralView=$("#view-referrals");
 var sidebar=$(".sidebar-scroll"),main=$(".admin-shell .main");
 if(!sidebar||!main)return;
 var referralNav=$("#nav-referrals");
 if(referralNav&&!$("#nav-partner-operations")){
  var nav=document.createElement("button");nav.type="button";nav.className="nav-btn";nav.id="nav-partner-operations";nav.setAttribute("data-view","partner-operations");
  nav.innerHTML='<span class="nav-ico" aria-hidden="true">⚙</span><span class="nav-txt">Affiliate Programme</span>';
  referralNav.insertAdjacentElement("afterend",nav);
 }
 view=$("#view-partner-operations");
 if(!view){
  view=document.createElement("section");view.className="view";view.id="view-partner-operations";view.style.display="none";
  view.innerHTML='<div class="toolbar"><div><h2 style="margin:0">Affiliate Programme</h2><p class="hint">Manage individual affiliate applications, participants, referral codes, commissions, agreements and payouts.</p><small class="hint" id="partner-ops-last-refresh">Not refreshed yet</small></div></div>';
  main.appendChild(view);
 }
 var opsNav=$("#nav-partner-operations");
 if(opsNav&&opsNav.dataset.bound!=="1"){
  opsNav.dataset.bound="1";
  opsNav.addEventListener("click",function(){
   all(".view").forEach(function(v){v.style.display=v===view?"":"none";});
   all(".nav-btn[data-view]").forEach(function(b){b.classList.toggle("active",b.id==="nav-partner-operations");});
   var title=$("#view-title");if(title)title.textContent="Partner Operations";
   $("#sidebar").classList.remove("open");
   refresh().catch(function(e){toast("Could not load partner operations: "+e.message);});
  });
 }
 if($("#ref-ops-panel"))return;
 style();
 var panel=document.createElement("section");panel.id="ref-ops-panel";panel.className="panel ref-ops-panel";
 panel.innerHTML='<div class="panel-head"><div><h3>Partner operations</h3><p class="hint">Private portal access, payout registration and programme-wide settings.</p></div><button type="button" class="btn btn-outline btn-sm" id="ref-ops-refresh">Refresh operations</button></div><div class="ref-ops-grid"><section class="ref-ops-card"><h4>Programme settings</h4><p>Manage the Partner Relations contact, partner message templates, private portal address and founding-partner allocation.</p><form id="ref-ops-settings"><div class="ref-ops-field"><label for="ops-relations-name">Contact display name</label><input id="ops-relations-name" maxlength="100"></div><div class="ref-ops-field"><label for="ops-relations-phone">Partner Relations WhatsApp number</label><input id="ops-relations-phone" maxlength="40" placeholder="International format, e.g. 234…"></div><div class="ref-ops-field"><label for="ops-portal-base">Private portal base URL</label><input id="ops-portal-base" type="url" required></div><div class="ref-ops-field"><label for="ops-founding-limit">Founding partner limit</label><input id="ops-founding-limit" type="number" min="0" max="500" step="1" required></div><div class="ref-ops-field"><label for="ops-approval-template">Approval / onboarding message</label><textarea id="ops-approval-template"></textarea><span class="ref-ops-help">Placeholders: {{name}}, {{rate}}, {{code}}, {{portal_url}}</span></div><div class="ref-ops-field"><label for="ops-commission-template">Commission notification template</label><textarea id="ops-commission-template"></textarea><span class="ref-ops-help">Placeholders: {{name}}, {{amount}}, {{currency}}, {{status}}</span></div><div class="ref-ops-actions"><button class="btn btn-primary" type="submit">Save programme settings</button></div><div id="ops-settings-message" class="ref-ops-help" role="status"></div></form></section><section class="ref-ops-card"><h4>Issue or replace a partner portal link</h4><p>Each link is a private bearer credential. Replacing it immediately revokes the previous link. Share it only with the approved partner.</p><form id="ref-ops-link-form"><div class="ref-ops-field"><label for="ops-partner-select">Approved partner</label><select id="ops-partner-select" required><option value="">Select a partner</option></select></div><div class="ref-ops-actions"><button class="btn btn-primary" type="submit">Generate private portal link</button></div></form><div class="ref-ops-help" style="margin-top:10px">The partner uses this same portal to submit business introductions and register or update bank, mobile-money or supported digital-wallet payout details.</div></section><section class="ref-ops-card"><h4>Message an approved partner</h4><p>Prepare a direct WhatsApp message to a selected partner. This uses their saved WhatsApp number; the Partner Relations contact number is optional and is not required to send a message.</p><form id="ops-direct-message"><div class="ref-ops-field"><label for="ops-message-partner">Partner</label><select id="ops-message-partner" required><option value="">Select a partner</option></select></div><div class="ref-ops-field"><label for="ops-message-body">Message</label><textarea id="ops-message-body" maxlength="4000" required placeholder="Write your message to this partner…"></textarea></div><div class="ref-ops-actions"><button class="btn btn-primary" type="submit">Open WhatsApp message</button></div></form></section><section class="ref-ops-card ref-ops-wide"><h4>Partner payout profiles</h4><p>Account identifiers are masked in this list. Open an individual record to view the complete payout instructions.</p><div class="ref-ops-table-wrap"><table class="ref-ops-table"><thead><tr><th>Partner</th><th>Partner status</th><th>Payout registration</th><th>Country</th><th>Method / provider</th><th>Currency</th><th>Account</th><th>Updated</th><th></th></tr></thead><tbody id="ops-payout-body"><tr><td colspan="9">Loading…</td></tr></tbody></table></div></section><section class="ref-ops-card"><h4>Commission notification</h4><p>Prepare a WhatsApp update for a partner when a commission is approved or paid. The console will not send it automatically.</p><form id="ops-commission-notice"><div class="ref-ops-field"><label for="ops-commission-partner">Partner</label><select id="ops-commission-partner" required><option value="">Select a partner</option></select></div><div class="ref-ops-field"><label for="ops-commission-amount">Commission amount</label><input id="ops-commission-amount" type="number" min="0.01" step="0.01" required></div><div class="ref-ops-field"><label for="ops-commission-currency">Currency</label><select id="ops-commission-currency" required><option value="NGN">NGN</option><option value="KES">KES</option><option value="GHS">GHS</option><option value="AED">AED</option><option value="SAR">SAR</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="ZAR">ZAR</option></select></div><div class="ref-ops-field"><label for="ops-commission-status">Notification status</label><select id="ops-commission-status"><option value="approved">Approved for payout</option><option value="paid">Paid</option></select></div><div class="ref-ops-actions"><button class="btn btn-primary" type="submit">Prepare WhatsApp message</button></div></form></section><section class="ref-ops-card ref-ops-wide"><h4>Agreement acceptance register</h4><p>A compact audit trail of who accepted the agreement, their contact details, the version accepted and the acceptance time. The exact agreement text is available on demand.</p><div class="ref-ops-table-wrap"><table class="ref-ops-table"><thead><tr><th>Partner</th><th>Contact</th><th>Agreement</th><th>Accepted at</th><th>Typed signature</th><th>Evidence</th></tr></thead><tbody id="ops-agreement-body"><tr><td colspan="6">Loading…</td></tr></tbody></table></div></section></div>';
 view.appendChild(panel);
 $("#ref-ops-refresh").addEventListener("click",function(){refresh().catch(function(e){toast(e.message);});});
 $("#ref-ops-settings").addEventListener("submit",saveSettings);
 $("#ref-ops-link-form").addEventListener("submit",issueLink);
 $("#ops-commission-notice").addEventListener("submit",sendCommissionNotice);
 $("#ops-direct-message").addEventListener("submit",sendDirectMessage);
 panel.addEventListener("click",function(e){var b=e.target.closest("[data-ops-view-payout]");if(b)showPayout(b.dataset.opsViewPayout);});
 document.addEventListener("click",function(e){var b=e.target.closest("[data-ops-partner-link]");if(b){var sel=$("#ops-partner-select");if(sel){sel.value=b.dataset.opsPartnerLink;$("#ref-ops-link-form").scrollIntoView({behavior:"smooth",block:"center"});}}});
 refresh().catch(function(e){$("#ops-settings-message").textContent="Could not load partner operations: "+e.message;});
}
async function refresh(){
 var res=await Promise.all([
  db.from("referral_programme_settings").select("*").eq("id",1).maybeSingle(),
  db.from("referrers").select("id,full_name,email,whatsapp,country,referral_code,commission_rate,is_founding_partner,status").order("created_at",{ascending:false}),
  db.from("referral_partner_payout_profiles").select("*").order("updated_at",{ascending:false}),
  db.from("referrers").select("id,full_name,email,whatsapp,country,agreement_version,agreement_accepted_at,agreement_text_snapshot,agreement_signature").order("created_at",{ascending:false})
 ]);
 ["programme settings","partners","payout profiles","partner agreement records"].forEach(function(n,i){if(res[i].error)throw new Error(n+": "+res[i].error.message);});
 settings=res[0].data||{id:1,partner_relations_whatsapp:"",partner_relations_display_name:"Anaxx Commerce — Partner Relations",private_portal_base_url:"https://anaxx-commerce.pages.dev/referrals/partner/",founding_partner_limit:10,approval_message_template:"Congratulations, {{name}}! Your application to join the Anaxx Commerce Referral Programme has been approved. Your commission rate is {{rate}}%. Your referral code is {{code}}. Your private partner portal: {{portal_url}}. Use the portal to submit introductions and register your payout details.",commission_message_template:"Hello {{name}}, your referral commission of {{amount}} {{currency}} {{status}}. Please contact Partner Relations if you have any questions."};
 partners=res[1].data||[];profiles=res[2].data||[];apps=(res[3].data||[]).filter(function(a){return !!a.agreement_accepted_at;});
 $("#ops-relations-name").value=settings.partner_relations_display_name||"";$("#ops-relations-phone").value=settings.partner_relations_whatsapp||"";$("#ops-portal-base").value=settings.private_portal_base_url||"";$("#ops-founding-limit").value=settings.founding_partner_limit==null?10:settings.founding_partner_limit;$("#ops-approval-template").value=settings.approval_message_template||"";$("#ops-commission-template").value=settings.commission_message_template||"";
 $("#ops-partner-select").innerHTML='<option value="">Select a partner</option>'+partners.filter(function(p){return p.status==="active"||p.status==="paused";}).map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.full_name)+' · '+esc(p.referral_code)+' · '+esc(p.status)+'</option>';}).join("");
 var partnerOptions='<option value="">Select a partner</option>'+partners.filter(function(p){return p.status!=="removed";}).map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.full_name)+' · '+esc(p.referral_code)+'</option>';}).join("");
 $("#ops-commission-partner").innerHTML=partnerOptions;
 $("#ops-message-partner").innerHTML=partnerOptions;
 renderPayouts();renderAgreements();var stamp=$("#partner-ops-last-refresh");if(stamp)stamp.textContent="Last checked "+new Date().toLocaleTimeString();
}
function renderPayouts(){
 var body=$("#ops-payout-body");if(!partners.length){body.innerHTML='<tr><td colspan="9">No approved partners yet.</td></tr>';return;}
 body.innerHTML=partners.map(function(r){
  var p=profiles.filter(function(x){return x.referrer_id===r.id;})[0],account=p?String(p.account_identifier||""):"";
  return '<tr><td><strong>'+esc(r.full_name)+'</strong><span class="ref-ops-muted">'+esc(r.email||"")+'</span></td><td>'+esc(r.status)+'</td><td><span class="ref-ops-status" style="'+(p?'color:var(--ok)':'color:var(--warn)')+'">'+(p?'Complete':'Incomplete')+'</span></td><td>'+esc(p?p.country:(r.country||"—"))+'</td><td>'+esc(p?(p.payout_method==="bank"?"Bank":p.payout_method==="mobile_money"?"Mobile money":"Payment platform")+" · "+p.provider_name:"—")+'</td><td>'+esc(p?p.currency:"—")+'</td><td>'+esc(p?"•••• "+account.slice(-4):"—")+'</td><td>'+esc(p?date(p.updated_at):"—")+'</td><td>'+(p?'<button class="btn btn-outline btn-sm" type="button" data-ops-view-payout="'+esc(p.id)+'">View details</button>':'—')+'</td></tr>';
 }).join("");
}
function renderAgreements(){
 var body=$("#ops-agreement-body");if(!apps.length){body.innerHTML='<tr><td colspan="6">No partner agreement records yet.</td></tr>';return;}
 body.innerHTML=apps.map(function(a){return '<tr><td><strong>'+esc(a.full_name)+'</strong><span class="ref-ops-muted">'+esc(a.country||"Country not specified")+'</span></td><td>'+esc(a.email)+'<span class="ref-ops-muted">'+esc(a.whatsapp||"No WhatsApp number")+'</span></td><td>'+esc(a.agreement_version||"Not recorded")+'<span class="ref-ops-muted">'+(a.agreement_text_snapshot?"Acceptance recorded":"Agreement text unavailable") +'</span></td><td>'+date(a.agreement_accepted_at)+'</td><td><strong>'+(a.agreement_signature?esc(a.agreement_signature):'<span class="ref-ops-muted">Legacy record · no typed signature</span>')+'</strong></td><td>'+(a.agreement_text_snapshot?'<button type="button" class="btn btn-outline btn-sm" data-ops-view-agreement="'+esc(a.id)+'">View accepted terms</button>':"—")+'</td></tr>';}).join("");
}
async function saveSettings(e){
 e.preventDefault();var btn=$('button[type="submit"]',e.currentTarget);btn.disabled=true;btn.textContent="Saving…";
 try{
  var base=$("#ops-portal-base").value.trim();if(!/^https:\/\//i.test(base))throw new Error("Portal URL must use HTTPS.");
  var limit=Number($("#ops-founding-limit").value);if(!Number.isInteger(limit)||limit<0||limit>500)throw new Error("Founding partner limit must be a whole number between 0 and 500.");
  var relationsPhone=$("#ops-relations-phone").value.trim(),relationsDigits=normalPhone(relationsPhone);if(relationsPhone&&(relationsDigits.length<10||relationsDigits.length>15))throw new Error("Enter a valid international Partner Relations WhatsApp number, or leave it blank to use the default Anaxx number.");
  var row={id:1,partner_relations_display_name:$("#ops-relations-name").value.trim()||"Anaxx Commerce — Partner Relations",partner_relations_whatsapp:relationsPhone,private_portal_base_url:base.endsWith("/")?base:base+"/",founding_partner_limit:limit,approval_message_template:$("#ops-approval-template").value.trim(),commission_message_template:$("#ops-commission-template").value.trim(),updated_at:new Date().toISOString()};
  var q=await db.from("referral_programme_settings").upsert(row,{onConflict:"id"});if(q.error)throw q.error;settings=row;$("#ops-settings-message").textContent="Programme settings saved.";toast("Programme settings saved.");
 }catch(e2){$("#ops-settings-message").textContent=e2.message||"Settings could not be saved.";}
 finally{btn.disabled=false;btn.textContent="Save programme settings";}
}
function applyTemplate(t,p){var values={name:p.name||"",commission:p.commission||p.rate||"",rate:p.rate||p.commission||"",code:p.code||"",portal_url:p.portal_url||"",amount:p.amount||"",currency:p.currency||"",status:p.status||""};return String(t||"").replace(/\{\{(name|rate|commission|code|portal_url|amount|currency|status)\}\}|\[(name|rate|commission|code|portal_url|amount|currency|status)\]/gi,function(_,a,b){return values[String(a||b).toLowerCase()]||"";});}
async function issueLink(e){
 e.preventDefault();var id=$("#ops-partner-select").value,p=partners.filter(function(x){return x.id===id;})[0];if(!p){toast("Select a partner first.");return;}
 var btn=$('button[type="submit"]',e.currentTarget);btn.disabled=true;btn.textContent="Generating…";
 try{
  if(!crypto||!crypto.subtle)throw new Error("Secure browser cryptography is unavailable.");
  var token=randomToken(),tokenHash=await hash(token);
  var q=await db.rpc("admin_issue_referrer_portal_token",{p_referrer_id:p.id,p_token_hash:tokenHash});if(q.error)throw q.error;
  var url=portalBase()+"?access="+token;
  var msg=applyTemplate(settings.approval_message_template,{name:p.full_name,rate:String(Math.round(Number(p.commission_rate)*100)),code:p.referral_code,portal_url:url});
  msg=msg+"\n\nANAXX COMMERCE";
  var phone=normalPhone(p.whatsapp),wa=phone.length>=10?"https://wa.me/"+phone+"?text="+encodeURIComponent(msg):"";
  var w=modal("Private partner link issued",'<p><strong>'+esc(p.full_name)+'</strong> can use this link to submit referrals and register payout details.</p><p class="ref-ops-help">The previous private link, if any, has now been revoked. Copy and send this new link securely. It will not be shown again after this dialog is closed.</p><span class="ref-ops-token" id="ops-issued-url">'+esc(url)+'</span><p class="ref-ops-help">Link expires: '+esc(date(q.data))+'</p>', '<button type="button" class="btn btn-outline" id="ops-copy-link">Copy private link</button>'+(wa?'<a class="btn btn-primary" href="'+esc(wa)+'" target="_blank" rel="noopener">Open WhatsApp invitation</a>':'')+'<button type="button" class="btn btn-outline" data-ops-close>Close</button>');
  $("#ops-copy-link",w).addEventListener("click",function(){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(function(){toast("Private link copied.");}).catch(function(){toast("Copy failed. Select and copy the link manually.");});}else{toast("Select and copy the link manually.");}});
  toast("Private partner link generated. Previous link revoked.");
 }catch(e2){toast(e2.message||"Could not issue partner link.");}
 finally{btn.disabled=false;btn.textContent="Generate private portal link";}
}
function sendDirectMessage(e){
 e.preventDefault();
 var id=$("#ops-message-partner").value,p=partners.filter(function(x){return x.id===id;})[0];
 var body=$("#ops-message-body").value.trim();
 if(!p){toast("Select a partner.");return;}
 if(!body){toast("Write a message first.");return;}
 var phone=normalPhone(p.whatsapp);if(phone.length<10){toast("This partner's saved WhatsApp number is not valid.");return;}
 var msg=body+"\n\nANAXX COMMERCE";
 window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(msg),"_blank","noopener");
}
function sendCommissionNotice(e){
 e.preventDefault();
 var id=$("#ops-commission-partner").value,p=partners.filter(function(x){return x.id===id;})[0];
 var amount=Number($("#ops-commission-amount").value),currency=$("#ops-commission-currency").value.trim().toUpperCase(),status=$("#ops-commission-status").value;
 if(!p){toast("Select a partner.");return;}
 if(!Number.isFinite(amount)||amount<=0||["NGN","KES","GHS","AED","SAR","USD","EUR","ZAR"].indexOf(currency)<0){toast("Enter a valid commission amount and choose a supported currency.");return;}
 var msg=applyTemplate(settings.commission_message_template,{name:p.full_name,amount:amount.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}),currency:currency,status:status==="paid"?"has been paid":"has been approved for payout"});
 msg=msg+"\n\nANAXX COMMERCE";
 var phone=normalPhone(p.whatsapp);if(phone.length<10){toast("Partner WhatsApp number is not valid.");return;}
 window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(msg),"_blank","noopener");
}
function showPayout(id){
 var p=profiles.filter(function(x){return x.id===id;})[0];if(!p)return;var r=partners.filter(function(x){return x.id===p.referrer_id;})[0]||{};
 modal("Partner payout details",'<p><strong>'+esc(r.full_name||"Partner")+'</strong></p><div class="ref-ops-card"><p><strong>Country:</strong> '+esc(p.country)+'</p><p><strong>Method:</strong> '+esc(p.payout_method==="bank"?"Bank account":p.payout_method==="mobile_money"?"Mobile money":"Digital wallet / payment platform")+'</p><p><strong>Provider:</strong> '+esc(p.provider_name)+'</p><p><strong>Account holder:</strong> '+esc(p.account_holder_name)+'</p><p><strong>Account identifier:</strong> <span class="ref-ops-token">'+esc(p.account_identifier)+'</span></p><p><strong>Currency:</strong> '+esc(p.currency)+'</p><p><strong>Bank / branch code:</strong> '+esc(p.bank_code||"—")+'</p><p><strong>SWIFT / BIC:</strong> '+esc(p.swift_bic||"—")+'</p><p><strong>Additional instructions:</strong> '+esc(p.additional_instructions||"—")+'</p><p class="ref-ops-help">Last updated: '+esc(date(p.updated_at))+'</p></div>');
}
function showAgreement(id){
 var a=apps.filter(function(x){return x.id===id;})[0];if(!a)return;
 modal("Accepted partner agreement",'<p><strong>'+esc(a.full_name)+'</strong> · '+esc(a.agreement_version)+' · '+esc(date(a.agreement_accepted_at))+'</p><p><strong>Typed acceptance signature:</strong> '+(a.agreement_signature?esc(a.agreement_signature):"Not captured — legacy acceptance")+'</p><pre style="white-space:pre-wrap;max-height:55vh;overflow:auto;font:inherit;font-size:.82rem;line-height:1.6">'+esc(a.agreement_text_snapshot||"No agreement snapshot recorded.")+'</pre>');
}
function patchPartnerRows(){
 if(!referralView)return;
 all("#ref-table-body tr",referralView).forEach(function(row){
  var old=row.querySelector('a[href*="wa.me"]');if(!old)return;
  old.style.display="none";
  var refCode=row.querySelector(".ref-code");var partner=partners.filter(function(p){return p.referral_code===(refCode&&refCode.textContent.trim());})[0];if(!partner)return;
  if(row.querySelector("[data-ops-partner-link]"))return;
  var b=document.createElement("button");b.type="button";b.className="btn btn-primary btn-sm";b.textContent="Partner portal";b.setAttribute("data-ops-partner-link",partner.id);row.querySelector(".ref-actions").insertBefore(b,row.querySelector(".ref-actions").firstChild);
 });
}
function bindAgreementButtons(){
 if(referralView&&referralView.dataset.opsAgreementBound==="1")return; if(referralView)referralView.dataset.opsAgreementBound="1";
 if(!referralView)return;
 referralView.addEventListener("click",function(e){var b=e.target.closest("[data-ops-view-agreement]");if(b)showAgreement(b.dataset.opsViewAgreement);});
}
window.AnaxxReferralOpsRefresh=function(){return refresh();};
function watch(){
 install();
 if(!observer){observer=new MutationObserver(function(){if(!view||!document.body.contains(view)){view=$("#view-partner-operations");}if(!referralView||!document.body.contains(referralView)){referralView=$("#view-referrals");}install();patchPartnerRows();bindAgreementButtons();});observer.observe(document.body,{childList:true,subtree:true});}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",watch);else watch();
})();