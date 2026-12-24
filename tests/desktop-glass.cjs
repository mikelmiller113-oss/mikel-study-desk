const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
let app, data;
(async () => {
  data = await fs.mkdtemp(path.join(os.tmpdir(), "mikel-glass-"));
  app = await electron.launch({
    executablePath:
      process.env.MIKEL_PACKAGED_EXE ||
      path.join(root, "node_modules/electron/dist/electron.exe"),
    args: process.env.MIKEL_PACKAGED_EXE ? [] : [root],
    env: { ...process.env, STILLROOM_TEST_DATA: data },
  });
  const p = await app.firstWindow(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.getByText("mikel学习桌", { exact: true }).waitFor();
  for (const name of ["阅读 · 第二章", "整理课程笔记", "英语听力"]) {
    await p.getByRole("textbox", { name: "新任务" }).fill(name);
    await p.getByRole("button", { name: "添加任务" }).click();
  }
  await p.locator(".task-name").first().click();
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("combobox", { name: "外观" }).selectOption("light");
  await p.getByRole("button", { name: "完成", exact: true }).click();
  const panel = p.locator(".timer-panel");
  const material = await panel.evaluate((el) => {
    const body = getComputedStyle(el, "::before");
    return {
      blur: body.backdropFilter,
      tint: body.backgroundColor,
      background: getComputedStyle(el).backgroundColor,
      image: getComputedStyle(el.querySelector(".glass-optics"))
        .backgroundImage,
    };
  });
  assert.match(material.blur, /blur\(3px\)/);
  assert.match(material.tint, /0\.03\)/);
  assert.match(material.background, /0\)/);
  assert.match(material.image, /winter-snow/);
  await p.evaluate(async () => {
    const image = new Image();
    image.src = new URL("./winter-snow.jpg", location.href).href;
    await image.decode();
    if (image.naturalWidth !== 1260) throw Error("Offline scene did not load");
  });
  await p.evaluate(() => {
    window.glassFrames = 0;
    const original = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) =>
      original((t) => {
        window.glassFrames++;
        cb(t);
      });
  });
  const b = await panel.boundingBox();
  const textBefore = await p.locator(".time").boundingBox();
  await p.mouse.move(b.x + b.width * 0.94, b.y + b.height * 0.2, { steps: 10 });
  await p.waitForTimeout(250);
  const motion = await panel.evaluate((el) => ({
    x: parseFloat(el.style.getPropertyValue("--glass-x") || "0"),
    tilt: parseFloat(el.style.getPropertyValue("--glass-tilt")),
    skin: getComputedStyle(el, "::before").transform,
    panel: getComputedStyle(el).transform,
  }));
  assert.ok(Math.abs(motion.x) > 0.5 && Math.abs(motion.x) <= 3);
  assert.ok(Math.abs(motion.tilt) <= 0.6);
  assert.notEqual(motion.skin, "none");
  assert.equal(motion.panel, "none");
  assert.deepEqual(await p.locator(".time").boundingBox(), textBefore);
  await p.waitForTimeout(1700);
  const count = await p.evaluate(() => window.glassFrames);
  await p.waitForTimeout(300);
  assert.equal(
    await p.evaluate(() => window.glassFrames),
    count,
    "Idle RAF must stop",
  );
  await p.mouse.move(5, 5);
  await p.waitForTimeout(1800);
  assert.ok(
    Math.abs(
      await panel.evaluate((el) =>
        parseFloat(el.style.getPropertyValue("--glass-x")),
      ),
    ) < 0.01,
  );
  const tasks = p.locator(".tasks");
  await p.getByRole("textbox", { name: "新任务" }).focus();
  const tb = await tasks.boundingBox();
  await p.mouse.move(tb.x + tb.width * 0.9, tb.y + 60);
  assert.equal(
    await tasks.getAttribute("data-tracking"),
    null,
    "Editing pauses deformation",
  );
  await p.getByRole("textbox", { name: "新任务" }).blur();
  await p.mouse.move(tb.x + tb.width * 0.8, tb.y + 80);
  await p.waitForTimeout(100);
  assert.equal(await tasks.getAttribute("data-tracking"), "true");
  await tasks.dispatchEvent("wheel");
  assert.equal(await tasks.getAttribute("data-tracking"), null);
  await p.waitForTimeout(200);
  await tasks.dispatchEvent("dragstart");
  await p.mouse.move(tb.x + tb.width * 0.7, tb.y + 90);
  assert.equal(await tasks.getAttribute("data-tracking"), null);
  await tasks.dispatchEvent("dragend");
  await p.getByRole("button", { name: "全部", exact: true }).click();
  assert.ok(
    await p
      .locator(".todo-tabs")
      .evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.effect?.pseudoElement === "::before"),
      ),
  );
  await p.waitForTimeout(700);
  await p.mouse.move(5, 5);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(root, "screenshots/preview.png") });
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("combobox", { name: "外观" }).selectOption("dark");
  await p.getByRole("button", { name: "完成", exact: true }).click();
  assert.match(
    await panel.evaluate(
      (el) => getComputedStyle(el, "::before").backgroundColor,
    ),
    /0\.06\)/,
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(
    () => document.querySelector(".timer-panel").dataset.motion === "off",
  );
  assert.equal(
    await panel.evaluate((el) => getComputedStyle(el, "::before").transform),
    "none",
  );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).uncheck();
  await p.getByRole("button", { name: "完成", exact: true }).click();
  assert.equal(await panel.getAttribute("data-motion"), "off");
  await p.getByRole("button", { name: "设置", exact: true }).click();
  await p.getByRole("switch", { name: "动态玻璃" }).check();
  await p.getByRole("button", { name: "完成", exact: true }).click();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setFullScreen(true),
  );
  await p.waitForTimeout(450);
  await p.getByRole("button", { name: "沉浸模式", exact: true }).click();
  await p.waitForTimeout(500);
  const exit = p.locator(".exit-immersive");
  assert.equal(
    await exit.evaluate((el) => getComputedStyle(el).position),
    "fixed",
  );
  const exitBox = await exit.boundingBox();
  assert.ok(
    exitBox.y >= 0 &&
      exitBox.y + exitBox.height < (await p.evaluate(() => innerHeight)),
  );
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
    "Immersion should fit viewport",
  );
  await p.screenshot({ path: path.join(root, "screenshots/03-immersive.png") });
  await p.locator(".exit-immersive").click();
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.setFullScreen(false);
    w.setSize(800, 800);
  });
  await p.getByRole("button", { name: "待办列表", exact: true }).click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(root, "screenshots/04-small.png") });
  assert.equal(await p.locator(".tasks").isVisible(), true);
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await tasks.getAttribute("data-animating"), null);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].minimize(),
  );
  await p.waitForTimeout(400);
  assert.equal(await tasks.getAttribute("data-animating"), null);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].restore(),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: actual Electron clear tint, offline optics, stable text/hit targets, bounded spring, idle RAF, editing/scroll/drag suspension, elastic tabs, themes, reduced motion, toggle, fullscreen/immersion, small window, blur/minimize.",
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
