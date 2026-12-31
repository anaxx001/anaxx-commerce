(function(){
"use strict";
var db=window.AnaxxDB&&window.AnaxxDB.getClient(),user=null,tickets=[],active=null,channel=null;
var $=function(s){return document.querySelector(s)};
var esc=function(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var notice=function(s,m){var e=$(s);if(e)e.textContent=m||""};
async function applyPortalBranding(){
 if(!db)return;
 var r=await db.from("site_settings").select("key,value").in("key",["logo_url","business_name"]);
 if(r.error)return;
 var settings={};(r.data||[]).forEach(function(x){settings[x.key]=x.value});
 var configured=String(settings.logo_url||"").trim().toLowerCase();
 if(configured&&!configured.endsWith("anaxx-logo.jpg")&&!configured.endsWith("anaxx-logo-sm.jpg")){
   var logo=$(".support-brand img");if(logo)logo.src=settings.logo_url;
 }
 var name=$(".support-brand strong");if(name&&settings.business_name)name.textContent=settings.business_name;
}
var date=function(v){try{return new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v))}catch(e){return ""}};
function showAuth(){ $("#auth-panel").hidden=false;$("#inbox-panel").hidden=true; }
function showInbox(){ $("#auth-panel").hidden=true;$("#inbox-panel").hidden=false;$("#signed-in-email").textContent=user.email||"";loadTickets();}
function cleanChannel(){if(channel){db.removeChannel(channel);channel=null;}}
async function loadTickets(){
 var r=await db.from("client_project_support_tickets").select("id,reference,subject,status,priority,updated_at,created_at,description,category,business_name").order("updated_at",{ascending:false}).limit(100);
 if(r.error){$("#ticket-list").innerHTML='<p class="muted">Could not load your support requests. Refresh and try again.</p>';return;}
 tickets=r.data||[];renderList();
 if(active){
   var found=tickets.find(function(t){return t.id===active});
   if(!found)active=null;
   else {var status=$("#conversation .thread-status");if(status)status.textContent=found.status.replace(/_/g," ");}
 }
 if(!active&&tickets.length)await openTicket(tickets[0].id);
}
function renderList(){
 var el=$("#ticket-list");if(!tickets.length){el.innerHTML='<p class="muted">No conversations yet. Start a new support request when you need us.</p>';return;}
 el.innerHTML=tickets.map(function(t){return '<button type="button" class="ticket-item '+(active===t.id?'active':'')+'" data-ticket="'+esc(t.id)+'"><strong>'+esc(t.subject)+'</strong><small>'+esc(t.reference)+' · '+date(t.updated_at)+'</small><span>'+esc(t.status.replace(/_/g," "))+'</span></button>'}).join("");
 el.querySelectorAll("[data-ticket]").forEach(function(b){b.addEventListener("click",function(){openTicket(b.dataset.ticket)})});
}
function threadMessageMarkup(t,msgs){
 var first='<article class="message client"><strong>You · request</strong><p>'+esc(t.description)+'</p><time>'+date(t.created_at)+'</time></article>';
 var list=msgs.map(function(m){return '<article class="message '+(m.author_role==="client"?"client":"admin")+'"><strong>'+(m.author_role==="client"?"You":"Anaxx Commerce")+'</strong><p>'+esc(m.message)+'</p><time>'+date(m.created_at)+'</time></article>'}).join("");
 return first+list;
}
function renderThread(t,msgs){
 var box=$("#conversation");
 var intro='<div class="thread-head"><h3>'+esc(t.subject)+'</h3><p>'+esc(t.reference)+' · '+esc(t.category.replace(/_/g," "))+'</p><span class="thread-status">'+esc(t.status.replace(/_/g," "))+'</span></div>';
 box.innerHTML=intro+'<div class="thread-messages" id="thread-messages">'+threadMessageMarkup(t,msgs)+'</div><div class="thread-composer"><p class="notice" id="reply-notice" role="status"></p><form class="thread-reply" id="reply-form"><textarea id="reply-message" required maxlength="8000" rows="2" placeholder="Write a message to Anaxx Commerce…"></textarea><button class="primary" type="submit">Send</button></form></div>';
 var thread=$("#thread-messages");thread.scrollTop=thread.scrollHeight;
 $("#reply-form").addEventListener("submit",sendReply);
}
async function openTicket(id){
 active=id;renderList();
 var t=tickets.find(function(x){return x.id===id});if(!t)return;
 var r=await db.from("client_project_support_messages").select("id,author_role,message,created_at").eq("ticket_id",id).eq("is_internal",false).order("created_at",{ascending:true});
 if(r.error){$("#conversation").innerHTML='<div class="empty-conversation"><h3>Conversation unavailable</h3><p>Try refreshing this page.</p></div>';return;}
 renderThread(t,r.data||[]);
 cleanChannel();
 channel=db.channel("client-support-"+id).on("postgres_changes",{event:"*",schema:"public",table:"client_project_support_messages",filter:"ticket_id=eq."+id},function(){refreshActiveThread()}).on("postgres_changes",{event:"UPDATE",schema:"public",table:"client_project_support_tickets",filter:"id=eq."+id},function(){loadTickets()}).subscribe();
}
async function refreshActiveThread(){if(!active)return;var id=active,t=tickets.find(function(x){return x.id===id});if(!t)return;var r=await db.from("client_project_support_messages").select("id,author_role,message,created_at").eq("ticket_id",id).eq("is_internal",false).order("created_at",{ascending:true});if(!r.error&&active===id){var thread=$("#thread-messages");if(thread){thread.innerHTML=threadMessageMarkup(t,r.data||[]);thread.scrollTop=thread.scrollHeight;}}}
async function sendReply(e){
 e.preventDefault();var btn=this.querySelector("button"),value=$("#reply-message").value.trim();if(!value)return;btn.disabled=true;
 var r=await db.from("client_project_support_messages").insert({ticket_id:active,author_id:user.id,author_role:"client",is_internal:false,message:value});
 btn.disabled=false;if(r.error){notice("#reply-notice","Your message could not be sent. Please try again.");return;}
 await loadTickets();await refreshActiveThread();
}
$("#login-form").addEventListener("submit",async function(e){
 e.preventDefault();if(!db){notice("#auth-notice","Support sign-in is unavailable right now. Please contact us through the main website.");return;}
 var btn=$("#login-button"),email=$("#login-email").value.trim().toLowerCase();btn.disabled=true;notice("#auth-notice","Sending your secure sign-in link…");
 var r=await db.auth.signInWithOtp({email:email,options:{emailRedirectTo:location.origin+"/client-support/",shouldCreateUser:true}});
 btn.disabled=false;notice("#auth-notice",r.error?"We couldn't send the sign-in link. Please check the email address and try again.":"Check "+email+" for your secure sign-in link. Open it on this device to access your support inbox.");
});
$("#new-ticket-button").addEventListener("click",function(){$("#ticket-modal").hidden=false;notice("#ticket-notice","")});
$("#modal-close").addEventListener("click",function(){$("#ticket-modal").hidden=true});
$("#ticket-modal").addEventListener("click",function(e){if(e.target===this)this.hidden=true});
$("#ticket-form").addEventListener("submit",async function(e){
 e.preventDefault();var btn=$("#ticket-submit");btn.disabled=true;notice("#ticket-notice","Submitting your request…");
 var row={client_name:$("#client-name").value.trim(),business_name:$("#business-name").value.trim(),contact_email:user.email.toLowerCase(),project_reference:$("#project-reference").value.trim(),category:$("#ticket-category").value,subject:$("#ticket-subject").value.trim(),description:$("#ticket-description").value.trim(),priority:"normal"};
 var r=await db.from("client_project_support_tickets").insert(row).select("id").single();
 btn.disabled=false;if(r.error){console.warn("Client support request failed",r.error);notice("#ticket-notice","We couldn't submit this request. Please check the details and try again.");return;}
 $("#ticket-modal").hidden=true;this.reset();await loadTickets();await openTicket(r.data.id);
});
$("#signout-button").addEventListener("click",async function(){cleanChannel();await db.auth.signOut();user=null;tickets=[];active=null;showAuth()});
applyPortalBranding();
if(!db){notice("#auth-notice","Support sign-in is unavailable right now. Please contact us through the main website.");}
else{
 db.auth.getSession().then(function(r){user=r.data.session&&r.data.session.user;if(user)showInbox();else showAuth()});
 db.auth.onAuthStateChange(function(event,session){user=session&&session.user;if(user)showInbox();else{cleanChannel();showAuth()}});
}
window.addEventListener("beforeunload",cleanChannel);
})();