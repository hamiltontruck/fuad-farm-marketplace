import assert from "node:assert/strict";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;

async function loadWorker(label) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${label}-${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker;
}

const runtime = {
  ASSETS: {
    fetch: async () => new Response("Not found", { status: 404 }),
  },
};

const context = {
  waitUntil() {},
  passThroughOnException() {},
};

test("renders development preview metadata", async () => {
  const worker = await loadWorker("metadata");
  const response = await worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    runtime,
    context,
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  assert.match(await response.text(), developmentPreviewMeta);
});

test("renders new production operation routes", async () => {
  const worker = await loadWorker("operation-routes");
  const routes = [
    ["/admin", "Bulchiinsa gabaa"],
    ["/live-listings", "Gabaa barbaadi"],
    ["/saved", "Maxxansa kuufaman"],
    ["/broker-dashboard", "Daashboordii dillaalaa"],
    ["/notifications", "Beeksisa account"],
    ["/orders", "Ajajoota"],
    ["/system-check", "Qorannoo sirnaa"],
    ["/my-listings", "Maxxansa koo"],
    ["/customer-dashboard", "Daashboordii maamilaa"],
    ["/post", "Maxxansa haaraa"],
  ];

  for (const [path, expectedText] of routes) {
    const response = await worker.fetch(
      new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
      runtime,
      context,
    );
    assert.equal(response.status, 200, `${path} should render successfully`);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
    const html = await response.text();
    assert.match(html, new RegExp(expectedText, "i"));
    assert.match(html, /href="\/orders"/i, `${path} should expose order navigation`);
  }
});
