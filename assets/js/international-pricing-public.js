(function(){
"use strict";
var db=null,packages=[],discount={enabled:false,percent:0},schedule=null,country="NG",mounted=false,restoringLegacy=false,notifyingGlobal=false;
var markets=[["NG","Nigeria","NGN"],["KE","Kenya","KES"],["GH","Ghana","GHS"],["AE","UAE","AED"],["SA","Saudi Arabia","SAR"],["ZA","South Africa","ZAR"]];
var $=function(s,r){return (r||document).querySelector(s);};
function parseObject(v){if(!v)return null;if(typeof v==="string"){try{return JSON.parse(v);}catch(e){return null;}}return typeof v==="object"?v:null;}
function instant(v){if(!v)return NaN;if(typeof AnaxxOffers!=="undefined"&&AnaxxOffers.toInstant)return AnaxxOffers.toInstant(v);var s=String(v);if(/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?)?$/.test(s))s+="+01:00";return Date.parse(s);}
function activeDiscount(){if(!discount.enabled)return 0;var pct=Number(discount.percent);if(!isFinite(pct)||pct<=0)return 0;var now=Date.now(),start=instant(discount.starts_at),end=instant(discount.ends_at);if(!isNaN(start)&&now<start)return 0;if(!isNaN(end)&&now>end)return 0;return Math.min(100,Math.max(0,pct));}
function money(n,c){try{return new Intl.NumberFormat("en-NG",{style:"currency",currency:c,maximumFractionDigits:0}).format(n);}catch(e){return c+" "+Math.round(n).toLocaleString();}}
function rangeFromText(value){var matches=String(value||"").match(/\d[\d,]*(?:\.\d+)?/g)||[];if(matches.length<2)return null;return {min:Number(matches[0].replace(/,/g,"")),max:Number(matches[1].replace(/,/g,"")),currency:"NGN"};}
function standardNairaBase(name){var periods=schedule&&Array.isArray(schedule.periods)?schedule.periods:[];var p=periods.find(function(x){return x&&String(x.kind).toLowerCase()==="standard"&&x.prices;});if(!p)return null;var n=String(name||"").toLowerCase(),raw=n.indexOf("starter")>-1?p.prices.starter:n.indexOf("growth")>-1?p.prices.growth:null;return rangeFromText(raw);}
function packageRange(pkg){var map=pkg.regional_prices||{};if(country==="NG"){var ng=map.NG;if(ng&&ng.min!=null&&ng.max!=null)return {min:Number(ng.min),max:Number(ng.max),currency:ng.currency||"NGN"};return standardNairaBase(pkg.name);}var m=map[country];if(!m||m.min==null||m.max==null)return null;return {min:Number(m.min),max:Number(m.max),currency:m.currency||markets.find(function(x){return x[0]===country;})[2]};}
function discountedText(pkg,pct){var r=packageRange(pkg);if(!r)return "";var factor=1-pct/100;return money(r.min*factor,r.currency)+" – "+money(r.max*factor,r.currency);}
function formatWat(v){var ms=instant(v);if(isNaN(ms))return "";var d=new Date(ms+3600000),months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];return d.getUTCDate()+" "+months[d.getUTCMonth()]+" "+d.getUTCFullYear();}
function applyGlobalOffer(pct){
var strip=$("#holiday-offer"),block=$("#pricing-offer-block"),offer=$("#hs-offer"),kicker=$("#hs-kicker-text"),note=$("#hs-note");
var label=String(discount.label||"Limited-time offer"),end=formatWat(discount.ends_at),terms=pct+"% off every package in every supported market";
if(strip){strip.hidden=false;strip.style.display="";strip.removeAttribute("aria-hidden");}
if(kicker)kicker.textContent=label;
if(offer)offer.textContent=terms+(end?" · Ends "+end:"");
if(note)note.textContent="The same "+pct+"% discount applies to Starter and Growth prices in every supported market.";
if(block){block.hidden=false;block.style.display="";}
var pk=$("#po-kicker-text"),line=$("#po-line-text"),sub=$("#po-sub-text");if(pk)pk.textContent=label;if(line)line.textContent=terms+(end?". Offer ends "+end+".":".");if(sub)sub.textContent="The displayed ranges already include the global discount. The same percentage applies in every configured country.";
var foot=$("#pricing-footnote");if(foot)foot.textContent="All supported markets receive the same "+pct+"% discount. Final quotations depend on catalogue size and project requirements.";
var countdown=$("#offer-countdown");if(countdown){if(discount.ends_at){countdown.hidden=false;countdown.style.display="";countdown.setAttribute("data-deadline",new Date(instant(discount.ends_at)).toISOString());}else{countdown.hidden=true;countdown.style.display="none";}}
var cta=$("#holiday-cta");if(cta){var msg="Hello Anaxx Commerce, I saw the "+pct+"% global offer and would like to enquire about a storefront.";cta.setAttribute("data-wa-text",msg);var href=cta.getAttribute("href")||"";if(/wa\.me\/\d+/.test(href))cta.setAttribute("href",href.split("?")[0]+"?text="+encodeURIComponent(msg));}
notifyingGlobal=true;try{document.dispatchEvent(new CustomEvent("anaxx:offerchange"));}catch(e){}notifyingGlobal=false;
}
function render(){
var grid=$("#pricing-grid");if(!grid)return;
var wrap=$("#anaxx-market-picker");if(!wrap){wrap=document.createElement("div");wrap.id="anaxx-market-picker";wrap.className="market-picker";wrap.innerHTML='<label class="market-label" for="anaxx-market-select"><span class="market-label-kicker">Regional pricing</span><span class="market-label-title">View prices for</span></label><div class="market-select-wrap"><span class="market-globe" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17M12 3c2.2 2.4 3.3 5.4 3.3 9s-1.1 6.6-3.3 9c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z"/></svg></span><select id="anaxx-market-select" aria-label="Choose country or region"></select><span class="market-chevron" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 6 4.5 4 4.5-4"/></svg></span></div><p class="market-note" id="anaxx-market-note"></p>';grid.parentNode.insertBefore(wrap,grid);$("#anaxx-market-select").addEventListener("change",function(){country=this.value;render();});}
var select=$("#anaxx-market-select"),available=markets.filter(function(m){return m[0]==="NG"||packages.some(function(p){var x=p.regional_prices&&p.regional_prices[m[0]];return x&&x.min!=null&&x.max!=null;});});
if(!available.some(function(m){return m[0]===country;}))country=available.length?available[0][0]:"NG";
select.innerHTML=available.map(function(m){return '<option value="'+m[0]+'" '+(m[0]===country?"selected":"")+'>'+m[1]+"</option>";}).join("");
var pct=activeDiscount(),note=$("#anaxx-market-note");
if(note)note.textContent=pct?(discount.label||"Global offer")+" · "+pct+"% off":"Nigeria pricing follows Anaxx's current offer schedule; international prices show their local base ranges.";
var cards=Array.prototype.slice.call(grid.querySelectorAll(".price-card"));
cards.forEach(function(card){var name=(card.querySelector("h3")||{}).textContent||"",pkg=packages.find(function(p){return String(p.name||"").toLowerCase()===name.toLowerCase();});if(!pkg)return;var el=card.querySelector(".price");if(!el)return;
if(pct){var value=discountedText(pkg,pct);if(value){el.textContent=value;el.setAttribute("data-global-discount",String(pct));}else if(country!=="NG"){el.textContent="Contact us for a local quotation";el.removeAttribute("data-global-discount");}}
else{el.removeAttribute("data-global-discount");if(country!=="NG"){var base=packageRange(pkg);if(base)el.textContent=money(base.min,base.currency)+" – "+money(base.max,base.currency);}}
});
if(pct)applyGlobalOffer(pct);
else if(country==="NG"&&schedule&&typeof AnaxxOffers!=="undefined"){var legacy=AnaxxOffers.resolve(schedule,Date.now());if(legacy){var prior=restoringLegacy;restoringLegacy=true;AnaxxOffers.applyToDom(legacy,document);restoringLegacy=prior;}}
else if(country!=="NG"){var strip=$("#holiday-offer"),block=$("#pricing-offer-block");if(strip){strip.hidden=true;strip.style.display="none";}if(block){block.hidden=true;block.style.display="none";}var count=$("#offer-countdown");if(count){count.hidden=true;count.style.display="none";count.removeAttribute("data-deadline");}notifyingGlobal=true;try{document.dispatchEvent(new CustomEvent("anaxx:offerchange"));}catch(e){}notifyingGlobal=false;}
}
async function load(){db=window.AnaxxDB&&window.AnaxxDB.getClient();if(!db)return;
var p=await db.from("pricing_packages").select("name,regional_prices").eq("status","published");if(p.error)throw p.error;packages=p.data||[];
var s=await db.from("site_settings").select("key,value").in("key",["global_discount_schedule","offer_schedule"]);if(s.error)throw s.error;(s.data||[]).forEach(function(row){if(row.key==="global_discount_schedule")discount=parseObject(row.value)||discount;if(row.key==="offer_schedule")schedule=parseObject(row.value);});render();}
function start(){if(mounted)return;mounted=true;var grid=$("#pricing-grid");if(grid){var mo=new MutationObserver(function(records){if(records.some(function(rec){return !(rec.target.closest&&rec.target.closest(".price"));}))render();});mo.observe(grid,{childList:true,subtree:true});}
var tries=0,timer=setInterval(function(){tries++;if(window.AnaxxDB&&window.AnaxxDB.getClient()){clearInterval(timer);load().catch(function(e){if(window.console)console.warn("Market pricing unavailable:",e);});}if(tries>20)clearInterval(timer);},500);document.addEventListener("anaxx:offerchange",function(){if(!restoringLegacy&&!notifyingGlobal)render();});}
document.addEventListener("DOMContentLoaded",start);setTimeout(start,900);
})();