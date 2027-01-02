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

describe("founder and company social placement", () => {
  it("provides founder-specific social profile fields in Founder & About settings", () => {
    for (const id of ["set-founder-linkedin", "set-founder-facebook", "set-founder-x", "set-founder-tiktok"]) {
      assert.ok(adminJs.includes(id), "Missing founder social field: " + id);
    }
    assert.match(adminJs, /founder_social_links/);
    assert.match(adminJs, /"founder_social_links"/);
  });

  it("routes Facebook personal profiles to the founder area, not the company footer", () => {
    assert.ok(publicJs.includes("function renderFounderSocials(raw)"));
    assert.ok(publicJs.includes('socialPlatformKey(item.platform) !== "facebook-profile"'));
    assert.match(publicJs, /Facebook · Personal Profile/);
  });

  it("provides labelled social rows for the founder and official company accounts", () => {
    const homepage = readFileSync(join(__dirname, "../index.html"), "utf8");
    const styles = readFileSync(join(__dirname, "../assets/css/main.css"), "utf8");
    assert.match(homepage, /id="founder-socials"/);
    assert.match(homepage, /id="founder-social-links"/);
    assert.match(homepage, /Follow Anaxx/);
    assert.match(styles, /\.founder-social-row/);
    assert.match(styles, /min-height:42px/);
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


describe("dashboard action contrast and admin touch scrolling", () => {
  it("keeps Review applications readable on the dark dashboard hero in bright mode", () => {
    assert.match(themeCss, /#dashboard-applications-btn[\s\S]*?background:rgba\(255,255,255,\.07\)!important/);
    assert.match(themeCss, /#dashboard-applications-btn[\s\S]*?color:var\(--side-ink\)!important/);
    assert.match(themeCss, /#dashboard-applications-btn:hover[\s\S]*?background:rgba\(255,255,255,\.14\)!important/);
  });

  it("lets mobile pages own vertical scrolling instead of trapping it in tall tables", () => {
    const adminCss = readFileSync(join(__dirname, "../assets/css/admin.css"), "utf8");
    assert.match(adminCss, /\.admin-shell \.main,\s*\.admin-shell \.main \.view[\s\S]*?overflow:visible/);
    assert.match(adminCss, /\.admin-shell \.table-wrap,[\s\S]*?max-height:none/);
    assert.match(adminCss, /\.admin-shell \.table-wrap,[\s\S]*?overscroll-behavior:auto/);
    assert.match(adminCss, /\.admin-shell \.sidebar-scroll[\s\S]*?-webkit-overflow-scrolling:touch/);
  });
});
