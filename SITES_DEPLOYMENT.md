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

## Production verification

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

An isolated Supabase QA project and authorized Admin QA account have not been identified for this PR. Before authenticated Admin QA, provision or confirm a separate non-production project with the required schema, RLS policies and storage configuration. Configure the preview with that project's URL and enabled **publishable** key only; never use a service-role key in the browser. Confirm the preview's actual Supabase request host before testing.

Use a dedicated Admin QA account whose `profiles.is_admin` value is true only in the isolated QA project, a separate non-admin account, and isolated test listings. Verify `/admin` denies the non-admin and permits the authorized admin to moderate a test listing; check the resulting audit event and owner notification. Do not grant production admin privileges to pass QA.

The browser QA workflow uses intercepted mock responses; it is not proof of live database operations. Record authenticated QA separately from mocked tests. The isolated project and account are prerequisites; production remains read-only.
