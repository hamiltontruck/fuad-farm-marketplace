# FUAD Marketplace — Supabase deployment checklist

## Connected cloud resources

- Supabase project: `fuad-smart-market` (live production)
- Project URL: `https://voebwdpwwibghfydgawa.supabase.co`
- Database tables: `profiles`, `listings`
- Storage bucket: `listing-images`
- Authentication: Supabase email/password

The browser uses only the public project URL and publishable key. Never add a `service_role`, secret key, database password, or personal access token to frontend code.

## Recommended Site environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

The repository includes project-specific public fallback values so the Site can connect after deployment, but environment variables are recommended because they are easier to rotate later.

## Before deployment

1. Confirm the `profiles` and `listings` tables exist and RLS is enabled.
2. Confirm the public `listing-images` bucket exists.
3. Confirm Storage policies restrict upload paths to the signed-in user's UUID folder.
4. Save a new Site version.
5. Deploy the saved version.

## Production acceptance (owner-authorized only)

These are production rollout checks, not PR QA. Any test writes require explicit production-owner approval and must use approved, disposable production fixtures. For PR QA, follow the isolated-project procedure below and keep live production read-only.

1. Open `/system-check` and confirm:
   - Supabase database: PASS
   - `listing-images` Storage: PASS
2. Open `/post` and create or sign in to a FUAD Supabase account.
3. Publish a listing with 1–5 JPG, PNG, or WebP images, each no larger than 5 MB.
4. Open `/live-listings` in another browser or phone and confirm the listing and images are visible.
5. Open `/my-listings`, mark the listing Sold, and confirm the change appears in the other browser after refresh.
6. For admin access, set the intended user's `profiles.is_admin` value to `true`, then open `/admin` and test Active, Sold, Hide, and Delete.

## Ownership and security

- Every new listing stores the signed-in Supabase user UUID in `owner_id`.
- RLS allows owners to manage their own listings.
- Admin permissions come from `profiles.is_admin`; browser input cannot grant admin access.
- Storage uploads are restricted to `listing-images/<user-id>/...`.
- Public image URLs are readable by marketplace visitors, while upload/update/delete operations remain protected by Storage RLS.


## PR #23 Supabase QA Environment (2026-12-07)

`fuad-smart-market` (`voebwdpwwibghfydgawa`) is the live production Supabase project. Keep it read-only during PR QA: do not create or moderate records, change profiles, or grant admin privileges there. The historical repository fallback (`gdckzjtneidkngfjfjlx`) is not an approved QA target either.

The isolated QA project is `fuad-marketplace-qa` (`wyoqgdgzrcgfhsdektxi`) at `https://wyoqgdgzrcgfhsdektxi.supabase.co`. The repository does not contain its credentials or test passwords. Never copy production data or credentials into QA, source control, or `.env.local`.

### Protected GitHub cloud QA

Create GitHub repository environment `fuad-marketplace-qa` under **Settings → Environments** before dispatching the workflow. Require approval from an authorized QA owner, restrict deployments to `qa/full-marketplace-upgrade-20261206`, and disable administrator bypass where the repository plan allows it. The workflow fails before any database connection if its manually confirmed ref, environment ref, URL host, database connection host, or Supabase Management API project identity do not match the fixed QA project.

Set these environment variables:

| Variable | Value |
| --- | --- |
| `SUPABASE_QA_PROJECT_REF` | `wyoqgdgzrcgfhsdektxi` |
| `SUPABASE_QA_URL` | `https://wyoqgdgzrcgfhsdektxi.supabase.co` |
| `SUPABASE_QA_PREVIEW_URL` | The current `workers.dev` preview URL from the Cloudflare PR comment; refresh it after preview redeployments. |

Set these environment secrets. Use dedicated QA accounts and unique strong passwords; do not paste secret values into pull requests, issues, or chat.

| Secret | Purpose |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase Management API read access to verify the project name, ref, and healthy state. |
| `SUPABASE_QA_DATABASE_URL` | PostgreSQL connection string for this QA project only; used for migrations and remote pgTAP. |
| `SUPABASE_QA_PUBLISHABLE_KEY` | The QA project's publishable API key. Never use a service-role key in the browser or smoke tests. |
| `QA_BUYER_EMAIL`, `QA_BUYER_PASSWORD` | Dedicated confirmed Buyer account. |
| `QA_SELLER_EMAIL`, `QA_SELLER_PASSWORD` | Dedicated confirmed Seller account. |
| `QA_BROKER_EMAIL`, `QA_BROKER_PASSWORD` | Dedicated confirmed Broker account. |
| `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD` | Dedicated confirmed QA Admin account; profile role remains `buyer`, with admin status granted only in this QA project. |
| `CLOUDFLARE_ACCESS_CLIENT_ID`, `CLOUDFLARE_ACCESS_CLIENT_SECRET` | Cloudflare Access service token authorized only for this preview. The browser test sends these headers only to the preview origin. |

