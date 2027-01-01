/**
 * Cloudflare Pages middleware: publish current Anaxx SEO metadata in the
 * initial HTML response so social crawlers do not depend on JavaScript.
 * The Supabase publishable key is public by design; RLS protects the table.
 */
const SUPABASE_URL = "https://rartqeehwlaonuwibrzf.supabase.co";
const SUPABASE_KEY = "sb_publishable_F5knW-qKqBUis1Rr1sh-Fw_ZMGiF0YS";

function attr(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

function settingMap(rows) {
  const out = {};
  (Array.isArray(rows) ? rows : []).forEach(function (row) {
    if (row && typeof row.key === "string") out[row.key] = row.value == null ? "" : String(row.value);
  });
  return out;
}

export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  if (path !== "/" && path !== "/index.html") return context.next();

  const response = await context.next();
  const type = response.headers.get("content-type") || "";
  if (!response.ok || !type.includes("text/html")) return response;

  try {
    const query = new URLSearchParams({
      select: "key,value",
      key: "in.(business_name,seo_title,seo_description,og_image_url)"
    });
    const settingsResponse = await fetch(SUPABASE_URL + "/rest/v1/site_settings?" + query.toString(), {
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY }
    });
    if (!settingsResponse.ok) return response;
    const settings = settingMap(await settingsResponse.json());
    const html = await response.text();
    const title = settings.seo_title || settings.business_name;
    const description = settings.seo_description;
    const image = settings.og_image_url;
    let updated = html;

    if (title) {
      updated = updated.replace(/(<meta\s+property=["']og:title["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(title) + "$2");
      updated = updated.replace(/(<meta\s+name=["']twitter:title["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(title) + "$2");
    }
    if (description) {
      updated = updated.replace(/(<meta\s+property=["']og:description["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(description) + "$2");
      updated = updated.replace(/(<meta\s+name=["']twitter:description["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(description) + "$2");
      updated = updated.replace(/(<meta\s+name=["']description["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(description) + "$2");
    }
    if (image && /^https:\/\//i.test(image)) {
      updated = updated.replace(/(<meta\s+property=["']og:image["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(image) + "$2");
      updated = updated.replace(/(<meta\s+property=["']og:image:secure_url["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(image) + "$2");
      updated = updated.replace(/(<meta\s+name=["']twitter:image["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + attr(image) + "$2");
      const imagePath = image.split("?")[0].toLowerCase();
      const imageType = /\.jpe?g$/.test(imagePath) ? "image/jpeg"
        : /\.png$/.test(imagePath) ? "image/png"
        : /\.webp$/.test(imagePath) ? "image/webp"
        : /\.avif$/.test(imagePath) ? "image/avif" : "";
      if (imageType) {
        updated = updated.replace(/(<meta\s+property=["']og:image:type["']\s+content=["'])[^"']*(["'][^>]*>)/i, "$1" + imageType + "$2");
      }
    }

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.set("cache-control", "public, max-age=0, s-maxage=10, stale-while-revalidate=20");
    return new Response(updated, { status: response.status, statusText: response.statusText, headers });
  } catch (_) {
    return response;
  }
}
