import { getDb } from "../../../db";
import { isListingImageStorageAvailable } from "../../../lib/listing-image-health.mjs";
import { listings } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getMediaBucket, hasAdminConfiguration, isConfiguredAdmin } from "../../runtime-storage";

const qaProjectOrigin = "https://wyoqgdgzrcgfhsdektxi.supabase.co";

async function supabaseQaHealth(sourceCommit: string, url?: string, key?: string) {
  const publishableKey = url === qaProjectOrigin ? key : undefined;
  const [database, photoStorage] = await Promise.all([
    publishableKey ? fetch(`${qaProjectOrigin}/rest/v1/listings?select=id&limit=1`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    }).then(async (response) => {
      await response.body?.cancel();
      return response.ok;
    }).catch(() => false) : false,
    publishableKey ? isListingImageStorageAvailable(qaProjectOrigin).catch(() => false) : false,
  ]);
  const healthy = database && photoStorage;
  return Response.json({
    healthy,
    backend: "supabase",
    projectRef: publishableKey ? "wyoqgdgzrcgfhsdektxi" : null,
    sourceCommit,
    checks: { api: true, database, photoStorage },
  }, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const { env } = await import("cloudflare:workers");
  if (env.FUAD_QA_SOURCE_COMMIT) {
    return supabaseQaHealth(
      env.FUAD_QA_SOURCE_COMMIT,
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  }

  const checks = {
    api: true,
    database: false,
    photoStorage: false,
    adminConfigured: false,
    signedIn: false,
    adminAccess: false,
  };
  const errors: string[] = [];

  try {
    const db = await getDb();
    await db.select({ id: listings.id }).from(listings).limit(1);
    checks.database = true;
  } catch (error) {
    errors.push(`Database: ${error instanceof Error ? error.message : "unavailable"}`);
  }

  try {
    if (env.FUAD_PUBLIC_WORKER === "true") {
      // The standalone Worker only stores photos in the isolated Supabase bucket.
      checks.photoStorage = env.NEXT_PUBLIC_SUPABASE_URL === qaProjectOrigin &&
        await isListingImageStorageAvailable(qaProjectOrigin);
      if (!checks.photoStorage) errors.push("Supabase listing-images storage is unavailable.");
    } else {
      const bucket = await getMediaBucket();
      await bucket.head("system/health-check");
      checks.photoStorage = true;
    }
  } catch (error) {
    errors.push(`Photo storage: ${error instanceof Error ? error.message : "unavailable"}`);
  }

  try {
    checks.adminConfigured = await hasAdminConfiguration();
    const user = await getChatGPTUser();
    checks.signedIn = Boolean(user);
    checks.adminAccess = user ? await isConfiguredAdmin(user.email) : false;
  } catch (error) {
    errors.push(`Admin configuration: ${error instanceof Error ? error.message : "unavailable"}`);
  }

  const healthy = checks.database && checks.photoStorage;
  return Response.json({ healthy, checks, errors }, { status: healthy ? 200 : 503 });
}
