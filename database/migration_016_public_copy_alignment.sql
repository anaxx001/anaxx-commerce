-- Anaxx Commerce public copy alignment (safe, conditional updates).
-- Existing admin-edited content is preserved: only known legacy copy is replaced.

update public.site_settings
set value = 'We set up a polished storefront around your brand, load your starting catalogue and connect WhatsApp ordering. You get a private vendor dashboard to manage products, photos, prices, categories and availability. Customers send orders to your WhatsApp, and you confirm payment directly with them.'
where key = 'hero_subtitle'
  and value ilike '%It goes live on your own domain%';

update public.site_settings
set value = E'Anaxx Commerce is a digital commerce studio helping small and medium-sized businesses establish a professional online presence. We build each storefront, set up the initial catalogue and provide a private vendor dashboard for day-to-day product updates.\n\nEach business has its own brand, catalogue and account access. Customers browse on a mobile-friendly storefront, add items to a cart and send their order through WhatsApp. You confirm availability, delivery and payment directly with the customer.\n\nApplications are reviewed manually. We agree the scope and quotation before work starts, then stay available for launch support and ongoing care.'
where key = 'about_body'
  and value ilike '%hand it over on your own domain%';

update public.faqs
set answer = 'Your store launches on a hosted Anaxx link. Custom-domain support is not part of the current standard setup, so we only discuss it when we have confirmed it can be supported for your store.'
where question = 'Do I need my own domain?' and answer ilike '%custom domain%';

update public.faqs
set answer = 'Customers send their cart to your WhatsApp. You confirm availability, delivery and payment directly with them. The current storefront setup does not take online card payments.'
where question = 'How do customers pay me?' and answer ilike '%WhatsApp%';

update public.faqs
set answer = 'Yes. Once your store is set up and your account is invited, use the private vendor dashboard to add or edit products, upload photos, update prices and categories, and change availability. Applications are reviewed manually; submitting the form does not create a store or account.'
where question in ('Can I update products myself?', 'How do I change products or prices later?')
  and (answer ilike '%dashboard%in development%' or answer ilike '%admin dashboard%');

update public.portfolio_projects
set project_url = 'https://anaxx-storefront-preview.pages.dev/s/velora-hair-starter'
where project_url = 'https://velora-starter.pages.dev' and is_demo = true;

update public.portfolio_projects
set project_url = 'https://anaxx-storefront-preview.pages.dev/s/velora-hair-growth'
where project_url = 'https://velora-hair-415.pages.dev' and is_demo = true;
