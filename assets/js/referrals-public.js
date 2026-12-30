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
$("#agreement-open").addEventListener("click",function(){if(!agreement){msg("agreement-message","The agreement is still loading. Please try again.",false);$("#agreement-modal").hidden=false;return;}$("#agreement-consent").checked=false;$("#agreement-signature").value="";$("#agreement-accept").disabled=true;$("#agreement-modal").hidden=false;});
$("#agreement-close").addEventListener("click",function(){$("#agreement-modal").hidden=true;});
$("#agreement-modal").addEventListener("click",function(e){if(e.target===$("#agreement-modal"))$("#agreement-modal").hidden=true;});
function updateAcceptState(){var signature=val("agreement-signature");$("#agreement-accept").disabled=!$("#agreement-consent").checked||signature.length<2||signature.length>120;}
$("#agreement-consent").addEventListener("change",updateAcceptState);
$("#agreement-signature").addEventListener("input",updateAcceptState);
$("#agreement-accept").addEventListener("click",function(){
 if(!agreement||!$("#agreement-consent").checked)return;
 var signature=val("agreement-signature");
 if(signature.length<2||signature.length>120){msg("agreement-message","Enter your full legal name (2–120 characters) as your acceptance signature.",false);return;}
 acceptedAt=new Date().toISOString();
 $("#agreement-version").value=agreement.version;$("#agreement-accepted-at").value=acceptedAt;$("#agreement-text-snapshot").value=agreement.body;
 $("#app-name").value=signature;$("#app-name").readOnly=true;

 $("#application-form").hidden=false;$("#agreement-accepted-note").hidden=false;$("#agreement-open").textContent="Agreement accepted · Review agreement";$("#agreement-open").onclick=function(){$("#agreement-modal").hidden=false;};
 $("#agreement-modal").hidden=true;$("#application-form").scrollIntoView({behavior:"smooth",block:"start"});
});
$("#application-form").addEventListener("submit",async function(e){
 e.preventDefault();var btn=$("#apply-submit");busy(btn,true,"Submit application");
 try{
  if(!db)throw new Error("The form is temporarily unavailable. Please try again later.");
  if(!acceptedAt||!val("agreement-version")||!val("agreement-text-snapshot"))throw new Error("Read and accept the Referral Partner Agreement before applying.");
  var row={full_name:val("app-name"),email:val("app-email").toLowerCase(),whatsapp:val("app-whatsapp"),country:val("app-country"),channels:Array.from(document.querySelectorAll("[name=channel]:checked")).map(function(x){return x.value;}),audience:val("app-audience"),reason:val("app-reason"),agreement_version:val("agreement-version"),agreement_accepted_at:val("agreement-accepted-at"),agreement_text_snapshot:$("#agreement-text-snapshot").value,agreement_signature:val("app-name")};
  var r=await db.from("referral_applications").insert([row]);
  if(r.error){
   if(r.error.code==="23505"||String(r.error.message||"").indexOf("referral_applications_email_pending_idx")!==-1){
    throw new Error("An application using this email address is already awaiting review. Please do not submit another application. We will contact you on the WhatsApp number you provided once a decision has been made.");
   }
   if(r.error.code==="23502"||r.error.code==="23514"||r.error.code==="22P02"){
    throw new Error("Some of the information entered is missing or invalid. Please review the form and correct the highlighted fields before trying again.");
   }
   if(r.error.code==="42501"){
    throw new Error("We couldn't accept the application because of a permissions issue. Please contact Anaxx Commerce for assistance.");
   }
   throw new Error("Your application could not be submitted due to a temporary service issue. Your details have not been confirmed as submitted. Please wait a moment and try again. If this continues, contact Anaxx Commerce.");
  }
  window.location.assign("application-submitted.html");
 }catch(err){
  var message=err&&err.message?err.message:"Your application could not be submitted. Please review your details and try again.";
  msg("application-message",message,false);
 }
 finally{busy(btn,false,"Submit application");}
});
loadAgreement().catch(function(e){$("#agreement-body").textContent=e.message||"The agreement could not be loaded. Please refresh the page.";});
})();