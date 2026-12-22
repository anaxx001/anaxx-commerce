const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");
const adminPage = readFileSync(join(__dirname, "../admin/index.html"), "utf8");

/** Extract a real top-level function without maintaining a copied implementation. */
function declaration(name) {
  const match = new RegExp(`^  (?:async )?function ${name}\\(`, "m").exec(source);
  assert.ok(match, `Missing admin function ${name}`);
  const start = match.index;
  const open = source.indexOf("{", match.index + match[0].length);
  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = open; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") { blockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "/") { lineComment = true; i++; continue; }
    if (char === "/" && next === "*") { blockComment = true; i++; continue; }
    if (char === '"' || char === "'" || char === "`") { quote = char; continue; }
    if (char === "{") depth++;
    if (char === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed admin function ${name}`);
}

function contextWith(names, extras = {}) {
  const context = vm.createContext({
    console,
    PALETTE_HEX: /^#[0-9a-f]{6}$/i,
    ...extras,
  });
  const positions = source.match(/  var HERO_POSITIONS = \[[\s\S]*?\n  \];/);
  assert.ok(positions, "Missing HERO_POSITIONS");
  vm.runInContext(positions[0], context);
  for (const name of names) vm.runInContext(declaration(name), context);
  return context;
}

const themeContext = contextWith([
  "themeObject",
  "heroFromTheme",
  "withHeroImage",
  "withWordmarkImage",
  "wordmarkImageFromTheme",
  "heroPositionFromTheme",
  "withHeroPosition",
  "heroDesktopFromTheme",
  "withHeroDesktopImage",
  "heroMobileFromTheme",
  "withHeroMobileImage",
  "heroDesktopPositionFromTheme",
  "withHeroDesktopPosition",
  "heroDesktopRatioIssue",
  "heroDesktopFileIssue",
  "themeColumn",
  "heroFileIssue",
]);
const call = (name, ...args) => vm.runInContext(name, themeContext)(...args);

const CHICHI = "https://rartqeehwlaonuwibrzf.supabase.co/storage/v1/object/public/media/stores/chichi-galore/hero/1797576948428-1027b756-e2fb-400f-9f6f-e1db3bcb4a3d-1186738.png";

describe("admin theme preset changes", () => {
  it("keeps desktop and mobile hero images, template and store copy when switching palettes", () => {
    const context = contextWith(["themeObject", "themeWithPreset"], {
      THEME_NON_COLOUR_KEYS: [
        "preset", "template", "hero_image_url", "hero_image_position",
        "hero_desktop_image_url", "hero_desktop_image_position",
        "hero_mobile_image_url", "vertical", "design", "wig_master",
      ],
    });
    const original = JSON.stringify({
      preset: "ivory-bronze",
      template: "wig",
      ink: "#291c1b",
      cream: "#faf6f0",
      accent: "#c5a16b",
      hero_image_url: "https://cdn.example.test/main.png",
      hero_desktop_image_url: "https://cdn.example.test/desktop-hero.png",
      hero_desktop_image_position: "65% 50%",
      hero_mobile_image_url: "https://cdn.example.test/mobile-hero.png",
      copy_heroEyebrow: "A store's own headline",
      wordmark_image_url: "https://cdn.example.test/wordmark.svg",
    });
    const changed = vm.runInContext("themeWithPreset", context)(original, "forest-cream");
    assert.equal(changed.preset, "forest-cream");
    assert.equal(changed.template, "wig");
    assert.equal(changed.hero_image_url, "https://cdn.example.test/main.png");
    assert.equal(changed.hero_desktop_image_url, "https://cdn.example.test/desktop-hero.png");
    assert.equal(changed.hero_desktop_image_position, "65% 50%");
    assert.equal(changed.hero_mobile_image_url, "https://cdn.example.test/mobile-hero.png");
    assert.equal(changed.copy_heroEyebrow, "A store's own headline");
    assert.equal(changed.wordmark_image_url, "https://cdn.example.test/wordmark.svg");
    assert.equal(changed.ink, undefined);
    assert.equal(changed.cream, undefined);
    assert.equal(changed.accent, undefined);
  });
});

describe("admin single-hero theme persistence", () => {
  it("round-trips the chosen image and focus as JSON without dropping unrelated theme settings", () => {
    const original = JSON.stringify({
      preset: "ivory-bronze",
      template: "wig",
      hero_image_url: CHICHI,
      hero_image_position: "50% 65%",
      wordmark_image_url: "https://cdn.example.test/wordmark.png",
      ink: "#241512",
      copy_heroEyebrow: "ChiChi Galore",
      nested: { keep: true },
    });
    assert.equal(call("heroFromTheme", original), CHICHI);
    assert.equal(call("heroPositionFromTheme", original), "50% 65%");

    // This is the same composition order used by the store-settings submit handler.
    const merged = call("withHeroImage", original, CHICHI);
    const focused = call("withHeroPosition", merged, "50% 80%");
    const withWordmark = call("withWordmarkImage", focused, "https://cdn.example.test/wordmark.png");
    const column = call("themeColumn", withWordmark);
    assert.equal(typeof column, "string");
    const saved = JSON.parse(column);
    assert.equal(saved.hero_image_url, CHICHI);
    assert.equal(saved.hero_image_position, "50% 80%");
    assert.equal(saved.preset, "ivory-bronze");
    assert.equal(saved.template, "wig");
    assert.equal(saved.ink, "#241512");
    assert.equal(saved.copy_heroEyebrow, "ChiChi Galore");
    assert.deepEqual(saved.nested, { keep: true });

    // A reload reads the persisted JSON, not merely the current form state.
    assert.equal(call("heroFromTheme", column), CHICHI);
    assert.equal(call("heroPositionFromTheme", column), "50% 80%");
  });

  it("round-trips an optional mobile hero without changing the main or desktop hero", () => {
    const mobile = "https://cdn.example.test/mobile-portrait.jpg";
    const original = JSON.stringify({ hero_image_url: CHICHI, hero_desktop_image_url: "https://cdn.example.test/desktop.png", keep: true });
    assert.equal(call("heroMobileFromTheme", original), "");
    const saved = call("withHeroMobileImage", original, mobile);
    const parsed = JSON.parse(call("themeColumn", saved));
    assert.equal(parsed.hero_mobile_image_url, mobile);
    assert.equal(parsed.hero_image_url, CHICHI);
    assert.equal(parsed.hero_desktop_image_url, "https://cdn.example.test/desktop.png");
    assert.equal(parsed.keep, true);
    assert.equal(call("heroMobileFromTheme", call("themeColumn", saved)), mobile);
    const cleared = call("withHeroMobileImage", saved, "");
    assert.equal(cleared.hero_mobile_image_url, undefined);
    assert.equal(cleared.hero_image_url, CHICHI);
    for (const url of ["javascript:alert(1)", "//evil.example.test/mobile.jpg", "http://bad.example.test/mobile.jpg", "https://cdn.example.test/bad image.jpg"]) {
      assert.throws(() => call("withHeroMobileImage", original, url), /mobile hero/i);
    }
  });

  it("round-trips an optional desktop banner without changing the main/mobile hero", () => {
    const desktop = "https://cdn.example.test/desktop-banner.png";
    const replacement = "https://cdn.example.test/desktop-banner-2.webp";
    const original = JSON.stringify({
      preset: "ivory-bronze",
      template: "wig",
      hero_image_url: CHICHI,
      hero_image_position: "50% 65%",
      customKey: "keep",
      nested: { keep: true },
    });
    assert.equal(call("heroDesktopFromTheme", original), "");
    const withDesktop = call("withHeroDesktopImage", original, desktop);
    const focused = call("withHeroDesktopPosition", withDesktop, "65% 50%");
    const column = call("themeColumn", focused);
    const saved = JSON.parse(column);
    assert.equal(saved.hero_image_url, CHICHI);
    assert.equal(saved.hero_image_position, "50% 65%");
    assert.equal(saved.hero_desktop_image_url, desktop);
    assert.equal(saved.hero_desktop_image_position, "65% 50%");
    assert.equal(saved.customKey, "keep");
    assert.deepEqual(saved.nested, { keep: true });
    assert.equal(call("heroDesktopFromTheme", column), desktop);
    assert.equal(call("heroDesktopPositionFromTheme", column), "65% 50%");

    const replaced = call("withHeroDesktopImage", saved, replacement);
    assert.equal(replaced.hero_desktop_image_url, replacement);
    assert.equal(replaced.hero_image_url, CHICHI);
    assert.equal(replaced.hero_image_position, "50% 65%");

    const cleared = call("withHeroDesktopImage", replaced, "");
    assert.equal(cleared.hero_desktop_image_url, undefined);
    assert.equal(cleared.hero_desktop_image_position, undefined);
    assert.equal(cleared.hero_image_url, CHICHI);
    assert.equal(cleared.hero_image_position, "50% 65%");
    assert.equal(cleared.customKey, "keep");
    const noOrphanFocus = call("withHeroDesktopPosition", cleared, "35% 50%");
    assert.equal(noOrphanFocus.hero_desktop_image_position, undefined);

    for (const url of [
      "javascript:alert(1)",
      "//evil.example.test/banner.png",
      "http://insecure.example.test/banner.png",
      "https://cdn.example.test/bad image.png",
      "not-a-url",
    ]) {
      assert.throws(() => call("withHeroDesktopImage", original, url), /desktop banner/i);
    }
  });

  it("migrates legacy gallery keys to the centre image and preserves the mobile choice", () => {
    const legacy = {
      preset: "ivory-bronze",
      hero_image_left_url: "https://cdn.example.test/left.jpg",
      hero_image_center_url: CHICHI,
      hero_image_right_url: "https://cdn.example.test/right.jpg",
      hero_image_position: "50% 65%",
      customKey: "keep",
    };
    assert.equal(call("heroFromTheme", legacy), CHICHI);
    const saved = call("withHeroImage", legacy, call("heroFromTheme", legacy));
    assert.equal(saved.hero_image_url, CHICHI);
    assert.equal(saved.hero_image_left_url, undefined);
    assert.equal(saved.hero_image_center_url, undefined);
    assert.equal(saved.hero_image_right_url, undefined);
    assert.equal(saved.hero_image_position, "50% 65%");
    assert.equal(saved.customKey, "keep");
  });

  it("clears the hero safely and rejects unsafe URLs", () => {
    const cleared = call("withHeroImage", { preset: "ivory-bronze", hero_image_url: CHICHI, keep: 1 }, "");
    assert.equal(cleared.hero_image_url, undefined);
    assert.equal(cleared.preset, "ivory-bronze");
    assert.equal(cleared.keep, 1);
    for (const url of ["javascript:alert(1)", "//evil.example.test/hero.png", "not-a-url"]) {
      assert.throws(() => call("withHeroImage", {}, url), /hero image/i);
    }
  });

  it("uses one JPG/PNG/WebP/AVIF and 12 MB validation rule", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/avif"]) {
      assert.equal(call("heroFileIssue", { type, size: 12 * 1024 * 1024 }), "");
    }
    assert.match(call("heroFileIssue", { type: "image/avif", size: 12 * 1024 * 1024 + 1 }), /12 MB/);
    assert.match(call("heroFileIssue", { type: "image/gif", size: 100 }), /JPG, PNG, WebP or AVIF/);
    assert.match(call("heroFileIssue", { type: "image/svg+xml", size: 100 }), /JPG, PNG, WebP or AVIF/);
  });

  it("checks desktop dimensions while retaining the shared file rules", () => {
    for (const [width, height] of [[1920, 1080], [2560, 1440], [1280, 720]]) {
      assert.equal(call("heroDesktopRatioIssue", width, height), "");
      assert.equal(call("heroDesktopFileIssue", { type: "image/avif", size: 1024 }, width, height), "");
    }
    assert.match(call("heroDesktopRatioIssue", 941, 1672), /16:9/);
    assert.match(call("heroDesktopRatioIssue", 941, 1672), /941×1672/);
    assert.match(call("heroDesktopRatioIssue", 1024, 768), /1920×1080 or 2560×1440/);
    assert.match(call("heroDesktopFileIssue", { type: "image/gif", size: 100 }, 1920, 1080), /JPG, PNG, WebP or AVIF/);
    assert.match(call("heroDesktopFileIssue", { type: "image/png", size: 12 * 1024 * 1024 + 1 }, 1920, 1080), /12 MB/);
  });
});

describe("admin hero upload and database adapters", () => {
  function uploadContext() {
    const uploads = [];
    const storage = {
      from(bucket) {
        assert.equal(bucket, "media");
        return {
          async upload(path, file, options) {
            uploads.push({ path, file, options });
            return { error: null };
          },
          getPublicUrl(path) { return { data: { publicUrl: `https://cdn.example.test/${path}` } }; },
        };
      },
    };
    const context = contextWith(["compressStoreImage", "uploadImage"], {
      db: { storage },
      window: {
        ANAXX_CONFIG: { STORAGE_BUCKET: "media" },
        crypto: { randomUUID: () => "fixed-upload-id" },
      },
      Date: class extends Date { static now() { return 1797576948428; } },
      Math,
    });
    return { context, uploads };
  }

  it("uploads a small transparent PNG byte-for-byte to the existing hero folder", async () => {
    const { context, uploads } = uploadContext();
    const file = { name: "chichi transparent.png", type: "image/png", size: 1_666_684, bytes: [137, 80, 78, 71] };
    const url = await vm.runInContext("uploadImage", context)(file, "stores/chichi-galore/hero");
    assert.equal(uploads.length, 1);
    assert.strictEqual(uploads[0].file, file, "small PNG must not be decoded or re-encoded");
    assert.equal(uploads[0].path, "stores/chichi-galore/hero/1797576948428-fixed-upload-id-chichi_transparent.png");
    assert.equal(uploads[0].options.contentType, "image/png");
    assert.equal(uploads[0].options.upsert, false);
    assert.equal(url, `https://cdn.example.test/${uploads[0].path}`);
  });

  it("preserves a large desktop banner byte-for-byte instead of resizing it", async () => {
    const { context, uploads } = uploadContext();
    const file = { name: "desktop 2560.png", type: "image/png", size: 6 * 1024 * 1024, bytes: [137, 80, 78, 71] };
    const url = await vm.runInContext("uploadImage", context)(file, "stores/chichi-galore/hero", true);
    assert.equal(uploads.length, 1);
    assert.strictEqual(uploads[0].file, file, "desktop dimensions and bytes must survive upload");
    assert.equal(uploads[0].path, "stores/chichi-galore/hero/1797576948428-fixed-upload-id-desktop_2560.png");
    assert.equal(uploads[0].options.contentType, "image/png");
    assert.equal(url, `https://cdn.example.test/${uploads[0].path}`);
  });

  it("accepts AVIF in the shared uploader as well as in the hero form", async () => {
    const { context, uploads } = uploadContext();
    const file = { name: "hero.avif", type: "image/avif", size: 1024 };
    await vm.runInContext("uploadImage", context)(file, "stores/chichi-galore/hero");
    assert.strictEqual(uploads[0].file, file);
    assert.equal(uploads[0].options.contentType, "image/avif");
  });

  it("returns the updated row and refuses a zero-row save", async () => {
    async function run(data) {
      const calls = [];
      const db = {
        from(table) {
          return {
            update(row) {
              calls.push({ table, row });
              return {
                eq(column, value) {
                  calls.push({ column, value });
                  return { async select() { return { data, error: null }; } };
                },
              };
            },
          };
        },
      };
      const context = contextWith(["saveRow"], { db, TABLE_MAP: null });
      return { calls, save: vm.runInContext("saveRow", context) };
    }
    const row = { id: "store-1", theme: JSON.stringify({ hero_image_url: CHICHI }) };
    const ok = await run([row]);
    assert.strictEqual(await ok.save("stores", row), row);
    assert.equal(ok.calls[0].table, "stores");
    assert.deepEqual(ok.calls[1], { column: "id", value: "store-1" });

    const empty = await run([]);
    await assert.rejects(empty.save("stores", row), /did not change any row|blocked by permissions/);
  });
});

