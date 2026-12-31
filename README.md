# ANAXX COMMERCE — Business Website + Admin CMS

The Anaxx Commerce public website and owner admin CMS, with a separate vendor portal, manual vendor-application review, client intake pages, and a multi-store catalogue system. The owner manages the business website and store access; each invited vendor can manage only the store linked to their account.

**Brand message:** *“Your business deserves its own space online.”*

---

## 1. Project structure

```
anaxx-commerce/
├── index.html                  # Public website (single-page with anchored sections)
├── admin/
│   └── index.html              # Owner admin dashboard (CMS + store management)
├── vendor.html                 # Invite-gated vendor portal
├── apply/                      # Public vendor application form (manual review)
├── intake/                     # Private client intake flow
├── pack/                       # Client documents and onboarding forms
├── assets/
│   ├── css/
│   │   ├── main.css            # Public site styles
│   │   └── admin.css           # Dashboard styles
│   ├── js/
│   │   ├── config.js           # Supabase URL + anon key (edit this)
│   │   ├── supabase-client.js  # Supabase client singleton
│   │   ├── seed.js             # Fallback demo data (preview mode only)
│   │   ├── public.js           # Public site renderer
│   │   └── admin.js            # Admin CMS logic (auth + CRUD)
│   └── images/                 # Local images (og-default.png, favicon.svg placeholders + generator)
├── config/
│   └── README.txt
├── database/
│   ├── schema.sql              # Tables, indexes, triggers, storage bucket
│   ├── policies.sql            # Row Level Security policies
│   ├── seed.sql                # Initial content
│   └── migration_002…migration_016_*.sql  # Ordered refinements, stores, vendor access, intake and public-copy updates
├── .env.example                # Environment template
├── _headers                    # Cloudflare Pages security headers (incl. CSP)
├── robots.txt                  # Crawler rules (allow all, block /admin/)
├── sitemap.xml                  # Single-URL sitemap (set the real domain at deploy)
└── README.md
```

**Stack:** HTML5 + CSS3 + Vanilla JavaScript + Supabase (PostgreSQL, Auth, Storage) + Cloudflare Pages + GitHub. No build step required.

---

## 2. Supabase setup (one-time)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase Dashboard, open **SQL Editor → New query**.
3. Paste the full contents of `database/schema.sql` → **Run**.
4. Open a second query, paste `database/policies.sql` → **Run**.
5. Open a third query, paste `database/seed.sql` → **Run** (loads initial services, demo projects, pricing, FAQs, sections).
6. Go to **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **anon public key** → `SUPABASE_ANON_KEY`
7. Edit `assets/js/config.js` and paste those two values (see §6 for the accurate Cloudflare method — Pages does **not** auto-inject env vars into static JS).
8. In **Authentication → Providers → Email**, ensure Email is enabled. In **Authentication → URL Configuration**, add your site URL and the exact client support redirect `https://anaxx-commerce.pages.dev/client-support/` to allowed redirect URLs (needed for client magic-link sign-in and password recovery).

> ⚠️ Never use the `service_role` key in frontend code — it bypasses RLS and gives full database access. The **anon/publishable key** is designed to be public: it only identifies your project. What actually protects data is **Row Level Security** (`policies.sql`) — public visitors can only `SELECT` published rows and `INSERT` enquiries; all writes require an authenticated admin in `admin_users`. Without correct RLS, the anon key alone grants nothing.

---

## 3. Provision the single administrator (securely)

There is **no public registration** and **no hardcoded password**. Create the owner account like this:

1. Supabase Dashboard → **Authentication → Users → Add user**.
2. Enter the owner's email + a strong password → **Create user**. Note the new user's **UUID**.
3. SQL Editor → run:
   ```sql
   insert into public.admin_users (user_id, email)
   values ('PASTE_USER_UUID_HERE', 'owner@example.com');
   ```
4. Sign in at `/admin` with that email/password. The dashboard verifies the `admin_users` row server-side via RLS (`is_admin()` function) — hiding the URL or a client-side flag is **not** used for authorization.
5. **Password recovery:** use “Forgot password?” on the login screen (Supabase emails a reset link). Configure the redirect URL in step 8 above.

