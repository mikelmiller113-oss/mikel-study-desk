import { test } from "node:test";
import assert from "node:assert/strict";
import {
  advance,
  splitSession,
  dateKey,
  mergeRecords,
} from "../src/engine.mjs";
const t = {
  phase: "focus",
  remaining: 60,
  running: true,
  anchor: 1000,
  taskId: "1",
  taskName: "read",
};
test("timestamps catch up after delayed render without exceeding duration", () => {
  const r = advance(t, 121000);
  assert.equal(r.timer.remaining, 0);
  assert.equal(r.finished, true);
  assert.equal(r.segments[0].seconds, 60);
});
test("paused timer and breaks do not record focus", () => {
  assert.equal(advance({ ...t, running: false }, 5000).segments.length, 0);
  assert.equal(advance({ ...t, phase: "short" }, 5000).segments.length, 0);
});
test("splits focus over local midnight", () => {
  const s = new Date(2026, 9, 11, 23, 59, 30).getTime();
  const p = splitSession(s, s + 60000, "x", "task");
  assert.equal(p.length, 2);
  assert.equal(p[0].seconds, 30);
  assert.equal(p[1].seconds, 30);
  assert.notEqual(p[0].date, p[1].date);
});
test("incremental pause resume does not double count", () => {
  const a = advance(t, 11000);
  const b = advance({ ...a.timer, anchor: 30000 }, 40000);
  assert.equal(a.segments[0].seconds + b.segments[0].seconds, 20);
  assert.equal(b.timer.remaining, 40);
});
test("records combine matching task snapshots but preserve historical task names", () => {
  const r = {
    id: "a",
    date: "2026-10-11",
    taskId: "t",
    taskName: "before",
    seconds: 1,
  };
  const merged = mergeRecords(
    [r],
    [
      { ...r, id: "b", seconds: 2 },
      { ...r, id: "c", taskName: "after", seconds: 3 },
    ],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].seconds, 3);
  assert.equal(merged[1].taskName, "after");
});
