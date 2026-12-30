-- 024: date-scoped offers for the marketing site.
--
-- Why: the Christmas offer strip, the offer line inside the pricing block and
-- both store-card price ranges used to be hardcoded markup. Switching the
-- Christmas 40%/25% offer to the new year 50% offer therefore needed a human
-- at midnight on 31 December. They are now decided by the clock in West
-- Africa Time (Africa/Lagos, UTC+1, no DST) from one JSON setting.
--
-- Shape (see assets/js/offer-schedule.js): three periods, each with starts_at,
-- ends_at (ISO with +01:00), headline, discount wording, its own price ranges
-- for Starter and Growth, and the countdown target. kind = 'offer' shows the
-- strip, kind = 'standard' hides it and shows full prices.
--
-- Idempotent: re-running only refreshes the value.
-- Nothing else is touched. No schema change, no data deleted.

insert into public.site_settings (key, value) values
('offer_schedule', '{
  "version": 1,
  "timezone": "Africa/Lagos",
  "periods": [
    {
      "id": "christmas-2026",
      "label": "Christmas offer (40% / 25%)",
      "kind": "offer",
      "enabled": true,
      "starts_at": "2026-12-01T00:00:00+01:00",
      "ends_at": "2026-12-31T23:59:59+01:00",
      "strip": {
        "show": true,
        "kicker": "Christmas season offer",
        "terms": [
          "**40%** off **Starter** packs",
          "**25%** off **Growth** packs"
        ],
        "ends_label": "",
        "note": "Both storefront packages, this season. You still get a clear quotation first, and the discount comes off that agreed price.",
        "cta_label": "Claim the offer on WhatsApp",
        "cta_message": "Hello Anaxx Commerce, I saw the Christmas offer (40% off Starter packs, 25% off Growth packs) and I''d like to know more.",
        "countdown": true,
        "aria": "Current offer: 40% off Starter packs and 25% off Growth packs for the Christmas season."
      },
      "pricing": {
        "show": true,
        "kicker": "Christmas season offer",
        "line": "**40% off Starter packs** and **25% off Growth packs**. Offer ends {ends_long}, new year deals follow.",
        "sub": "The ranges on the two store cards below already include this discount. Mention the offer when you enquire and it stays on your quote.",
        "note": "The ranges above are what each tier costs at its season discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦48,000 - ₦72,000",
        "growth": "₦112,500 - ₦172,500"
      }
    },
    {
      "id": "new-year-2027",
      "label": "New year offer (50% off both)",
      "kind": "offer",
      "enabled": true,
      "starts_at": "2027-01-01T00:00:00+01:00",
      "ends_at": "2027-01-15T23:59:59+01:00",
      "strip": {
        "show": true,
        "kicker": "New year offer",
        "terms": [
          "**50%** off **both** packages"
        ],
        "ends_label": "",
        "note": "Starter and Growth, both at half price, until 15 January. You still get a clear quotation first, and the discount comes off that agreed price.",
        "cta_label": "Claim the new year offer on WhatsApp",
        "cta_message": "Hello Anaxx Commerce, I saw the new year offer (50% off both packages) and I''d like to know more.",
        "countdown": true,
        "aria": "Current offer: 50% off both packages for the new year."
      },
      "pricing": {
        "show": true,
        "kicker": "New year offer",
        "line": "**50% off both packages.** Offer ends {ends_long}, standard pricing follows.",
        "sub": "The ranges on the two store cards below already include the discount. Mention the offer when you enquire and it stays on your quote.",
        "note": "The ranges above are what each tier costs at the new year discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦40,000 - ₦60,000",
        "growth": "₦75,000 - ₦115,000"
      }
    },
    {
      "id": "standard-2027",
      "label": "Standard pricing (no offer)",
      "kind": "standard",
      "enabled": true,
      "starts_at": "2027-01-16T00:00:00+01:00",
      "ends_at": "",
      "strip": {
        "show": false,
        "kicker": "",
        "terms": [],
        "ends_label": "",
        "note": "",
        "cta_label": "",
        "cta_message": "",
        "countdown": false,
        "aria": ""
      },
      "pricing": {
        "show": false,
        "kicker": "",
        "line": "",
        "sub": "",
        "note": "The ranges above are the full price for each tier. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
      },
      "prices": {
        "starter": "₦80,000 - ₦120,000",
        "growth": "₦150,000 - ₦230,000"
      }
    }
  ]
}')
on conflict (key) do update set value = excluded.value;
