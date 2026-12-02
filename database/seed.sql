-- ============================================================
-- ANAXX COMMERCE — Initial seed data
-- Run AFTER schema.sql + policies.sql.
-- Demo projects are flagged is_demo = true.
-- No fabricated testimonials, stats, or contact details.
-- ============================================================

-- Site settings
insert into public.site_settings (key, value) values
('business_name', 'Anaxx Commerce'),
('tagline', 'Your business deserves its own space online.'),
('hero_title', 'Your business deserves its own space online.'),
('hero_subtitle', 'We design and build custom online storefronts for small and medium-sized businesses — with product catalogues, WhatsApp ordering, and ongoing care, so you can sell with confidence from day one.'),
('hero_primary_cta_label', 'Explore Our Services'),
('hero_primary_cta_url', '#services'),
('hero_secondary_cta_label', 'View Our Work'),
('hero_secondary_cta_url', '#portfolio'),
('about_title', 'A digital commerce studio built for growing businesses'),
('about_body', E'Anaxx Commerce helps small and medium-sized businesses establish a professional online presence through custom-built online storefronts. We combine elegant design, clear product presentation, and simple ordering — including WhatsApp checkout — so your customers can browse, choose, and buy with ease.\n\nOur approach is personal and practical: we listen first, design around your brand, set up your catalogue with care, and stay with you after launch for maintenance, updates, and growth.'),
('about_mission', 'Our mission is to give every small business a beautiful, trustworthy home on the internet — without the complexity of enterprise platforms.'),
('whatsapp_number', ''),
('email', ''),
('address', ''),
('seo_title', 'Anaxx Commerce — Your business deserves its own space online'),
('seo_description', 'Custom online storefronts for small and medium-sized businesses. Catalogue setup, WhatsApp ordering, maintenance and deployment.'),
('logo_url', ''),
('favicon_url', ''),
('og_image_url', '')
on conflict (key) do update set value = excluded.value;

-- Hero banner image (optional; empty = use the built-in illustrative mock).
-- Insert-only so re-running the seed never wipes an admin-set image.
insert into public.site_settings (key, value) values
('hero_image_url', '')
on conflict (key) do nothing;

-- Navigation
insert into public.nav_items (label, url, sort_order) values
('Home', '#home', 1),
('Services', '#services', 2),
('Portfolio', '#portfolio', 3),
('Pricing', '#pricing', 4),
('How It Works', '#how-it-works', 5),
('About', '#about', 6),
('Contact', '#contact', 7)
on conflict do nothing;

-- Services
insert into public.services (title, description, icon, sort_order) values
('Custom Storefront Development', 'A bespoke online storefront designed around your brand — elegant, fast, and built to convert browsers into buyers.', 'store', 1),
('Catalogue Setup', 'Your products organised into a clear, searchable catalogue with photos, prices, and descriptions that sell.', 'grid', 2),
('WhatsApp Ordering Integration', 'Customers order in the app they already use. One tap sends their order straight to your WhatsApp.', 'chat', 3),
('Catalogue Management', 'Add, update, and retire products anytime — your store stays accurate without touching code.', 'edit', 4),
('Maintenance & Updates', 'Ongoing care for your store: updates, backups, security, and small improvements as you grow.', 'shield', 5),
('Domain & Deployment', 'We configure your custom domain and deploy your store on fast, secure hosting — handled end to end.', 'globe', 6);

-- Portfolio (demonstrations only)
insert into public.portfolio_projects (title, category, description, is_demo, sort_order) values
('Wig Store — Demonstration', 'Wig Vendor Demo', 'A demonstration storefront for a wig vendor: elegant product grid, shade and length options, and one-tap WhatsApp ordering. This is a demonstration project, not real client work.', true, 1),
('Skincare Store — Demonstration', 'Skincare Demo', 'A demonstration storefront for a skincare brand: clean routines, ingredient highlights, and simple re-ordering via WhatsApp. This is a demonstration project, not real client work.', true, 2);

-- Pricing
insert into public.pricing_packages (name, price, description, features, sort_order) values
('Starter Store', 'Custom quote', 'For new businesses getting online for the first time.', '["Custom storefront design","Product catalogue setup","WhatsApp ordering","Mobile-first responsive design","Launch support"]'::jsonb, 1),
('Growth Store', 'Custom quote', 'For established businesses ready to sell online properly.', '["Everything in Starter","Expanded catalogue management","Custom domain configuration","SEO foundations","Priority updates"]'::jsonb, 2),
('Care Plan', 'Custom quote', 'Ongoing maintenance and updates for a store that keeps growing.', '["Everything in Growth","Regular content updates","Performance & security checks","Dedicated support"]'::jsonb, 3);

-- FAQs
insert into public.faqs (question, answer, sort_order) values
('How long does it take to launch my store?', 'Most storefronts launch within a few weeks, depending on catalogue size and readiness of your product photos and descriptions. We confirm a timeline during consultation.', 1),
('Do I need my own domain?', 'No — we can start you on a free subdomain and configure your custom domain whenever you are ready. Domain configuration is included in our service.', 2),
('How do customers pay me?', 'Orders come to you via WhatsApp, where you confirm details and arrange payment in the way that suits your business — transfer, card link, or cash on delivery.', 3),
('Can I update products myself?', 'Yes. Your catalogue is managed through our admin dashboard, and we can also handle updates for you under a care plan.', 4);

-- Sections
insert into public.sections (type, title, subtitle, layout, style_variant, sort_order) values
('hero', 'Your business deserves its own space online.', 'Custom online storefronts for small and medium-sized businesses.', 'centered', 'ivory', 1),
('services', 'What we do', 'Everything you need to sell online, under one roof.', 'grid-3', 'ivory', 2),
('portfolio', 'Our work', 'Demonstration storefronts showing what your store could look like.', 'grid-2', 'sand', 3),
('how_it_works', 'How it works', 'From first enquiry to launch — a clear, guided path.', 'steps', 'ivory', 4),
('pricing', 'Pricing', 'Three simple packages. Final quotes are tailored to your catalogue and needs.', 'cards-3', 'sand', 5),
('about', 'About Anaxx Commerce', '', 'split', 'ivory', 6),
('testimonials', 'Kind words', '', 'grid-3', 'ivory', 7),
('faq', 'Frequently asked questions', '', 'accordion', 'ivory', 8),
('contact_cta', 'Ready to open your online store?', 'Tell us about your business — we will take care of the rest.', 'centered', 'charcoal', 9);
