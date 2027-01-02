const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const root = join(__dirname, "..");
const portal = readFileSync(join(root, "catalogue/index.html"), "utf8");
const client = readFileSync(join(root, "assets/js/catalogue-portal.js"), "utf8");
const admin = readFileSync(join(root, "assets/js/catalogue-admin.js"), "utf8");
const adminPage = readFileSync(join(root, "admin/index.html"), "utf8");
const adminCore = readFileSync(join(root, "assets/js/admin.js"), "utf8");
const edge = readFileSync(join(root, "supabase/functions/catalogue-intake/index.ts"), "utf8");
const migration = readFileSync(join(root, "supabase/migrations/20270102130000_client_catalogue_intake.sql"), "utf8");
const templateMigration = readFileSync(join(root, "supabase/migrations/20270102160000_template_aware_catalogue_details.sql"), "utf8");
const schema = readFileSync(join(root, "assets/js/catalogue-schema.js"), "utf8");

describe("client catalogue intake portal", () => {
  it("is private, no-index and loads the existing product variation editor", () => {
    assert.match(portal, /noindex,nofollow/);
    assert.match(portal, /catalogue-schema\.js/);
    assert.match(portal, /product-variants-editor\.js/);
    assert.match(portal, /catalogue-portal\.js/);
    assert.match(portal, /multiple/);
    assert.match(portal, /maxlength="3000"/);
  });

  it("uses the unguessable URL fragment token and server API, not direct public table writes", () => {
    assert.match(client, /location\.hash/);
    assert.match(client, /functions\/v1\/catalogue-intake/);
    assert.match(client, /uploadToSignedUrl/);
    assert.doesNotMatch(client, /from\(["']client_catalogue_submissions["']\)/);
    assert.match(client, /image_upload_ids/);
  });

  it("limits product image count and file size and exposes client resubmission only for requested changes", () => {
    assert.match(client, />6/);
    assert.match(client, /5\*1024\*1024/);
    assert.match(client, /needs_changes/);
    assert.match(client, /Edit and resubmit/);
  });

  it("supports the existing wig variation data model and product details", () => {
    assert.match(client, /AnaxxProductVariants/);
    assert.match(client, /product_details/);
    assert.match(client, /renderTemplateFields/);
    assert.match(schema, /Density/);
    assert.match(schema, /Lace type/);
  });
});

describe("template-aware catalogue workspace", () => {
  it("detects supported store templates and provides dedicated field profiles", () => {
    for (const template of ["wig", "skin-growth", "gadget-growth", "fashion-growth", "bookings", "services"]) assert.ok(schema.includes(template));
    assert.match(schema, /Wig & hair catalogue/);
    assert.match(schema, /Skincare & beauty catalogue/);
    assert.match(schema, /Gadgets & electronics catalogue/);
    assert.match(schema, /Services & bookings catalogue/);
  });

  it("selects the correct product profile for mixed stores and future template variants", () => {
    const sandbox = { window: {} };
    vm.runInNewContext(schema, sandbox);
    const profiles = sandbox.window.AnaxxCatalogueSchemas;
    assert.equal(profiles.resolve("wig", "Wigs").id, "hair");
    assert.equal(profiles.resolve("wig", "Lip Gloss").id, "beauty");
    assert.equal(profiles.resolve("skin-growth", "Lip Balm").id, "beauty");
    assert.equal(profiles.resolve("wig-growth-v2", "Wig Accessories").id, "hair");
    assert.equal(profiles.resolve("booking-growth", "Hair appointment").id, "service");
  });

  it("loads the detected profile into a tailored form and maps details into structured product data", () => {
    assert.match(client, /state\.profile=window\.AnaxxCatalogueSchemas\.resolve/);
    assert.match(client, /data-detail-key/);
    assert.match(client, /_template_id/);
    assert.match(edge, /templateIdFromTheme/);
    assert.match(edge, /details\._template_id/);
  });

  it("switches detail profiles when a client selects a different product category", () => {
    assert.match(schema, /function resolve\(templateId,categoryName\)/);
    assert.match(schema, /lip\|gloss\|balm/);
    assert.match(client, /product-category.*addEventListener\("change"/);
    assert.match(admin, /profiles\.push\(next\)/);
  });

  it("shows the detected template and store categories in the Store Management workspace", () => {
    assert.match(adminPage, /Product catalogue workspace/);
    assert.match(admin, /catalogue-admin-profile/);
    assert.match(admin, /Store categories/);
    assert.match(admin, /Client form includes/);
  });

  it("preserves all template-specific product details when importing into the existing product table", () => {
    assert.match(templateMigration, /jsonb_each_text/);
    assert.match(templateMigration, /insert into public\.store_products/);
    assert.match(templateMigration, /v_submission\.variants/);
    assert.match(templateMigration, /false,\s*false,\s*false/);
  });
});

describe("admin catalogue review", () => {
  it("is added inside Store Management and invoked from the existing store detail flow", () => {
    assert.match(adminPage, /store-catalogue-access/);
    assert.match(adminPage, /store-catalogue-submissions/);
    assert.match(adminPage, /catalogue-admin\.js/);
    assert.match(adminCore, /AnaxxCatalogueAdmin\.render\(s, db, user\)/);
  });

  it("stores only a token hash and supports revocation and review actions", () => {
    assert.match(admin, /SHA-256/);
    assert.match(admin, /token_hash/);
    assert.match(admin, /revoked_at/);
    assert.match(admin, /Request changes/);
    assert.match(admin, /Approve & add as hidden/);
  });

  it("imports products through the atomic admin RPC and keeps them hidden", () => {
    assert.match(admin, /admin_import_client_catalogue_submission/);
    assert.match(migration, /security invoker/i);
    assert.match(migration, /is_visible, is_featured, is_new/);
    assert.match(migration, /false,\s*false,\s*false/);
  });
});

describe("catalogue intake server and database security", () => {
  it("uses a hashed, expiring, revocable bearer token and a private upload bucket", () => {
    assert.match(edge, /SHA-256/);
    assert.match(edge, /revoked_at/);
    assert.match(edge, /expires_at/);
    assert.match(edge, /createSignedUploadUrl/);
    assert.match(migration, /values \('catalogue-submissions','catalogue-submissions',false/);
  });

  it("validates upload signatures, image type and 5 MB file size on the server", () => {
    assert.match(edge, /validImageSignature/);
    assert.match(edge, /MAX_BYTES = 5 \* 1024 \* 1024/);
    assert.match(edge, /image\/jpeg/);
    assert.match(edge, /image\/png/);
    assert.match(edge, /image\/webp/);
  });

  it("keeps public users away from intake tables and restricts table/storage reads to admins", () => {
    assert.match(migration, /enable row level security/);
    assert.match(migration, /to authenticated[\s\S]*public\.is_admin\(\)/);
    assert.doesNotMatch(migration, /grant[^;]+to anon/i);
    assert.match(migration, /catalogue submission images admin read/);
  });

  it("keeps a client's submission history available after a link is rotated", () => {
    assert.match(edge, /\.eq\("store_id", store\.id\)/);
    assert.match(edge, /upload\.submission_id !== submissionId/);
  });

  it("validates product category, variants, prices and limits submissions", () => {
    assert.match(edge, /safeVariants/);
    assert.match(edge, /priceWas <= price/);
    assert.match(edge, /existing product categories/);
    assert.match(edge, />= 40/);
  });
});
