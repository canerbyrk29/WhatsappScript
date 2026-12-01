const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const { startServer } = require('./server');

let mainWindow = null;
let serverInstance = null;
let activePort = 3456;

async function createDesktopWindow() {
  const { server, host, port } = await startServer();
  serverInstance = server;
  activePort = port;

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    title: 'OmniAssist Studio — WhatsApp & Instagram Business AI',
    backgroundColor: '#0B0F14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  // Güvenlik: Yalnızca kendi yerel sunucumuza navigasyona izin ver, dış bağlantıları tarayıcıda aç
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedOrigin = `http://${host}:${port}`;
    if (!targetUrl.startsWith(allowedOrigin)) {
      event.preventDefault();
      if (targetUrl.startsWith('https://')) {
        shell.openExternal(targetUrl);
      }
    }
  });

  Menu.setApplicationMenu(null);
  await mainWindow.loadURL(`http://${host}:${port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('app:get-meta', () => ({
  isDesktop: true,
  platform: process.platform,
  electronVersion: process.versions.electron,
  port: activePort
}));

ipcMain.handle('app:open-external', async (event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://127.0.0.1:4040'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

app.whenReady().then(createDesktopWindow).catch((err) => {
  console.error('Masaüstü uygulaması başlatılamadı:', err);
  app.quit();
});

app.on('window-all-closed', () => {
  if (serverInstance) {
    serverInstance.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createDesktopWindow();
  }
});
