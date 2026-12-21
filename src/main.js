'use strict';

const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { autoUpdater } = require('electron-updater');

const APP_CONFIG = require('../package.json');
const BUILD_CONFIG = APP_CONFIG.build || {};
const PUBLISH_CONFIG = BUILD_CONFIG.publish;
const RELEASE_CONFIG = Array.isArray(PUBLISH_CONFIG)
  ? (PUBLISH_CONFIG.find(item => item && item.provider === 'github') || {})
  : (PUBLISH_CONFIG || {});

const UPDATE_OWNER = process.env.ANGELS_UPDATE_OWNER || RELEASE_CONFIG.owner || '';
const UPDATE_REPO = process.env.ANGELS_UPDATE_REPO || RELEASE_CONFIG.repo || '';
const DATA_ROOT = process.env.ANGELS_DATA_DIR || 'D:\\AI-Companion\\ANGELS';

let mainWindow = null;
let updateCheckStarted = false;
let storageReady = false;
let updateDownloaded = false;

function publishUpdateStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("angels:update-status", status);
  }
}

function initialiseStorage() {
  try {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
    const userDataPath = path.join(DATA_ROOT, 'AppData');
    const sessionDataPath = path.join(DATA_ROOT, 'SessionData');
    fs.mkdirSync(userDataPath, { recursive: true });
    fs.mkdirSync(sessionDataPath, { recursive: true });
    app.setPath('userData', userDataPath);
    app.setPath('sessionData', sessionDataPath);
    storageReady = true;
  } catch (error) {
    dialog.showErrorBox(
      'ANGELS storage location unavailable',
      'ANGELS could not create its data folders at D:\\AI-Companion\\ANGELS. ' +
      'Connect the D: drive or set ANGELS_DATA_DIR to an available folder.\n\n' +
      String(error && error.message ? error.message : error)
    );
    app.quit();
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: '#f2f2f7',
    title: 'ANGELS Project Hub',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

function updaterConfigured() {
  return Boolean(
    UPDATE_OWNER && UPDATE_REPO &&
    UPDATE_OWNER !== 'YOUR_GITHUB_USERNAME' &&
    UPDATE_REPO !== 'YOUR_GITHUB_REPOSITORY'
  );
}

function setupUpdater() {
  if (!app.isPackaged || !updaterConfigured()) return;

  // Download in the background. Installation is always user-initiated.
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => {
    publishUpdateStatus({ state: 'checking' });
  });

  autoUpdater.on('update-available', info => {
    publishUpdateStatus({ state: 'available', version: info.version });
  });

  autoUpdater.on('update-not-available', info => {
    publishUpdateStatus({ state: 'current', version: info.version });
  });

  autoUpdater.on('download-progress', progress => {
    publishUpdateStatus({
      state: 'downloading',
      percent: Math.max(0, Math.min(100, Math.round(progress.percent || 0))),
      transferred: progress.transferred || 0,
      total: progress.total || 0
    });
  });

  autoUpdater.on('update-downloaded', info => {
    updateDownloaded = true;
    publishUpdateStatus({ state: 'downloaded', version: info.version });
  });

  autoUpdater.on('error', error => {
    console.error('ANGELS updater error:', error);
    publishUpdateStatus({ state: 'error', message: String(error && error.message ? error.message : error) });
  });

  if (!updateCheckStarted) {
    updateCheckStarted = true;
    setTimeout(() => {
      if (!app.isQuitting) {
        autoUpdater.checkForUpdates().catch(error => {
          console.error('ANGELS update check failed:', error);
          publishUpdateStatus({ state: 'error', message: String(error && error.message ? error.message : error) });
        });
      }
    }, 5000);
  }
}

ipcMain.handle('angels:version', () => app.getVersion());
ipcMain.handle('angels:check-updates', async () => {
  if (!app.isPackaged || !updaterConfigured()) return { configured: false };
  try {
    const result = await autoUpdater.checkForUpdates();
    return { configured: true, version: result?.updateInfo?.version || null };
  } catch (error) {
    publishUpdateStatus({ state: 'error', message: String(error && error.message ? error.message : error) });
    return { configured: true, error: String(error) };
  }
});

ipcMain.handle('angels:install-update', () => {
  if (!updateDownloaded) return { installed: false };
  setImmediate(() => autoUpdater.quitAndInstall(false, true));
  return { installed: true };
});

app.whenReady().then(() => {
  initialiseStorage();
  if (!storageReady) return;
  app.setAppUserModelId('com.angels.projecthub');
  createWindow();
  setupUpdater();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch(error => {
  console.error('ANGELS failed to initialise:', error);
  dialog.showErrorBox('ANGELS could not start', String(error));
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
