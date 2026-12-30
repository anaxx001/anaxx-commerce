(function(){
"use strict";
var db=window.AnaxxDB&&window.AnaxxDB.getClient();
var $=function(s){return document.querySelector(s);};
var params=new URLSearchParams(location.search);
var code=(params.get("code")||"").trim().toUpperCase();
if($("#referral-code")) $("#referral-code").value=code;
if($("#lead-code")) $("#lead-code").value=code;
function msg(id,text,ok){var el=$("#"+id);el.textContent=text;el.className="notice "+(ok?"ok":"bad");el.hidden=false;}
function val(id){return ($("#"+id).value||"").trim();}
function busy(btn,on,label){btn.disabled=on;btn.textContent=on?"Submitting…":label;}
$("#application-form").addEventListener("submit",async function(e){
 e.preventDefault();var btn=$("#apply-submit");busy(btn,true,"Submit application");
 try{
  if(!db) throw new Error("The form is temporarily unavailable. Please try again later.");
  var row={full_name:val("app-name"),email:val("app-email").toLowerCase(),whatsapp:val("app-whatsapp"),country:val("app-country"),channels:Array.from(document.querySelectorAll("[name=channel]:checked")).map(function(x){return x.value;}),audience:val("app-audience"),reason:val("app-reason")};
  var r=await db.from("referral_applications").insert([row]);
  if(r.error) throw r.error;
  $("#application-form").reset();msg("application-message","Thank you for your interest in the Anaxx Commerce Referral Programme. Your application has been received and is now under review. If approved, we will contact you using the WhatsApp number you provided. Please ensure that the number is accurate and active. We appreciate your interest and will be in touch once the review is complete.",true);
 }catch(err){msg("application-message",err.message||"We couldn't submit your application.",false);}
 finally{busy(btn,false,"Submit application");}
});
$("#lead-form").addEventListener("submit",async function(e){
 e.preventDefault();var btn=$("#lead-submit");busy(btn,true,"Send referral");
 try{
  if(!db) throw new Error("The form is temporarily unavailable. Please try again later.");
  var referralCode=val("lead-code").toUpperCase();
  if(!referralCode) throw new Error("Enter the referral code you received.");
  var valid=await db.rpc("referral_code_is_active",{p_code:referralCode});
  if(valid.error) throw valid.error;
  if(valid.data!==true) throw new Error("That referral code is invalid or inactive.");
  var row={referral_code:referralCode,contact_name:val("lead-contact"),business_name:val("lead-business"),email:val("lead-email").toLowerCase(),whatsapp:val("lead-whatsapp"),website:val("lead-website"),country:val("lead-country"),notes:val("lead-notes")};
  var r=await db.from("referral_leads").insert([row]);
  if(r.error) throw r.error;
  $("#lead-form").reset();$("#lead-code").value=referralCode;msg("lead-message","Referral submitted. Anaxx Commerce will take it from here.",true);
 }catch(err){msg("lead-message",err.message||"We couldn't submit this referral.",false);}
 finally{busy(btn,false,"Send referral");}
});
})();