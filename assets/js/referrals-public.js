(function(){
"use strict";
var db=window.AnaxxDB&&window.AnaxxDB.getClient(),agreement=null,acceptedAt=null;
var $=function(s){return document.querySelector(s);};
function msg(id,text,ok){var el=$("#"+id);el.textContent=text;el.className="notice "+(ok?"ok":"bad");el.hidden=false;}
function val(id){return ($("#"+id).value||"").trim();}
function busy(btn,on,label){btn.disabled=on;btn.textContent=on?"Submitting…":label;}
async function loadAgreement(){
 if(!db)throw new Error("The application form is temporarily unavailable.");
 var r=await db.rpc("get_active_referral_agreement");if(r.error)throw r.error;
 if(!r.data||!r.data.version||!r.data.body)throw new Error("The current partner agreement is unavailable.");
 agreement=r.data;$("#agreement-title").textContent=agreement.title;$("#agreement-body").textContent=agreement.body;
}
$("#agreement-open").addEventListener("click",function(){if(!agreement){msg("agreement-message","The agreement is still loading. Please try again.",false);$("#agreement-modal").hidden=false;return;}$("#agreement-consent").checked=false;$("#agreement-accept").disabled=true;$("#agreement-modal").hidden=false;});
$("#agreement-close").addEventListener("click",function(){$("#agreement-modal").hidden=true;});
$("#agreement-modal").addEventListener("click",function(e){if(e.target===$("#agreement-modal"))$("#agreement-modal").hidden=true;});
$("#agreement-consent").addEventListener("change",function(){$("#agreement-accept").disabled=!this.checked;});
$("#agreement-accept").addEventListener("click",function(){
 if(!agreement||!$("#agreement-consent").checked)return;
 acceptedAt=new Date().toISOString();
 $("#agreement-version").value=agreement.version;$("#agreement-accepted-at").value=acceptedAt;$("#agreement-text-snapshot").value=agreement.body;
 $("#application-form").hidden=false;$("#agreement-accepted-note").hidden=false;$("#agreement-open").textContent="Agreement accepted · Review agreement";$("#agreement-open").onclick=function(){$("#agreement-modal").hidden=false;};
 $("#agreement-modal").hidden=true;$("#application-form").scrollIntoView({behavior:"smooth",block:"start"});
});
$("#application-form").addEventListener("submit",async function(e){
 e.preventDefault();var btn=$("#apply-submit");busy(btn,true,"Submit application");
 try{
  if(!db)throw new Error("The form is temporarily unavailable. Please try again later.");
  if(!acceptedAt||!val("agreement-version")||!val("agreement-text-snapshot"))throw new Error("Read and accept the Referral Partner Agreement before applying.");
  var row={full_name:val("app-name"),email:val("app-email").toLowerCase(),whatsapp:val("app-whatsapp"),country:val("app-country"),channels:Array.from(document.querySelectorAll("[name=channel]:checked")).map(function(x){return x.value;}),audience:val("app-audience"),reason:val("app-reason"),agreement_version:val("agreement-version"),agreement_accepted_at:val("agreement-accepted-at"),agreement_text_snapshot:$("#agreement-text-snapshot").value};
  var r=await db.from("referral_applications").insert([row]);if(r.error)throw r.error;
  $("#application-form").reset();$("#application-form").hidden=true;$("#agreement-accepted-note").hidden=true;$("#agreement-open").textContent="Read partner agreement & apply";acceptedAt=null;
  msg("application-message","Thank you for your interest in the Anaxx Commerce Referral Programme. Your application has been received and is now under review. If approved, we will contact you using the WhatsApp number you provided. Please ensure that the number is accurate and active. We appreciate your interest and will be in touch once the review is complete.",true);
 }catch(err){msg("application-message",err.message||"We couldn't submit your application.",false);}
 finally{busy(btn,false,"Submit application");}
});
loadAgreement().catch(function(e){$("#agreement-body").textContent=e.message||"The agreement could not be loaded. Please refresh the page.";});
})();