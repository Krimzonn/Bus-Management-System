import test from "node:test";
import assert from "node:assert/strict";
import { MAX_COLLECT_ROWS, collectAll } from "./collect.js";

const rows = (from, count) =>
  Array.from({ length: count }, (_, i) => ({ id: String(from + i) }));

function pages(all, { withTotal = true } = {}) {
  const calls = [];
  const fn = async ({ page, limit }) => {
    calls.push({ page, limit });
    const p = Number(page),
      l = Number(limit);
    const items = all.slice((p - 1) * l, p * l);
    return withTotal
      ? { items, total: all.length }
      : { items, hasMore: all.length > p * l };
  };
  fn.calls = calls;
  return fn;
}

test("the default cap is 10,000 rows", () => {
  assert.equal(MAX_COLLECT_ROWS, 10000);
});

test("pages are requested as strings, 100 at a time, until the total is reached", async () => {
  const fetchPage = pages(rows(1, 250));
  const items = await collectAll(fetchPage);
  assert.equal(items.length, 250);
  assert.deepEqual(fetchPage.calls, [
    { page: "1", limit: "100" },
    { page: "2", limit: "100" },
    { page: "3", limit: "100" },
  ]);
});

test("a single short page, an exact page boundary and an empty result", async () => {
  assert.equal((await collectAll(pages(rows(1, 5)))).length, 5);
  const exact = pages(rows(1, 200));
  assert.equal((await collectAll(exact)).length, 200);
  assert.equal(exact.calls.length, 2);
  const none = pages([]);
  assert.deepEqual(await collectAll(none), []);
  assert.equal(none.calls.length, 1);
});

test("hasMore drives paging when there is no total", async () => {
  const fetchPage = pages(rows(1, 230), { withTotal: false });
  assert.equal((await collectAll(fetchPage)).length, 230);
  assert.equal(fetchPage.calls.length, 3);
});

test("rows repeated by offset paging are returned once; rows without an id are kept", async () => {
  const sequence = [
    { items: [{ id: "1" }, { id: "2" }], total: 4 },
    {
      items: [{ id: "2" }, { id: "3" }, { name: "no id" }, { name: "no id" }],
      total: 4,
    },
  ];
  let n = 0;
  const fetchPage = async () => sequence[Math.min(n++, sequence.length - 1)];
  const items = await collectAll(fetchPage, { maxRows: 1000 });
  assert.deepEqual(
    items.filter((i) => i.id).map((i) => i.id),
    ["1", "2", "3"],
  );
  assert.equal(items.filter((i) => !i.id).length, 2);
});

test("a result that is exactly at the limit is allowed", async () => {
  const items = await collectAll(pages(rows(1, 250)), { maxRows: 250 });
  assert.equal(items.length, 250);
});

test("a total above the limit is refused at once", async () => {
  const fetchPage = pages(rows(1, 251));
  await assert.rejects(collectAll(fetchPage, { maxRows: 250 }), {
    code: "REPORT_TOO_LARGE",
    status: 422,
  });
  assert.equal(fetchPage.calls.length, 1);
});

test("without a total, growing past the limit is refused", async () => {
  const fetchPage = pages(rows(1, 1000), { withTotal: false });
  await assert.rejects(collectAll(fetchPage, { maxRows: 250 }), {
    code: "REPORT_TOO_LARGE",
    status: 422,
  });
  assert.ok(fetchPage.calls.length <= 4);
});

test("a source that never finishes cannot loop forever", async () => {
  let page = 0;
  const fetchPage = async () => ({
    items: [{ id: String(++page) }],
    hasMore: true,
  });
  await assert.rejects(collectAll(fetchPage, { maxRows: 100 }), {
    code: "REPORT_TOO_LARGE",
  });
});

test("a failing source is not swallowed", async () => {
  await assert.rejects(
    collectAll(async () => {
      throw new Error("module down");
    }),
    /module down/,
  );
});
