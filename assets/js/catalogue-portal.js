(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]; }); };
  var token = (window.location.hash || "").replace(/^#/, "");
  var state = { store:null, categories:[], submissions:[], db:null, editing:null, existingImages:[], newFiles:[], variantEditor:null, objectUrls:[], profile:null, baseProfile:null };
  var API = "";
  function showError(message) { var e=$("#catalogue-error");e.hidden=false;e.textContent=message;$("#catalogue-loading").hidden=true; }
  function formError(message) { var e=$("#catalogue-form-error");e.hidden=!message;e.textContent=message||""; }
  async function api(action, payload) {
    var res = await fetch(API, { method:"POST", headers:{ "Content-Type":"application/json", "apikey":window.ANAXX_CONFIG.SUPABASE_ANON_KEY }, body:JSON.stringify(Object.assign({action:action,token:token,website:$("#catalogue-website").value},payload||{})) });
    var data = await res.json().catch(function(){return {};});
    if (!res.ok || data.error) throw new Error(data.error || "The request could not be completed. Please try again.");
    return data.data;
  }
  function statusLabel(s) { return ({submitted:"Under review",needs_changes:"Changes requested",rejected:"Not accepted",imported:"Added to catalogue"})[s] || s; }
  function dateLabel(v) { try { return new Date(v).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"}); } catch(e){return "";} }
  function cleanupUrls() { state.objectUrls.forEach(function(u){URL.revokeObjectURL(u);});state.objectUrls=[]; }
  function imageItems() {
    var existing=state.existingImages.map(function(x){return {id:x.id,url:x.url,kind:"existing"};});
    var fresh=state.newFiles.map(function(f,i){var u=URL.createObjectURL(f);state.objectUrls.push(u);return {id:String(i),url:u,kind:"new"};});
    return existing.concat(fresh);
  }
  function renderImages() {
    cleanupUrls();
    var items=imageItems(), host=$("#catalogue-image-preview");
    host.innerHTML=items.map(function(x,i){return '<div class="catalogue-image-item"><img src="'+esc(x.url)+'" alt="Product photo preview"><button type="button" data-image-remove="'+i+'" aria-label="Remove photo">×</button></div>';}).join("");
    host.querySelectorAll("[data-image-remove]").forEach(function(b){b.addEventListener("click",function(){
      var item=items[Number(b.getAttribute("data-image-remove"))];
      if(item.kind==="existing")state.existingImages=state.existingImages.filter(function(x){return x.id!==item.id;});
      else state.newFiles.splice(Number(item.id),1);
      renderImages();
    });});
  }
  function mountVariants(initial) {
    state.variantEditor = window.AnaxxProductVariants ? window.AnaxxProductVariants.mount("catalogue-variants-editor",initial||[],{presets:state.profile&&state.profile.presets}) : null;
  }
  function renderTemplateFields(product) {
    var host=$("#catalogue-template-fields"), details=product&&product.product_details||{}, profile=state.profile;
    if(!host||!profile)return;
    host.innerHTML='<div class="catalogue-detail-box catalogue-profile-fields">'+profile.groups.map(function(group,index){
      return '<section class="catalogue-field-group"><div class="catalogue-section-heading"><div><p class="catalogue-kicker">Store-specific details</p><h3>'+esc(group.title)+'</h3><p class="hint">'+esc(group.description||"")+'</p></div><span class="catalogue-group-index">'+String(index+1).padStart(2,"0")+'</span></div><div class="catalogue-field-grid">'+group.fields.map(function(field){
        var value=details[field.key]||"",control="";
        if(field.type==="textarea")control='<textarea data-detail-key="'+esc(field.key)+'" rows="3" maxlength="1800" placeholder="'+esc(field.placeholder||"")+'">'+esc(value)+'</textarea>';
        else if(field.type==="select")control='<select data-detail-key="'+esc(field.key)+'"><option value="">Choose if applicable</option>'+(field.options||[]).map(function(option){return '<option value="'+esc(option)+'"'+(value===option?" selected":"")+'>'+esc(option)+'</option>';}).join("")+'</select>';
        else control='<input data-detail-key="'+esc(field.key)+'" maxlength="180" value="'+esc(value)+'" placeholder="'+esc(field.placeholder||"")+'">';
        return '<div class="field catalogue-dynamic-field"><label>'+esc(field.label)+'</label>'+control+(field.hint?'<span class="hint">'+esc(field.hint)+'</span>':"")+'</div>';
      }).join("")+'</div></section>';
    }).join("")+'</div>';
    $("#catalogue-profile-banner").innerHTML='<div class="catalogue-profile-mark" aria-hidden="true">'+(profile.id==="hair"?"H":profile.id==="beauty"?"B":profile.id==="gadget"?"G":profile.id==="fashion"?"F":profile.id==="food"?"F":profile.id==="service"?"S":"A")+'</div><div><span class="catalogue-kicker">Detected store template</span><strong>'+esc(profile.label)+'</strong><p>'+esc(profile.description)+'</p></div><span class="catalogue-profile-tag">'+(profile.supported?"Tailored fields":"Flexible fields")+'</span>';
    $("#catalogue-variation-guidance").textContent=profile.variationGuidance||"Add selectable options customers can choose, such as sizes, colours, service levels or other genuine choices. Only add price adjustments when the price really changes.";
  }
  function renderForm(p) {
    state.editing=p||null;
    state.existingImages=p?(p.images||[]).map(function(x){return {id:x.id,url:x.url};}):[];
    state.newFiles=[];
    $("#catalogue-submission-id").value=p?p.id:"";
    $("#product-form-title").textContent=p?"Update product details":"Add a product";
    $("#product-name").value=p?p.product_name:"";
    $("#product-category").value=p?p.category:"";
    $("#product-description").value=p?p.description||"":"";
    $("#product-price").value=p&&p.price!=null?p.price:"";
    $("#product-price-was").value=p&&p.price_was!=null?p.price_was:"";
    $("#product-stock").value=p?p.stock_status||"in_stock":"in_stock";
    state.profile=window.AnaxxCatalogueSchemas.resolve(state.baseProfile.templateId,p?p.category:"");
    renderTemplateFields(p);
    $("#product-client-note").value=p?p.client_response||"":"";
    $("#product-photos").value="";
    $("#catalogue-cancel-edit").hidden=!p;
    $("#catalogue-submit").textContent=p?"Resubmit for review":"Submit product for review";
    mountVariants(p?p.variants:[]);
    renderImages();formError("");
    $("#catalogue-product-form").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function renderSubmissions() {
    var host=$("#catalogue-submission-list"), rows=state.submissions;
    $("#catalogue-submission-count").textContent=String(rows.length);
    if(!rows.length){host.innerHTML='<p class="hint">No products submitted yet. Start with your first product above.</p>';return;}
    host.innerHTML=rows.map(function(p){return '<article class="catalogue-submission-item"><strong>'+esc(p.product_name)+'</strong><div class="catalogue-submission-meta"><span>'+esc(p.category)+'</span><span>·</span><span>'+esc(dateLabel(p.created_at))+'</span><span class="catalogue-status '+esc(p.status)+'">'+esc(statusLabel(p.status))+'</span></div>'+(p.admin_note?'<p class="catalogue-admin-note"><strong>Note from Anaxx:</strong> '+esc(p.admin_note)+'</p>':'')+(p.status==="needs_changes"?'<button type="button" class="btn btn-outline btn-sm catalogue-edit-btn" data-edit-submission="'+esc(p.id)+'">Edit and resubmit</button>':'')+'</article>';}).join("");
    host.querySelectorAll("[data-edit-submission]").forEach(function(b){b.addEventListener("click",function(){var p=rows.find(function(x){return x.id===b.getAttribute("data-edit-submission");});if(p)renderForm(p);});});
  }
  async function load() {
    var data=await api("load");
    state.store=data.store;state.categories=data.categories||[];state.submissions=data.submissions||[];state.baseProfile=window.AnaxxCatalogueSchemas.resolve(data.template_id||window.AnaxxCatalogueSchemas.templateFromTheme(data.store&&data.store.theme));state.profile=state.baseProfile;
    renderTemplateFields(null);mountVariants([]);
    var base=state.profile.base||{};
    $("#product-name").closest(".field").querySelector("label").textContent=base.nameLabel||"Product name";
    $("#product-name").placeholder=base.namePlaceholder||"Enter the exact product name";
    $("#product-description").closest(".field").querySelector("label").textContent=base.descriptionLabel||"Product description";
    $("#product-price").closest(".field").querySelector("label").innerHTML=(base.priceLabel||"Price")+' (<span id="product-currency">'+esc(state.store.currency)+'</span>)';
    $("#product-stock").closest(".field").querySelector("label").textContent=base.availabilityLabel||"Availability";
    if(base.availabilityOptions)Array.prototype.forEach.call($("#product-stock").options,function(option){if(base.availabilityOptions[option.value])option.textContent=base.availabilityOptions[option.value];});
    $("#catalogue-store-name").textContent=state.store.name;
    $("#catalogue-form-subtitle").textContent="Add the details customers need for "+state.profile.label.toLowerCase()+". The fields below are tailored to this store.";
    $("#catalogue-currency").textContent=state.store.currency;
    $("#product-currency").textContent=state.store.currency;
    $("#product-category").innerHTML='<option value="">Choose a category</option>'+state.categories.map(function(c){return '<option value="'+esc(c.name)+'">'+esc(c.name)+'</option>';}).join("");
    $("#catalogue-loading").hidden=true;$("#catalogue-content").hidden=false;
    renderSubmissions();
  }
  async function uploadFile(file) {
    var ticket=await api("upload-url",{mime_type:file.type,byte_size:file.size});
    var uploaded=await state.db.storage.from("catalogue-submissions").uploadToSignedUrl(ticket.path,ticket.token,file,{contentType:file.type});
    if(uploaded.error)throw uploaded.error;
    return ticket.upload_id;
  }
  function readForm() {
    var variants=state.variantEditor?state.variantEditor.get():[];
    return {
      submission_id:$("#catalogue-submission-id").value||null,
      product_name:$("#product-name").value.trim(),
      category:$("#product-category").value,
      description:$("#product-description").value.trim(),
      price:$("#product-price").value.trim(),
      price_was:$("#product-price-was").value.trim(),
      stock_status:$("#product-stock").value,
      product_details:Object.assign({_template_id:state.profile.templateId},Array.prototype.reduce.call(document.querySelectorAll("[data-detail-key]"),function(out,el){var value=String(el.value||"").trim();if(value)out[el.getAttribute("data-detail-key")]=value;return out;},{})),
      variants:variants||[],
      client_response:$("#product-client-note").value.trim(),
      image_upload_ids:state.existingImages.map(function(x){return x.id;})
    };
  }
  async function submit(e) {
    e.preventDefault();formError("");
    var btn=$("#catalogue-submit"), payload;
    try {
      payload=readForm();
      if(payload.product_name.length<2)throw new Error("Enter the product name.");
      if(!payload.category)throw new Error("Choose a product category.");
      var missing=Array.prototype.slice.call(document.querySelectorAll("[data-detail-key][required]")).find(function(el){return !String(el.value||"").trim();});if(missing)throw new Error("Complete "+(missing.closest(".field").querySelector("label").textContent||"the required store-specific field")+".");
      if(payload.image_upload_ids.length+state.newFiles.length<1)throw new Error("Add at least one product photo.");
      if(payload.image_upload_ids.length+state.newFiles.length>6)throw new Error("A product can have up to six photos.");
      for(var i=0;i<state.newFiles.length;i++){
        btn.disabled=true;btn.textContent="Uploading photo "+(i+1)+" of "+state.newFiles.length+"…";
        payload.image_upload_ids.push(await uploadFile(state.newFiles[i]));
      }
      btn.disabled=true;btn.textContent="Sending for review…";
      await api("submit",payload);
      state.editing=null;renderForm(null);await load();
      $("#catalogue-submission-list").scrollIntoView({behavior:"smooth",block:"start"});
    } catch(err) { formError(err.message||"Could not submit this product. Please try again."); }
    finally {btn.disabled=false;btn.textContent=state.editing?"Resubmit for review":"Submit product for review";}
  }
  function boot() {
    if(!token){showError("This private product submission link is missing its access code. Ask Anaxx to send you a fresh link.");return;}
    if(!window.ANAXX_CONFIG||!window.ANAXX_CONFIG.SUPABASE_URL||!window.ANAXX_CONFIG.SUPABASE_ANON_KEY){showError("The submission page could not connect. Refresh the page or contact Anaxx.");return;}
    API=window.ANAXX_CONFIG.SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/catalogue-intake";
    state.db=window.AnaxxDB&&window.AnaxxDB.getClient();
    if(!state.db){showError("The secure upload service did not load. Refresh the page or contact Anaxx.");return;}
    $("#catalogue-product-form").addEventListener("submit",submit);
    $("#product-category").addEventListener("change",function(){
      var next=window.AnaxxCatalogueSchemas.resolve(state.baseProfile.templateId,this.value);
      if(next.id===state.profile.id)return;
      var current=state.variantEditor?state.variantEditor.get():[];
      state.profile=next;
      renderTemplateFields(state.editing);
      mountVariants(current||[]);
    });
    $("#catalogue-cancel-edit").addEventListener("click",function(){renderForm(null);});
    $("#catalogue-add-another").addEventListener("click",function(){renderForm(null);});
    $("#product-photos").addEventListener("change",function(){
      var files=Array.prototype.slice.call(this.files||[]);
      if(state.existingImages.length+state.newFiles.length+files.length>6){formError("A product can have up to six photos.");this.value="";return;}
      for(var i=0;i<files.length;i++){
        if(!["image/jpeg","image/png","image/webp","image/gif"].includes(files[i].type)||files[i].size>5*1024*1024){formError("Use JPG, PNG, WebP or GIF photos no larger than 5 MB each.");this.value="";return;}
      }
      state.newFiles=state.newFiles.concat(files);this.value="";renderImages();formError("");
    });
    load().catch(function(err){showError(err.message||"This submission link could not be opened.");});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
