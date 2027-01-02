# Supabase migration workflow

## Purpose

Use the **Generate Supabase migration** GitHub Actions workflow to create timestamped migration files through the official Supabase CLI when a local CLI installation is not available.

## Run it

1. Open the repository's **Actions** tab.
2. Select **Generate Supabase migration**.
3. Choose **Run workflow** on the default `main` branch.
4. Enter a lowercase `snake_case` migration name, such as `generic_template_product_attributes`.
5. Run the workflow and wait for it to finish.
6. Open the generated branch, review the timestamped file under `supabase/migrations/`, add the SQL and matching rollback under `supabase/rollback/`, then open a pull request.

The workflow creates a branch named `automation/supabase-migration-<migration_name>`. It refuses to overwrite an existing branch.

## Safety boundaries

- The workflow uses `supabase migration new` to generate the filename and empty SQL file.
- The Supabase CLI is installed from the official `supabase/setup-cli` action, constrained to CLI major version 3 (`^3`).
- No Supabase access token, database URL, project reference, service-role key, or production credential is needed.
- It does not run `supabase link`, `db push`, `migration up`, or any command that applies SQL.
- GitHub Actions receives only `contents: write` permission for this workflow, allowing it to push the generated branch.
- The migration SQL must still be reviewed and tested separately before merge or application.

## Updating the workflow

Keep the action major versions and Supabase CLI major version deliberate. Review Supabase CLI major-version migration notes before changing the `^3` CLI constraint. If repository rules later require a different GitHub Actions permission model, update the workflow rather than adding database credentials.