To add a second admin later, repeat steps 1–3. To revoke access, delete the row from `admin_users`.

---

## 4. Run locally

No build tools needed. From the project root:

```bash
# Option 1 — Python
python3 -m http.server 8000

# Option 2 — Node
npx serve .
```

Open `http://localhost:8000` (public site) and `http://localhost:8000/admin/` (dashboard).

> Until `config.js` contains real Supabase values, the public site runs in **preview mode** with clearly-labelled sample content so you can review the design. The admin dashboard will prompt you to configure Supabase.
>
> Once Supabase **is** configured, a failed content request no longer shows demo content: the page shows a short "site content could not be loaded" message with a retry button, and the real error is logged in the browser console. That way a broken deploy never looks like a working site.

---

## 5. GitHub upload

```bash
git init
git add .
git commit -m "Anaxx Commerce — website + admin CMS"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/anaxx-commerce.git
git push -u origin main
```

> `.env.example` is a template only — your real keys live in `config.js` (anon key only). Do not commit a service-role key.

---

## 6. Cloudflare Pages deployment

1. Push the repo to GitHub (§5).
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the `anaxx-commerce` repo.
4. Build settings:
   - **Framework preset:** None
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/` (project root — static files are served as-is)
5. **Configure Supabase keys (important — read carefully):** Cloudflare Pages environment variables are **not** automatically available inside static JavaScript files. This project has **no build step**, so there is no automatic injection. Use one of these accurate methods:
   - **Method A — Edit `config.js` directly (recommended, simplest):** paste your Project URL and anon key into `assets/js/config.js`, commit, and redeploy. The anon key is safe to commit because RLS protects the data (see §2 note).
   - **Method B — Build-time substitution:** add a Pages build command that rewrites `config.js` from env vars, e.g. `sed -i "s|https://YOUR_PROJECT_REF.supabase.co|$SUPABASE_URL|; s|your-anon-public-key-here|$SUPABASE_ANON_KEY|" assets/js/config.js`. Set the two vars under Pages → Settings → Environment variables. Only use this if you understand the build step.
   - **Method C — Runtime config file:** create a `config.js` on Cloudflare (e.g. via a Worker or Pages Function) that serves the values — overkill for this project; Method A is preferred.
   > Do **not** expect that merely adding env vars in the Cloudflare dashboard will change the site — without Method B (or similar), the JS never sees them.
6. Deploy. Your site is live at `https://anaxx-commerce.pages.dev`.

The `_headers` file is picked up automatically by Cloudflare Pages.

---

## 7. Custom domains

The standard storefront launches on its hosted Anaxx link. A custom domain is **not included by default** and should only be offered when support, ownership, DNS access, registration, and renewal costs have been confirmed in the client's quotation. If a custom domain is approved, connect it in Cloudflare Pages → **Custom domains**, verify HTTPS, and add the final domain to Supabase Authentication → URL Configuration for any auth redirects.

---

## 8. How the CMS works

