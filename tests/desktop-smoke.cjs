const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  data = path.join(require("node:os").tmpdir(), "stillroom-test-" + Date.now());
let app;
const shots = path.join(root, "screenshots");
(async () => {
  await fs.mkdir(shots, { recursive: true });
  app = await electron.launch({
    executablePath: path.join(root, "node_modules/electron/dist/electron.exe"),
    args: [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
    timeout: 30000,
  });
  let page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.getByText("mikel学习桌", { exact: true }).waitFor();
  await page.screenshot({ path: path.join(shots, "01-light.png") });
  await page.getByRole("textbox", { name: "新任务" }).fill("阅读《深度工作》");
  await page.getByRole("button", { name: "添加任务" }).click();
  await page.locator(".task-name").first().click();
  await page.getByRole("button", { name: "编辑任务", exact: true }).click();
  await page.getByRole("textbox", { name: "任务名称" }).fill("阅读 · 第二章");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  assert.equal(
    await page.locator(".task-name").first().innerText(),
    "阅读 · 第二章",
  );
  await page.getByRole("button", { name: "开始专注", exact: true }).click();
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "暂停一下", exact: true }).click();
  const paused = await page.locator(".time").innerText();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator(".time").innerText(), paused);
  await page.getByRole("slider", { name: "雨声音量" }).press("ArrowRight");
  await page.getByRole("slider", { name: "溪流音量" }).press("ArrowRight");
  await page.waitForTimeout(1200);
  assert.equal(await page.locator(".sound.playing").count(), 2);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("combobox", { name: "外观" }).selectOption("dark");
  await page.getByRole("button", { name: "完成", exact: true }).click();
  await page.screenshot({ path: path.join(shots, "02-dark.png") });
  await page.getByRole("button", { name: "沉浸模式", exact: true }).click();
  await page.screenshot({ path: path.join(shots, "03-immersive.png") });
  await page.locator(".exit-immersive").click();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(800, 800),
  );
  await page.getByRole("button", { name: "待办列表", exact: true }).click();
  await page.screenshot({ path: path.join(shots, "04-small.png") });
  await page.getByRole("button", { name: "环境与统计" }).click();
  await page.getByRole("button", { name: "专注空间" }).click();
  await page.waitForTimeout(500);
  await app.close();
  const saved = JSON.parse(
    await fs.readFile(path.join(data, "study.json"), "utf8"),
  );
  assert.equal(saved.timer.running, false);
  assert.ok(saved.records.reduce((n, r) => n + r.seconds, 0) >= 2);
  assert.ok(await fs.stat(path.join(data, "study.json.bak")));
  app = await electron.launch({
    executablePath: path.join(root, "node_modules/electron/dist/electron.exe"),
    args: [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
  });
  page = await app.firstWindow();
  await page.getByText("mikel学习桌", { exact: true }).waitFor();
  assert.equal(await page.locator(".time").innerText(), paused);
  assert.equal(
    await page.locator(".task-name").first().innerText(),
    "阅读 · 第二章",
  );
  await app.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: actual Electron task CRUD, timer pause, audio mix, themes, immersion, resize, persistence, restart; no renderer errors.",
  );
})().catch(async (e) => {
  if (app) await app.close().catch(() => {});
  console.error(e);
  process.exit(1);
});