describe("admin hero editor clear intent", () => {
  it("preserves saved desktop and mobile images on ordinary saves and only clears after explicit clear actions", () => {
    assert.match(source, /var desktopHeroCleared = false;/);
    assert.match(source, /if \(!desktopHero && !desktopHeroCleared\) desktopHero = heroDesktopFromTheme\(s\.theme\);/);
    assert.match(source, /desktopHeroCleared = true;/);
    assert.match(source, /var mobileHeroCleared = false;/);
    assert.match(source, /if \(!mobileHero && !mobileHeroCleared\) mobileHero = heroMobileFromTheme\(s\.theme\);/);
    assert.match(source, /mobileHeroCleared = true;/);
  });
});



describe("responsive hero controls in new-store creation", () => {
  it("offers mobile and desktop uploads before a template-specific store is created", () => {
    assert.match(source, /id="sc-hero-mobile-file"/);
    assert.match(source, /id="sc-hero-desktop-file"/);
    assert.match(source, /withHeroMobileImage\(theme, mobileHeroUrl\)/);
    assert.match(source, /withHeroDesktopImage\(theme, desktopHeroUrl\)/);
    assert.match(source, /heroDesktopFileIssue\(desktopHeroFile, desktopDimensions\.width, desktopDimensions\.height\)/);
    assert.match(source, /uploadImage\(desktopHeroFile, "stores\/" \+ slug \+ "\/hero", true\)/);
    assert.match(adminPage, /admin\.js\?v=dashboard10/);
  });
});

