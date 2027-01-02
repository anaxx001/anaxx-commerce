(function(root){
"use strict";
var profiles={
  hair:{
    id:"hair",label:"Wig & hair catalogue",description:"Hair-specific details and selectable wig options.",groups:[
      {title:"Hair specifications",description:"Use the details supplied by the hair vendor or manufacturer.",fields:[
        {key:"hair_type",label:"Hair type / grade",placeholder:"e.g. Human hair, synthetic, blend"},
        {key:"hair_origin",label:"Hair origin",placeholder:"Only if confirmed by the supplier"},
        {key:"lace_construction",label:"Lace construction",placeholder:"e.g. HD lace, transparent lace, closure"},
        {key:"cap_construction",label:"Cap construction",placeholder:"e.g. 13×4 frontal, 5×5 closure, glueless"},
        {key:"included_items",label:"What's included",placeholder:"e.g. Wig only, band, care kit"}
      ]},
      {title:"Care & ordering",description:"Optional practical information customers may need.",fields:[
        {key:"care_instructions",label:"Care instructions",type:"textarea",placeholder:"Washing, drying and storage instructions"},
        {key:"custom_order_notes",label:"Custom order details",type:"textarea",placeholder:"Lead time or customisation details, if applicable"}
      ]}
    ],
    presets:{
      Length:["10 inch","12 inch","14 inch","16 inch","18 inch","20 inch","22 inch","24 inch","26 inch","28 inch","30 inch"],
      Texture:["Bone straight","Body wave","Deep wave","Loose wave","Kinky curly","Water wave"],
      "Lace type":["HD","Transparent","Regular"],
      "Lace size":["4x4","5x5","13x4","13x6"],
      Colour:["Natural black","1B","2","4","27","30","99J","Custom"],
      Density:["130%","150%","180%","200%","250%"],
      "Cap size":["Small","Medium","Large"]
    }
  },
  beauty:{
    id:"beauty",label:"Skincare & beauty catalogue",description:"Product, formula, shade and usage details.",groups:[
      {title:"Product information",description:"Describe the product using the brand's own packaging or approved product information.",fields:[
        {key:"product_type",label:"Product type",placeholder:"e.g. Cleanser, moisturiser, lip gloss"},
        {key:"size",label:"Net content / size",placeholder:"e.g. 100 ml, 30 g, 5 ml"},
        {key:"skin_type",label:"Suitable skin type",placeholder:"Only where stated by the brand"},
        {key:"shade_or_scent",label:"Shade / scent",placeholder:"e.g. Clear, rose, fragrance-free"},
        {key:"ingredients",label:"Ingredients",type:"textarea",placeholder:"Copy the ingredient list from the packaging"}
      ]},
      {title:"Use & product care",description:"Keep instructions and cautions accurate to the product label.",fields:[
        {key:"how_to_use",label:"How to use",type:"textarea",placeholder:"Brand-provided directions"},
        {key:"warnings",label:"Warnings / cautions",type:"textarea",placeholder:"Include only label instructions"},
        {key:"shelf_life",label:"Shelf life / expiry information",placeholder:"e.g. 12M after opening, expiry date if applicable"}
      ]}
    ],
    presets:{Shade:["Clear","Nude","Pink","Brown","Red","Custom"],"Size":["5 ml","10 ml","15 ml","30 ml","50 ml","100 ml"],"Scent":["Unscented","Floral","Citrus","Other"]}
  },
  gadget:{
    id:"gadget",label:"Gadgets & electronics catalogue",description:"Device specifications, compatibility and included accessories.",groups:[
      {title:"Device specifications",description:"Use exact model and manufacturer details where available.",fields:[
        {key:"brand",label:"Brand",placeholder:"Manufacturer or brand"},
        {key:"model",label:"Model / model number",placeholder:"Exact model reference"},
        {key:"condition",label:"Condition",type:"select",options:["Brand new","Open box","Refurbished","Used"]},
        {key:"storage_or_capacity",label:"Storage / capacity",placeholder:"e.g. 128 GB, 1 TB, 20,000 mAh"},
        {key:"compatibility",label:"Compatibility",placeholder:"Device, operating system or accessory compatibility"},
        {key:"connectivity",label:"Connectivity / power",placeholder:"e.g. Bluetooth 5.3, USB-C, 220–240 V"}
      ]},
      {title:"What's included",description:"List accessories and confirmed after-sales information.",fields:[
        {key:"included_items",label:"In the box",type:"textarea",placeholder:"List the items included with this product"},
        {key:"warranty",label:"Warranty",placeholder:"Only state a confirmed manufacturer or seller warranty"},
        {key:"specifications",label:"Other specifications",type:"textarea",placeholder:"Dimensions, material, processor, compatibility or other relevant specs"}
      ]}
    ],
    presets:{Colour:["Black","White","Silver","Blue","Other"],"Storage":["64 GB","128 GB","256 GB","512 GB","1 TB"],"Capacity":["5000 mAh","10000 mAh","20000 mAh","Other"]}
  },
  fashion:{
    id:"fashion",label:"Fashion & accessories catalogue",description:"Sizing, fit, materials and care details.",groups:[
      {title:"Style & fit",description:"Help customers understand the item before ordering.",fields:[
        {key:"size_and_fit",label:"Size / fit",placeholder:"e.g. UK 8–14, relaxed fit, adjustable"},
        {key:"material",label:"Material / fabric",placeholder:"e.g. Cotton, satin, leather"},
        {key:"colour",label:"Colour",placeholder:"Exact colour names"},
        {key:"style_or_cut",label:"Style / cut",placeholder:"e.g. Maxi, oversized, straight-leg"},
        {key:"measurements",label:"Measurements",type:"textarea",placeholder:"Add garment or item measurements where available"}
      ]},
      {title:"Care & packaging",description:"Optional details supplied by the seller.",fields:[
        {key:"care_instructions",label:"Care instructions",type:"textarea",placeholder:"Washing, cleaning or storage guidance"},
        {key:"included_items",label:"What's included",placeholder:"Accessories or pieces included with the item"}
      ]}
    ],
    presets:{Size:["XS","S","M","L","XL","XXL","One size"],Colour:["Black","White","Beige","Brown","Blue","Other"],"Shoe size":["EU 36","EU 37","EU 38","EU 39","EU 40","EU 41","EU 42","Other"]}
  },
  food:{
    id:"food",label:"Food & consumables catalogue",description:"Flavour, portions, ingredients and dietary information.",base:{nameLabel:"Product / menu item",namePlaceholder:"e.g. Family-size chocolate cake",descriptionLabel:"Menu or product description"},groups:[
      {title:"Product details",description:"Use exact ingredients and portion information. Do not guess allergens.",fields:[
        {key:"flavour",label:"Flavour / variety",placeholder:"e.g. Vanilla, spicy, assorted"},
        {key:"portion_or_weight",label:"Portion / net weight",placeholder:"e.g. 500 g, 6 pieces, serves 4"},
        {key:"ingredients",label:"Ingredients",type:"textarea",placeholder:"List ingredients supplied by the business"},
        {key:"allergen_information",label:"Allergen information",type:"textarea",placeholder:"List known allergens or say not provided"},
        {key:"dietary_information",label:"Dietary information",placeholder:"Only verified labels, e.g. vegetarian"}
      ]},
      {title:"Storage & fulfilment",description:"Set clear expectations for customers.",fields:[
        {key:"storage_instructions",label:"Storage instructions",placeholder:"e.g. Keep refrigerated"},
        {key:"made_to_order_time",label:"Preparation time",placeholder:"e.g. 24 hours, made to order"},
        {key:"best_before",label:"Best-before / use-by information",placeholder:"If applicable"}
      ]}
    ],
    presets:{Flavour:["Vanilla","Chocolate","Strawberry","Spicy","Assorted","Other"],"Pack size":["Single","2 pack","6 pack","12 pack","Family size","Other"]}
  },
  service:{
    id:"service",label:"Services & bookings catalogue",description:"Service scope, duration, delivery and booking requirements.",base:{nameLabel:"Service name",namePlaceholder:"e.g. Bridal styling consultation",descriptionLabel:"Service description",priceLabel:"Starting price",availabilityLabel:"Booking availability",availabilityOptions:{in_stock:"Available for enquiries",low_stock:"Limited availability",sold_out:"Not currently available"}},groups:[
      {title:"Service details",description:"Explain exactly what the customer is booking.",fields:[
        {key:"service_type",label:"Service type",placeholder:"e.g. Consultation, installation, styling"},
        {key:"duration",label:"Duration",placeholder:"e.g. 30 minutes, 2 hours"},
        {key:"delivery_mode",label:"How the service is delivered",type:"select",options:["In person","Online","At the customer's location","At the business location","Flexible / confirm after enquiry"]},
        {key:"service_location",label:"Location / service area",placeholder:"Where the service is provided"},
        {key:"what_is_included",label:"What's included",type:"textarea",placeholder:"List the deliverables included in the price"},
        {key:"customer_requirements",label:"What the customer should prepare",type:"textarea",placeholder:"Documents, equipment, measurements or preparation"}
      ]},
      {title:"Booking notes",description:"Avoid promising a time slot until availability is confirmed.",fields:[
        {key:"booking_requirements",label:"Booking requirements",type:"textarea",placeholder:"Deposit, notice period or information needed to request a booking"},
        {key:"cancellation_notes",label:"Rescheduling / cancellation notes",type:"textarea",placeholder:"Use the business's confirmed policy"}
      ]}
    ],
    presets:{Duration:["15 minutes","30 minutes","45 minutes","1 hour","90 minutes","2 hours","Custom"],"Service option":["Basic","Standard","Premium","Custom"]}
  },
  generic:{
    id:"generic",label:"Product catalogue",description:"Core product information with flexible specifications.",groups:[
      {title:"Product specifications",description:"Add useful details that help customers understand the product.",fields:[
        {key:"brand_or_maker",label:"Brand / maker",placeholder:"Brand or manufacturer"},
        {key:"size_or_dimensions",label:"Size / dimensions",placeholder:"Measurements, weight or capacity"},
        {key:"colour_or_finish",label:"Colour / finish",placeholder:"Exact colour or finish"},
        {key:"material_or_composition",label:"Material / composition",placeholder:"What the product is made from"},
        {key:"specifications",label:"Other specifications",type:"textarea",placeholder:"Other relevant product information"},
        {key:"care_or_usage",label:"Care / usage instructions",type:"textarea",placeholder:"How to use, clean or maintain the product"}
      ]}
    ],
    presets:{Size:["Small","Medium","Large","One size"],Colour:["Black","White","Brown","Blue","Other"],"Material":["Cotton","Leather","Metal","Plastic","Other"]}
  }
};
var aliases={
  wig:"hair","wig-growth":"hair","wig-starter":"hair","hair":"hair","hair-growth":"hair","hair-starter":"hair","hair-store":"hair",
  skin:"beauty","skin-growth":"beauty","skin-starter":"beauty","skincare":"beauty","skincare-growth":"beauty","beauty":"beauty","beauty-growth":"beauty","cosmetics":"beauty",
  gadget:"gadget","gadgets":"gadget","gadget-growth":"gadget","gadgets-growth":"gadget","electronics":"gadget","electronics-growth":"gadget",
  fashion:"fashion","fashion-growth":"fashion","fashion-store":"fashion","clothing":"fashion","clothing-growth":"fashion","apparel":"fashion","accessories":"fashion",
  food:"food","food-growth":"food","bakery":"food","restaurant":"food","catering":"food","consumables":"food",
  service:"service","services":"service","service-growth":"service","services-growth":"service","bookings":"service","booking":"service","booking-growth":"service","bookings-growth":"service","booking-services":"service","service-booking":"service","appointments":"service","appointments-growth":"service"
};
function resolve(templateId,categoryName){var key=String(templateId||"").trim().toLowerCase();var id=aliases[key];if(!id){if(/wig|hair/.test(key))id="hair";else if(/skin|beauty|cosmetic/.test(key))id="beauty";else if(/gadget|electronic|device/.test(key))id="gadget";else if(/fashion|clothing|apparel|accessor/.test(key))id="fashion";else if(/food|bakery|restaurant|catering|consumable/.test(key))id="food";else if(/service|booking|appointment/.test(key))id="service";else id="generic";}
var category=String(categoryName||"").trim().toLowerCase(),categoryId=null;
if(/wig|hair|lace|bundle|closure|extension|weave/.test(category))categoryId="hair";
else if(/skin|beauty|cosmetic|lip|gloss|balm|scrub|eyeliner|makeup|serum|cream|toner|lotion/.test(category))categoryId="beauty";
else if(/gadget|electronic|phone|laptop|computer|device/.test(category))categoryId="gadget";
else if(/fashion|clothing|apparel|shoe|dress|bag|jewel|accessor/.test(category))categoryId="fashion";
else if(/food|bakery|cake|meal|drink|snack|beverage|catering/.test(category))categoryId="food";
else if(/service|booking|appointment|consultation/.test(category))categoryId="service";
if(categoryId&&id!=="service"&&(id==="generic"||id===categoryId||(id==="hair"&&categoryId==="beauty")||(id==="beauty"&&categoryId==="hair")))id=categoryId;
return Object.assign({templateId:key||"generic",supported:id!=="generic"},profiles[id]);}
function templateFromTheme(theme){var data=theme;if(typeof data==="string"){try{data=JSON.parse(data);}catch(e){data={};}}return data&&typeof data==="object"?(data.template||data.template_id||"generic"):"generic";}
function labelForKey(key){return String(key||"").replace(/^_/,"").replace(/_/g," ").replace(/\b\w/g,function(c){return c.toUpperCase();});}
root.AnaxxCatalogueSchemas={resolve:resolve,templateFromTheme:templateFromTheme,labelForKey:labelForKey};
})(window);