| Area | Where | Notes |
|---|---|---|
| Dashboard | `/admin` → Dashboard | Counts, draft status, recent enquiries. No fake analytics. |
| Sections | Sections | Add/edit/delete/reorder reusable sections (hero, services, portfolio, pricing, FAQ, testimonials, contact CTA, rich text, etc.). Control layout, style (ivory/sand/charcoal/bronze), visibility, and draft/published status. |
| Services / Portfolio / Pricing / FAQs / Testimonials | Respective tabs | Full CRUD + ↑↓ reorder + Publish/Draft toggle. Portfolio has a DEMO flag. Pricing features are one-per-line. |
| Navigation & Social | Navigation tab | Manage header links and footer social links. |
| Enquiries | Enquiries | View, open, mark new/contacted/resolved, delete. Public can submit but never read. |
| Site Settings | Settings | Business name, tagline, hero + CTAs, hero image, About, WhatsApp/email/address, SEO, logo/favicon/OG image and design controls. |
| Stores & access | Admin → Stores | Owner creates/deletes stores, selects a supported template and tier, sets draft/live status, and attaches vendor email access. Stores are database records served by the shared storefront runtime; creation does not trigger a per-store build or deployment. |
| Vendor applications | `/apply` and Admin → Applications | Public submissions are reviewed manually. Applying does not create a store, login, or vendor membership. |
| Vendor portal | `/vendor.html` | An invited vendor signs up or signs in with the email attached by the owner and manages only their assigned store. |
| Client intake | `/intake/` | Private onboarding and project-detail collection for clients after initial contact. |
| Client support | `/client-support/` | Email magic-link sign-in; customers can create requests, view their own tickets and exchange messages with Anaxx. Admin replies and private notes are managed in Admin → Client Project Support. Ticket and message visibility is enforced by RLS. |
| Media Library | Media Library | Central image library: upload, preview, copy URL, replace, delete (in-use deletion blocked). Reuse URLs across projects/sections. |
| Revisions | Revisions | Snapshots with dates/notes + one-click **Restore** for content rows **and site settings** (confirmation required; current version auto-saved first; deleted records report an error instead of failing silently). |

**Draft vs published:** rows with `status = 'draft'` are invisible to public visitors (enforced by RLS). Toggle with “Publish/Draft”. **Private preview:** click **👁 Preview drafts** in the dashboard — it opens `/?preview=draft`, which only shows drafts to a signed-in administrator (verified via `admin_users`) and displays a yellow banner. Public visitors without an admin session never see drafts.

**Sections (v2/v3):** reordering in the dashboard reorders the live page (DOM rebuilt in `sort_order`). New sections of any supported type — including `text_image` and `rich_text` — appear on the public site. The first section of each built-in type reuses built-in markup; extras render as dynamic blocks. **Deleting a built-in section removes it from the public site** (in DB mode, built-ins without a DB row are hidden). **Visibility (`is_visible`) is always respected** — draft preview reveals drafts but never overrides an intentional Hide. Layouts and styles apply live.

**Design controls (v2):** Settings → Design & Branding. Four presets (Classic, Forest, Navy, Plum) + Restore defaults. Colours/fonts/buttons/radius are stored in `site_settings` and applied via CSS variables — no redeploy.

**Atmosphere & banner (v5):** the hero carries a subtle animated background (slow drifting light gradient, faint flowing waves, sparse dust particles) and a two-column banner composition with floating detail cards; portfolio and pricing get a quieter single-glow variant. All effects are pure CSS (transform/opacity only, no libraries), adapt to light/dark themes, and are fully disabled under `prefers-reduced-motion` (a static, low-opacity alternative remains). Settings → Hero image optionally replaces the built-in storefront mock (empty = mock; a failed image load falls back to the mock). Section anchors use friendly IDs (`#home`, `#services`, `#portfolio`, `#how-it-works`, `#pricing`, `#about`, `#testimonials`, `#faq`, `#contact`); anchor scrolling accounts for the sticky header via `scroll-margin-top`, closes the mobile menu on navigation, and moves focus to the target for keyboard users. Desktop (≥1025px) uses a deliberate wide layout — capped content widths, brand-left/right-nav header, multi-column grids, expanded hero spacing — while mobile keeps the hamburger and stacked layout with no horizontal overflow.

**Enquiries (v2/v3):** honeypot field + length/format validation with clear feedback. The 30-second browser throttle is a UX convenience only (bypassable — not secure). **Server-side enforcement** is in `database/migration_003_enquiry_protection.sql`: a Postgres trigger limits inserts to 3/hour per email and 30/hour total, plus DB CHECK constraints on length. Data remains admin-only via RLS. For stronger bot protection, optionally add Cloudflare Turnstile (free) verified in a Supabase Edge Function.

**Images:** upload from any form or the Media Library (max 5 MB, JPG/PNG/WebP/GIF/SVG) → public `media` bucket; only admin can upload/replace/delete (Storage RLS).

