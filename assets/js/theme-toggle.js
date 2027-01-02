/* Shared, lightweight appearance toggle for standalone Anaxx client portals. */
(function(){
  "use strict";
  function init(){
    var btn=document.getElementById("theme-toggle");
    if(!btn)return;
    var icon=btn.querySelector(".theme-icon");
    function sync(){
      var dark=document.documentElement.getAttribute("data-theme")==="dark";
      if(icon)icon.innerHTML=dark
        ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.2 15.1A7.8 7.8 0 0 1 8.9 4.8 8.2 8.2 0 1 0 19.2 15.1Z"/><path d="M16.8 4.2v3.2M15.2 5.8h3.2"/></svg>';
      btn.setAttribute("aria-pressed",String(dark));
      btn.setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");
      btn.title=dark?"Switch to light mode":"Switch to dark mode";
    }
    sync();
    btn.addEventListener("click",function(){
      var dark=document.documentElement.getAttribute("data-theme")==="dark";
      if(window.AnaxxAppearance)window.AnaxxAppearance.set(dark?"light":"dark");
      else document.documentElement.setAttribute("data-theme",dark?"light":"dark");
      sync();
    });
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();