describe("responsive hero controls in the store editor", () => {
  it("puts the independent responsive controls before the fallback hero field", () => {
    const responsive = source.indexOf("Responsive hero images");
    const fallback = source.indexOf("Main hero / fallback image (optional)");
    assert.ok(responsive >= 0 && fallback > responsive);
  });
  it("shows desktop hero controls only on compatible templates and keeps mobile imagery independent", () => {
    assert.match(source, /var supportsDesktopHero = \["wig", "skin-growth", "skin-starter"\]\.indexOf\(templateId\) !== -1;/);
    assert.match(source, /if \(wrap\) wrap\.style\.display = supportsDesktopHero \? "" : "none";/);
    assert.match(source, /\["#st-hero-mobile-wrap"\]\.forEach/);
  });
});


describe("per-store brand identity controls", () => {
  it("exposes wordmark uploads, positioning, and a store-specific favicon for all four templates", () => {
    assert.match(source, /\["wig-starter", "wig", "skin-growth", "skin-starter"\]/);
    assert.ok(source.includes('id="st-wordmark-position"'));
    assert.ok(source.includes('id="st-favicon-file"'));
    assert.ok(source.includes("withWordmarkPosition(nextTheme"));
    assert.ok(source.includes("withFaviconImage(nextTheme"));
  });
});

