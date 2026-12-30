(function(){
"use strict";
var db=null,root=null,loaded=false,applications=[],referrers=[],leads=[],payments=[],payouts=[],activeTab="applications";
var $=function(s,r){return (r||document).querySelector(s);};
var all=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var esc=function(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};
var money=function(v,c){return (c==="NGN"?"₦":c==="KES"?"KSh ":c==="GHS"?"GH₵ ":c==="USD"?"$":c+" ")+Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});};
function toast(s){var t=$("#toast");if(t){t.textContent=s;t.classList.add("show");setTimeout(function(){t.classList.remove("show");},3500);}}
function message(s){var el=$("#ref-admin-message");if(el)el.textContent=s;}
function code(){var bytes=new Uint8Array(6);if(window.crypto&&window.crypto.getRandomValues)window.crypto.getRandomValues(bytes);else for(var i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);return "AX"+Array.from(bytes).map(function(n){return n.toString(36).toUpperCase().padStart(2,"0");}).join("").slice(0,8);}
function date(s){return s?new Date(s).toLocaleDateString():"—";}
function style(){
 if($("#ref-admin-style"))return;
 var css=".ref-stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}.ref-stat{position:relative;padding:18px;border:1px solid var(--line);border-radius:15px;background:var(--surface);box-shadow:var(--shadow-sm)}.ref-stat:before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;border-radius:15px 0 0 15px;background:var(--bronze)}.ref-stat strong{display:block;font-size:1.7rem;line-height:1.2;color:var(--ink);font-variant-numeric:tabular-nums}.ref-stat span{display:block;margin-top:5px;font-size:.78rem;color:var(--muted)}.ref-tabs{display:flex;gap:6px;overflow-x:auto;margin:0;padding:13px 18px 0;border-bottom:1px solid var(--line)}.ref-tabs button{flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;border:1px solid transparent;border-bottom:2px solid transparent;border-radius:9px 9px 0 0;background:transparent;color:var(--muted);padding:10px 13px;font-weight:650;white-space:nowrap;cursor:pointer}.ref-tabs button.active{background:var(--surface-2);color:var(--ink);border-color:var(--line);border-bottom-color:var(--bronze)}.ref-tab-count{display:inline-grid;place-items:center;min-width:21px;height:21px;padding:0 6px;border-radius:99px;background:var(--ivory-2);font-size:.68rem}.ref-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 18px}.ref-search,.ref-filter{min-height:43px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink);padding:9px 12px;font:inherit;font-size:.87rem}.ref-search{flex:1 1 220px;max-width:420px}.ref-filter{min-width:145px}.ref-result-count{margin-left:auto;color:var(--muted);font-size:.78rem}.ref-table-wrap{width:100%;overflow-x:auto;border-top:1px solid var(--line)}.ref-table{width:100%;min-width:820px;border-collapse:separate;border-spacing:0;font-size:.84rem}.ref-table th{position:sticky;top:0;z-index:1;text-align:left;padding:12px;background:var(--surface-2);color:var(--muted);font-size:.7rem;letter-spacing:.055em;text-transform:uppercase;white-space:nowrap;border-bottom:1px solid var(--line)}.ref-table td{padding:13px;border-bottom:1px solid var(--line);vertical-align:middle}.ref-table tbody tr:last-child td{border-bottom:0}.ref-table tbody tr:hover td{background:var(--surface-2)}.ref-sub{display:block;margin-top:3px;color:var(--muted);font-size:.75rem;line-height:1.45;overflow-wrap:anywhere}.ref-code{font-family:ui-monospace,monospace;font-weight:750;letter-spacing:.06em;color:var(--bronze)}.ref-actions{display:flex;gap:6px;flex-wrap:wrap;min-width:140px}.ref-actions .btn{min-height:34px;padding:0 11px;font-size:.75rem;white-space:nowrap}.ref-table input,.ref-table select{min-height:36px;max-width:130px;padding:6px 8px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink)}.ref-status{display:inline-flex;padding:4px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);color:var(--muted);font-size:.7rem;font-weight:750;text-transform:capitalize;white-space:nowrap}.ref-status-active,.ref-status-approved,.ref-status-verified,.ref-status-paid,.ref-status-converted{color:var(--ok);background:var(--ok-soft);border-color:var(--line)}.ref-status-paused,.ref-status-pending,.ref-status-new,.ref-status-contacted,.ref-status-qualified{color:var(--warn);background:var(--warn-soft);border-color:var(--line)}.ref-status-removed,.ref-status-rejected,.ref-status-lost,.ref-status-duplicate,.ref-status-void{color:var(--danger);background:var(--danger-soft);border-color:var(--line)}.ref-empty{padding:36px 18px!important;text-align:center!important;color:var(--muted)!important}.ref-empty strong{display:block;color:var(--ink);font-size:1rem;margin-bottom:5px}.ref-empty span{display:block;max-width:440px;margin:0 auto;font-size:.82rem}.ref-modal-backdrop{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(10,9,7,.72);backdrop-filter:blur(5px);overflow-y:auto}.ref-modal{width:min(100%,560px);max-height:90vh;overflow-y:auto;padding:24px;border:1px solid var(--line);border-radius:18px;background:var(--surface);color:var(--ink);box-shadow:var(--shadow-lg)}.ref-modal-head{display:flex;justify-content:space-between;gap:14px;margin-bottom:18px}.ref-modal-kicker{font-size:.66rem;letter-spacing:.14em;font-weight:800;color:var(--bronze)}.ref-modal h3{margin:5px 0;font-size:1.4rem}.ref-modal p{margin:0;color:var(--muted);font-size:.85rem;line-height:1.55}.ref-modal-close{width:36px;height:36px;flex:0 0 36px;border:1px solid var(--line);border-radius:50%;background:transparent;color:var(--ink);font-size:1.2rem}.ref-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:13px}.ref-modal-field{display:grid;gap:6px;min-width:0}.ref-modal-field.full{grid-column:1/-1}.ref-modal-field label{font-size:.79rem;font-weight:700}.ref-modal-field input,.ref-modal-field select,.ref-modal-field textarea{width:100%;min-height:43px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink);font:inherit;font-size:.88rem}.ref-modal-field textarea{min-height:84px;resize:vertical}.ref-modal-note{margin-top:13px;padding:11px 13px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--muted);font-size:.78rem;line-height:1.5}.ref-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.ref-modal-error{color:var(--danger)}#ref-admin-message{padding:0 18px 9px;min-height:18px;color:var(--muted);font-size:.8rem}@media(max-width:1050px){.ref-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:760px){.ref-modal{padding:19px}.ref-modal-grid{grid-template-columns:1fr}.ref-modal-field.full{grid-column:auto}.ref-modal-actions{flex-direction:column-reverse}.ref-modal-actions .btn{width:100%}.ref-result-count{width:100%;margin-left:0}}@media(max-width:480px){.ref-stat-grid{gap:8px}.ref-stat{padding:13px}.ref-stat strong{font-size:1.4rem}.ref-stat span{font-size:.72rem}}";
 var st=document.createElement("style");st.id="ref-admin-style";st.textContent=css;document.head.appendChild(st);
}

