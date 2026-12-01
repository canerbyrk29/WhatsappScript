/**
 * Cross-platform Electron Desktop Launcher
 * - VS Code / Cursor / Antigravity terminallerinden gelen ELECTRON_RUN_AS_NODE değişkenini temizler
 * - Node 26+ ortamında extract-zip yarım kaldıysa önbellekten otomatik kurtarma veya bilgilendirme yapar
 */
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const electronPkgDir = path.join(rootDir, 'node_modules', 'electron');
const pathTxt = path.join(electronPkgDir, 'path.txt');

function ensureElectronBinary() {
  if (fs.existsSync(pathTxt)) {
    const exeRel = fs.readFileSync(pathTxt, 'utf8').trim();
    const exeFull = path.join(electronPkgDir, 'dist', exeRel);
    if (fs.existsSync(exeFull)) return exeFull;
  }

  // Windows üzerinde Node 26+ extract-zip sorunu yaşanırsa Electron önbelleğinden otomatik çıkar
  if (process.platform === 'win32') {
    const cacheRoot = path.join(process.env.LOCALAPPDATA || '', 'electron', 'Cache');
    if (fs.existsSync(cacheRoot)) {
      const dirs = fs.readdirSync(cacheRoot);
      for (const d of dirs) {
        const sub = path.join(cacheRoot, d);
        if (!fs.statSync(sub).isDirectory()) continue;
        const zipFile = fs.readdirSync(sub).find((f) => f.startsWith('electron-') && f.endsWith('.zip'));
        if (zipFile) {
          const fullZip = path.join(sub, zipFile);
          const distDir = path.join(electronPkgDir, 'dist');
          console.log('[OmniAssist] Electron ikili dosyası önbellekten çıkarılıyor...');
          execSync(
            `powershell -NoProfile -Command "Expand-Archive -Path '${fullZip}' -DestinationPath '${distDir}' -Force"`,
            { stdio: 'inherit' }
          );
          fs.writeFileSync(pathTxt, 'electron.exe');
          const exeFull = path.join(distDir, 'electron.exe');
          if (fs.existsSync(exeFull)) return exeFull;
        }
      }
    }
  }

  return null;
}

const electronBin = ensureElectronBinary();
if (!electronBin) {
  console.error('[HATA] Electron kurulumu eksik. Lütfen `npm install` veya web modu için `npm run server` çalıştırın.');
  process.exit(1);
}

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, ['.'], {
  cwd: rootDir,
  env: cleanEnv,
  stdio: 'inherit'
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});