Create/confirm the four accounts in the QA project's **Authentication → Users** dashboard with role metadata `buyer`, `seller`, `broker`, and `buyer` respectively. The signup trigger does not trust user metadata for administrator access. After verifying the QA project reference and the Admin account UUID, an authorized QA owner must promote only that account in the QA project's SQL Editor. Never run the promotion against production.

In Cloudflare, set preview-only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on Worker `fuad-marketplace-qa`, and authorize the QA team or service token in **Zero Trust → Access → Applications**. Do not alter production variables. Confirm the preview's actual Supabase request host is exactly `wyoqgdgzrcgfhsdektxi.supabase.co`.

Dispatch **Isolated Supabase QA** from the PR branch, type the project ref exactly, and enable both `apply_migrations` and `run_live_qa`. The protected environment approval is required. The workflow previews and applies only this repository's ordered migrations, runs static/bootstrap validation and remote pgTAP, then authenticates as the dedicated accounts and exercises RLS, order RPCs, moderation, audit/notification, and actual Storage API owner/cross-user operations. The preview browser step verifies live database/Storage health, translations, and the 320/360/390/412/430px layouts. Run it again after changing preview settings. Leave PR #23 open until these checks and account-backed QA pass and merge is explicitly approved.

### Local bootstrap validation

Run `npm run test:supabase-qa:static` for migration ordering, source-sync, schema, helper, storage-policy and test-coverage checks. Run `npm run test:supabase-qa` with Docker and the Supabase CLI installed to start a local Supabase stack, reset only that local database, apply the migrations, and run the pgTAP security tests. This script never links a remote project. Its fixtures use synthetic `example.test` users and roll back.

### Remote QA deployment

1. An authorized Supabase organization owner must create a separate non-production QA project. Do not use `voebwdpwwibghfydgawa` or `gdckzjtneidkngfjfjlx`; the former is live production and the latter is an unapproved historical fallback.
2. Confirm the QA project's project ref and URL in its dashboard. Sign into the Supabase CLI as an authorized maintainer, then link and deploy only after checking that exact ref:

   ```sh
   supabase login
   supabase link --project-ref <CONFIRMED_QA_PROJECT_REF>
   supabase db push --linked
   ```

   The linked command applies this repository's ordered PostgreSQL migrations to the selected remote database. Never link to production. Type any requested database password directly into the terminal; do not put it in this repository or chat.
3. Configure the private Cloudflare preview with `NEXT_PUBLIC_SUPABASE_URL` for the confirmed QA project and its enabled **publishable** key. Never put a service-role key in browser configuration. Redeploy, verify the preview commit and Access gate, and confirm the browser's actual Supabase request host is the QA hostname before signing in.
4. In the QA project's Auth dashboard, create or invite four dedicated accounts: Buyer, Seller, Broker, and Admin. Use role metadata `buyer`, `seller`, `broker`, and `buyer` respectively. The signup trigger creates each profile with `is_admin=false` and ignores admin metadata.
5. After verifying the QA project ref again, an authorized QA project owner may promote only the dedicated Admin account in the QA project's SQL Editor. Replace the placeholder and confirm exactly one row changes:

    ```sql
    update public.profiles
    set is_admin = true
    where id = (select id from auth.users where email = '<ADMIN_QA_EMAIL>')
       and role = 'buyer';
    ```

    Never run this statement in production. Keep the buyer, seller, and broker profiles non-admin.
6. Sign in as Seller and create an active synthetic test listing; sign in as Broker and verify ownership of a broker listing. Sign in as Buyer and non-admin to verify `/admin` denial. Sign in as the QA Admin to hide only the seller's test listing, then verify its status, moderation audit event, and seller notification. Remove the QA fixtures/accounts when complete under the QA project owner's cleanup procedure.

The repository browser workflow uses intercepted responses and is not authenticated QA. Record local pgTAP results, remote authenticated results, and the tested QA project ref separately. Live production remains read-only throughout.