function mount(){
 var sidebar=$(".sidebar-scroll"),main=$(".admin-shell .main");if(!sidebar||!main)return;
 if(!$("#nav-referrals")){var label=document.createElement("p");label.className="nav-label";label.textContent="Growth";var btn=document.createElement("button");btn.className="nav-btn";btn.id="nav-referrals";btn.setAttribute("data-view","referrals");btn.innerHTML='<span class="nav-ico" aria-hidden="true">↗</span><span class="nav-txt">Referrals</span>';var before=all(".nav-label",sidebar).filter(function(x){return x.textContent.trim()==="Internal";})[0]||null;sidebar.insertBefore(label,before);sidebar.insertBefore(btn,before);}
 if(!$("#view-referrals")){var view=document.createElement("section");view.className="view";view.id="view-referrals";view.style.display="none";view.innerHTML='<div class="toolbar"><div><h2 style="margin:0">Referral programme</h2><p class="hint">Applications, partner relationships, business introductions and commission records.</p><small id="ref-last-refresh" class="hint">Not refreshed yet</small></div><a class="btn btn-outline btn-sm" href="../referrals/" target="_blank" rel="noopener">Public application page ↗</a></div><div class="ref-stat-grid"><div class="ref-stat"><strong id="ref-stat-apps">—</strong><span>Applications awaiting review</span></div><div class="ref-stat"><strong id="ref-stat-active">—</strong><span>Active referral partners</span></div><div class="ref-stat"><strong id="ref-stat-leads">—</strong><span>Open business introductions</span></div><div class="ref-stat"><strong id="ref-stat-due">—</strong><span>Commissions approved for payout</span></div></div><div class="panel"><div class="panel-head"><div><h3 id="ref-section-title">Applications</h3><p class="hint" id="ref-section-help">Review new partner applications.</p></div><button type="button" class="btn btn-outline btn-sm" id="ref-refresh">Refresh records</button></div><nav class="ref-tabs" aria-label="Referral programme sections"><button type="button" data-ref-tab="applications" class="active">Applications <span class="ref-tab-count" id="ref-count-applications">0</span></button><button type="button" data-ref-tab="referrers">Partners <span class="ref-tab-count" id="ref-count-referrers">0</span></button><button type="button" data-ref-tab="leads">Business referrals <span class="ref-tab-count" id="ref-count-leads">0</span></button><button type="button" data-ref-tab="payments">Client payments <span class="ref-tab-count" id="ref-count-payments">0</span></button><button type="button" data-ref-tab="payouts">Partner payouts <span class="ref-tab-count" id="ref-count-payouts">0</span></button></nav><div class="ref-tools"><input class="ref-search" id="ref-search" type="search" placeholder="Search this section…" aria-label="Search referral records"><select class="ref-filter" id="ref-status-filter" aria-label="Filter by status"><option value="all">All statuses</option></select><span class="ref-result-count" id="ref-result-count"></span></div><div id="ref-admin-message" role="status" aria-live="polite"></div><div class="table-wrap ref-table-wrap"><table class="ref-table"><thead id="ref-table-head"></thead><tbody id="ref-table-body"><tr><td class="ref-empty">Loading referral records…</td></tr></tbody></table></div></div>' ;main.appendChild(view);}
 root=$("#view-referrals");
}

