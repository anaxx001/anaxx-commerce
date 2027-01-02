# Gadget Commerce Growth admin

Gadget product attributes are available in the existing Store Management
product form only when the active store uses the `gadget-growth` template.
The editor adds owner-managed brand, model, SKU, condition, warranty,
authenticity, ordered specifications, and accessory compatibility. Blank
values remain unset; the storefront does not invent claims.

New Gadget stores are Growth-only. There is no Starter Gadget option; existing
Starter stores and templates are unchanged.

The proposed database migration is
`supabase/migrations/20270102180000_gadget_product_attributes.sql`. Until it is
applied, the admin can still save the ordinary product fields, but it will
explicitly warn that Gadget attributes were not stored. Review the migration
and its destructive rollback at
`supabase/rollback/20270102180000_gadget_product_attributes.sql` before any
database operation. Neither file is applied by this change.