> **Migration order:** on a fresh project, run `schema.sql`, `policies.sql`, and `seed.sql`, then apply the numbered migrations in order (`migration_002` through `migration_016`). On an existing project, check which migrations are already applied before running the remaining files. Read each migration header first; do not re-run a migration simply because it is present in the repository.

---

## 9. Security model

- **RLS on every table.** Public: `SELECT` published rows only; `INSERT` enquiries only. Admin: full access only if `auth.uid()` exists in `admin_users` (`is_admin()`).
- **Owner auth:** Supabase Auth (email/password), allow-listed through `admin_users`; no public owner/admin registration.
- **Vendor auth:** first-time sign-up is limited to an email the owner has already attached to a store; application submission alone grants no access.
- **Storage:** public read, admin-only write.
- **Inputs:** validated/sanitised in JS (`esc()`), file type/size checked on upload.
- **Headers:** `_headers` sets `nosniff`, `SAMEORIGIN`, referrer/permissions policies, `/admin` is `noindex`, and a **Content-Security-Policy** (`default-src 'self'`, scripts allowed only from this site and the pinned jsDelivr host, styles inline-allowed, `connect-src` limited to this site and `https://*.supabase.co`).
- **Third-party CDN:** the Supabase SDK is pinned to an exact version (`2.120.0`) with a `crossorigin` attribute and a SHA-384 `integrity` hash. A version bump needs the hash recomputed. Any new CDN (Google Fonts, analytics, etc.) must be added to the CSP in `_headers` or the browser blocks it.

---

## 10. Maintenance

- **Content:** everything is edited in `/admin` — no redeploys.
- **Backups:** Supabase Dashboard → Database → Backups (enable on paid plans; export SQL manually on free).
- **Updates:** pull latest code, re-run `schema.sql`/`policies.sql` only if schema changes (they are idempotent).
- **Monitoring:** Supabase Dashboard → Logs for auth/API errors; Cloudflare Analytics for traffic (real analytics, not invented).

---

## 11. Verification checklist

- [ ] Public site loads and renders seeded content.
- [ ] `/admin` login works with the provisioned admin; wrong accounts are rejected.
- [ ] Unauthenticated requests cannot write (RLS returns errors).
- [ ] Edit a service → appears on public site after Publish.
- [ ] Set a service to Draft → disappears from public site.
- [ ] Upload an image in Portfolio → appears on public site.
- [ ] Submit the contact form → appears in Enquiries as “new”.
- [ ] Client support: magic-link sign-in returns to `/client-support/`; a client sees only tickets tied to their verified email.
- [ ] Client support: customer reply appears in the admin conversation; admin public reply appears in the customer inbox; private notes remain hidden from clients.
- [ ] Client support: one client cannot read another client’s ticket or messages.
- [ ] Mobile: nav toggle + dashboard sidebar work on a phone.
- [ ] Reorder sections in admin → order changes on public site.
- [ ] Create a new `rich_text` section → appears on public site.
- [ ] Set an item to Draft → hidden publicly, visible via 👁 Preview drafts (admin only).
- [ ] Media Library: upload → copy URL → use in Portfolio → delete blocked while in use.
- [ ] Design preset → Save → colours change site-wide; Restore defaults works.
- [ ] Revisions: Restore a previous version (confirmation shown).
- [ ] Enquiry spam: honeypot + validation messages appear; DB trigger blocks excess inserts (test with 4 rapid inserts from same email).
- [ ] Delete a built-in section in admin → it disappears from public site (not preserved).
- [ ] Hide a section (is_visible=false) → stays hidden even in 👁 Preview drafts.
- [ ] Restore a site-settings revision from Revisions → settings revert with confirmation.

---

## 12. Fixes applied

Eight changes made to harden the site and stop it lying to visitors. All plain HTML/CSS/JS — still no build step.

