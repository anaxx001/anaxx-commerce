(function(){
"use strict";
var db=null,started=false,template={subject:"Your Anaxx Commerce Partner Dashboard Access",body:"Hello [Partner Name],\n\nWe are pleased to confirm your business referral partnership with Anaxx Commerce. Your private partner dashboard is ready.\n\nDashboard access: [Dashboard Link]\n\nFrom your dashboard, you can review the businesses you introduce, track referral progress, and monitor commission status and payout history.\n\nPlease keep this access link private. If you have any difficulty accessing your dashboard, reply to this email and we will assist.\n\nKind regards,\nCelestine Churchill\nFounder | Anaxx Commerce\nCustomised Online Storefronts\nhttps://anaxx-commerce.pages.dev\ncelestinechurchill@gmail.com"};
var $=function(s,r){return (r||document).querySelector(s);};
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function toast(s){var e=$("#toast");if(e){e.textContent=s;e.classList.add("show");setTimeout(function(){e.classList.remove("show");},3200);}}
async function load(){var auth=await db.auth.getSession();if(!auth.data||!auth.data.session||!auth.data.session.user)return;var r=await db.from("business_partner_email_templates").select("subject,body").eq("id","partner-dashboard-access").maybeSingle();if(r.error)throw r.error;if(r.data)template={subject:r.data.subject,body:r.data.body};var f=$("#bp-email-template-form");if(f){$("#bp-email-subject").value=template.subject;$("#bp-email-body").value=template.body;}}
function inject(){
var view=$("#view-business-partners");if(!view||$("#bp-email-template-form"))return;
var stats=$("#bp-admin-stats");if(!stats)return;
var panel=document.createElement("section");panel.className="panel bp-admin-panel";panel.innerHTML='<div class="panel-head"><div><h3>Partner dashboard email template</h3><p class="hint">Edit the email you use when sending a partner their private dashboard link. This does not send automatically.</p></div></div><form id="bp-email-template-form" style="padding:14px"><div class="field"><label for="bp-email-subject">Subject</label><input id="bp-email-subject" required maxlength="180"></div><div class="field"><label for="bp-email-body">Email body</label><textarea id="bp-email-body" rows="13" required style="width:100%;min-height:260px"></textarea><small class="hint">Placeholders: [Partner Name], [Company Name], [Dashboard Link]</small></div><div class="panel-actions"><button class="btn btn-primary btn-sm" type="submit">Save email template</button></div></form>';
stats.insertAdjacentElement("afterend",panel);
load().catch(function(e){toast("Email template could not be loaded: "+e.message);});
}
document.addEventListener("submit",async function(e){
if(e.target.id!=="bp-email-template-form")return;e.preventDefault();
var btn=e.target.querySelector('button[type="submit"]');btn.disabled=true;
try{var subject=$("#bp-email-subject").value.trim(),body=$("#bp-email-body").value;if(!subject||!body.trim())throw Error("Enter both a subject and message.");
var auth=await db.auth.getUser(),user=auth.data&&auth.data.user;
var r=await db.from("business_partner_email_templates").upsert({id:"partner-dashboard-access",subject:subject,body:body,updated_at:new Date().toISOString(),updated_by:user?user.id:null},{onConflict:"id"});
if(r.error)throw r.error;template={subject:subject,body:body};toast("Partner email template saved.");
}catch(err){toast(err.message||"Could not save the template.");}finally{btn.disabled=false;}
});
var lastPartnerId=null;
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest('[data-action="issue-link"]');if(b)lastPartnerId=b.dataset.id;},true);
var observer=new MutationObserver(async function(){
inject();
var box=$("#bp-admin-link"),input=box&&box.querySelector("input[readonly]");
if(!box||box.hidden||!input||box.querySelector("#bp-open-gmail")||!lastPartnerId)return;
try{
var r=await db.from("business_partners").select("contact_name,company_name,email").eq("id",lastPartnerId).single();if(r.error)throw r.error;
var p=r.data,button=document.createElement("button");button.type="button";button.className="btn btn-primary btn-sm";button.id="bp-open-gmail";button.textContent="Open Gmail draft";
button.addEventListener("click",function(){
var subject=template.subject.replace(/\[Partner Name\]/g,p.contact_name||"").replace(/\[Company Name\]/g,p.company_name||"");
var body=template.body.replace(/\[Partner Name\]/g,p.contact_name||"").replace(/\[Company Name\]/g,p.company_name||"").replace(/\[Dashboard Link\]/g,input.value);
var url="https://mail.google.com/mail/?view=cm&fs=1&to="+encodeURIComponent(p.email||"")+"&su="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
window.open(url,"_blank","noopener");
});
var copy=$("#bp-copy-link",box);if(copy)copy.insertAdjacentElement("afterend",button);else box.appendChild(button);
}catch(err){toast("Could not prepare the Gmail draft: "+err.message);}
});
function start(){if(started)return;db=window.AnaxxDB&&window.AnaxxDB.getClient();if(!db)return;started=true;db.auth.onAuthStateChange(function(event,session){if(session&&session.user)setTimeout(function(){load().catch(function(e){toast("Email template could not be loaded: "+e.message);});},0);});inject();observer.observe(document.documentElement,{childList:true,subtree:true});}
document.addEventListener("DOMContentLoaded",start);setTimeout(start,900);setTimeout(start,2600);
})();