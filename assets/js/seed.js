/* ANAXX COMMERCE — Fallback seed data (preview mode only)
   Content reviewed: no invented testimonials, stats, or guarantees.
   Demo projects are flagged is_demo. */
window.ANAXX_SEED = {
  settings: {
    business_name: "Anaxx Commerce",
    tagline: "Your business deserves its own space online.",
    hero_title: "Your business deserves its own space online.",
    hero_subtitle: "We set up a polished storefront around your brand, load your starting catalogue and connect WhatsApp ordering. You get a private vendor dashboard to manage products, photos, prices, categories and availability. Customers send orders to your WhatsApp, and you confirm payment directly with them.",
    hero_primary_cta_label: "Explore the services",
    hero_primary_cta_url: "#services",
    hero_secondary_cta_label: "See a live demo",
    hero_secondary_cta_url: "#portfolio",
    hero_image_url: "",
    about_title: "A practical online storefront for your business.",
    about_body: "Anaxx Commerce is a founder-led digital commerce studio based in Port Harcourt, Rivers State, Nigeria. We work with product-based businesses that want a more organised way to present their products online.\n\nWe design and build branded storefronts with product catalogues, product previews, a cart and WhatsApp ordering. Each project is scoped and quoted before work begins. The aim is to give customers a clearer way to browse while giving business owners a private dashboard for everyday catalogue management.\n\nOur public examples are demonstration and test storefronts created by Anaxx. They are not client projects, customer endorsements or testimonials.",
    about_clients_title: "Businesses we build for",
    about_clients_body: "Our storefronts are designed for product-based businesses such as wig and hair vendors, skincare and beauty brands, fashion sellers, retailers and lifestyle businesses. These are the types of businesses we serve, not a list of claimed clients.",
    founder_name: "Celestine Churchill Ebiriene",
    founder_role: "Founder",
    founder_studio_line: "A founder-led digital commerce studio based in Port Harcourt, Nigeria",
    founder_bio: "Anaxx Commerce is operated by Celestine Churchill Ebiriene. The studio works with product-based businesses to plan and build branded storefronts, organise product catalogues and provide a WhatsApp-led ordering experience.",
    about_mission: "Our mission is to give every small business a beautiful, trustworthy home on the internet — without the complexity of enterprise platforms.",
    whatsapp_number: "",
    email: "",
    address: "",
    seo_title: "Anaxx Commerce — Your business deserves its own space online",
    seo_description: "A digital commerce studio helping small businesses launch branded online storefronts with catalogue setup, WhatsApp ordering, private vendor dashboards and ongoing support.",
    logo_url: "",
    favicon_url: "",
    og_image_url: "",
    brand_primary: "#1C1B18",
    brand_secondary: "#A67C44",
    brand_accent: "#C9A96A",
    brand_bg: "#FAF7F1",
    brand_surface: "#FFFFFF",
    heading_font: "serif",
    body_font: "sans",
    button_style: "pill",
    border_radius: "20",
    /* Date-scoped offers, same shape the console writes. Empty or unreadable
       falls back to the built-in strip in index.html. See offer-schedule.js. */
    offer_schedule: {
  "version": 1,
  "timezone": "Africa/Lagos",
  "periods": [
    {
      "id": "christmas-2026",
      "label": "Christmas offer (40% / 25%)",
      "kind": "offer",
      "enabled": true,
      "starts_at": "2026-12-01T00:00:00+01:00",
      "ends_at": "2026-12-31T23:59:59+01:00",
      "strip": {
        "show": true,
        "kicker": "Christmas season offer",
        "terms": [
          "**40%** off **Starter** packs",
          "**25%** off **Growth** packs"
        ],
        "ends_label": "",
        "note": "Both storefront packages, this season. You still get a clear quotation first, and the discount comes off that agreed price.",
        "cta_label": "Claim the offer on WhatsApp",
        "cta_message": "Hello Anaxx Commerce, I saw the Christmas offer (40% off Starter packs, 25% off Growth packs) and I'd like to know more.",
        "countdown": true,
        "aria": "Current offer: 40% off Starter packs and 25% off Growth packs for the Christmas season."
      },
      "pricing": {
        "show": true,
        "kicker": "Christmas season offer",
        "line": "**40% off Starter packs** and **25% off Growth packs**. Offer ends {ends_long}, new year deals follow.",
        "sub": "The ranges on the two store cards below already include this discount. Mention the offer when you enquire and it stays on your quote.",
        "note": "The ranges above are what each tier costs at its season discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦48,000 - ₦72,000",
        "growth": "₦112,500 - ₦172,500"
      }
    },
    {
      "id": "new-year-2027",
      "label": "New year offer (50% off both)",
      "kind": "offer",
      "enabled": true,
      "starts_at": "2027-01-01T00:00:00+01:00",
      "ends_at": "2027-01-15T23:59:59+01:00",
      "strip": {
        "show": true,
        "kicker": "New year offer",
        "terms": [
          "**50%** off **both** packages"
        ],
        "ends_label": "",
        "note": "Starter and Growth, both at half price, until 15 January. You still get a clear quotation first, and the discount comes off that agreed price.",
        "cta_label": "Claim the new year offer on WhatsApp",
        "cta_message": "Hello Anaxx Commerce, I saw the new year offer (50% off both packages) and I'd like to know more.",
        "countdown": true,
        "aria": "Current offer: 50% off both packages for the new year."
      },
      "pricing": {
        "show": true,
        "kicker": "New year offer",
        "line": "**50% off both packages.** Offer ends {ends_long}, standard pricing follows.",
        "sub": "The ranges on the two store cards below already include the discount. Mention the offer when you enquire and it stays on your quote.",
        "note": "The ranges above are what each tier costs at the new year discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦40,000 - ₦60,000",
        "growth": "₦75,000 - ₦115,000"
      }
    },
    {
      "id": "standard-2027",
      "label": "Standard pricing (no offer)",
      "kind": "standard",
      "enabled": true,
      "starts_at": "2027-01-16T00:00:00+01:00",
      "ends_at": "",
      "strip": {
        "show": false,
        "kicker": "",
        "terms": [],
        "ends_label": "",
        "note": "",
        "cta_label": "",
        "cta_message": "",
        "countdown": false,
        "aria": ""
      },
      "pricing": {
        "show": false,
        "kicker": "",
        "line": "",
        "sub": "",
        "note": "The ranges above are the full price for each tier. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦80,000 - ₦120,000",
        "growth": "₦150,000 - ₦230,000"
      }
    }
  ]
}
  },
  nav: [
    { label: "Home", url: "#home", sort_order: 1 },
    { label: "Services", url: "#services", sort_order: 2 },
    { label: "Portfolio", url: "#portfolio", sort_order: 3 },
    { label: "Pricing", url: "#pricing", sort_order: 4 },
    { label: "How It Works", url: "#how-it-works", sort_order: 5 },
    { label: "About", url: "#about", sort_order: 6 },
    { label: "Contact", url: "#contact", sort_order: 7 }
  ],
  services: [
    { title: "Branded Storefront Design", description: "A custom storefront built around your business identity, products and agreed package scope. Starter is a focused one-page store; Growth adds room for multiple pages and deeper product browsing.", icon: "store", sort_order: 1 },
    { title: "Product Catalogue Setup", description: "We organise the starting catalogue using the product photos, names, prices, descriptions and categories you provide. Catalogue size and setup work are agreed in your quotation before the build begins.", icon: "grid", sort_order: 2 },
    { title: "Cart and WhatsApp Ordering", description: "Customers can browse products, choose available options and add items to a cart before sending order details to your business WhatsApp. You confirm stock, delivery and payment directly; the storefront does not process card payments.", icon: "chat", sort_order: 3 },
    { title: "Private Store Management Dashboard", description: "Manage everyday catalogue details yourself: add or edit products, upload photos, update prices and categories, and change availability. Storefront theme and layout settings remain managed by Anaxx.", icon: "edit", sort_order: 4 },
    { title: "Launch Preparation and Support", description: "We prepare the storefront for launch, check the agreed shopping flow on mobile and desktop, and guide you through preview and approval. Your project includes 30 calendar days of post-launch support under the stated support terms.", icon: "shield", sort_order: 5 },
    { title: "Optional Store Maintenance", description: "After launch, you can choose a separate monthly or quarterly maintenance plan for the catalogue updates and support listed in that plan. Maintenance is optional, is not included in the storefront build price, and can be skipped.", icon: "heart", sort_order: 6 }
  ],
  portfolio: [
    { title: "Velora Hair", category: "Wig vendor · Wig Starter demo", brand: "velora", tier: "Starter", wordmark: "VELORA", description: "One-page storefront: hero, category rail, catalogue grid and one-tap WhatsApp ordering. The smallest honest way to get a wig brand online. Demonstration project, not client work.", is_demo: true, image_url: "https://rartqeehwlaonuwibrzf.supabase.co/storage/v1/object/public/media/demo-starter.jpg", project_url: "https://anaxx-storefront-preview.pages.dev/s/velora-hair-starter", sort_order: 1 },
    { title: "Velora Hair", category: "Wig vendor · Wig Growth demo", brand: "velora", tier: "Growth", wordmark: "VELORA", description: "Multi-page storefront: full catalogue with search and filters, product pages with length and colour options, collections, WhatsApp ordering throughout. Demonstration project, not client work.", is_demo: true, image_url: "https://rartqeehwlaonuwibrzf.supabase.co/storage/v1/object/public/media/demo-growth.jpg", project_url: "https://anaxx-storefront-preview.pages.dev/s/velora-hair-growth", sort_order: 2 },
    { title: "NÉRIA Skin", category: "Skincare · Starter template", brand: "neria", tier: "Starter", wordmark: "NÉRIA", description: "A quieter, editorial take on the starter template: routine-led hero, three-product launch set, and re-ordering straight through WhatsApp. Demonstration project, not client work.", is_demo: true, image_url: "assets/images/demos/neria-skin-starter.jpg", project_url: "https://anaxx-storefront-preview.pages.dev/s/neria-skin-starter", sort_order: 3 },
    { title: "NÉRIA Skin", category: "Skincare · Growth demo", brand: "neria", tier: "Growth", wordmark: "NÉRIA", description: "A multi-page skincare storefront with ingredient notes, routine bundles, product pages and WhatsApp ordering. Demonstration project, not client work.", is_demo: true, image_url: "assets/images/demos/neria-skin.jpg", project_url: "https://anaxx-storefront-preview.pages.dev/s/neria-skin", sort_order: 4 }
  ],
  pricing: [
    { name: "Starter Store", price: "Custom quote", description: "A focused one-page branded storefront for a business getting its products online.", features: ["Custom one-page branded storefront", "Initial product catalogue setup within the agreed scope", "Product previews, cart and WhatsApp ordering", "Mobile-responsive design", "Private vendor dashboard for products, photos, prices, categories and availability", "Launch preparation and 30 calendar days of post-launch support"], sort_order: 1 },
    { name: "Growth Store", price: "Custom quote", description: "An expanded storefront for a business that needs more pages and more ways for customers to browse its products.", features: ["Everything included in Starter", "Multiple storefront pages and category pages", "Dedicated product detail pages", "Product search, filters and sorting", "Product options and variant selections where configured", "SEO foundations", "Private vendor dashboard for catalogue management", "Launch preparation and 30 calendar days of post-launch support"], sort_order: 2 }
  ],
  faqs: [
    { question: "How long does it take to launch my store?", answer: "Work begins after the 50% deposit has been received and verified and all required project materials are complete. The estimated delivery period is 10 to 15 working days from the later of those two events. Your quotation will confirm the project scope and timeline." },
    { question: "Do I need my own domain?", answer: "The standard setup launches on a hosted Anaxx storefront link. A custom domain is not included in the standard package. If you want one, ask before the quotation is finalised so availability, cost and setup responsibility can be confirmed in writing." },
    { question: "How do customers pay me?", answer: "Customers add products to their cart and send the order details to your business WhatsApp. You confirm stock, delivery and payment directly with the customer. The storefront does not collect card payments, process payments or arrange delivery." },
    { question: "How do I change products or prices later?", answer: "Your private vendor dashboard lets you add or edit products, upload photos, update prices and categories, and change availability. Store design and theme settings remain managed by Anaxx. Vendor applications are reviewed manually; applying does not automatically create a store or account." },
    { question: "Who owns the website and the content?", answer: "You retain ownership of your business identity, brand assets, product photos, product text, catalogue content and customer data. Anaxx retains its shared platform, runtime, templates and underlying code. Any separately commissioned bespoke deliverables or custom-domain arrangements must be expressly described in your quotation and service agreement." },
    { question: "What happens if I stop paying for maintenance?", answer: "Maintenance is optional and is separate from the storefront build. If you do not take or renew a maintenance plan, Anaxx stops carrying out the included catalogue and content updates for that plan. Your hosted storefront continues under the hosting and service terms; this is not a promise of indefinite hosting or a guarantee against third-party free-tier changes." },
    { question: "Do you work with businesses outside Port Harcourt?", answer: "Yes. Enquiries, onboarding and project communication can be handled remotely through WhatsApp and phone. We confirm the project scope, payment arrangements and any country-specific requirements before accepting the work." },
    { question: "What do you need from me to start?", answer: "Please prepare clear product photos, product names and prices, descriptions or key details, categories, available options where relevant, and the WhatsApp number that should receive orders. You must have the right to use the content and images you provide. We will confirm any additional materials needed for your agreed scope." },
    { question: "How much does a store cost?", answer: "The Starter and Growth cards above show the current price ranges. Your final price depends on the catalogue and scope agreed in your quotation. No work begins until you have received and accepted a clear written quotation." },
    { question: "What is the difference between Starter and Growth?", answer: "Starter is a focused one-page storefront. Growth is an expanded multi-page storefront with more room for category browsing and dedicated product pages. Both packages include product previews, a cart and WhatsApp ordering. The exact features and catalogue scope are listed in your quotation." },
    { question: "How do payments work?", answer: "The standard project payment schedule is 50% upfront as a deposit and the remaining 50% before publication. Payment is by bank transfer. A payment counts only after it has been received and verified in the Anaxx Commerce account. We do not begin work on an unverified transfer." },
    { question: "How many revisions are included?", answer: "The standard build includes two consolidated rounds of revisions during the preview stage. Please gather feedback and send it together for each round. Requests that change the agreed scope or add new features may require a separate quotation." },
    { question: "How long do I have to review the preview?", answer: "You have five working days to review the preview and send your feedback. If we have not received a response, we send a reminder and allow a further five working days. Silence is not treated as approval; publication requires your written approval and the cleared project balance." },
    { question: "Do I get support after launch?", answer: "The standard build includes 30 calendar days of post-launch support, handled Monday to Friday, 9:00am to 5:00pm West Africa Time. We aim to acknowledge a support request within one working day. This is an acknowledgement target, not a guaranteed resolution time; new work and scope changes are quoted separately." },
    { question: "Can I cancel or request a refund?", answer: "You can request cancellation in writing. The deposit is not automatically forfeited: the amount due is calculated from work actually completed and any qualifying third-party costs you approved in writing. If a refund is due, it is paid by bank transfer within 10 working days after the amount is agreed in writing. Read the Refund & Cancellation Policy for the calculation and details." },
    { question: "Is maintenance included in the build price?", answer: "No. Optional maintenance is a separate service and is not included in the one-time Starter or Growth build price. Available monthly or quarterly options and their scope are described on the maintenance plans page. You can manage your catalogue yourself through the vendor dashboard." }
  ],
  testimonials: [],
  socials: [],
  sections: [
    { type: "hero", title: "Your business deserves its own space online.", subtitle: "Custom online storefronts for small and medium-sized businesses.", layout: "centered", style_variant: "charcoal", is_visible: true, sort_order: 1 },
    { type: "services", title: "What we do", subtitle: "A storefront built and deployed, a working catalogue, WhatsApp ordering, and someone to keep it running.", layout: "grid-3", style_variant: "ivory", is_visible: true, sort_order: 2 },
    { type: "portfolio", title: "See before you decide", subtitle: "Browse live and upcoming demonstration storefronts. Every card is clearly marked as a demo.", layout: "grid-2", style_variant: "charcoal", is_visible: true, sort_order: 3 },
    { type: "how_it_works", title: "How it works", subtitle: "From first enquiry to launch — a clear, guided path.", layout: "steps", style_variant: "ivory", is_visible: true, sort_order: 4 },
    { type: "pricing", title: "Pricing", subtitle: "Two simple packages. Final quotes are tailored to your catalogue and needs.", layout: "cards-3", style_variant: "sand", is_visible: true, sort_order: 5 },
    { type: "about", title: "YOUR BUSINESS DESERVES ITS OWN SPACE ONLINE.", subtitle: "A founder-led digital commerce studio.", layout: "split", style_variant: "ivory", is_visible: true, sort_order: 6 },
    { type: "benefits", title: "What You Can Expect", subtitle: "No hype, no borrowed praise. Just what working with us actually looks like.", layout: "grid-2", style_variant: "sand", is_visible: true, sort_order: 7 },
    { type: "faq", title: "Frequently asked questions", subtitle: "", layout: "accordion", style_variant: "ivory", is_visible: true, sort_order: 8 },
    { type: "contact_cta", title: "Ready to open your online store?", subtitle: "Tell us about your business — we'll take care of the rest.", layout: "centered", style_variant: "charcoal", is_visible: true, sort_order: 9 }
  ]
};