async function load(){
 if(!db)throw new Error("Database client unavailable.");
 var results=await Promise.all([
  db.from("referral_applications").select("*").order("created_at",{ascending:false}),
  db.from("referrers").select("*").order("created_at",{ascending:false}),
  db.from("referral_leads").select("*").order("created_at",{ascending:false}),
  db.from("referral_client_payments").select("*").order("paid_at",{ascending:false}),
  db.from("referral_payouts").select("*").order("paid_at",{ascending:false})
 ]);
 var names=["applications","referrers","leads","client payments","payouts"];
 results.forEach(function(r,i){if(r.error)throw new Error(names[i]+": "+r.error.message);});
 applications=results[0].data||[];referrers=results[1].data||[];leads=results[2].data||[];payments=results[3].data||[];payouts=results[4].data||[];
 loaded=true;render();
}
function stats(){
 $("#ref-stat-apps").textContent=applications.filter(function(x){return x.status==="pending";}).length;
 $("#ref-stat-active").textContent=referrers.filter(function(x){return x.status==="active";}).length;
 $("#ref-stat-leads").textContent=leads.filter(function(x){return ["new","contacted","qualified"].indexOf(x.status)>=0;}).length;
 $("#ref-stat-due").textContent=leads.filter(function(x){return x.commission_status==="approved";}).length;
 $("#ref-count-applications").textContent=applications.length;$("#ref-count-referrers").textContent=referrers.length;$("#ref-count-leads").textContent=leads.length;$("#ref-count-payments").textContent=payments.length;$("#ref-count-payouts").textContent=payouts.length;
}

