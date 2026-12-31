/* Load saved theme on standalone programme/application pages. */
(function(){ "use strict"; var root=document.documentElement;
 async function load(){var db=window.AnaxxDB&&window.AnaxxDB.getClient();if(!db)return;try{var r=await db.from("site_settings").select("key,value");if(r.error)return;var s={};(r.data||[]).forEach(function(x){s[x.key]=x.value;});var k=s.public_site_theme;if(k!=="off-white-deep-night"&&k!=="legacy-presets")k="copper-gold";root.setAttribute("data-site-theme",k);}catch(e){}}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load();
})();