import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const fullPath = path.resolve(import.meta.dirname, relPath);
    if (fs.existsSync(fullPath)) {
      return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
    }
  } catch {
    // Fallback cleanly if file missing
  }
  return fallback;
}

export default defineConfig(() => {
  const pkg = readJsonSafe<{ version?: string }>('package.json', { version: '1.0.0' });
  const releaseCfg = readJsonSafe<{
    githubOwner?: string;
    githubRepo?: string;
    mandatoryUpdate?: boolean;
    recheckIntervalMinutes?: number;
  }>('desktop-release.config.json', {});

  const isElectronBuild = process.env.ELECTRON_BUILD === 'true';
  const isAndroidBuild = process.env.ANDROID_BUILD === 'true';
  const appPlatform = isAndroidBuild ? 'android' : isElectronBuild ? 'desktop' : 'web';
  const appVersion = (process.env.APP_VERSION || pkg.version || '1.0.0').trim();
  const githubOwner = (process.env.GITHUB_OWNER || releaseCfg.githubOwner || '').trim();
  const githubRepo = (process.env.GITHUB_REPO || releaseCfg.githubRepo || 'ant-colony').trim();

  return {
    base: isElectronBuild || isAndroidBuild ? './' : '/',
    plugins: [react(), tailwindcss()],
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_PLATFORM__: JSON.stringify(appPlatform),
      __GITHUB_OWNER__: JSON.stringify(githubOwner),
      __GITHUB_REPO__: JSON.stringify(githubRepo),
      __MANDATORY_UPDATE__: JSON.stringify(releaseCfg.mandatoryUpdate !== false),
      __RECHECK_INTERVAL_MINUTES__: JSON.stringify(Number(releaseCfg.recheckIntervalMinutes) || 15),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // Allow AI Studio Cloud Run preview & shared hostnames under Vite 8 host-check
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true as const,
    },
  };
});
