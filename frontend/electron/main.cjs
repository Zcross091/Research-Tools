const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

// Only one instance may run: a second launch should focus the existing window
// instead of spawning a duplicate (which can corrupt shared localStorage).
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'OmniResearch | Market & Competitor Intelligence',
    backgroundColor: '#f0f7ff',
    show: false, // Prevent white flash before content is ready
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      // Sandboxed renderer + webSecurity on: the preload only exposes
      // platform/isElectron via contextBridge, which works fully sandboxed.
      // The UI is served from relative file:// paths (Vite base './'), which
      // load fine without disabling webSecurity; API calls go to the local
      // backend whose CORS policy allows the file origin.
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
    autoHideMenuBar: true,
  });

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    const indexPath = path.join(__dirname, '../dist/index.html');
    mainWindow.loadFile(indexPath).catch((err) => {
      console.error('[Electron] Failed to loadFile:', err);
    });
  }

  // Smooth appearance once initial DOM is ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Log any load failure for instant diagnosis
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] Failed to load ${validatedURL}: ${errorCode} (${errorDescription})`);
  });

  // Open external links in default system browser (StateCraft, Docs, etc.)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Never navigate the app window away from the bundled UI / dev server:
  // external links go to the system browser (setWindowOpenHandler above),
  // anything else attempting a top-level navigation is blocked.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev
      ? url.startsWith('http://127.0.0.1:5173')
      : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
    }
  });

  // Application keyboard shortcuts: F5 / Ctrl+R for reload always;
  // DevTools only outside packaged builds so end users can't open a console
  // with full access to the local backend/API keys.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown') {
      if (!app.isPackaged && (input.key === 'F12' || ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i'))) {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      } else if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) {
        mainWindow.reload();
        event.preventDefault();
      }
    }
  });
}

app.whenReady().then(() => {
  // Deny every web permission (camera, mic, notifications, ...) by default:
  // the app never needs them, and granting them silently would be a hole.
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));

  app.on('second-instance', () => {
    const [existing] = BrowserWindow.getAllWindows();
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});


