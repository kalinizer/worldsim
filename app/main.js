// The game in its own window. It shows the built page from web/dist, and nothing from the internet.
import { app, BrowserWindow, Menu, net, protocol } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PAGE = normalize(join(dirname(fileURLToPath(import.meta.url)), "..", "web", "dist"));
const HOME = "game://world/";
/** Only the game's own files. PixiJS writes small functions while it runs, which needs unsafe-eval. */
const RULES = "default-src 'self' data: blob:; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'";
/** Where the window was last time. */
const placeFile = () => join(app.getPath("userData"), "window.json");

// Some cards are on Chromium's list of doubtful ones. The map needs the card, so it always gets it.
app.commandLine.appendSwitch("ignore-gpu-blocklist");
// On laptops and machines with two cards: the fast one.
app.commandLine.appendSwitch("force_high_performance_gpu");
// The start command in web/package.json also sets --ozone-platform=x11, which cannot be set from here: on Wayland
// the graphics process of Electron 43 crashes with some drivers, and then there is no 3D at all.
// Modules, workers and WebAssembly need a real address, which files on disk do not have.
protocol.registerSchemesAsPrivileged([{ scheme: "game", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

function readPlace() {
  try {
    const { width, height, maximized, full } = JSON.parse(readFileSync(placeFile(), "utf8"));
    if (width >= 640 && height >= 480) return { width, height, maximized: maximized === true, full: full === true };
  } catch {
    // The first start, or a broken file: use the normal size.
  }
  return { width: 1600, height: 900, maximized: true, full: false };
}

function open() {
  const place = readPlace();
  const window = new BrowserWindow({
    width: place.width,
    height: place.height,
    minWidth: 640,
    minHeight: 480,
    title: "World history sim",
    icon: fileURLToPath(new URL("icon.png", import.meta.url)),
    backgroundColor: "#2F4B5A",
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  if (place.maximized) window.maximize();
  if (place.full) window.setFullScreen(true);
  window.once("ready-to-show", () => window.show());

  window.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") window.setFullScreen(!window.isFullScreen());
    else if (input.key === "Escape" && window.isFullScreen()) window.setFullScreen(false);
    else if (input.key === "F12") window.webContents.toggleDevTools();
    else return;
    event.preventDefault();
  });
  // The game never leaves its own page.
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(HOME)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("close", () => {
    const { width, height } = window.getNormalBounds();
    try {
      writeFileSync(placeFile(), JSON.stringify({ width, height, maximized: window.isMaximized(), full: window.isFullScreen() }));
    } catch (error) {
      console.warn("Could not remember the window:", error);
    }
  });
  window.loadURL(HOME);
}

// One world at a time. Starting the game again brings its window to the front.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle("game", (request) => {
      const { pathname } = new URL(request.url);
      const file = normalize(join(PAGE, pathname === "/" ? "index.html" : decodeURIComponent(pathname)));
      if (!file.startsWith(PAGE + sep)) return new Response("Not found", { status: 404 });
      return net.fetch(pathToFileURL(file).href).then(
        (found) => {
          const headers = new Headers(found.headers);
          headers.set("Content-Security-Policy", RULES);
          return new Response(found.body, { status: found.status, headers });
        },
        () => new Response("Not found", { status: 404 }),
      );
    });
    open();
  });
}
