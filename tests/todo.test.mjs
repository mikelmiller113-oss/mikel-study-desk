import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTasks,
  visibleTasks,
  reorderTasks,
  migrateState,
} from "../src/todo.mjs";
const tasks = [
  { id: "a", name: "A", done: false, order: 0 },
  { id: "b", name: "B", done: true, order: 1 },
  { id: "c", name: "C", done: false, order: 2 },
  { id: "d", name: "D", done: true, order: 3 },
];
test("filtered sorting preserves hidden slots", () => {
  const next = reorderTasks(tasks, "pending", "c", "a");
  assert.deepEqual(
    next.map((t) => t.id),
    ["c", "b", "a", "d"],
  );
  assert.deepEqual(
    next.map((t) => t.order),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    tasks.map((t) => t.id),
    ["a", "b", "c", "d"],
  );
});
test("completed filter and all reorder work independently", () => {
  assert.deepEqual(
    reorderTasks(tasks, "done", "d", "b").map((t) => t.id),
    ["a", "d", "c", "b"],
  );
  assert.deepEqual(
    reorderTasks(tasks, "all", "a", "d").map((t) => t.id),
    ["b", "c", "d", "a"],
  );
  assert.equal(visibleTasks(tasks, "pending").length, 2);
  assert.equal(reorderTasks(tasks, "pending", "b", "a"), tasks);
});
test("legacy migration preserves array order, history, settings and remaining time", () => {
  const legacy = {
    tasks: tasks.map(({ order, ...task }) => task),
    records: [{ taskName: "historic", seconds: 20 }],
    rounds: [{ date: "2026-10-11" }],
    settings: { focus: 25, short: 5, long: 15, theme: "dark" },
    timer: {
      phase: "focus",
      remaining: 345,
      running: true,
      anchor: 123,
      taskId: "c",
      taskName: "C",
    },
    cycle: 2,
  };
  const next = migrateState(legacy);
  assert.deepEqual(
    next.tasks.map((t) => t.order),
    [0, 1, 2, 3],
  );
  assert.deepEqual(next.records, legacy.records);
  assert.deepEqual(next.rounds, legacy.rounds);
  assert.equal(next.timer.remaining, 345);
  assert.equal(next.timer.running, false);
  assert.equal(next.timer.taskId, "c");
  assert.equal(next.settings.dynamicGlass, true);
  assert.equal(next.settings.theme, "dark");
  assert.equal(next.cycle, 2);
});
test("migration clears completed or deleted associations and preserves disabled motion preference", () => {
  const data = {
    tasks,
    settings: { focus: 25, dynamicGlass: false },
    timer: { phase: "focus", remaining: 20, taskId: "b", taskName: "B" },
  };
  const next = migrateState(data);
  assert.equal(next.timer.taskId, null);
  assert.equal(next.timer.taskName, "");
  assert.equal(next.settings.dynamicGlass, false);
  assert.deepEqual(
    normalizeTasks([
      { id: "x", order: 2 },
      { id: "y", order: 1 },
    ]).map((t) => t.id),
    ["y", "x"],
  );
});
