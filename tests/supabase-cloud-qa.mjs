import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const projectRef = process.env.SUPABASE_QA_PROJECT_REF;
const projectUrl = process.env.SUPABASE_QA_URL?.replace(/\/$/, "");
const publishableKey = process.env.SUPABASE_QA_PUBLISHABLE_KEY;
const expectedRef = "wyoqgdgzrcgfhsdektxi";

assert.equal(projectRef, expectedRef, "QA project reference must match the approved isolated project");
assert.equal(new URL(projectUrl).hostname, `${expectedRef}.supabase.co`, "QA URL must match the approved isolated project");
assert.ok(publishableKey, "SUPABASE_QA_PUBLISHABLE_KEY is required");

async function responseJson(response, label) {
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    const code = payload && typeof payload === "object" ? payload.code ?? payload.error_code : undefined;
    throw new Error(`${label} failed with HTTP ${response.status}${code ? ` (${code})` : ""}`);
  }
  return payload;
}

async function signIn(role, expectedProfileRole, expectedAdmin = false) {
  const email = process.env[`QA_${role.toUpperCase()}_EMAIL`];
  const password = process.env[`QA_${role.toUpperCase()}_PASSWORD`];
  assert.ok(email && password, `QA_${role.toUpperCase()}_EMAIL and QA_${role.toUpperCase()}_PASSWORD are required`);

  const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const session = await responseJson(response, `${role} sign-in`);
  assert.ok(session.access_token && session.user?.id, `${role} sign-in must return an authenticated user`);

  const profileResponse = await apiRequest(session, `/rest/v1/profiles?id=eq.${session.user.id}&select=id,role,is_admin`);
  const profiles = await responseJson(profileResponse, `${role} profile read`);
  assert.equal(profiles.length, 1, `${role} must have exactly one profile`);
  assert.equal(profiles[0].role, expectedProfileRole, `${role} profile role must be ${expectedProfileRole}`);
  assert.equal(profiles[0].is_admin, expectedAdmin, `${role} admin status must be ${expectedAdmin}`);
  console.log(`PASS ${role} authentication and least-privilege profile`);
  return { ...session, profile: profiles[0] };
}

async function apiRequest(session, path, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("apikey", publishableKey);
  if (session?.access_token) headers.set("authorization", `Bearer ${session.access_token}`);
  return fetch(`${projectUrl}${path}`, { ...init, headers });
}

async function listStorageObjects(session, prefix, label) {
  const response = await apiRequest(session, "/storage/v1/object/list/listing-images", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefix, limit: 100, offset: 0 }),
  });
  return responseJson(response, label);
}

const buyer = await signIn("buyer", "buyer");
const seller = await signIn("seller", "seller");
const broker = await signIn("broker", "broker");
const admin = await signIn("admin", "buyer", true);

const runId = `${process.env.GITHUB_RUN_ID ?? "manual"}-${randomUUID()}`;
const title = `Isolated PR23 QA ${runId}`;
let listingId;
let brokerListingId;
let storagePath;

