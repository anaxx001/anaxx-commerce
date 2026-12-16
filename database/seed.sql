-- ============================================================
-- ANAXX COMMERCE — Initial seed data
-- Run AFTER schema.sql + policies.sql.
-- Demo projects are flagged is_demo = true.
-- No fabricated testimonials, stats, or contact details.
-- Keep this seed aligned with the live service and runtime features.
-- ============================================================

-- Site settings
insert into public.site_settings (key, value) values
('business_name', 'Anaxx Commerce'),
('tagline', 'Your business deserves its own space online.'),
('hero_title', 'Your business deserves its own space online.'),
('hero_subtitle', 'We set up a polished storefront around your brand, load your starting catalogue and connect WhatsApp ordering. You get a private vendor dashboard to manage products, photos, prices, categories and availability. Customers send orders to your WhatsApp, and you confirm payment directly with them.'),
('hero_primary_cta_label', 'Explore the services'),
('hero_primary_cta_url', '#services'),
('hero_secondary_cta_label', 'See a live demo'),
('hero_secondary_cta_url', '#portfolio'),
('about_title', 'YOUR BUSINESS DESERVES ITS OWN SPACE ONLINE.'),
('about_body', E'Anaxx Commerce is a digital commerce studio helping small and medium-sized businesses establish a professional online presence. We build each storefront, set up the initial catalogue and provide a private vendor dashboard for day-to-day product updates.\n\nEach business has its own brand, catalogue and account access. Customers browse on a mobile-friendly storefront, add items to a cart and send their order through WhatsApp. You confirm availability, delivery and payment directly with the customer.\n\nApplications are reviewed manually. We agree the scope and quotation before work starts, then stay available for launch support and ongoing care.'),
('about_mission', 'Our mission is to give every small business a beautiful, trustworthy home on the internet — without the complexity of enterprise platforms.'),
('whatsapp_number', ''),
('email', 'anaxxprime@gmail.com'),
('address', ''),
('seo_title', 'Anaxx Commerce — Your business deserves its own space online'),
('seo_description', 'A digital commerce studio helping small businesses launch branded online storefronts with catalogue setup, WhatsApp ordering, private vendor dashboards and ongoing support.'),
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
('Storefront Setup', 'Your storefront is built around your brand, with the agreed scope and delivery timeline confirmed before work begins.', 'store', 1),
('Product Catalogue Setup', 'Your products organised properly: clear categories, real photos, correct prices and descriptions a customer can actually read.', 'grid', 2),
('WhatsApp Ordering Integration', 'One tap turns a cart into a WhatsApp message with the selected items, quantities and total ready to send.', 'chat', 3),
('Store Launch & Deployment', 'We publish your storefront on a hosted Anaxx link, verify the catalogue and WhatsApp ordering, and provide the agreed handover and launch support.', 'globe', 4),
('Catalogue Management', 'Manage your catalogue through your private vendor dashboard: add and edit products, update photos and prices, organise categories, and change availability.', 'edit', 5),
('Website Maintenance & Support', 'Ongoing care after launch: fixes, small changes and someone to message when something looks wrong.', 'shield', 6);

-- Portfolio (demonstrations only; links are set only when the matching demo is live)
insert into public.portfolio_projects (title, category, description, is_demo, sort_order) values
('Wig Store — Starter Demo', 'Wig Vendor Demo', 'A one-page demonstration storefront for a wig vendor, with a branded hero, catalogue, product preview and WhatsApp cart ordering. This is a demonstration project, not real client work.', true, 1),
('Wig Store — Growth Demo', 'Wig Vendor Demo', 'A multi-page demonstration storefront with search, filters, product detail pages, collections and WhatsApp ordering throughout. This is a demonstration project, not real client work.', true, 2),
('Skincare Store — Demonstration', 'Skincare Demo', 'A demonstration storefront for a skincare brand: product categories, routine-focused browsing and WhatsApp ordering. This is a demonstration project, not real client work.', true, 3);

-- Pricing
insert into public.pricing_packages (name, price, description, features, sort_order) values
('Starter Store', '₦48,000 - ₦72,000', 'For new businesses getting online for the first time.', '["Branded one-page storefront","Initial product catalogue setup","Product preview and WhatsApp cart ordering","Mobile-first responsive design","Private vendor dashboard","Launch support"]'::jsonb, 1),
('Growth Store', '₦112,500 - ₦172,500', 'For established businesses ready to sell online properly.', '["Everything in Starter","Expanded pages and categories","Search, filters and sorting","Product detail pages","SEO foundations","Private vendor dashboard","Launch support"]'::jsonb, 2);

-- FAQs
insert into public.faqs (question, answer, sort_order) values
('How long does it take to launch my store?', 'Work begins after the deposit is verified and the required materials are received. The estimated delivery period is 10 to 15 working days from the later of those two events.', 1),
('Do I need my own domain?', 'Your storefront launches on a hosted Anaxx link. Custom-domain support is not part of the standard setup; ask us and we will confirm availability before quoting it.', 2),
('How do customers pay me?', 'Customers send their cart to your WhatsApp. You confirm availability, delivery and payment directly with them. The storefront does not collect online card payments.', 3),
('How do I change products or prices later?', 'Once your store is set up and your account is invited, use the private vendor dashboard to add or edit products, upload photos, update prices and categories, and change availability. We can still help when you need us. Applications are reviewed manually; submitting the form does not create a store or account.', 4),
('Who owns the website and the content?', 'Your brand, product photos and catalogue content remain yours. Under the standard setup, your storefront is hosted on an Anaxx link. We explain any separately agreed domain arrangements before work begins.', 5),
('What happens if I stop paying for maintenance?', 'The site stays up and stays yours. Nothing is switched off. What stops is us making changes for you, so you would handle updates yourself or come back when you need us.', 6),
('Do you work with businesses outside Port Harcourt?', 'Yes. Setup and onboarding can be handled remotely through WhatsApp and phone, so we can work with businesses beyond Port Harcourt.', 7),
('What do you need from me to start?', 'Your product photos, the name and price of each item, how you want them grouped into categories, and the WhatsApp number your orders should go to. That is enough to begin.', 8),
('How much does a store cost?', 'The Starter and Growth cards above show the current price ranges. Where you land inside a range depends on your catalogue and requirements. You receive one clear quotation before work begins.', 9);

-- Sections
insert into public.sections (type, title, subtitle, layout, style_variant, is_visible, sort_order) values
('hero', 'Your business deserves its own space online.', 'A digital commerce studio helping small and medium-sized businesses establish a professional online presence.', 'centered', 'ivory', true, 1),
('services', 'What we do', 'A storefront built and deployed, a working catalogue, WhatsApp ordering, and someone to keep it running.', 'grid-3', 'ivory', true, 2),
('portfolio', 'Our work', 'Demonstration storefronts showing what your store could look like.', 'grid-2', 'sand', true, 3),
('how_it_works', 'How it works', 'From first enquiry to launch — a clear, guided path.', 'steps', 'ivory', true, 4),
('pricing', 'Pricing', 'Two simple packages. Final quotes are tailored to your catalogue and needs.', 'grid-2', 'sand', true, 5),
('about', 'About Anaxx Commerce', '', 'split', 'ivory', true, 6),
('testimonials', 'What You Can Expect', '', 'grid-3', 'ivory', false, 7),
('faq', 'Frequently asked questions', '', 'accordion', 'ivory', true, 8),
('contact_cta', 'Ready to open your online store?', 'Tell us about your business — we will take care of the rest.', 'centered', 'charcoal', true, 9);
