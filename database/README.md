# Anaxx Commerce database notes

This folder contains the original bootstrap SQL, historical incremental scripts and SQL records for changes applied to the live Supabase project. The live migration ledger has grown beyond the initial tracked entries; query the connected project for its complete current list.

## Live project snapshot

Project: `rartqeehwlaonuwibrzf`

Last checked: 2026-12-31.

- 48 public application tables are present.
- Row Level Security is enabled on all 48.
- The live multi-store schema includes stores, products, members, categories, direct client intakes, internal pack content and vendor applications.
- The live store table includes all six social/pickup fields from migration 010.
- The four social URL CHECK constraints are now present and verified.
- The internal pack table currently contains 17 rows.
- The live vendor application table exists and currently has no submissions.

## Why the migration ledger starts at 016

The first tracked entries in the Supabase migration ledger were:

| Version | Name |
| --- | --- |
| 20261216195152 | security_hardening_016 |
| 20261216195220 | function_search_path_017 |
| 20261216195313 | public_store_tier_018 |
| 20261216200336 | scope_rls_helpers_019 |

The original schema, policy setup and earlier store/client feature changes were applied before migration tracking was introduced for this project. Their absence from the ledger does **not** mean their tables or policies are absent. Later tracked migrations were added after this initial snapshot; as of 2026-12-31 the latest applied migration is `20261231195111_anaxx_prospect_pipeline`. Query Supabase for the complete current ledger. Do not insert fake history rows or replay the entire old sequence against the live project.

## Historical file status

| File(s) | Current understanding |
| --- | --- |
| `schema.sql`, `policies.sql` | Original bootstrap baseline. The live database has since grown beyond these files; they are not a complete current-schema snapshot. |
| `migration_002`–`migration_008` | Historical refinements, enquiry protection, grants, stores and vendor membership/link foundation. Their resulting structures are present in the live project. |
| `migration_009_store_delete_policy.sql` | Intentionally **not applied**. It is unnecessary: the existing admin-all policies on stores, products and members already include DELETE, with authenticated grants. Do not add duplicate DELETE policies. |
| `migration_010_store_socials.sql` | Live columns existed but four URL constraints were missing. Those constraints and column comments were applied and verified on 2026-12-16. This historical change is not a separate Supabase ledger entry. |
| `migration_011_store_categories.sql` | Store categories table and its public/member/admin policy set are present. |
| `migration_012_client_intakes.sql` | Direct client intake table and its policies are present. |
| `migration_013_pack_internal.sql` | Internal pack table and admin-only policy are present. |
| `migration_014_pack_internal_seed.sql` | Seed/history note, not a schema migration. Live table currently contains 17 records, including later client-message content. |
| `migration_015_vendor_applications.sql` | Vendor applications table and policies are present. |
| `20261231195111_anaxx_prospect_pipeline.sql` | Private prospect tracker, follow-up fields, indexes and admin-only RLS policy are present and verified. |

The older files remain useful as historical records and as a guide when rebuilding an isolated project. They are not a safe one-click replay bundle for the live database.

## Tracked migrations

Migrations 016–019 are the only entries in the live Supabase migration ledger. Keep their SQL files aligned with the applied changes:

- 016: hardens the public store view, narrows helper grants and caps media uploads.
- 017: pins search paths on trigger/helper functions.
- 018: grants public read access to the store `tier` column only, still subject to stores RLS.
- 019: scopes privileged RLS policies and helper execution to authenticated users; keeps public storefront policies separate.

## Additional privilege hardening (2026-12-16)

The PostgreSQL 17 ACL audit found unnecessary `TRUNCATE`, `REFERENCES`,
`TRIGGER` and `MAINTAIN` privileges on public tables for API roles.
RLS does not protect `TRUNCATE`, so these grants were revoked from
`anon` and `authenticated` on all existing public tables. The intended
public SELECT and form INSERT privileges remain; authenticated CRUD access
continues to be controlled by RLS. Verification confirmed zero remaining
non-DML privileges of these types for either API role across all 20 tables.

The same privileges were removed from default privileges for tables created
by the normal `postgres` migration owner. The connected SQL role could not
change the separate `supabase_admin` default ACL (permission denied), so
new application tables should be created by the normal migration owner and
their grants checked after creation. The exact applied SQL is recorded in
`manual_hardening_20261216.sql`; this manual change is not a separate
Supabase migration-ledger entry.

## Rules for future changes

1. Inspect the live schema, policies, grants and migration ledger before applying any historical SQL.
2. Do not mark an old migration as applied merely to make the ledger look complete.
3. Do not replay migrations 002–015 wholesale against the live project.
4. For a new schema change, create a proper Supabase CLI migration using the installed CLI workflow, review it, apply it once, verify it, then commit the matching migration file.
5. Keep `schema.sql` and `policies.sql` labelled as the original bootstrap baseline unless/until a full current-schema snapshot is generated and tested separately.
