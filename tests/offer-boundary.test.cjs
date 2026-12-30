/* Boundary proof for the date-scoped offers.
 * Run: node tests/offer-boundary.test.cjs   (works under any TZ)
 * Exercises the pure resolver with concrete instants and prints each result.
 */
const path = require("path");
const O = require(path.join(__dirname, "..", "assets", "js", "offer-schedule.js"));

const S = O.DEFAULT_SCHEDULE;

function at(iso) {
  const t = Date.parse(iso);
  if (isNaN(t)) throw new Error("bad timestamp " + iso);
  return t;
}

function describe(iso) {
  const t = at(iso);
  const o = O.resolve(S, t);
  if (!o) return { iso, id: "NONE (static markup fallback)", strip: "n/a", starter: "n/a", growth: "n/a", ends: "n/a", countdown: "n/a" };
  return {
    iso,
    id: o.id,
    kind: o.kind,
    strip: o.strip.show ? "shown" : "hidden",
    terms: o.strip.terms.join(" / "),
    ends: o.strip.endsLabel || "(none)",
    starter: o.prices.starter,
    growth: o.prices.growth,
    countdownTarget: o.strip.countdown ? o.endsAtIso : "none",
    pricingLine: o.pricing.line,
    pricingBlock: o.pricing.show ? "shown" : "hidden"
  };
}

const cases = [
  "2026-12-30T02:08:00+01:00", // the real date now
  "2026-12-31T23:59:59+01:00", // last second of Christmas
  "2027-01-01T00:00:00+01:00", // first second of new year
  "2027-01-01T00:00:01+01:00", // one second later
  "2027-01-15T23:59:59+01:00", // last second of new year
  "2027-01-16T00:00:00+01:00", // first second of standard
  "2027-06-01T12:00:00+01:00"  // well after
];

console.log("TZ of this process:", process.env.TZ || "(unset -> runtime default)");
console.log("");
for (const c of cases) {
  console.log(JSON.stringify(describe(c), null, 0));
}

/* Timezone-independence: the same instant expressed in three other offsets
   must resolve to the same period. */
const same = [
  "2026-12-31T22:59:59Z",       // == 23:59:59 WAT
  "2027-01-01T08:00:00+09:00",  // == 2026-12-31T23:00:00 WAT  (Christmas)
  "2027-01-01T04:30:00+05:30"   // == 2027-01-01T00:00:00 WAT  (new year)
];
console.log("");
for (const c of same) {
  const o = O.resolve(S, at(c));
  console.log(JSON.stringify({ iso: c, resolvedWat: o && o.startsAtIso, id: o && o.id }));
}

/* A stored timestamp with no offset must be read as WAT, not as the box's TZ. */
console.log("");
console.log("no-offset parse:", O.toInstant("2027-01-01T00:00:00") === Date.parse("2027-01-01T00:00:00+01:00"),
  "| bare date:", O.toInstant("2027-01-16") === Date.parse("2027-01-16T00:00:00+01:00"));

/* Formatting must be stable (fixed +01:00 arithmetic, no locale). */
console.log("labels:", O.formatWatDate(at("2026-12-31T23:59:59+01:00")),
  "|", O.formatWatLongDate(at("2027-01-15T23:59:59+01:00")),
  "|", O.formatWatTime12(at("2027-01-15T23:59:59+01:00")),
  "|", O.formatWatIso(at("2027-01-16T00:00:00+01:00")));

/* Empty / broken schedule must not throw and must not pick anything. */
console.log("");
console.log("empty schedule ->", O.resolve({}, Date.now()) === null,
  "| null schedule ->", O.resolve(null, Date.now()) === null,
  "| broken json-ish ->", O.resolve({ periods: [{ starts_at: "not a date", ends_at: "" }] }, Date.now()) === null);
