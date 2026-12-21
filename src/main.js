
const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { autoUpdater } = require("electron-updater");

const DATA_ROOT = process.env.ANGELS_DATA_DIR || "D:\\AI-Companion\\ANGELS";
const BUILD_CONFIG = require("../package.json").build || {};
const PUBLISH_CONFIG = BUILD_CONFIG.publish;

const RELEASE_CONFIG = Array.isArray(PUBLISH_CONFIG)
  ? (PUBLISH_CONFIG[0] || {})
  : (PUBLISH_CONFIG || {});
const UPDATE_OWNER = process.env.ANGELS_UPDATE_OWNER || RELEASE_CONFIG.owner;
const UPDATE_REPO = process.env.ANGELS_UPDATE_REPO || RELEASE_CONFIG.repo;

let mainWindow;
let updateCheckStarted = false;
let storageReady = true;

try {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  app.setPath("userData", path.join(DATA_ROOT, "AppData"));
  app.setPath("sessionData", path.join(DATA_ROOT, "SessionData"));
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.mkdirSync(app.getPath("sessionData"), { recursive: true });
} catch (error) {
  storageReady = false;
  dialog.showErrorBox(
    "ANGELS storage location unavailable",
    "ANGELS is configured to keep its persistent data on D:\\AI-Companion\\ANGELS. " +
    "That location could not be created. Connect the D: drive or set ANGELS_DATA_DIR.\\n\\n" +
    String(error)
  );
  app.quit();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: "#f2f2f7",
    title: "ANGELS Project Hub",
    icon: path.join(__dirname, "..", "assets", "icon.ico"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => { mainWindow = null; });
}

function setupUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on("update-available", async info => {
    const answer = await dialog.showMessageBox(mainWindow, {
      type: "info",
      buttons: ["Download update", "Not now"],
      defaultId: 0,
      cancelId: 1,
      title: "ANGELS update available",
      message: `ANGELS ${info.version} is available.`,
      detail: "Would you like to download and install this update? Your local project reviews and settings will be kept."
    });
    if (answer.response === 0) autoUpdater.downloadUpdate();
  });

  autoUpdater.on("update-downloaded", async info => {
    const answer = await dialog.showMessageBox(mainWindow, {
      type: "info",
      buttons: ["Restart and update", "Later"],
      defaultId: 0,
      cancelId: 1,
      title: "Update ready",
      message: `ANGELS ${info.version} has been downloaded.`,
      detail: "Restart the app to finish installing the update."
    });
    if (answer.response === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.on("error", error => {
    // Update checks must never prevent the app from opening.
    console.error("ANGELS updater:", error);
  });

  if (!UPDATE_OWNER || !UPDATE_REPO || UPDATE_OWNER === "YOUR_GITHUB_USERNAME") {
  return { configured: false };
}
    console.log("ANGELS updater is waiting for its GitHub release repository to be configured.");
    return;
  }

  // electron-builder embeds the GitHub feed in resources/app-update.yml.
  // Keep the updater on that generated feed so update metadata and signatures
  // are validated against the same release configuration used at build time.
  setTimeout(() => {
    if (!updateCheckStarted) {
      updateCheckStarted = true;
      autoUpdater.checkForUpdates().catch(error => console.error("Update check failed:", error));
    }
  }, 3500);
}

app.whenReady().then(() => {
  if (!storageReady) return;
  app.setAppUserModelId("com.angels.projecthub");
  createWindow();
  setupUpdater();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("angels:version", () => app.getVersion());
ipcMain.handle("angels:check-updates", async () => {
  if (UPDATE_OWNER === "YOUR_GITHUB_USERNAME") return { configured: false };
  try {
    const result = await autoUpdater.checkForUpdates();
    return { configured: true, version: result?.updateInfo?.version || null };
  } catch (error) {
    return { configured: true, error: String(error) };
  }
});
