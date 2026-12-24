const {
  app,
  BrowserWindow,
  ipcMain,
  Notification,
  powerMonitor,
} = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
let win;
let queue = Promise.resolve();
let suspendedAt = 0;
app.setPath("userData", path.join(app.getPath("appData"), "stillroom"));
if (process.env.STILLROOM_TEST_DATA)
  app.setPath("userData", path.resolve(process.env.STILLROOM_TEST_DATA));
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.setAppUserModelId("studio.stillroom.desktop");
const file = () => path.join(app.getPath("userData"), "study.json");
ipcMain.handle("load", async () => {
  let damaged = false;
  for (const p of [file(), file() + ".bak"]) {
    try {
      return {
        data: JSON.parse(await fs.readFile(p, "utf8")),
        recovered: p.endsWith(".bak"),
      };
    } catch (e) {
      if (e.code !== "ENOENT") damaged = true;
    }
  }
  if (damaged) throw Error("Local storage is unreadable");
  return { data: null };
});
ipcMain.handle("save", (_, data) => {
  if (!data || JSON.stringify(data).length > 10000000)
    throw Error("Invalid state");
  queue = queue
    .catch(() => {})
    .then(async () => {
      const p = file();
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p + ".tmp", JSON.stringify(data), "utf8");
      await fs.copyFile(p, p + ".bak").catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
      await fs.rename(p + ".tmp", p);
    });
  return queue;
});
ipcMain.handle("notify", (_, body) => {
  if (typeof body === "string" && Notification.isSupported())
    new Notification({
      title: "mikel学习桌",
      body: body.slice(0, 200),
      silent: true,
    }).show();
});
ipcMain.handle("fullscreen", () => win.setFullScreen(!win.isFullScreen()));
app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 720,
    minHeight: 640,
    backgroundColor: "#a8c7c1",
    icon: path.join(__dirname, "../public/icon.ico"),
    autoHideMenuBar: true,
    title: "mikel学习桌",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, "../dist/index.html"));
  powerMonitor.on("suspend", () => {
    suspendedAt = Date.now();
    win.webContents.send("pause", suspendedAt);
  });
  powerMonitor.on("resume", () => {
    if (suspendedAt) win.webContents.send("pause", suspendedAt);
    suspendedAt = 0;
  });
  win.on("close", (e) => {
    if (!win.allowClose) {
      e.preventDefault();
      win.webContents.send("pause", Date.now());
      setTimeout(async () => {
        await queue.catch(() => {});
        win.allowClose = true;
        win.close();
      }, 650);
    }
  });
});
app.on("window-all-closed", () => app.quit());