describe("admin deployment cache policy", () => {
  it("does not cache the admin HTML or admin JavaScript", () => {
    const headers = readFileSync(join(__dirname, "../_headers"), "utf8");
    assert.ok(headers.includes("/admin\n  Cache-Control: no-store"));
    assert.ok(headers.includes("/admin/*\n  Cache-Control: no-store"));
    assert.ok(headers.includes("/assets/js/admin.js*\n  ! Cache-Control\n  Cache-Control: no-store"));
  });
});

describe("hero preservation across every approved design and template", () => {
  it("keeps all independent hero URLs through every palette selection for every template", () => {
    const context = contextWith(["themeObject", "themeWithPreset"], { THEME_NON_COLOUR_KEYS: ["preset", "template", "hero_image_url", "hero_image_position", "hero_desktop_image_url", "hero_desktop_image_position", "hero_mobile_image_url", "vertical", "design", "wig_master"] });
    const presets = [
      "ivory-bronze", "navy-amber", "forest-cream", "plum-rose",
      "charcoal-gold", "sand-espresso", "slate-mist"
    ];
    const templates = ["", "wig-starter", "wig", "skin-growth", "skin-starter"];
    const media = {
      hero_image_url: "https://cdn.example.test/main.jpg",
      hero_desktop_image_url: "https://cdn.example.test/desktop.jpg",
      hero_mobile_image_url: "https://cdn.example.test/mobile.jpg",
      hero_image_position: "50% 60%",
      hero_desktop_image_position: "65% 50%"
    };
    for (const preset of presets) {
      for (const template of templates) {
        const theme = vm.runInContext("themeWithPreset", context)(
          Object.assign({ preset: "navy-amber", template, copy_heroEyebrow: "Store-owned copy" }, media),
          preset
        );
        for (const key of Object.keys(media)) assert.equal(theme[key], media[key], preset + " / " + template + " lost " + key);
        assert.equal(theme.preset, preset);
        assert.equal(theme.template || "", template);
        assert.equal(theme.copy_heroEyebrow, "Store-owned copy");
      }
    }
  });
});

describe("admin hero controls live only in the store editor", () => {

  it("does not offer a standalone Hero images shortcut on the store page", () => {
    assert.ok(!adminPage.includes('id="store-hero-btn"'), "the duplicate Hero images button is back on the store page");
    assert.ok(!adminPage.includes(">Hero images</button>"), "a Hero images button label is back on the store page");
    assert.ok(!source.includes('$("#store-hero-btn")'), "the removed hero shortcut handler is back");
  });
  it("calls the desktop uploader a hero image everywhere it appears", () => {
    assert.ok(!source.includes("Desktop banner"), "a Desktop banner label is left over");
    assert.ok(source.includes("Desktop hero image \u2014 16:9 (optional)"));
    assert.ok(source.includes("Desktop hero image \u2014 16:9</label>"));
    assert.ok(source.includes("Clear desktop hero image"));
    assert.ok(source.includes("Desktop hero image focus"));
  });
});
