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

`fuad-smart-market` (`voebwdpwwibghfydgawa`) is the live production Supabase project. Keep it read-only during PR QA: do not create or moderate records, change profiles, or grant admin privileges there. The historical repository fallback (`gdckzjtneidkngfjfjlx`) is not an approved QA target either; do not treat a different project URL as proof that a database is isolated.

No remote isolated Supabase QA project or authorized test accounts are configured in this checkout. The `supabase/` project is a local-only bootstrap; it does not connect to either known remote project.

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
