const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const scenes = [
  ["snow", "雪林", "winter-snow.jpg", 1260, 947],
  ["glacier", "冰川湖", "glacier-lake.jpg", 554, 554],
  ["mountain", "暮色雪山", "dusk-mountain.jpg", 609, 458],
  ["stars", "星空岩谷", "starry-rocks.jpg", 1620, 1080],
];
let app, data;
async function open() {
  app = await electron.launch({
    executablePath:
      process.env.MIKEL_PACKAGED_EXE ||
      path.join(root, "node_modules/electron/dist/electron.exe"),
    args: process.env.MIKEL_PACKAGED_EXE ? [] : [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
  });
  const p = await app.firstWindow();
  await p.getByText("mikel学习桌", { exact: true }).waitFor();
  return p;
}
async function select(p, scene) {
  await p
    .getByRole("button", { name: `切换背景：${scene[1]}`, exact: true })
    .click();
  await p.waitForFunction(
    (id) => document.querySelector("main").dataset.background === id,
    scene[0],
  );
  await p.waitForTimeout(400);
}
async function verifyScene(p, scene) {
  const actual = await p.evaluate(() => {
    const panel = document.querySelector(".timer-panel"),
      r = panel.getBoundingClientRect();
    const optics = panel.querySelector(".glass-optics");
    return {
      background: getComputedStyle(document.querySelector(".scene-image"))
        .backgroundImage,
      optics: getComputedStyle(optics).backgroundImage,
      size: getComputedStyle(optics).backgroundSize,
      position: getComputedStyle(optics).backgroundPosition,
      x: r.left,
      y: r.top,
      w: document.documentElement.clientWidth,
      h: innerHeight,
    };
  });
  assert.ok(actual.background.includes(scene[2]));
  assert.ok(actual.optics.includes(scene[2]));
  const scale = Math.max(actual.w / scene[3], actual.h / scene[4]),
    size = actual.size.split(" ").map(parseFloat),
    pos = actual.position.split(" ").map(parseFloat);
  assert.ok(Math.abs(size[0] - scene[3] * scale) < 0.1);
  assert.ok(Math.abs(size[1] - scene[4] * scale) < 0.1);
  // Pointer-driven refraction is bounded to a few pixels around the shared cover coordinates.
  assert.ok(Math.abs(pos[0] - ((actual.w - size[0]) / 2 - actual.x)) <= 6);
  assert.ok(Math.abs(pos[1] - ((actual.h - size[1]) / 2 - actual.y)) <= 6);
}
(async () => {
  data = await fs.mkdtemp(path.join(os.tmpdir(), "mikel-backgrounds-"));
  let p = await open();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  assert.equal(await p.locator(".scene-choice").count(), 4);
  await p.evaluate(() => {
    const Original = window.AudioContext;
    window.__audioCount = 0;
    window.AudioContext = class extends Original {
      constructor(...args) {
        super(...args);
        window.__audio = this;
        window.__audioCount++;
      }
    };
  });
  await p.getByRole("textbox", { name: "新任务" }).fill("阅读与整理笔记");
  await p.getByRole("button", { name: "添加任务" }).click();
  await p.locator(".task-name").first().click();
  await p.getByRole("button", { name: "开始专注", exact: true }).click();
  await p.getByRole("slider", { name: "雨声音量" }).press("ArrowRight");
  await p.waitForFunction(() => window.__audio?.state === "running");
  const start = await p.evaluate(() => window.__audio.currentTime);
  for (const theme of ["light", "dark"]) {
    await p.getByRole("button", { name: "设置", exact: true }).click();
    await p.getByRole("combobox", { name: "外观" }).selectOption(theme);
    await p.getByRole("button", { name: "完成", exact: true }).click();
    for (const scene of scenes) {
      await select(p, scene);
      await p.mouse.move(5, 5);
      await p.waitForTimeout(800);
      await verifyScene(p, scene);
      await p.screenshot({
        path: path.join(root, `screenshots/scene-${theme}-${scene[0]}.png`),
      });
    }
  }
  assert.equal(await p.locator(".sound.playing").count(), 1);
  assert.ok(
    await p.getByRole("button", { name: "暂停一下", exact: true }).isVisible(),
  );
  assert.equal(await p.evaluate(() => window.__audioCount), 1);
  assert.ok((await p.evaluate(() => window.__audio.currentTime)) > start + 3);
  assert.notEqual(await p.locator(".time").innerText(), "25:00");
  // Simulate out-of-order image decoding; only the latest selection may commit.
  await p.evaluate(() => {
    window.__decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise((r) =>
        setTimeout(r, this.src.includes("glacier") ? 500 : 20),
      );
      return window.__decode.call(this);
    };
  });
  await p.getByRole("button", { name: "切换背景：冰川湖" }).click();
  await p.getByRole("button", { name: "切换背景：暮色雪山" }).click();
  await p.waitForTimeout(650);
  assert.equal(
    await p.locator("main").getAttribute("data-background"),
    "mountain",
  );
  // Simulated decoding failure must preserve the visible and persisted background.
  await p.evaluate(() => {
    HTMLImageElement.prototype.decode = function () {
      return this.src.includes("starry")
        ? Promise.reject(Error("test load failure"))
        : window.__decode.call(this);
    };
  });
  await p.getByRole("button", { name: "切换背景：星空岩谷" }).click();
  await p.getByText("背景加载失败，请重试。", { exact: true }).waitFor();
  assert.equal(
    await p.locator("main").getAttribute("data-background"),
    "mountain",
  );
  await p.evaluate(() => {
    HTMLImageElement.prototype.decode = window.__decode;
  });
  await p.getByRole("button", { name: "切换背景：冰川湖" }).focus();
  await p.keyboard.press("Enter");
  await p.waitForFunction(
    () => document.querySelector("main").dataset.background === "glacier",
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await select(p, scenes[3]);
  assert.equal(await p.locator(".scene-outgoing").count(), 0);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).uncheck();
  await p.getByRole("button", { name: "完成", exact: true }).click();
  await select(p, scenes[2]);
  assert.equal(await p.locator(".scene-outgoing").count(), 0);
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).check();
  await p.getByRole("button", { name: "完成", exact: true }).click();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setFullScreen(true),
  );
  await p.waitForTimeout(450);
  for (const scene of scenes) {
    await select(p, scene);
    await p.mouse.move(5, 5);
    await p.waitForTimeout(800);
    await verifyScene(p, scene);
  }
  await p.getByRole("button", { name: "沉浸模式", exact: true }).click();
  await p.waitForTimeout(450);
  assert.equal(await p.locator(".background-picker").isVisible(), false);
  await p.screenshot({
    path: path.join(root, "screenshots/scene-immersive.png"),
  });
  await p.locator(".exit-immersive").click();
  assert.equal(await p.locator(".background-picker").isVisible(), true);
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.setFullScreen(false);
    w.setSize(800, 800);
  });
  await p.waitForTimeout(400);
  for (const scene of scenes) {
    await select(p, scene);
    const boxes = await p.locator(".scene-choice").evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { top: r.top, left: r.left, right: r.right, bottom: r.bottom };
      }),
    );
    assert.ok(
      boxes.every(
        (b) => b.top === boxes[0].top && b.left >= 0 && b.right <= 800,
      ),
    );
  }
  await p.screenshot({ path: path.join(root, "screenshots/scene-small.png") });
  const dockBox = await p.locator(".background-picker").boundingBox(),
    controlsBox = await p.locator(".timer-controls").boundingBox();
  assert.ok(
    controlsBox.y + controlsBox.height < dockBox.y,
    "Background picker must not cover timer controls",
  );
  await p.getByRole("button", { name: "暂停一下", exact: true }).click();
  await app.close();
  app = null;
  const saved = JSON.parse(
    await fs.readFile(path.join(data, "study.json"), "utf8"),
  );
  assert.equal(saved.settings.backgroundId, "stars");
  assert.ok(saved.records.reduce((n, r) => n + r.seconds, 0) > 3);
  p = await open();
  await p.waitForFunction(
    () => document.querySelector("main").dataset.background === "stars",
  );
  assert.ok(
    await p.getByText("阅读与整理笔记", { exact: true }).first().isVisible(),
  );
  await select(p, scenes[1]);
  await p.mouse.move(5, 5);
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(root, "screenshots/preview.png") });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: four offline scenes; theme/fullscreen/resize geometry; keyboard; latest request wins; simulated decode failure; motion toggle/reduced motion; immersion picker; continuous timer/audio; persisted choice and tasks after restart.",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    if (data) await fs.rm(data, { recursive: true, force: true });
  });
