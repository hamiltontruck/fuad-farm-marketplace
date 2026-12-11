# Standalone public Cloudflare Worker

Prepare the Worker named `fuad-farm-marketplace` from this PR. The existing production app and the private `fuad-marketplace-qa` Worker are outside this rollout. Wait for public data sign-off and deployment approval before connecting an automatic deploy trigger. Before pushing the preparation branch, confirm it is excluded from the private QA Worker's Git build triggers. That integration previously deployed from this branch to the shared private `pr23` preview.

## Cloudflare build settings

| Setting | Value |
| --- | --- |
| Worker name | `fuad-farm-marketplace` |
| Root directory | Repository root |
| Production branch after approval and merge | `main` |
| Build command | `npm ci && node scripts/build-cloudflare-public.mjs` |
| Deploy command, after approval only | `npx --no-install wrangler deploy --config dist/server/wrangler.public.json` |
| `NODE_VERSION` | `24.22.3`, with an engine floor of `22.13.0` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://wyoqgdgzrcgfhsdektxi.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The `sb_publishable_…` key from this exact Supabase project |
| `FUAD_PUBLIC_D1_ID` | UUID returned when creating `fuad-farm-marketplace-public-db` |

The build verifies the Supabase project and publishable key against a zero-row read. It writes a separate Wrangler config with the compiled Worker, static assets, public `workers.dev`, no preview URLs, and no custom routes. The same public Supabase settings feed Vinext at build time and the Worker at runtime. The generator accepts only the publishable key format. Admin authorization stays in Supabase profiles and RLS.

## Worker resources

| Binding | Type | Dedicated resource |
| --- | --- | --- |
| `DB` | D1 | `fuad-farm-marketplace-public-db` |

The standalone Worker uses the existing Supabase `listing-images` bucket for photo uploads and listing images. Uploads and deletions use the signed-in user's Supabase session and existing Storage policies. Published listing photos use the public bucket URL. The standalone Worker requires no R2 subscription or billing activation for media. Keep the D1 database within the Workers Free limits.

Use the configured `FUAD_PUBLIC_D1_ID` to bind the dedicated database. If it is new, initialize its SQLite schema once with these files in order. The later migrations are PostgreSQL and must stay out of D1.

```bash
for migration in drizzle/0000_special_slyde.sql drizzle/0001_add_listing_phone.sql drizzle/0002_admin_photos.sql; do
  npx --no-install wrangler d1 execute fuad-farm-marketplace-public-db \
    --config dist/server/wrangler.public.json --remote --file "$migration"
done
```

D1 provides legacy listing reads and the database health probe. Standalone health independently checks Supabase Storage. Sites-only image URLs through `/api/uploads` are unavailable on the standalone app. Existing Sites builds retain their legacy R2 behavior, and the Supabase marketplace continues to use Supabase Auth, Postgres, and Storage.

## Public release checks

- Get the data owner's sign-off on the designated Supabase project's accounts and data. The project currently has QA profiles, an admin fixture and QA orders. Keep the public Worker undeployed until the owner confirms these can be retained safely or arranges approved cleanup. Review Auth signup, email confirmation and redirect settings for the eventual public Worker origin.
- Check that no Cloudflare Access application covers the **new** Worker hostname. If a wildcard Access policy covers it, use a separately approved public hostname or have the owner scope that policy without changing protection on the private QA Worker.
- Check the new hostname as an anonymous visitor for HTTP 200 without an Access redirect, check `/api/health` for D1 and Supabase Storage, and verify the app uses the approved Supabase host. Then run the approved public-origin sign-in, listing, order and moderation smoke tests with accounts intended for public testing.
