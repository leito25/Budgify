import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  app,
  BrowserWindow,
  Menu,
  net,
  protocol,
  screen,
  shell,
  type MenuItemConstructorOptions,
} from "electron";
import { APP_SCHEME, APP_URL, linkAction } from "./links.js";
import { handleAppRequest } from "./requests.js";
import { parseServiceAddress } from "./service-address.js";
import {
  MINIMUM_SIZE,
  parseWindowState,
  placeWindow,
  type WindowState,
} from "./window-state.js";

// The origin, this id and the data folder hold each person's saved data:
// changing any of them would hide it.
const APP_ID = "ng.budgify.desktop";
const DATA_FOLDER = app.isPackaged ? "Budgify" : "Budgify-dev";

const here = fileURLToPath(new URL(".", import.meta.url));
let mainWindow: BrowserWindow | null = null;

function serviceOrigin(): string {
  const file = readFileSync(join(here, "service.json"), "utf8");
  const { serviceUrl } = JSON.parse(file) as { serviceUrl?: string };
  return parseServiceAddress(serviceUrl);
}

function windowStateFile(): string {
  return join(app.getPath("userData"), "window-state.json");
}

function savedWindowState(): WindowState | null {
  try {
    return parseWindowState(readFileSync(windowStateFile(), "utf8"));
  } catch {
    return null; // Nothing saved yet.
  }
}

function saveWindowState(window: BrowserWindow): void {
  const state: WindowState = {
    ...window.getNormalBounds(),
    maximized: window.isMaximized(),
  };
  try {
    writeFileSync(windowStateFile(), JSON.stringify(state));
  } catch (error) {
    console.error("The window position could not be saved.", error);
  }
}

function openInBrowser(address: string): void {
  if (linkAction(address) !== "browser") return;
  shell.openExternal(address).catch((error: unknown) => {
    console.error("The link could not be opened.", error);
  });
}

/** The window only ever shows Budgify's own screens. */
function guardLinks(window: BrowserWindow): void {
  window.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => {
    if (linkAction(event.url) === "stay") return;
    event.preventDefault();
    openInBrowser(event.url);
  });
}

/** Never shown: it is there for its keyboard shortcuts. */
function shortcutMenu(): Menu {
  const developer: MenuItemConstructorOptions[] = app.isPackaged
    ? []
    : [{ role: "toggleDevTools" }];
  const view: MenuItemConstructorOptions[] = [
    { role: "reload" },
    { role: "reload", accelerator: "F5" },
    { role: "resetZoom" },
    { role: "zoomIn" },
    // Zoom in without Shift.
    { role: "zoomIn", accelerator: "CommandOrControl+=" },
    { role: "zoomOut" },
    ...developer,
  ];
  return Menu.buildFromTemplate([
    { label: "View", submenu: view },
    { role: "editMenu" },
  ]);
}

function createWindow(): BrowserWindow {
  const { bounds, maximized } = placeWindow(
    savedWindowState(),
    screen.getAllDisplays().map((display) => display.workArea),
    screen.getPrimaryDisplay().workArea,
  );
  const window = new BrowserWindow({
    ...bounds,
    minWidth: MINIMUM_SIZE.width,
    minHeight: MINIMUM_SIZE.height,
    title: "Budgify",
    backgroundColor: "#F0F4F5",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });
  window.setMenuBarVisibility(false);
  if (maximized) window.maximize();
  window.on("close", () => saveWindowState(window));
  window.on("closed", () => (mainWindow = null));
  guardLinks(window);
  void window.loadURL(APP_URL);
  return window;
}

function showExistingWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function serveApp(): void {
  const context = {
    distDir: join(here, "..", "dist"),
    serviceOrigin: serviceOrigin(),
    send: (url: string, init: RequestInit) => net.fetch(url, init),
  };
  protocol.handle(APP_SCHEME, (request) => handleAppRequest(request, context));
}

function start(): void {
  // Before the app is ready, so the page gets a real, secure origin.
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
      },
    },
  ]);
  app.on("second-instance", showExistingWindow);
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(() => {
    serveApp();
    Menu.setApplicationMenu(shortcutMenu());
    mainWindow = createWindow();
  });
}

app.setPath("userData", join(app.getPath("appData"), DATA_FOLDER));
app.setAppUserModelId(APP_ID);
// The lock belongs to the data folder, so it is taken after that is set.
if (app.requestSingleInstanceLock()) start();
else app.quit();
