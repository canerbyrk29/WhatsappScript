const { contextBridge, ipcRenderer } = require('electron');

/**
 * Güvenli ContextBridge (nodeIntegration: false, contextIsolation: true)
 * Renderer süreci Node.js veya dosya sistemine doğrudan erişemez.
 */
contextBridge.exposeInMainWorld('omniDesktop', {
  isElectron: true,
  getMeta: () => ipcRenderer.invoke('app:get-meta'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url)
});
