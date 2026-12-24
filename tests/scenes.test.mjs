import { test } from "node:test";
import assert from "node:assert/strict";
import { coverScene, scenes } from "../src/scenes.mjs";
import { migrateState } from "../src/todo.mjs";

test("legacy and invalid scene values fall back without losing learning data", () => {
  for (const backgroundId of [undefined, "missing", null]) {
    const data = {
      tasks: [],
      settings: { focus: 25, backgroundId },
      timer: { phase: "focus", remaining: 91 },
      records: [{ seconds: 42, taskName: "历史任务" }],
    };
    const next = migrateState(data);
    assert.equal(next.settings.backgroundId, "snow");
    assert.equal(next.timer.remaining, 91);
    assert.deepEqual(next.records, data.records);
  }
});
test("all selected scenes survive migration", () => {
  for (const scene of scenes) {
    assert.equal(
      migrateState({
        tasks: [],
        settings: { focus: 25, backgroundId: scene.id },
        timer: { phase: "focus" },
      }).settings.backgroundId,
      scene.id,
    );
  }
});
test("cover geometry preserves aspect and aligns local optics to viewport", () => {
  for (const scene of scenes)
    for (const [w, h] of [
      [1920, 1080],
      [800, 760],
      [1440, 900],
    ]) {
      const result = coverScene(scene, w, h, 80, 120);
      assert.ok(result.width >= w && result.height >= h);
      assert.ok(
        Math.abs(result.width / result.height - scene.width / scene.height) <
          0.000001,
      );
      assert.equal(result.x + 80, (w - result.width) / 2);
      assert.equal(result.y + 120, (h - result.height) / 2);
    }
});