1. **Supabase SDK pinned.** `@supabase/supabase-js@2` (a floating "latest 2.x") is now the exact version **2.120.0**, in both `index.html` and `admin/index.html`, loaded from `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js`. Both tags now carry `crossorigin="anonymous"` and a `sha384-...` `integrity` hash, so the browser refuses to run a tampered or swapped file. The hash was computed from the file jsDelivr actually serves for 2.120.0 (`openssl dgst -sha384`) and the browser re-checks it on every load.
2. **Content-Security-Policy added** to `_headers`: `default-src 'self'`, scripts only from this site plus `https://cdn.jsdelivr.net`, inline styles allowed (the code sets inline styles and CSS variables), images from this site plus `data:` and any `https:`, connections only to this site and `https://*.supabase.co`, fonts from `'self'` and `data:`, plus locked-down `frame-ancestors`, `base-uri` and `form-action`.
3. **Silent demo fallback removed.** Before: when Supabase was configured but the request failed, the site quietly rendered demo content and looked fine. Now: demo/preview content appears only when Supabase is genuinely unconfigured (no URL or anon key), with a badge that says it is preview data. If Supabase is configured and the fetch fails, the page shows an honest "site content could not be loaded right now" box with a **Try again** button, and the real error goes to the browser console. Retry re-runs the fetch; Supabase query errors (which resolve instead of throwing) are now caught too.
4. **Social preview image and favicon** are real tags in `index.html` now (`og:image`, `og:image:width/height`, `twitter:card`, `<link rel="icon">`), so the CMS can override them from Settings. Local defaults: `assets/images/og-default.png` (1200×630) and `assets/images/favicon.svg` (an "A" monogram). Both can be regenerated with `python3 assets/images/generate-placeholders.py`.
5. **`robots.txt` and `sitemap.xml` added.** Robots allows all crawling and disallows `/admin/`; the sitemap lists the single homepage.
6. **WhatsApp button in the sticky header.** A compact button (`#header-whatsapp-btn`) sits next to the theme and menu toggles, hidden until `whatsapp_number` is set in Settings, then revealed with the same number and pre-filled message as the contact-section button. On screens 560px and narrower it becomes a round 44×44 icon-only button so it still fits on a 390px phone without overflow.
7. **Database hardening** in `database/migration_004_hardening.sql`: `public.is_admin()` recreated with a fixed `search_path = public, pg_temp` (so it cannot be shadowed by a rogue schema), and the anonymous enquiry insert policy now only accepts `status = 'new'` with a name of 2–120 characters and a message of 10–3000 characters, so a bot can no longer write a row straight into "resolved" and hide a real customer's message. `is_admin()` execute is **not** revoked from `anon`/`authenticated`: every admin write policy calls it and one `admin_users` select policy needs it for anonymous visitors, so revoking would break the site. The migration removes the blanket `PUBLIC` grant and grants execute to exactly those two roles instead.
8. **This section**, plus updated structure, security and preview notes above.

### Current architecture notes

- `assets/js/config.js` contains the Supabase project URL and publishable key. The publishable key is designed for client use; never place a `service_role` or secret key in frontend code.
- Vendor applications are stored separately from client intakes. An application is only a request for review; the owner must approve the business, create the store, and attach the vendor email before that person can access the vendor portal.
- The vendor portal is `/vendor.html`. It uses store membership and row-level security so a vendor can manage only the store or stores assigned to their account.
- The standard storefront order flow is WhatsApp. The customer and vendor agree availability, delivery, and payment directly; the storefront does not process card payments.
- **Storefront runtime:** the separate `anaxx-storefront-runtime` project serves database-backed stores at `https://anaxx-storefront-preview.pages.dev/s/<slug>`. A new store is a row in Supabase; its template marker and tier select the storefront experience. Creating or editing a store does not build or deploy a separate site.
- The admin writes the runtime URL to `stores.live_url` when a store is created and updates it when the slug changes. The owner and vendor portals use that saved URL; when it is missing, their fallback is the same shared-runtime route, not the retired `/store.html?s=...` renderer.
- The default public storefront address is the hosted Anaxx runtime link. Custom-domain work is optional and must be confirmed separately.
- This README is project guidance, not a live database-status report. Verify the Supabase project before applying migrations or changing account settings.



---

*Anaxx Commerce — “Your business deserves its own space online.”*
