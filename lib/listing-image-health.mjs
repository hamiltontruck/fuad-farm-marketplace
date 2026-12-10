/** @param {string} supabaseUrl */
export async function isListingImageStorageAvailable(supabaseUrl) {
  const response = await fetch(
    `${supabaseUrl}/storage/v1/object/public/listing-images/__health_check__.png`,
    { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(5000) },
  );
  if (response.ok) {
    await response.body?.cancel();
    return true;
  }

  // A missing object confirms the bucket exists. A missing bucket can also return 404.
  if (response.status === 400 || response.status === 404) {
    const error = await response.json().catch(() => null);
    return error?.code === "NoSuchKey";
  }

  await response.body?.cancel();
  return false;
}
