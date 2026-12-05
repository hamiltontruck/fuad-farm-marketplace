# FUAD Marketplace — Supabase deployment checklist

## Connected cloud resources

- Supabase project: `fuad-marketplace`
- Project URL: `https://gdckzjtneidkngfjfjlx.supabase.co`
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


## PR #23 isolated preview verification (2026-12-06)

The historical repository fallback points at `gdckzjtneidkngfjfjlx`. The connected FUAD account exposes a different active project, `fuad-smart-market` (`voebwdpwwibghfydgawa`). Do not assume they are the same database and do not repoint production without reconciling ownership and data.

For an explicitly isolated preview only, set both:
- `NEXT_PUBLIC_SUPABASE_URL=https://voebwdpwwibghfydgawa.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the enabled **publishable** key from the matching project's API Keys page, not a service-role key.

Keep production environment variables unchanged. Verify the preview URL, deployment commit, actual browser request host and /system-check results before testing. The current project contains seller/farmer profiles but no buyer, broker or admin profile; use separately authorized QA accounts and isolated QA data before creating orders or moderating listings. Never grant production admin privileges simply to pass a test.

The browser QA workflow uses intercepted mock responses; it is not proof of live database operations. Before merge, record real authenticated Buyer/Seller request visibility, unrelated-account denial, Broker access, Admin permission and audit/notification behavior, mobile checks and full UI translation review.
