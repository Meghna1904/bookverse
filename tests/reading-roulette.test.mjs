import assert from "node:assert/strict";
import { test } from "node:test";
import { drawBook, frontBookIndex, landingTurn, roulettePool } from "../src/lib/reading-roulette.ts";
import { rouletteSpinMotion } from "../src/lib/motion.ts";

const now = 1_800_000_000_000;
const makeBook = (id, overrides = {}) => ({
  id,
  book: { pageCount: 240, genre: "Mystery" },
  wishes: [{ readerId: "whiskeyy", priority: "soon", addedAt: now }],
  ...overrides,
});
const settings = { readerId: "whiskeyy", household: ["whiskeyy", "matildaa"], mode: "surprise", genre: "", priority: "all", pageLimit: 280 };

for (const size of [0, 1, 2, 5, 20, 100]) {
  test("wheel with " + size + " books targets every selected title exactly", () => {
    const books = Array.from({ length: size }, (_, index) => makeBook("book-" + index));
    const { eligible } = roulettePool(books, settings, now);
    assert.equal(eligible.length, size);
    if (!size) {
      assert.equal(drawBook(eligible, []), undefined);
      assert.equal(landingTurn(0, 0, 0), undefined);
      assert.equal(frontBookIndex(0, 0), -1);
      return;
    }
    for (let i = 0; i < size; i++) {
      const pick = drawBook(eligible, [], () => (i + 0.5) / size);
      assert.equal(pick.id, books[i].id);
      for (const start of [-55.8, -2, 0, 0.67, 112.25, 1827]) {
        const target = landingTurn(start, i, size);
        assert.ok(target - start >= 3 * size);
        assert.ok(target - start < 4 * size);
        assert.equal(books[frontBookIndex(target, size)].id, pick.id);
      }
    }

    const history = [];
    for (let i = 0; i < size; i++) history.push(drawBook(eligible, history, () => 0).id);
    assert.equal(new Set(history).size, size);
    const next = drawBook(eligible, history, () => 0);
    if (size > 1) assert.notEqual(next.id, history[size - 1]);
    else assert.equal(next.id, history[0]);
    assert.equal(drawBook(eligible, [], () => 0).id, books[0].id);
  });
}

test("ownership, priority, page limit, shared wishes and genre eligibility", () => {
  const base = makeBook("shared");
  const books = [
    { ...base, wishes: [...base.wishes, { readerId: "matildaa", priority: "next", addedAt: now }] },
    makeBook("partner-only", { wishes: [{ readerId: "matildaa", priority: "next", addedAt: now }] }),
    makeBook("missing", { book: { pageCount: null, genre: null } }),
    makeBook("at-limit", { book: { pageCount: 280, genre: "  Fantasy " } }),
    makeBook("invalid", { book: { pageCount: 0, genre: "" } }),
  ];
  const pool = (overrides) => roulettePool(books, { ...settings, ...overrides }, now);
  const ids = (results) => results.eligible.map(({ entry }) => entry.id);
  assert.deepEqual(ids(pool({})), ["shared", "missing", "at-limit", "invalid"]);
  assert.deepEqual(ids(pool({ readerId: "matildaa", priority: "next" })), ["shared", "partner-only"]);
  assert.deepEqual(ids(pool({ priority: "next" })), []);
  assert.deepEqual(ids(pool({ mode: "quick" })), ["shared"]);
  assert.equal(pool({ mode: "quick" }).missingPages, 2);
  assert.deepEqual(ids(pool({ mode: "quick", pageLimit: 0 })), []);
  assert.deepEqual(ids(pool({ mode: "together" })), ["shared"]);
  assert.deepEqual(ids(pool({ mode: "together", household: ["whiskeyy"] })), []);
  assert.deepEqual(ids(pool({ mode: "genre", genre: "" })), []);
  assert.deepEqual(ids(pool({ mode: "genre", genre: "fantasy" })), ["at-limit"]);
  assert.equal(pool({ mode: "genre" }).missingGenres, 2);
});

test("uniform and weighted selections have the expected shares", () => {
  const first = makeBook("older", { wishes: [{ readerId: "whiskeyy", priority: "next", addedAt: now - 5 * 30 * 86_400_000 }] });
  const second = makeBook("recent", { wishes: [{ readerId: "whiskeyy", priority: "someday", addedAt: now }] });
  const sample = (mode) => {
    const { eligible } = roulettePool([first, second], { ...settings, mode }, now);
    let chosen = 0;
    for (let i = 0; i < 7000; i++) {
      if (drawBook(eligible, [], () => (i + 0.5) / 7000).id === "older") chosen++;
    }
    return chosen;
  };
  assert.equal(sample("surprise"), 3500);
  assert.equal(sample("forgotten"), 6000);
  assert.equal(sample("priority"), 6000);
});

test("Motion completes a spin and skipping stops it at the selected book", { timeout: 10000 }, async () => {
  // Run Motion's JavaScript animation with a frame clock and no DOM.
  globalThis.HTMLElement = class {};
  globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 8);
  globalThis.cancelAnimationFrame = clearTimeout;
  const { animate, motionValue } = await import("framer-motion");
  const turn = motionValue(2.4);
  const positions = [];
  const unsubscribe = turn.on("change", (value) => positions.push(value));
  try {
    const target = landingTurn(turn.get(), 71, 100);
    await new Promise((onComplete) => animate(turn, target, { ...rouletteSpinMotion, duration: 0.18, onComplete }));
    assert.equal(turn.get(), target);
    assert.equal(frontBookIndex(turn.get(), 100), 71);
    assert.ok(positions.length > 4);
    assert.ok(positions.every((value, index) => index === 0 || value >= positions[index - 1]));

    const skipTarget = landingTurn(turn.get(), 3, 100);
    const animation = animate(turn, skipTarget, rouletteSpinMotion);
    animation.stop();
    turn.jump(skipTarget);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(frontBookIndex(turn.get(), 100), 3);
    assert.equal(turn.get(), skipTarget);
  } finally {
    unsubscribe();
    delete globalThis.HTMLElement;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});