function render(){
 if(!root)return;stats();
 var info={applications:["Applications","Review new partner applications and decide who to welcome.",["pending","approved","rejected"]],referrers:["Partners","Manage partner status, referral codes, commission rates and relationship actions.",["active","paused","removed"]],leads:["Business referrals","Track lead progress, agreed fees, verified payments and commission eligibility.",["new","contacted","qualified","converted","lost","duplicate"]],payments:["Client payments","Record and reconcile payments received outside the console. Only verified payments count.",["pending","verified","rejected"]],payouts:["Partner payouts","Historical records of referral commissions paid to partners.",[]]}[activeTab];
 $("#ref-section-title").textContent=info[0];$("#ref-section-help").textContent=info[1];
 all(".ref-tabs [data-ref-tab]",root).forEach(function(b){b.classList.toggle("active",b.dataset.refTab===activeTab);});
 var filter=$("#ref-status-filter");filter.innerHTML='<option value="all">All statuses</option>'+info[2].map(function(s){return '<option value="'+s+'">'+s.charAt(0).toUpperCase()+s.slice(1)+'</option>';}).join("");filter.value="all";
 var head=$("#ref-table-head"),body=$("#ref-table-body");
 function pill(s){var v=String(s||"unknown").toLowerCase().replace(/[^a-z0-9_-]/g,"");return '<span class="ref-status ref-status-'+v+'">'+esc(String(s||"Unknown").replace(/_/g," "))+'</span>';}
 function empty(n,t,d){return '<tr><td colspan="'+n+'" class="ref-empty"><strong>'+t+'</strong><span>'+d+'</span></td></tr>';}
 if(activeTab==="applications"){
  head.innerHTML="<tr><th>Applicant</th><th>Contact</th><th>Country</th><th>Channels / audience</th><th>Submitted</th><th>Status</th><th>Actions</th></tr>";
  body.innerHTML=applications.length?applications.map(function(a){return '<tr data-status="'+esc(a.status)+'"><td><strong>'+esc(a.full_name)+'</strong><span class="ref-sub">'+esc(a.email)+'</span></td><td>'+esc(a.whatsapp)+'</td><td>'+esc(a.country||"—")+'</td><td>'+esc((a.channels||[]).join(", ")||"—")+'<span class="ref-sub">'+esc(a.audience||"")+'</span></td><td>'+date(a.created_at)+'</td><td>'+pill(a.status)+'</td><td><div class="ref-actions">'+(a.status==="pending"?'<button class="btn btn-primary btn-sm" data-approve-app="'+a.id+'">Review</button><button class="btn btn-outline btn-sm" data-reject-app="'+a.id+'">Reject</button>':"—")+'</div></td></tr>';}).join(""):empty(7,"No applications yet","New partner applications will appear here.");
 }else if(activeTab==="referrers"){
  head.innerHTML="<tr><th>Partner</th><th>Referral code</th><th>Commission</th><th>Introductions</th><th>Joined</th><th>Status</th><th>Actions</th></tr>";
  body.innerHTML=referrers.length?referrers.map(function(r){var count=leads.filter(function(l){return l.referral_code===r.referral_code;}).length;var removed=r.status==="removed";return '<tr data-status="'+esc(r.status)+'"><td><strong>'+esc(r.full_name)+'</strong><span class="ref-sub">'+esc(r.email)+' · '+esc(r.whatsapp)+'</span><span class="ref-sub">'+esc(r.country||"Country not specified")+'</span></td><td><span class="ref-code">'+esc(r.referral_code)+'</span><span class="ref-sub">'+(removed?"Inactive code":"Code status follows partner status")+'</span></td><td>'+Math.round(Number(r.commission_rate)*100)+'%</td><td>'+count+'</td><td>'+date(r.created_at)+'</td><td>'+pill(r.status)+'</td><td><div class="ref-actions">'+(removed?'<span class="ref-sub">Access revoked</span>':'<a class="btn btn-primary btn-sm" href="'+esc((function(){var p=String(r.whatsapp||"").replace(/\D/g,"");if(p.charAt(0)==="0")p="234"+p.slice(1);var msg="Congratulations, "+r.full_name+"!\n\nYour application to join the Anaxx Commerce Referral Programme has been approved.\n\nCommission rate: "+Math.round(Number(r.commission_rate)*100)+"%\nReferral code: "+r.referral_code+"\nReferral link: "+location.origin+"/referrals/?code="+encodeURIComponent(r.referral_code)+"\n\nPlease obtain a business contact’s permission before sharing their details. Anaxx Commerce will handle consultation, agreement and delivery.\n\nANAXX COMMERCE";return p.length>=10?"https://wa.me/"+p+"?text="+encodeURIComponent(msg):"#";})())+'" target="_blank" rel="noopener">WhatsApp invite</a><button class="btn btn-outline btn-sm" data-save-ref="'+r.id+'">Save rate</button><button class="btn btn-outline btn-sm" data-toggle-ref="'+r.id+'">'+(r.status==="active"?"Pause":"Activate")+'</button><button class="btn btn-outline btn-sm" data-remove-ref="'+r.id+'">Remove</button>')+'<button class="btn btn-danger btn-sm" data-delete-ref="'+r.id+'">Delete</button></div></td></tr>';}).join(""):empty(7,"No partners yet","Approved applicants will appear here.");
 }else if(activeTab==="leads"){
  head.innerHTML="<tr><th>Business</th><th>Introduced by</th><th>Stage</th><th>Agreed fee</th><th>Verified received</th><th>Commission</th><th>Eligibility</th><th>Actions</th></tr>";
  body.innerHTML=leads.length?leads.map(function(l){var r=referrers.filter(function(x){return x.referral_code===l.referral_code;})[0]||{};var paid=payments.filter(function(p){return p.lead_id===l.id&&p.verification_status==="verified";}).reduce(function(n,p){return n+Number(p.amount||0);},0);var fee=Number(l.agreed_project_fee||0);var full=fee>0&&paid+0.00001>=fee;var eligible=l.status==="converted"&&full;var status=eligible?(l.commission_status==="approved"?"approved":l.commission_status==="paid"?"paid":"ready"):"awaiting full payment";return '<tr data-status="'+esc(l.status)+'"><td><strong>'+esc(l.business_name)+'</strong><span class="ref-sub">'+esc(l.contact_name)+' · '+esc(l.country||"")+'</span><span class="ref-sub">'+esc(l.email||l.whatsapp||"No contact saved")+'</span></td><td>'+esc(r.full_name||l.referral_code)+'<span class="ref-sub ref-code">'+esc(l.referral_code)+'</span></td><td>'+pill(l.status)+'</td><td>'+money(fee,l.currency)+'<span class="ref-sub">Agreed fee</span></td><td>'+money(paid,l.currency)+'<span class="ref-sub">'+(fee>0?Math.min(100,paid/fee*100).toFixed(0)+"% received":"Set agreed fee")+'</span></td><td>'+money(l.commission_amount,l.currency)+'<span class="ref-sub">'+Math.round(Number(l.commission_rate||0)*100)+'% rate</span></td><td>'+pill(status)+'</td><td><div class="ref-actions"><button class="btn btn-primary btn-sm" data-manage-lead="'+l.id+'">Manage</button><button class="btn btn-outline btn-sm" data-add-client-payment="'+l.id+'">Add payment</button>'+(eligible&&l.commission_status==="pending"?'<button class="btn btn-outline btn-sm" data-approve-commission="'+l.id+'">Approve commission</button>':"")+(l.commission_status==="approved"?'<button class="btn btn-primary btn-sm" data-pay-commission="'+l.id+'">Record payout</button>':"")+'</div></td></tr>';}).join(""):empty(8,"No business referrals yet","Introductions from approved partners will appear here.");
 }else if(activeTab==="payments"){
  head.innerHTML="<tr><th>Received</th><th>Client</th><th>Amount</th><th>Method</th><th>Reference</th><th>Verification</th><th>Actions</th></tr>";
  body.innerHTML=payments.length?payments.map(function(p){var l=leads.filter(function(x){return x.id===p.lead_id;})[0]||{};return '<tr data-status="'+esc(p.verification_status)+'"><td>'+date(p.paid_at)+'</td><td><strong>'+esc(l.business_name||"Unknown client")+'</strong><span class="ref-sub">'+esc(l.contact_name||"")+'</span></td><td>'+money(p.amount,p.currency)+'</td><td>'+esc(p.payment_method)+'</td><td>'+esc(p.payment_reference||"—")+'</td><td>'+pill(p.verification_status)+'</td><td><div class="ref-actions">'+(p.verification_status==="pending"?'<button class="btn btn-primary btn-sm" data-verify-client-payment="'+p.id+'">Verify received</button><button class="btn btn-danger btn-sm" data-reject-client-payment="'+p.id+'">Reject</button>':"—")+'</div></td></tr>';}).join(""):empty(7,"No client payments recorded","Use Add payment from a referred business record.");
 }else{
  head.innerHTML="<tr><th>Paid on</th><th>Business</th><th>Amount</th><th>Reference</th><th>Notes</th></tr>";
  body.innerHTML=payouts.length?payouts.map(function(p){var l=leads.filter(function(x){return x.id===p.lead_id;})[0]||{};var r=referrers.filter(function(x){return x.referral_code===l.referral_code;})[0]||{};return '<tr><td>'+date(p.paid_at)+'</td><td><strong>'+esc(l.business_name||p.lead_id)+'</strong><span class="ref-sub">'+esc(r.full_name||l.referral_code||"Partner unavailable")+'</span></td><td>'+money(p.amount,p.currency)+'</td><td>'+esc(p.payment_reference||"—")+'</td><td>'+esc(p.notes||"—")+'</td></tr>';}).join(""):empty(5,"No partner payouts yet","Recorded commission payments will appear here.");
 }
 var q=($("#ref-search").value||"").trim().toLowerCase(),status=$("#ref-status-filter").value||"all",rows=all("#ref-table-body tr",root),shown=0;
 rows.forEach(function(row){var visible=(!q||row.textContent.toLowerCase().indexOf(q)>=0)&&(!row.dataset.status||status==="all"||row.dataset.status===status);row.hidden=!visible;if(visible&&!row.classList.contains("ref-empty"))shown++;});
 $("#ref-result-count").textContent=shown+" record"+(shown===1?"":"s");
}

