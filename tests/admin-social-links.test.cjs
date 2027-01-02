const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const adminJs = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");
const publicJs = readFileSync(join(__dirname, "../assets/js/public.js"), "utf8");
const themeCss = readFileSync(join(__dirname, "../assets/css/admin-theme-bridge.css"), "utf8");

describe("admin social profile management", () => {
  it("offers dedicated LinkedIn, Facebook Page, Facebook Profile, TikTok and X choices", () => {
    for (const label of ["LinkedIn profile", "Facebook Page", "Facebook personal profile", "TikTok", ">X</option>"]) {
      assert.ok(adminJs.includes(label), `Missing social profile option: ${label}`);
    }
  });

  it("supports custom social links and validates full web URLs", () => {
    assert.match(adminJs, /Other social link/);
    assert.match(adminJs, /type="url"/);
    assert.match(adminJs, /parsedUrl\.protocol !== "https:" && parsedUrl\.protocol !== "http:"/);
    assert.match(adminJs, /saveRow\("social_links", row\)/);
  });

  it("maps the two Facebook link types to labelled Facebook icons", () => {
    assert.match(publicJs, /SOCIAL_META\["facebook-page"\]/);
    assert.match(publicJs, /SOCIAL_META\["facebook-profile"\]/);
  });

  it("renders configured social links while retaining WhatsApp and unconfigured legacy links", () => {
    assert.match(publicJs, /function renderSocials\(\)/);
    assert.match(publicJs, /key === "whatsapp" \|\| !configured\[key\]/);
    assert.match(publicJs, /preserved\.concat\(managed\)/);
  });
});

describe("admin theme button contrast", () => {
  it("uses paired high-contrast surface and text tokens for primary buttons", () => {
    assert.match(themeCss, /\.admin-shell \.btn-primary[\s\S]*?background:var\(--side-bg\)!important/);
    assert.match(themeCss, /color:var\(--side-ink\)!important/);
  });

  it("keeps disabled button labels fully opaque and readable", () => {
    assert.match(themeCss, /\.btn\[disabled\][\s\S]*?opacity:1!important/);
    assert.match(themeCss, /color:var\(--ink\)!important/);
  });
});


describe("Navigation & Social mobile layout and theme readability", () => {
  it("stacks navigation and social rows into mobile cards with usable actions", () => {
    assert.match(themeCss, /#view-navigation \.panel-flush tbody tr[\s\S]*?display:grid/);
    assert.match(themeCss, /#view-navigation \.panel-flush \.row-actions[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(themeCss, /@media\(max-width:380px\)/);
  });

  it("uses readable foreground tokens for content and muted text across themes", () => {
    assert.match(themeCss, /\.main \.view :is\(h1,h2,h3,h4,p,small,label,strong,td,th,li,summary,\.hint,\.empty,\.stat-label,\.stat-note\)[\s\S]*?color:var\(--ink\)!important/);
    assert.match(themeCss, /\.hint,.muted,.help-text,\.field small\)[\s\S]*?color:var\(--muted\)!important/);
  });
});
