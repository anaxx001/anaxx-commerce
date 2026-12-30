(function(){
"use strict";
var themeButton=document.getElementById("theme-toggle");
if(themeButton){
 function syncTheme(){var dark=document.documentElement.getAttribute("data-theme")==="dark";var icon=themeButton.querySelector(".theme-icon");if(icon)icon.textContent=dark?"☀":"☾";themeButton.setAttribute("aria-pressed",String(dark));themeButton.setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");}
 syncTheme();themeButton.addEventListener("click",function(){var next=document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("data-theme",next);try{localStorage.setItem("anaxx-theme",next);}catch(e){}syncTheme();});
}
var navButton=document.getElementById("nav-toggle"),nav=document.getElementById("main-nav");
if(navButton&&nav){
 function closeNav(){nav.classList.remove("open");navButton.setAttribute("aria-expanded","false");navButton.setAttribute("aria-label","Toggle navigation");navButton.textContent="☰";document.body.classList.remove("nav-locked");}
 navButton.addEventListener("click",function(){var open=!nav.classList.contains("open");nav.classList.toggle("open",open);navButton.setAttribute("aria-expanded",String(open));navButton.setAttribute("aria-label",open?"Close navigation":"Toggle navigation");navButton.textContent=open?"✕":"☰";document.body.classList.toggle("nav-locked",open);});
 nav.addEventListener("click",function(e){if(e.target.closest("a"))closeNav();});
 document.addEventListener("keydown",function(e){if(e.key==="Escape")closeNav();});
 window.addEventListener("resize",function(){if(window.innerWidth>860)closeNav();});
}
var year=document.getElementById("referral-year");if(year)year.textContent=new Date().getFullYear();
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
  $("#application-form").reset();msg("application-message","Application received. We'll review it and contact you with the next steps.",true);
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