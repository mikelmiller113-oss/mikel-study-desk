const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  data = path.join(require("node:os").tmpdir(), "mikel-upgrade-" + Date.now());
let app;
const tasks = [
  { id: "a", name: "阅读笔记", done: false },
  { id: "b", name: "课程回顾", done: true },
  { id: "c", name: "数学练习", done: false },
  { id: "d", name: "整理资料", done: false },
  { id: "e", name: "英语听力", done: true },
];
const seed = {
  tasks,
  records: [
    {
      id: "old",
      date: "2026-10-10",
      seconds: 90,
      taskId: "old",
      taskName: "历史任务",
    },
  ],
  rounds: [{ date: "2026-10-10" }],
  settings: { focus: 25, short: 5, long: 15, theme: "light" },
  timer: {
    phase: "focus",
    duration: 1500,
    remaining: 1500,
    running: false,
    anchor: 0,
    taskId: "c",
    taskName: "数学练习",
  },
  cycle: 1,
};
async function open() {
  app = await electron.launch({
    executablePath: path.join(root, "node_modules/electron/dist/electron.exe"),
    args: [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
  });
  const p = await app.firstWindow();
  await p.getByText("mikel学习桌", { exact: true }).waitFor();
  return p;
}
const ids = async (p) =>
  p.locator(".task").evaluateAll((nodes) => nodes.map((n) => n.dataset.taskId));
(async () => {
  await fs.mkdir(data, { recursive: true });
  await fs.mkdir(path.join(root, "screenshots"), { recursive: true });
  await fs.writeFile(path.join(data, "study.json"), JSON.stringify(seed));
  let p = await open();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  assert.deepEqual(await ids(p), ["a", "c", "d"]);
  assert.equal(
    await p
      .getByRole("button", { name: "未完成", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  const c = p.locator('[data-task-id="c"]');
  await c.getByRole("button", { name: "上移任务" }).focus();
  await p.keyboard.press("Enter");
  assert.deepEqual(await ids(p), ["c", "a", "d"]);
  const handle = p.locator('[data-task-id="d"] .drag-handle');
  await handle.hover();
  await p.waitForTimeout(400);
  const source = await handle.boundingBox(),
    target = await p.locator('[data-task-id="c"]').boundingBox();
  await p.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await p.mouse.down();
  await p.mouse.move(
    source.x + source.width / 2 + 8,
    source.y + source.height / 2 - 8,
    { steps: 4 },
  );
  await p.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 12 },
  );
  await p.mouse.move(
    target.x + target.width / 2 + 3,
    target.y + target.height / 2 + 3,
  );
  await p.mouse.up();
  await p.waitForFunction(
    () =>
      Array.from(document.querySelectorAll(".task"))
        .map((el) => el.getAttribute("data-task-id"))
        .join(",") === "d,c,a",
  );
  assert.deepEqual(await ids(p), ["d", "c", "a"]);
  await p.getByRole("button", { name: "全部", exact: true }).click();
  assert.deepEqual(await ids(p), ["d", "b", "c", "a", "e"]);
  await p.getByRole("button", { name: "已完成", exact: true }).click();
  assert.deepEqual(await ids(p), ["b", "e"]);
  await p.getByRole("button", { name: "未完成", exact: true }).click();
  await p.screenshot({ path: path.join(root, "screenshots/01-light.png") });
  // Actual pointer movement changes specular light; rAF settles rather than looping.
  await p.evaluate(() => {
    window.motionFrameCount = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      original((time) => {
        window.motionFrameCount++;
        callback(time);
      });
  });
  const surface = p.locator(".timer-panel");
  const box = await surface.boundingBox();
  await p.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.3);
  await p.waitForTimeout(800);
  const x = await surface.evaluate((el) =>
    el.style.getPropertyValue("--light-x"),
  );
  assert.ok(parseFloat(x) > 70);
  assert.equal(await surface.getAttribute("data-tracking"), "true");
  await p.waitForTimeout(1200);
  const frames = await p.evaluate(() => window.motionFrameCount);
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => window.motionFrameCount), frames);
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).uncheck();
  await p.getByRole("button", { name: "完成", exact: true }).click();
  assert.equal(await surface.getAttribute("data-motion"), "off");
  assert.equal(
    await surface.evaluate((el) => el.style.getPropertyValue("--light-x")),
    "",
  );
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).check();
  await p.getByRole("combobox", { name: "外观" }).selectOption("dark");
  await p.getByRole("button", { name: "完成", exact: true }).click();
  await p.screenshot({ path: path.join(root, "screenshots/02-dark.png") });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(
    () =>
      document.querySelector(".timer-panel")?.getAttribute("data-motion") ===
      "off",
  );
  assert.equal(await surface.getAttribute("data-motion"), "off");
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.waitForFunction(
    () =>
      document.querySelector(".timer-panel")?.getAttribute("data-motion") ===
      "on",
  );
  assert.equal(await surface.getAttribute("data-motion"), "on");
  await c.locator(".task-name").click();
  await p.getByRole("button", { name: "开始专注", exact: true }).click();
  await p.waitForTimeout(1300);
  await c.getByRole("checkbox", { name: "完成任务" }).click();
  assert.match(await p.locator(".current-task").innerText(), /未关联待办/);
  assert.equal(
    await p.getByRole("button", { name: "暂停一下", exact: true }).count(),
    1,
  );
  await p.getByRole("button", { name: "已完成", exact: true }).click();
  await c.getByRole("checkbox", { name: "标记未完成" }).click();
  await p.getByRole("button", { name: "未完成", exact: true }).click();
  await p.locator('[data-task-id="d"] .task-name').click();
  await p.waitForTimeout(500);
  await p
    .locator('[data-task-id="d"]')
    .getByRole("button", { name: "删除任务" })
    .click();
  assert.match(await p.locator(".current-task").innerText(), /未关联待办/);
  await p.getByRole("button", { name: "暂停一下", exact: true }).click();
  await p.getByRole("button", { name: "沉浸模式", exact: true }).click();
  await p.screenshot({ path: path.join(root, "screenshots/03-immersive.png") });
  await p.locator(".exit-immersive").click();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(800, 800),
  );
  await p.getByRole("button", { name: "待办列表", exact: true }).click();
  await p.screenshot({ path: path.join(root, "screenshots/04-small.png") });
  const text = await p.locator("main").innerText();
  for (const phrase of [
    "心静下来",
    "YOUR QUIET CORNER",
    "A LITTLE EVERY DAY",
    "慢慢来",
    "一点一滴",
    "每一刻专注",
    "雪林之间",
    "把节奏交给自己",
    "给自己一段",
  ])
    assert.ok(!text.includes(phrase), phrase);
  await p.waitForTimeout(350);
  await app.close();
  let saved = JSON.parse(await fs.readFile(path.join(data, "study.json")));
  assert.equal(saved.schemaVersion, 2);
  assert.equal(saved.settings.dynamicGlass, true);
  assert.ok(
    saved.records.some((r) => r.taskName === "历史任务" && r.seconds === 90),
  );
  assert.ok(
    saved.records.some((r) => r.taskName === "数学练习" && r.seconds > 0),
  );
  assert.ok(
    saved.records.some((r) => r.taskName === "整理资料" && r.seconds > 0),
  );
  assert.deepEqual(
    saved.tasks.map((t) => t.id),
    ["b", "c", "a", "e"],
  );
  p = await open();
  assert.deepEqual(await ids(p), ["c", "a"]);
  assert.equal(
    await p.locator(".timer-panel").getAttribute("data-motion"),
    "on",
  );
  await app.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: legacy migration; filters; keyboard/drag sorting; hidden slots; task association clearing; history; rename/photo; pointer light; idle rAF; motion switch; reduced motion; no slogans; restart.",
  );
})().catch(async (e) => {
  console.error(e);
  if (app) await app.close().catch(() => {});
  process.exit(1);
});
