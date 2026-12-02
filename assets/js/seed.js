/* ANAXX COMMERCE — Fallback seed data (preview mode only)
   Content reviewed: no invented testimonials, stats, or guarantees.
   Demo projects are flagged is_demo. */
window.ANAXX_SEED = {
  settings: {
    business_name: "Anaxx Commerce",
    tagline: "Your business deserves its own space online.",
    hero_title: "Your business deserves its own space online.",
    hero_subtitle: "We design and build custom online storefronts for small and medium-sized businesses — with product catalogues, WhatsApp ordering, and ongoing care, so you can present your products professionally online.",
    hero_primary_cta_label: "Explore Our Services",
    hero_primary_cta_url: "#services",
    hero_secondary_cta_label: "View Our Work",
    hero_secondary_cta_url: "#portfolio",
    hero_image_url: "",
    about_title: "A digital commerce studio built for growing businesses",
    about_body: "Anaxx Commerce helps small and medium-sized businesses establish a professional online presence through custom-built online storefronts. We combine clear design, organised product presentation, and simple ordering — including WhatsApp checkout — so your customers can browse and enquire with ease.\n\nOur approach is personal and practical: we listen first, design around your brand, set up your catalogue with care, and stay with you after launch for maintenance and updates.",
    about_mission: "Our mission is to give every small business a clear, trustworthy home on the internet — without the complexity of enterprise platforms.",
    whatsapp_number: "",
    email: "",
    address: "",
    seo_title: "Anaxx Commerce — Your business deserves its own space online",
    seo_description: "Custom online storefronts for small and medium-sized businesses. Catalogue setup, WhatsApp ordering, maintenance and deployment.",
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
    border_radius: "20"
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
    { title: "Custom Storefront Development", description: "A bespoke online storefront designed around your brand — clear, mobile-friendly, and easy for customers to browse.", icon: "store", sort_order: 1 },
    { title: "Catalogue Setup", description: "Your products organised into a clear catalogue with photos, prices, and descriptions.", icon: "grid", sort_order: 2 },
    { title: "WhatsApp Ordering Integration", description: "Customers can send their order to your WhatsApp with one tap — no new apps to learn.", icon: "chat", sort_order: 3 },
    { title: "Catalogue Management", description: "Add, update, and retire products through the admin dashboard — no code changes needed.", icon: "edit", sort_order: 4 },
    { title: "Maintenance & Updates", description: "Ongoing care for your store: content updates, routine checks, and small improvements as you grow.", icon: "shield", sort_order: 5 },
    { title: "Domain & Deployment", description: "We help configure your custom domain and publish your store on hosted infrastructure.", icon: "globe", sort_order: 6 }
  ],
  portfolio: [
    { title: "Wig Store — Demonstration", category: "Wig Vendor Demo", description: "A demonstration storefront for a wig vendor: product grid, shade and length options, and WhatsApp ordering. This is a demonstration project, not real client work.", is_demo: true, sort_order: 1 },
    { title: "Skincare Store — Demonstration", category: "Skincare Demo", description: "A demonstration storefront for a skincare brand: routines, product highlights, and re-ordering via WhatsApp. This is a demonstration project, not real client work.", is_demo: true, sort_order: 2 }
  ],
  pricing: [
    { name: "Starter Store", price: "Custom quote", description: "For new businesses getting online for the first time.", features: ["Custom storefront design", "Product catalogue setup", "WhatsApp ordering", "Mobile-first responsive design", "Launch support"], sort_order: 1 },
    { name: "Growth Store", price: "Custom quote", description: "For established businesses ready to present products online.", features: ["Everything in Starter", "Expanded catalogue management", "Custom domain configuration", "SEO foundations", "Priority updates"], sort_order: 2 },
    { name: "Care Plan", price: "Custom quote", description: "Ongoing maintenance and updates for a store that keeps growing.", features: ["Everything in Growth", "Regular content updates", "Routine performance and security checks", "Dedicated support"], sort_order: 3 }
  ],
  faqs: [
    { question: "How long does it take to launch my store?", answer: "Timelines depend on catalogue size and how ready your product photos and descriptions are. We discuss a realistic timeline during consultation before any work begins." },
    { question: "Do I need my own domain?", answer: "No — we can start you on a hosted subdomain and help you configure a custom domain whenever you are ready." },
    { question: "How do customers pay me?", answer: "Orders come to you via WhatsApp, where you confirm details and arrange payment in the way that suits your business." },
    { question: "Can I update products myself?", answer: "Yes. Your catalogue is managed through the admin dashboard, and we can also handle updates for you under a care plan." }
  ],
  testimonials: [],
  socials: [],
  sections: [
    { type: "hero", title: "Your business deserves its own space online.", subtitle: "Custom online storefronts for small and medium-sized businesses.", layout: "centered", style_variant: "ivory", is_visible: true, sort_order: 1 },
    { type: "services", title: "What we do", subtitle: "Everything you need to sell online, under one roof.", layout: "grid-3", style_variant: "ivory", is_visible: true, sort_order: 2 },
    { type: "portfolio", title: "Our work", subtitle: "Demonstration storefronts showing what your store could look like.", layout: "grid-2", style_variant: "sand", is_visible: true, sort_order: 3 },
    { type: "how_it_works", title: "How it works", subtitle: "From first enquiry to launch — a clear, guided path.", layout: "steps", style_variant: "ivory", is_visible: true, sort_order: 4 },
    { type: "pricing", title: "Pricing", subtitle: "Three simple packages. Final quotes are tailored to your catalogue and needs.", layout: "cards-3", style_variant: "sand", is_visible: true, sort_order: 5 },
    { type: "about", title: "About Anaxx Commerce", subtitle: "", layout: "split", style_variant: "ivory", is_visible: true, sort_order: 6 },
    { type: "testimonials", title: "Kind words", subtitle: "", layout: "grid-3", style_variant: "ivory", is_visible: false, sort_order: 7 },
    { type: "faq", title: "Frequently asked questions", subtitle: "", layout: "accordion", style_variant: "ivory", is_visible: true, sort_order: 8 },
    { type: "contact_cta", title: "Ready to open your online store?", subtitle: "Tell us about your business — we'll take care of the rest.", layout: "centered", style_variant: "charcoal", is_visible: true, sort_order: 9 }
  ]
};
