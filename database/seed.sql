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
('hero_subtitle', 'We set up a polished storefront around your brand, load your starting catalogue and connect WhatsApp ordering. You get a private vendor dashboard to manage products, photos, prices, categories and availability. Customers send orders to your WhatsApp, and you confirm payment directly with them.'),
('hero_primary_cta_label', 'Explore Our Services'),
('hero_primary_cta_url', '#services'),
('hero_secondary_cta_label', 'View Our Work'),
('hero_secondary_cta_url', '#portfolio'),
('about_title', 'A digital commerce studio built for growing businesses'),
('about_body', E'Anaxx Commerce is a digital commerce studio helping small and medium-sized businesses establish a professional online presence. We build each storefront, set up the initial catalogue and provide a private vendor dashboard for day-to-day product updates.\n\nEach business has its own brand, catalogue and account access. Customers browse on a mobile-friendly storefront, add items to a cart and send their order through WhatsApp. You confirm availability, delivery and payment directly with the customer.\n\nApplications are reviewed manually. We agree the scope and quotation before work starts, then stay available for launch support and ongoing care.'),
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
('Store Hosting & Launch', 'We configure and publish your storefront on its hosted Anaxx link, then help you check it before launch.', 'globe', 6);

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
('Do I need my own domain?', 'Your store launches on a hosted Anaxx link. Custom-domain support is not part of the current standard setup, so we only discuss it when we have confirmed it can be supported for your store.', 2),
('How do customers pay me?', 'Customers send their cart to your WhatsApp. You confirm availability, delivery and payment directly with them. The current storefront setup does not take online card payments.', 3),
('Can I update products myself?', 'Yes. Once your store is set up and your account is invited, use the private vendor dashboard to add or edit products, upload photos, update prices and categories, and change availability. Applications are reviewed manually; submitting the form does not create a store or account.', 4);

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
