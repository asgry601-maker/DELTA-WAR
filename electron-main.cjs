"use strict";

const { app, BrowserWindow, dialog, protocol, session } = require("electron");
const fs = require("fs");
const path = require("path");

// Allow delayed in-game sound effects to play after visual impact events.
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
]);

const APP_SCHEME = "app";
const APP_HOST = "deltawar";
let mainWindow = null;

function resolveAppFile(requestUrl) {
  const request = new URL(requestUrl);
  if (request.protocol !== APP_SCHEME + ":" || request.hostname !== APP_HOST) {
    return null;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(request.pathname || "/");
  } catch (_) {
    return null;
  }

  if (pathname === "/") pathname = "/index.html";
  const root = path.resolve(app.getAppPath());
  const target = path.resolve(root, "." + pathname);
  const relative = path.relative(root, target);

  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  try {
    return fs.statSync(target).isFile() ? target : null;
  } catch (_) {
    return null;
  }
}

function registerLocalAppProtocol() {
  protocol.registerFileProtocol(APP_SCHEME, (request, callback) => {
    const filePath = resolveAppFile(request.url);
    if (!filePath) {
      callback({ error: -6 });
      return;
    }
    callback({ path: filePath });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 850,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: "#041426",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    let target;
    try {
      target = new URL(targetUrl);
    } catch (_) {
      event.preventDefault();
      return;
    }
    if (target.protocol !== APP_SCHEME + ":" || target.hostname !== APP_HOST) {
      event.preventDefault();
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow && mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.loadURL(APP_SCHEME + "://" + APP_HOST + "/index.html").catch((error) => {
    dialog.showErrorBox(
      "DELTA WAR could not start",
      "The local game files could not be opened.\n\n" + String(error)
    );
    app.quit();
  });
}

app.whenReady().then(() => {
  registerLocalAppProtocol();

  // DELTA WAR is an offline game. Block network requests from the game window.
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*"] },
    (_details, callback) => callback({ cancel: true })
  );

  createWindow();
});

app.on("window-all-closed", () => {
  app.quit();
});
