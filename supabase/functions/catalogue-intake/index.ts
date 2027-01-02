import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "catalogue-submissions";
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 6;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function isUuid(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
async function hashToken(token: string) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2,"0")).join("");
}
function validImageSignature(bytes: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (mime === "image/gif") return String.fromCharCode(...bytes.slice(0,6)) === "GIF87a" || String.fromCharCode(...bytes.slice(0,6)) === "GIF89a";
  if (mime === "image/webp") return String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return false;
}
function safeVariants(input: unknown) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > 12) throw new Error("Check the product variations and try again.");
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  return input.map((raw: any, index: number) => {
    const name = cleanText(raw?.name, 60);
    const options = Array.isArray(raw?.options) ? raw.options : [];
    const key = name.toLowerCase();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || String(index + 1);
    if (!name || seen.has(key) || seenIds.has(slug) || options.length < 1 || options.length > 40) throw new Error("Each variation needs a unique name and at least one option.");
    seen.add(key); seenIds.add(slug);
    return {
      id: "variant-" + slug,
      name,
      required: raw?.required !== false,
      options: options.map((o: any) => {
        const label = cleanText(o?.label, 80);
        const priceDelta = Number(o?.priceDelta || 0);
        if (!label || !Number.isFinite(priceDelta) || Math.abs(priceDelta) > 100000000) throw new Error("Check the variation option names and price adjustments.");
        return { label, priceDelta, available: o?.available !== false };
      })
    };
  });
}
function templateIdFromTheme(theme: unknown) {
  if (typeof theme !== "string") return "generic";
  try {
    const parsed = JSON.parse(theme);
    return typeof parsed?.template === "string" ? parsed.template.slice(0, 80) : "generic";
  } catch { return "generic"; }
}
function safeDetails(input: unknown) {
  const d = (input && typeof input === "object" && !Array.isArray(input)) ? input as Record<string, unknown> : {};
  const out: Record<string,string> = {};
  const keys = Object.keys(d);
  if (keys.length > 25) throw new Error("There are too many product detail fields.");
  for (const key of keys) {
    if (!/^_[a-z_]+$|^[a-z][a-z0-9_]{0,59}$/.test(key)) continue;
    if (typeof d[key] !== "string") continue;
    const value = cleanText(d[key], key === "ingredients" ? 1800 : 1200);
    if (value) out[key] = value;
  }
  return out;
}
async function getAccess(token: unknown) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,80}$/.test(token)) throw new Error("This product submission link is invalid or has expired.");
  const token_hash = await hashToken(token);
  const { data, error } = await db.from("client_catalogue_access")
    .select("id,store_id,intake_id,expires_at,revoked_at")
    .eq("token_hash", token_hash).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !data) throw new Error("This product submission link is invalid or has expired. Ask Anaxx for a fresh link.");
  const { data: store, error: storeError } = await db.from("stores")
    .select("id,name,currency,status,theme").eq("id", data.store_id).maybeSingle();
  if (storeError || !store) throw new Error("This store is not available for product submissions.");
  await db.from("client_catalogue_access").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { access: data, store };
}
async function verifyUploads(access: any, ids: string[], submissionId?: string) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_IMAGES || ids.some(id => !isUuid(id))) {
    throw new Error("Add between one and six clear product photos.");
  }
  const { data: uploads, error } = await db.from("client_catalogue_uploads")
    .select("id,access_id,object_path,mime_type,byte_size,submission_id")
    .eq("store_id", access.store_id).in("id", ids);
  if (error || !uploads || uploads.length !== ids.length) throw new Error("One or more product photos could not be verified. Upload them again.");
  for (const upload of uploads) {
    if (upload.access_id !== access.id && upload.submission_id !== submissionId) throw new Error("A photo is not available to this submission link.");
    if (upload.submission_id && upload.submission_id !== submissionId) throw new Error("A photo is already attached to another product.");
    const { data: blob, error: downloadError } = await db.storage.from(BUCKET).download(upload.object_path);
    if (downloadError || !blob || blob.size < 1 || blob.size > MAX_BYTES) throw new Error("A product photo is missing or exceeds the 5 MB limit. Upload it again.");
    const head = new Uint8Array(await blob.slice(0,16).arrayBuffer());
    if (!ALLOWED.has(upload.mime_type) || !validImageSignature(head, upload.mime_type)) throw new Error("A product photo is not a valid supported image. Use JPG, PNG, WebP or GIF.");
    await db.from("client_catalogue_uploads").update({ verified_at: new Date().toISOString() }).eq("id", upload.id);
  }
  return uploads;
}
async function handle(body: any) {
  if (cleanText(body.website, 100)) throw new Error("Unable to process this request.");
  const { access, store } = await getAccess(body.token);
  const action = cleanText(body.action, 40);

  if (action === "load") {
    const { data: categories, error: categoryError } = await db.from("store_categories")
      .select("id,name,display_order").eq("store_id", store.id).order("display_order", { ascending: true });
    if (categoryError) throw new Error("Could not load the store's product categories.");
    const { data: submissions, error: submissionError } = await db.from("client_catalogue_submissions")
      .select("id,product_name,description,category,price,price_was,product_details,stock_status,variants,image_upload_ids,status,admin_note,client_response,created_at,updated_at")
      .eq("store_id", store.id).order("created_at", { ascending: false }).limit(100);
    if (submissionError) throw new Error("Could not load your submitted products.");
    const rows = [];
    for (const item of submissions || []) {
      const { data: uploads } = await db.from("client_catalogue_uploads")
        .select("id,object_path,mime_type").eq("store_id", store.id).in("id", item.image_upload_ids || []);
      const images = [];
      for (const upload of uploads || []) {
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(upload.object_path, 600);
        if (signed?.signedUrl) images.push({ id: upload.id, url: signed.signedUrl, mime_type: upload.mime_type });
      }
      rows.push({ ...item, images });
    }
    return { store: { name: store.name, currency: store.currency || "NGN" }, template_id: templateIdFromTheme(store.theme), categories: categories || [], submissions: rows };
  }

  if (action === "upload-url") {
    const mime = cleanText(body.mime_type, 60);
    const size = Number(body.byte_size);
    if (!ALLOWED.has(mime) || !Number.isFinite(size) || size < 1 || size > MAX_BYTES) {
      throw new Error("Use a JPG, PNG, WebP or GIF image no larger than 5 MB.");
    }
    const { count: uploadsToday } = await db.from("client_catalogue_uploads")
      .select("id", { count: "exact", head: true })
      .eq("access_id", access.id)
      .gte("created_at", new Date(Date.now() - 86400000).toISOString());
    if ((uploadsToday || 0) >= 240) throw new Error("The daily photo upload limit has been reached. Contact Anaxx if you need help.");
    const ext = ({ "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif" } as Record<string,string>)[mime];
    const path = access.store_id + "/" + access.id + "/" + crypto.randomUUID() + "." + ext;
    const { data: signed, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: false });
    if (error || !signed) throw new Error("Could not prepare a secure photo upload. Try again.");
    const { data: upload, error: insertError } = await db.from("client_catalogue_uploads").insert({
      access_id: access.id, store_id: store.id, object_path: path, mime_type: mime, byte_size: size
    }).select("id").single();
    if (insertError || !upload) {
      await db.storage.from(BUCKET).remove([path]);
      throw new Error("Could not register the photo upload. Try again.");
    }
    return { upload_id: upload.id, path, token: signed.token, signed_url: signed.signedUrl };
  }

  if (action === "submit") {
    const name = cleanText(body.product_name, 120);
    const description = cleanText(body.description, 3000);
    const category = cleanText(body.category, 60);
    const price = body.price === "" || body.price == null ? null : Number(body.price);
    const priceWas = body.price_was === "" || body.price_was == null ? null : Number(body.price_was);
    const stock = cleanText(body.stock_status, 30) || "in_stock";
    const details = safeDetails(body.product_details);\n    details._template_id = templateIdFromTheme(store.theme);
    const variants = safeVariants(body.variants);
    const imageIds = Array.isArray(body.image_upload_ids) ? body.image_upload_ids : [];
    if (name.length < 2 || !category) throw new Error("Enter a product name and choose a category.");
    if (price !== null && (!Number.isFinite(price) || price <= 0 || price > 999999999999)) throw new Error("Enter a valid price, or leave it blank if customers must enquire.");
    if (priceWas !== null && (price === null || !Number.isFinite(priceWas) || priceWas <= 0 || priceWas <= price)) throw new Error("Enter a current price before adding a previous price, and make sure the previous price is higher.");
    if (!["in_stock","low_stock","sold_out"].includes(stock)) throw new Error("Choose a valid stock status.");
    const { data: categoryRows, error: categoryError } = await db.from("store_categories").select("name").eq("store_id", store.id);
    if (categoryError || !(categoryRows || []).some((c: any) => c.name.toLowerCase() === category.toLowerCase())) throw new Error("Choose one of the store's existing product categories.");

    const { count } = await db.from("client_catalogue_submissions").select("id", { count: "exact", head: true })
      .eq("access_id", access.id).gte("created_at", new Date(Date.now() - 86400000).toISOString());
    if ((count || 0) >= 40) throw new Error("The daily submission limit has been reached. Contact Anaxx if you need help.");

    const editingId = isUuid(body.submission_id) ? body.submission_id : null;
    let existing = null;
    let previousImageIds: string[] = [];
    if (editingId) {
      const { data, error } = await db.from("client_catalogue_submissions").select("id,status,image_upload_ids")
        .eq("id", editingId).eq("store_id", store.id).maybeSingle();
      if (error || !data || data.status !== "needs_changes") throw new Error("Only products sent back for changes can be edited.");
      existing = data;
      previousImageIds = data.image_upload_ids || [];
    }
    await verifyUploads(access, imageIds, editingId || undefined);
    const row = {
      access_id: access.id, store_id: store.id, product_name: name,
      description: description || null, category, price, price_was: priceWas,
      product_details: details, stock_status: stock, variants,
      image_upload_ids: imageIds, status: "submitted", admin_note: null,
      client_response: cleanText(body.client_response, 1000) || null,
      submitted_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    let saved;
    if (existing) {
      const { data, error } = await db.from("client_catalogue_submissions").update(row)
        .eq("id", editingId).eq("store_id", store.id).select("id").single();
      if (error || !data) throw new Error("Could not update the product submission. Please try again.");
      saved = data;
    } else {
      const { data, error } = await db.from("client_catalogue_submissions").insert(row).select("id").single();
      if (error || !data) throw new Error("Could not submit the product. Please try again.");
      saved = data;
    }
    await db.from("client_catalogue_uploads").update({ submission_id: saved.id }).in("id", imageIds).eq("store_id", store.id);
    if (existing) {
      const removed = previousImageIds.filter(id => !imageIds.includes(id));
      if (removed.length) {
        const { data: oldUploads } = await db.from("client_catalogue_uploads")
          .select("id,object_path").eq("store_id", store.id).in("id", removed);
        if (oldUploads?.length) {
          await db.storage.from(BUCKET).remove(oldUploads.map(x => x.object_path));
          await db.from("client_catalogue_uploads").delete().in("id", oldUploads.map(x => x.id)).eq("store_id", store.id);
        }
      }
    }
    return { id: saved.id, message: "Product sent to Anaxx for review." };
  }

  throw new Error("Unknown catalogue action.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return response({ error: "Method not allowed." }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 100000) return response({ error: "This request is too large." }, 413);
    const body = JSON.parse(raw);
    const result = await handle(body);
    return response({ data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    return response({ error: message }, 400);
  }
});
