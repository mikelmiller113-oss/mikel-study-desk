const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  data = path.join(require("node:os").tmpdir(), "stillroom-edge-" + Date.now());
let app;
const task = { id: "historic", name: "保留历史任务", done: false };
const initial = {
  tasks: [task],
  records: [],
  rounds: [],
  settings: { focus: 25, short: 5, long: 15, theme: "light" },
  timer: {
    phase: "focus",
    duration: 1500,
    remaining: 1.2,
    running: false,
    anchor: 0,
    taskId: task.id,
    taskName: task.name,
  },
  cycle: 3,
};
async function open() {
  app = await electron.launch({
    executablePath: path.join(root, "node_modules/electron/dist/electron.exe"),
    args: [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
  });
  const page = await app.firstWindow();
  await page.getByText("mikel学习桌", { exact: true }).waitFor();
  return page;
}
(async () => {
  await fs.mkdir(data, { recursive: true });
  await fs.writeFile(path.join(data, "study.json"), JSON.stringify(initial));
  let p = await open();
  await p.getByRole("button", { name: "继续专注", exact: true }).click();
  await p.waitForTimeout(2400);
  assert.equal(await p.locator(".time").innerText(), "15:00");
  assert.equal(
    await p
      .getByRole("button", { name: "长休息", exact: true })
      .getAttribute("class"),
    "selected",
  );
  assert.equal(
    await p.getByRole("button", { name: "开始长休息", exact: true }).count(),
    1,
  );
  await p.getByRole("button", { name: "开始长休息", exact: true }).click();
  await p.waitForTimeout(1500);
  await p.getByRole("button", { name: "暂停一下", exact: true }).click();
  await p.getByRole("button", { name: "删除任务", exact: true }).click();
  await p.waitForTimeout(500);
  await app.close();
  let saved = JSON.parse(await fs.readFile(path.join(data, "study.json")));
  assert.equal(saved.tasks.length, 0);
  assert.equal(saved.rounds.length, 1);
  assert.ok(
    Math.abs(saved.records.reduce((n, r) => n + r.seconds, 0) - 1.2) < 0.001,
  );
  assert.equal(saved.records[0].taskName, task.name);
  // Test short session close while running, without waiting a complete minute.
  saved.timer = {
    ...saved.timer,
    phase: "focus",
    duration: 1500,
    remaining: 1500,
    running: false,
  };
  await fs.writeFile(path.join(data, "study.json"), JSON.stringify(saved));
  p = await open();
  await p.getByRole("button", { name: "开始专注", exact: true }).click();
  await p.waitForTimeout(1400);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].close(),
  );
  await p.waitForEvent("close");
  await app.close().catch(() => {});
  saved = JSON.parse(await fs.readFile(path.join(data, "study.json")));
  assert.equal(saved.timer.running, false);
  assert.ok(saved.timer.remaining < 1500);
  // Simulate the Electron power events without putting the user's PC to sleep.
  p = await open();
  await p.getByRole("button", { name: "继续专注", exact: true }).click();
  await p.waitForTimeout(1200);
  await app.evaluate(({ powerMonitor }) => powerMonitor.emit("suspend"));
  await p.waitForTimeout(500);
  const paused = await p.locator(".time").innerText();
  await p.waitForTimeout(2000);
  await app.evaluate(({ powerMonitor }) => powerMonitor.emit("resume"));
  await p.waitForTimeout(500);
  assert.equal(await p.locator(".time").innerText(), paused);
  await app.close();
  await fs.writeFile(path.join(data, "study.json"), "BROKEN JSON");
  p = await open();
  await p.getByRole("alert").getByText("已从备份恢复数据。").waitFor();
  await app.close();
  console.log(
    "PASS: fourth-round long break, manual phase start, no break credit, deleted-task history, running close, simulated suspend/resume, backup recovery.",
  );
})().catch(async (e) => {
  console.error(e);
  if (app) await app.close().catch(() => {});
  process.exit(1);
});
