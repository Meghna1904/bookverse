import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createServer } from "vite";
import { drawBook, roulettePool } from "../src/lib/reading-roulette.ts";

test("roulette leaves wishes intact until confirmation, then uses the existing reading write path", async () => {
  const reader = "00000000-0000-4000-8000-000000000002";
  const partner = "00000000-0000-4000-8000-000000000003";
  const books = [{ id: "solo", title: "One book" }, { id: "shared", title: "A shared book" }];
  const wish = (bookId, readerId) => ({ id: bookId + readerId, bookId, readerId, priority: "next", addedAt: 1 });
  const tables = {
    books,
    wishlistItems: [wish("solo", reader), wish("solo", partner), wish("shared", reader), wish("shared", partner)],
    profiles: [{ id: reader }, { id: partner }],
    readingRecords: [],
    activity: [],
  };
  const requests = [];
  const origin = "https://roulette-fixture.example.test";
  const realFetch = globalThis.fetch;
  const originalUrl = process.env.VITE_SUPABASE_URL;
  const originalKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = origin;
  process.env.VITE_SUPABASE_ANON_KEY = "isolated-roulette-test";
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, origin);
    const table = decodeURIComponent(url.pathname.split("/").pop());
    const rows = tables[table];
    assert.ok(rows, "Unexpected table " + table);
    const method = request.method;
    requests.push([method, table]);
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    if (method === "GET") return Response.json(id ? rows.filter((row) => row.id === id) : rows);
    if (method === "POST") {
      const row = { id: table + "-" + rows.length, ...await request.json() };
      rows.push(row);
      return Response.json(row, { status: 201 });
    }
    if (method === "DELETE") {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
      return new Response(null, { status: 204 });
    }
    assert.fail("Unexpected method " + method);
  };
  let server;
  try {
    server = await createServer({
      configFile: false,
      optimizeDeps: { noDiscovery: true, include: [] },
      resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
      server: { middlewareMode: true, ws: false, watch: null },
    });
    const { runQuery, runMutation } = await server.ssrLoadModule("/src/lib/data-service.ts");
    const data = await runQuery("wishlist.list", {});
    const roster = books.map((book) => ({ id: book.id, book, wishes: data.items.filter(({ item }) => item.bookId === book.id).map(({ item }) => item) }));
    const { eligible } = roulettePool(roster, { readerId: reader, household: [reader, partner], priority: "all", mode: "surprise", pageLimit: 280, genre: "" });
    assert.equal(drawBook(eligible, [], () => 0).id, "solo");
    assert.ok(requests.every(([method]) => method === "GET"));
    assert.equal(tables.readingRecords.length, 0);
    assert.equal(tables.wishlistItems.length, 4);

    const start = (bookId, readerIds) => runMutation("wishlist.start", { bookId, readerIds, mode: readerIds.length > 1 ? "together" : "individual", wishlistOnly: true });
    await start("solo", [reader]);
    assert.deepEqual(tables.readingRecords.map(({ bookId, readerId, mode, status }) => [bookId, readerId, mode, status]), [["solo", reader, "individual", "reading"]]);
    assert.ok(tables.wishlistItems.some((item) => item.bookId === "solo" && item.readerId === partner));
    await assert.rejects(start("solo", [reader]), /no longer on the selected readers/);
    await assert.rejects(start("deleted", [reader]), /Book not found/);
    await assert.rejects(start("shared", [partner]), /no longer on the selected readers/);
    assert.equal(tables.readingRecords.length, 1);
    await start("shared", [reader, partner]);
    assert.deepEqual(tables.readingRecords.filter(({ bookId }) => bookId === "shared").map(({ readerId, mode }) => [readerId, mode]), [[reader, "together"], [partner, "together"]]);
    assert.ok(tables.wishlistItems.every((item) => item.bookId === "solo" && item.readerId === partner));
  } finally {
    await server?.close();
    globalThis.fetch = realFetch;
    if (originalUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = originalKey;
  }
});