async function approve(id){
 var a=applications.filter(function(x){return x.id===id;})[0];if(!a)return;
 var rate=window.prompt("Commission rate for this referrer: enter 20 or 30.", "20");if(rate===null)return;rate=Number(rate);
 if(rate!==20&&rate!==30){toast("Enter 20 or 30.");return;}
 var referralCode=code();
 try{
  var created=await db.from("referrers").insert([{application_id:a.id,full_name:a.full_name,email:a.email,whatsapp:a.whatsapp,country:a.country,referral_code:referralCode,commission_rate:rate/100,status:"active"}]).select("id").single();
  if(created.error)throw created.error;
  var upd=await db.from("referral_applications").update({status:"approved",reviewed_at:new Date().toISOString()}).eq("id",id).select("id");
  if(upd.error)throw upd.error;
  if(!upd.data||!upd.data.length)throw new Error("Referrer created but application status did not update. Refresh before retrying.");
  await load();activeTab="referrers";render();toast("Approved. Code "+referralCode+" created.");
 }catch(e){toast("Approval failed: "+e.message);}
}
async function reject(id){
 if(!window.confirm("Reject this referral application?"))return;
 var r=await db.from("referral_applications").update({status:"rejected",reviewed_at:new Date().toISOString()}).eq("id",id).select("id");
 if(r.error||!r.data||!r.data.length){toast("Could not reject application: "+(r.error?r.error.message:"No row changed."));return;}
 await load();toast("Application rejected.");
}
async function saveRef(id){
 var rate=Number($('[data-rate-ref="'+id+'"]',root).value),r=await db.from("referrers").update({commission_rate:rate}).eq("id",id).select("id");
 if(r.error||!r.data||!r.data.length){toast("Could not save rate: "+(r.error?r.error.message:"No row changed."));return;}await load();toast("Commission rate updated.");
}
async function toggleRef(id){
 var r=referrers.filter(function(x){return x.id===id;})[0];if(!r||r.status==="removed")return;
 var next=r.status==="active"?"paused":"active";
 if(next==="active"&&!window.confirm("Reactivate "+r.full_name+"? Their referral code will become active again."))return;
 var q=await db.from("referrers").update({status:next}).eq("id",id).select("id");
 if(q.error||!q.data||!q.data.length){toast("Could not update referrer: "+(q.error?q.error.message:"No row changed."));return;}await load();toast(next==="paused"?"Referrer paused.":"Referrer reactivated.");
}
async function removeRef(id){
 var r=referrers.filter(function(x){return x.id===id;})[0];if(!r||r.status==="removed")return;
 var count=leads.filter(function(l){return l.referral_code===r.referral_code;}).length;
 var promptText="Remove "+r.full_name+" from the referral programme? Their access will be revoked and their code deactivated. "+(count?"Their "+count+" existing referral record(s), payment records and commission history will be preserved.":"No existing referrals will be deleted.")+" This action can be reversed only by an administrator."; 
 if(!window.confirm(promptText))return;
 var q=await db.from("referrers").update({status:"removed",removed_at:new Date().toISOString(),removed_reason:"Removed by administrator"}).eq("id",id).select("id");
 if(q.error||!q.data||!q.data.length){toast("Could not remove referrer: "+(q.error?q.error.message:"No row changed."));return;}await load();toast("Referrer removed. Historical records were preserved.");
}
async function deleteRef(id){
 var r=referrers.filter(function(x){return x.id===id;})[0];if(!r)return;
 var count=leads.filter(function(l){return l.referral_code===r.referral_code;}).length;
 if(count){toast("Deletion blocked: this partner has "+count+" referral record(s). Use Remove to revoke access while preserving history.");return;}
 if(!window.confirm("Permanently delete "+r.full_name+"? This cannot be undone. Their application record will remain, but the referrer profile and code will be deleted."))return;
 if(!window.confirm("Final confirmation: permanently delete "+r.full_name+"?"))return;
 var q=await db.from("referrers").delete().eq("id",id).select("id");
 if(q.error||!q.data||!q.data.length){toast("Could not delete referrer: "+(q.error?q.error.message:"No row changed."));return;}await load();toast("Referrer permanently deleted.");
}
async function saveLead(id){
 var l=leads.filter(function(x){return x.id===id;})[0];if(!l)return;
 var status=$('[data-lead-status="'+id+'"]',root).value,fee=Number($('[data-fee="'+id+'"]',root).value),currency=$('[data-currency="'+id+'"]',root).value,rate=Number($('[data-lead-rate="'+id+'"]',root).value);
 if(!Number.isFinite(fee)||fee<0){toast("Enter a valid project fee.");return;}
 var r=referrers.filter(function(x){return x.referral_code===l.referral_code;})[0];
 var isConverted=status==="converted",eligible=isConverted&&fee>0;
 var row={status:status,project_fee:fee,currency:currency,commission_rate:eligible?rate:0,commission_amount:eligible?Math.round(fee*rate*100)/100:0,commission_status:eligible?(l.commission_status==="approved"&&Number(l.project_fee)===fee&&Number(l.commission_rate)===rate&&l.currency===currency?"approved":"pending"):"not_eligible",converted_at:isConverted?(l.converted_at||new Date().toISOString()):null};
 if(isConverted&&fee<=0){toast("Enter the actual project fee received before marking this lead converted.");return;}
 if(eligible&&!r){toast("The referrer code could not be matched. Check the referrer record.");return;}
 if(eligible&&!$('[data-lead-rate="'+id+'"]',root).value)row.commission_rate=Number(r.commission_rate);
 var q=await db.from("referral_leads").update(row).eq("id",id).select("id");
 if(q.error||!q.data||!q.data.length){toast("Could not save lead: "+(q.error?q.error.message:"No row changed."));return;}await load();toast("Lead and commission updated.");
}
function currencyForCountry(country){
 var c=String(country||"").trim().toLowerCase();
 var map={"nigeria":"NGN","ng":"NGN","kenya":"KES","ke":"KES","ghana":"GHS","gh":"GHS","united arab emirates":"AED","uae":"AED","saudi arabia":"SAR","saudi":"SAR","brazil":"BRL","br":"BRL","mexico":"MXN","mx":"MXN","united states":"USD","usa":"USD","us":"USD","united kingdom":"GBP","uk":"GBP","gb":"GBP"};
 return map[c]||"NGN";
}
function addClientPayment(id){
 var lead=leads.filter(function(x){return x.id===id;})[0];if(!lead)return;
 var existing=$("#ref-payment-dialog");if(existing)existing.remove();
 var currencies=[["NGN","Nigerian naira (₦)"],["KES","Kenyan shilling (KSh)"],["GHS","Ghanaian cedi (GH₵)"],["AED","UAE dirham (د.إ)"],["SAR","Saudi riyal (﷼)"],["BRL","Brazilian real (R$)"],["MXN","Mexican peso ($)"],["USD","US dollar ($)"],["GBP","Pound sterling (£)"],["EUR","Euro (€)"],["OTHER","Other currency"]];
 var methods=["Bank transfer","Card / POS","Cash","Mobile money","Payment link / online payment","Other"];
 var knownCurrencies=currencies.map(function(c){return c[0];});var selected=knownCurrencies.indexOf(String(lead.currency||"").toUpperCase())>=0?String(lead.currency).toUpperCase():currencyForCountry(lead.country);
 var overlay=document.createElement("div");overlay.id="ref-payment-dialog";overlay.className="ref-payment-backdrop";
 overlay.innerHTML='<section class="ref-payment-modal" role="dialog" aria-modal="true" aria-labelledby="ref-payment-title"><div class="ref-payment-head"><div><span class="ref-payment-kicker">CLIENT PAYMENT RECORD</span><h3 id="ref-payment-title">Add a payment</h3><p>Record money received from this client. It will remain pending until you verify it against Anaxx Commerce\'s account.</p></div><button type="button" class="ref-payment-close" data-payment-close aria-label="Close">×</button></div><div class="ref-payment-client"><span>CLIENT</span><strong>'+esc(lead.business_name)+'</strong><small>'+esc(lead.contact_name||"")+' · '+esc(lead.country||"Country not specified")+'</small></div><form id="ref-payment-form" novalidate><div class="ref-payment-grid"><label class="ref-payment-field"><span>Amount received <b>*</b></span><input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="e.g. 48000" required></label><label class="ref-payment-field"><span>Currency <b>*</b></span><select name="currency" required>'+currencies.map(function(c){return '<option value="'+c[0]+'" '+(c[0]===selected?"selected":"")+'>'+c[1]+' · '+c[0]+'</option>';}).join("")+'</select></label><label class="ref-payment-field ref-payment-other" hidden><span>Currency code <b>*</b></span><input name="other_currency" maxlength="3" placeholder="Three-letter code" autocapitalize="characters"></label><label class="ref-payment-field"><span>Payment method <b>*</b></span><select name="method" required>'+methods.map(function(m){return '<option value="'+esc(m)+'" '+(m==="Bank transfer"?"selected":"")+'>'+esc(m)+'</option>';}).join("")+'</select></label><label class="ref-payment-field"><span>Date received <b>*</b></span><input name="paid_at" type="date" value="'+new Date().toISOString().slice(0,10)+'" required></label><label class="ref-payment-field ref-payment-wide"><span>Transaction reference <small>(optional)</small></span><input name="reference" type="text" maxlength="120" placeholder="Bank transfer narration, transaction ID, or receipt number"></label><label class="ref-payment-field ref-payment-wide"><span>Internal note <small>(optional)</small></span><textarea name="notes" rows="3" maxlength="1000" placeholder="Add any context useful for reconciliation."></textarea></label></div><p class="ref-payment-footnote">This form records a payment made outside the console. It does not initiate or collect a payment.</p><div class="ref-payment-actions"><button type="button" class="btn btn-outline" data-payment-close>Cancel</button><button type="submit" class="btn btn-primary">Save payment record</button></div></form></section>';
 var css=document.createElement("style");css.id="ref-payment-style";css.textContent=".ref-payment-backdrop{position:fixed;inset:0;z-index:10000;background:rgba(12,11,9,.72);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto}.ref-payment-modal{width:min(100%,650px);max-height:calc(100vh - 36px);overflow-y:auto;background:var(--surface,#fff);color:var(--ink,#211f1b);border:1px solid var(--line,#ddd);border-radius:18px;padding:26px;box-shadow:0 24px 80px rgba(0,0,0,.3)}.ref-payment-head{display:flex;justify-content:space-between;gap:18px;align-items:flex-start}.ref-payment-kicker{font-size:.68rem;letter-spacing:.16em;font-weight:700;color:var(--bronze,#a67c44)}.ref-payment-head h3{margin:7px 0 5px;font-size:1.45rem}.ref-payment-head p{margin:0;color:var(--muted,#777);font-size:.88rem;line-height:1.55;max-width:510px}.ref-payment-close{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:50%;width:36px;height:36px;font-size:1.35rem;cursor:pointer;flex:0 0 auto}.ref-payment-client{margin:20px 0;padding:14px 16px;border:1px solid var(--line);border-left:3px solid var(--bronze);border-radius:10px;display:grid;gap:4px}.ref-payment-client span{font-size:.65rem;letter-spacing:.12em;color:var(--muted);font-weight:700}.ref-payment-client strong{font-size:1rem}.ref-payment-client small{color:var(--muted)}.ref-payment-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px}.ref-payment-field{display:grid;gap:7px;min-width:0}.ref-payment-field>span{font-size:.8rem;font-weight:650}.ref-payment-field b{color:#a34c3b}.ref-payment-field small{font-weight:400;color:var(--muted)}.ref-payment-field input,.ref-payment-field select,.ref-payment-field textarea{width:100%;min-width:0;box-sizing:border-box;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--ink);font:inherit;font-size:.9rem}.ref-payment-field input:focus,.ref-payment-field select:focus,.ref-payment-field textarea:focus{outline:2px solid color-mix(in srgb,var(--bronze) 45%,transparent);outline-offset:1px}.ref-payment-wide{grid-column:1/-1}.ref-payment-footnote{margin:16px 0 0;color:var(--muted);font-size:.78rem;line-height:1.5}.ref-payment-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:20px}.ref-payment-other[hidden]{display:none}@media(max-width:560px){.ref-payment-modal{padding:19px}.ref-payment-grid{grid-template-columns:1fr}.ref-payment-wide{grid-column:auto}.ref-payment-actions{flex-direction:column-reverse}.ref-payment-actions button{width:100%}}";
 if(!$("#ref-payment-style")){css.id="ref-payment-style";document.head.appendChild(css);}
 document.body.appendChild(overlay);
 var form=$("#ref-payment-form",overlay),currencySelect=$('[name="currency"]',form),other=$(".ref-payment-other",form);
 currencySelect.addEventListener("change",function(){other.hidden=currencySelect.value!=="OTHER";});
 overlay.addEventListener("click",function(e){if(e.target===overlay||e.target.closest("[data-payment-close]"))overlay.remove();});
 form.addEventListener("submit",async function(e){
  e.preventDefault();var data=new FormData(form),amount=Number(data.get("amount")),currency=String(data.get("currency")||""),method=String(data.get("method")||""),paidAt=String(data.get("paid_at")||"");
  if(!Number.isFinite(amount)||amount<=0){toast("Enter a valid payment amount.");return;}
  if(currency==="OTHER"){currency=String(data.get("other_currency")||"").trim().toUpperCase();if(!/^[A-Z]{3}$/.test(currency)){toast("Enter a valid three-letter currency code.");return;}}
  if(!paidAt){toast("Choose the date the payment was received.");return;}
  var submit=$('button[type="submit"]',form);submit.disabled=true;submit.textContent="Saving…";
  try{
   var q=await db.from("referral_client_payments").insert([{lead_id:id,amount:amount,currency:currency,payment_method:method,payment_reference:String(data.get("reference")||"").trim()||null,paid_at:new Date(paidAt+"T12:00:00").toISOString(),notes:String(data.get("notes")||"").trim()||null}]).select("id");
   if(q.error)throw q.error;overlay.remove();await load();activeTab="payments";render();toast("Payment recorded as pending verification.");
  }catch(err){submit.disabled=false;submit.textContent="Save payment record";toast("Could not record payment: "+err.message);}
 });
 var first=$('[name="amount"]',form);if(first)first.focus();
}
async function reviewClientPayment(id,verified){
 var p=payments.filter(function(x){return x.id===id;})[0];if(!p)return;
 if(!window.confirm(verified?"Confirm this payment has cleared in Anaxx's account?":"Reject this payment record?"))return;
 var q=await db.from("referral_client_payments").update({verification_status:verified?"verified":"rejected",verified_at:verified?new Date().toISOString():null}).eq("id",id).eq("verification_status","pending").select("id");
 if(q.error||!q.data||!q.data.length){toast("Could not update payment: "+(q.error?q.error.message:"Already reviewed."));return;}
 if(verified){var total=payments.filter(function(x){return x.lead_id===p.lead_id&&x.verification_status==="verified";}).reduce(function(n,x){return n+Number(x.amount||0);},Number(p.amount));var u=await db.from("referral_leads").update({project_fee:total}).eq("id",p.lead_id);if(u.error){toast("Payment verified; received total update failed: "+u.error.message);await load();return;}}
 await load();toast(verified?"Payment verified; received total updated.":"Payment rejected.");
}
async function approveCommission(id){
 var l=leads.filter(function(x){return x.id===id;})[0];if(!l)return;
 if(!window.confirm("Approve "+money(l.commission_amount,l.currency)+" commission for "+l.business_name+"?"))return;
 var r=await db.from("referral_leads").update({commission_status:"approved"}).eq("id",id).eq("status","converted").eq("commission_status","pending").select("id");
 if(r.error||!r.data||!r.data.length){toast("Could not approve commission: "+(r.error?r.error.message:"The lead may have changed."));return;}await load();toast("Commission approved for payout.");
}
async function payCommission(id){
 var l=leads.filter(function(x){return x.id===id;})[0];if(!l)return;
 if(!window.confirm("Record payout of "+money(l.commission_amount,l.currency)+" for "+l.business_name+"?"))return;
 var reference=window.prompt("Payment reference (optional):","");if(reference===null)return;
 var notes=window.prompt("Payout note (optional):","");if(notes===null)return;
 var r=await db.rpc("record_referral_payout",{p_lead_id:id,p_payment_reference:reference,p_notes:notes});
 if(r.error){toast("Payout not recorded: "+r.error.message);return;}await load();activeTab="payouts";render();toast("Payout recorded.");
}
function bind(){
 root.addEventListener("click",async function(e){
  var b=e.target.closest("button");if(!b)return;
  try{
   if(b.dataset.refTab){activeTab=b.dataset.refTab;render();}
   else if(b.id==="ref-refresh"){b.disabled=true;try{await load();message("Referral records refreshed.");}finally{b.disabled=false;}}
   else if(b.dataset.manageLead){var lead=leads.filter(function(x){return x.id===b.dataset.manageLead;})[0];if(lead)manageLead(lead);}
   else if(b.dataset.addClientPayment)await addClientPayment(b.dataset.addClientPayment);
   else if(b.dataset.approveApp)await approve(b.dataset.approveApp);
   else if(b.dataset.rejectApp)await reject(b.dataset.rejectApp);
   else if(b.dataset.saveRef)await saveRef(b.dataset.saveRef);
   else if(b.dataset.toggleRef)await toggleRef(b.dataset.toggleRef);
   else if(b.dataset.removeRef)await removeRef(b.dataset.removeRef);
   else if(b.dataset.deleteRef)await deleteRef(b.dataset.deleteRef);
   else if(b.dataset.saveLead)await saveLead(b.dataset.saveLead);
   else if(b.dataset.verifyClientPayment)await reviewClientPayment(b.dataset.verifyClientPayment,true);
   else if(b.dataset.rejectClientPayment)await reviewClientPayment(b.dataset.rejectClientPayment,false);
   else if(b.dataset.approveCommission)await approveCommission(b.dataset.approveCommission);
   else if(b.dataset.payCommission)await payCommission(b.dataset.payCommission);
   else if(b.dataset.copyLink){if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(b.dataset.copyLink);toast("Referral link copied.");}else window.prompt("Copy referral link:",b.dataset.copyLink);}
  }catch(err){toast(err.message||"Action failed.");}
 });
}
async function init(){
 mount();style();db=window.AnaxxDB&&window.AnaxxDB.getClient();if(!db)return;
 bind();
 $("#ref-search").addEventListener("input",render);$("#ref-status-filter").addEventListener("change",render);
 var nav=$("#nav-referrals");
 nav.addEventListener("click",function(){
  all(".view").forEach(function(v){v.style.display=v===root?"":"none";});
  all(".nav-btn[data-view]").forEach(function(b){b.classList.toggle("active",b===nav);});
  $("#view-title").textContent="Referrals";
  $("#sidebar").classList.remove("open");
  load().catch(function(e){message("Could not load referral records: "+e.message,true);});
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();