try {
  const listingResponse = await apiRequest(seller, "/rest/v1/listings", {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: seller.user.id,
      title,
      category: "farm",
      category_label: "Farm Products",
      transaction: "sell",
      price: 1,
      price_suffix: "kg",
      location: "QA only",
      seller_name: "Isolated QA Seller",
      phone: "",
      role_label: "Seller",
      condition: "New",
      description: "Synthetic PR23 cloud QA listing.",
      image_urls: [],
      status: "active",
    }),
  });
  const listings = await responseJson(listingResponse, "seller listing creation");
  assert.equal(listings.length, 1);
  listingId = listings[0].id;
  assert.equal(listings[0].owner_id, seller.user.id);
  console.log("PASS seller creates an owner-scoped listing");

  const forgedOwnerResponse = await apiRequest(buyer, "/rest/v1/listings", {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: seller.user.id,
      title: `Isolated PR23 QA forged owner ${runId}`,
      category: "farm",
      category_label: "Farm Products",
      transaction: "sell",
      price: 1,
      price_suffix: "kg",
      location: "QA only",
      seller_name: "Isolated QA Buyer",
      phone: "",
      role_label: "Seller",
      condition: "New",
      description: "Synthetic QA listing with a forged owner.",
      image_urls: [],
      status: "active",
    }),
  });
  const forgedOwnerPayload = await forgedOwnerResponse.json();
  assert.equal(forgedOwnerResponse.status, 403, "buyer cannot create a listing owned by another user");
  assert.equal(forgedOwnerPayload.code, "42501");
  console.log("PASS RLS rejects listing creation with a forged owner");

  const brokerListingResponse = await apiRequest(broker, "/rest/v1/listings", {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: broker.user.id,
      title: `Isolated PR23 QA broker ${runId}`,
      category: "broker",
      category_label: "Broker Listing",
      transaction: "broker",
      price: 1,
      price_suffix: "total",
      location: "QA only",
      seller_name: "Isolated QA Broker",
      phone: "",
      role_label: "Broker",
      condition: "New",
      description: "Synthetic PR23 cloud QA broker listing.",
      image_urls: [],
      status: "active",
    }),
  });
  const brokerListings = await responseJson(brokerListingResponse, "broker listing creation");
  assert.equal(brokerListings.length, 1);
  brokerListingId = brokerListings[0].id;
  assert.equal(brokerListings[0].owner_id, broker.user.id);
  const brokerRead = await apiRequest(broker, `/rest/v1/listings?id=eq.${brokerListingId}&select=id,owner_id,transaction`);
  const brokerListingRows = await responseJson(brokerRead, "broker listing read");
  assert.equal(brokerListingRows[0]?.owner_id, broker.user.id);
  assert.equal(brokerListingRows[0]?.transaction, "broker");
  console.log("PASS broker creates and reads an owner-scoped broker listing");

  const buyerUpdate = await apiRequest(buyer, `/rest/v1/listings?id=eq.${listingId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ status: "sold" }),
  });
  const buyerUpdateRows = await responseJson(buyerUpdate, "buyer cross-owner listing update");
  assert.deepEqual(buyerUpdateRows, [], "buyer must not update a seller listing");
  console.log("PASS RLS rejects buyer changes to a seller listing");

  const orderId = randomUUID();
  const orderResponse = await apiRequest(buyer, "/rest/v1/rpc/request_marketplace_order", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      p_id: orderId,
      p_listing_id: listingId,
      p_quantity: 2,
      p_delivery_location: "QA only",
    }),
  });
  await responseJson(orderResponse, "buyer order request");

  const orderPath = `/rest/v1/order_requests?id=eq.${orderId}&select=id,buyer_id,seller_id,quantity,delivery_location`;
  const [buyerOrders, sellerOrders, brokerOrders] = await Promise.all([
    apiRequest(buyer, orderPath),
    apiRequest(seller, orderPath),
    apiRequest(broker, orderPath),
  ]);
  const [buyerRows, sellerRows, brokerRows] = await Promise.all([
    responseJson(buyerOrders, "buyer order read"),
    responseJson(sellerOrders, "seller order read"),
    responseJson(brokerOrders, "unrelated broker order read"),
  ]);
  assert.equal(buyerRows.length, 1);
  assert.equal(sellerRows.length, 1);
  assert.equal(brokerRows.length, 0);
  assert.equal(buyerRows[0].buyer_id, buyer.user.id);
  assert.equal(buyerRows[0].seller_id, seller.user.id);
  console.log("PASS buyer creates order, buyer and seller read it, unrelated broker is denied");

  const sellerStatusResponse = await apiRequest(seller, `/rest/v1/listings?id=eq.${listingId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ status: "sold" }),
  });
  const sellerStatusRows = await responseJson(sellerStatusResponse, "seller listing status update");
  assert.equal(sellerStatusRows[0]?.status, "sold");
  const visibleSoldListing = await apiRequest(buyer, `/rest/v1/listings?id=eq.${listingId}&select=id,status`);
  assert.equal((await responseJson(visibleSoldListing, "buyer sold listing read"))[0]?.status, "sold");
  console.log("PASS seller updates listing status and buyer sees the sold status");

  const deniedModeration = await apiRequest(buyer, "/rest/v1/rpc/admin_moderate_listing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_listing_id: listingId, p_status: "hidden", p_reason: "QA denial" }),
  });
  const deniedPayload = await deniedModeration.json();
  assert.equal(deniedModeration.status, 403, "non-admin moderation must be forbidden");
  assert.equal(deniedPayload.code, "42501");

  const adminModeration = await apiRequest(admin, "/rest/v1/rpc/admin_moderate_listing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_listing_id: listingId, p_status: "hidden", p_reason: "Isolated PR23 QA" }),
  });
  await responseJson(adminModeration, "QA admin moderation");
  const hiddenListing = await apiRequest(admin, `/rest/v1/listings?id=eq.${listingId}&select=id,status`);
  assert.equal((await responseJson(hiddenListing, "admin hidden listing read"))[0]?.status, "hidden");

  const auditResponse = await apiRequest(admin, `/rest/v1/moderation_events?listing_id=eq.${listingId}&actor_id=eq.${admin.user.id}&select=id&limit=1`);
  assert.equal((await responseJson(auditResponse, "admin moderation audit read")).length, 1);
  const notificationResponse = await apiRequest(seller, `/rest/v1/notifications?listing_id=eq.${listingId}&user_id=eq.${seller.user.id}&type=eq.moderation_status&select=id&limit=1`);
  assert.equal((await responseJson(notificationResponse, "seller moderation notification read")).length, 1);
  console.log("PASS admin-only moderation, audit record, seller notification");

  const storagePrefix = `${seller.user.id}/${runId}`;
  const storageName = "qa.png";
  storagePath = `${storagePrefix}/${storageName}`;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
  const uploadPath = `/storage/v1/object/listing-images/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
  const ownerUpload = await apiRequest(seller, uploadPath, {
    method: "POST",
    headers: { "content-type": "image/png", "x-upsert": "false" },
    body: png,
  });
  await responseJson(ownerUpload, "seller Storage API upload");
  const uploadedObjects = await listStorageObjects(seller, storagePrefix, "seller Storage object listing before delete");
  assert.ok(uploadedObjects.some((object) => object.name === storageName), "uploaded object must appear in authenticated Storage metadata");

  const otherUpload = await apiRequest(buyer, `/storage/v1/object/listing-images/${seller.user.id}/${runId}/cross-user.png`, {
    method: "POST",
    headers: { "content-type": "image/png", "x-upsert": "false" },
    body: png,
  });
  assert.ok(otherUpload.status >= 400 && otherUpload.status < 500, "cross-user Storage upload must be rejected");

  const objectEndpoint = "/storage/v1/object/listing-images";
  const otherDelete = await apiRequest(buyer, objectEndpoint, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefixes: [storagePath] }),
  });
  const otherDeleteBody = await otherDelete.text();
  if (!otherDelete.ok) assert.ok(otherDelete.status >= 400 && otherDelete.status < 500);
  const retainedObjects = await listStorageObjects(seller, storagePrefix, "seller Storage object listing after unauthorized delete");
  assert.ok(
    retainedObjects.some((object) => object.name === storageName),
    `cross-user delete must not remove the seller's object; DELETE returned HTTP ${otherDelete.status}: ${otherDeleteBody}`,
  );

  const ownerDelete = await apiRequest(seller, objectEndpoint, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefixes: [storagePath] }),
  });
  const ownerDeletePayload = await responseJson(ownerDelete, "seller Storage API deletion");
  const deletedObjects = await listStorageObjects(seller, storagePrefix, "seller Storage object listing after owner delete");
  assert.ok(
    !deletedObjects.some((object) => object.name === storageName),
    `owner Storage deletion must remove the object; DELETE response: ${JSON.stringify(ownerDeletePayload)}`,
  );
  storagePath = undefined;
  console.log("PASS Storage API owner upload/delete and cross-user upload/delete rejection");
} finally {
  if (storagePath) {
    await apiRequest(seller, "/storage/v1/object/listing-images", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prefixes: [storagePath] }),
    }).catch(() => {});
  }
  if (listingId) {
    await apiRequest(seller, `/rest/v1/listings?id=eq.${listingId}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    }).catch(() => {});
  }
  if (brokerListingId) {
    await apiRequest(broker, `/rest/v1/listings?id=eq.${brokerListingId}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    }).catch(() => {});
  }
}