import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DesktopUpdateState,
  compareSemver,
  parseGitHubReleaseForAndroid,
  isBlockingUpdateState,
  formatBytes,
  formatTransferRate,
  resolvePreviewUpdateState,
} from './desktopUpdater';

function makeState(overrides: Partial<DesktopUpdateState>): DesktopUpdateState {
  return {
    status: 'up_to_date',
    platform: 'desktop',
    currentVersion: '1.0.0',
    latestVersion: '1.0.0',
    percent: 0,
    bytesPerSecond: 0,
    transferred: 0,
    total: 0,
    mandatory: true,
    autoRestartDelaySec: 5,
    githubOwner: 'demo-user',
    githubRepo: 'ant-colony',
    downloadUrl: null,
    releaseNotes: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('Cross-Platform (Windows .exe + Android .apk) Mandatory Auto-Updater & Config', () => {
  it('blocks gameplay for checking, available, downloading, downloaded, apk_update_required, and error when mandatory=true', () => {
    assert.equal(isBlockingUpdateState(null), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'up_to_date' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'dev_unconfigured' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'idle' })), false);

    assert.equal(isBlockingUpdateState(makeState({ status: 'checking' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'available', latestVersion: '1.1.0' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloading', percent: 45 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloaded', percent: 100 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'apk_update_required', platform: 'android', latestVersion: '1.1.0' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'error', errorMessage: 'Offline' })), true);
  });

  it('compares semantic versions accurately including multi-digit minor/patch numbers', () => {
    assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
    assert.equal(compareSemver('v1.0.1', '1.0.0') > 0, true);
    assert.equal(compareSemver('v1.10.0', 'v1.2.9') > 0, true);
    assert.equal(compareSemver('2.0.0', '1.9.9') > 0, true);
    assert.equal(compareSemver('1.0.0', '1.0.1') < 0, true);
  });

  it('parses GitHub Releases JSON to detect mandatory Android APK updates and locate .apk download URL', () => {
    const newer = parseGitHubReleaseForAndroid(
      {
        tag_name: 'v1.2.0',
        body: 'Nouvelle vague boss + équilibrage',
        html_url: 'https://github.com/demo/ant-colony/releases/tag/v1.2.0',
        assets: [
          {
            name: 'Ant-Colony-Setup-1.2.0.exe',
            browser_download_url: 'https://github.com/demo/ant-colony/releases/download/v1.2.0/Ant-Colony-Setup-1.2.0.exe',
          },
          {
            name: 'Ant-Colony-Android-1.2.0.apk',
            browser_download_url: 'https://github.com/demo/ant-colony/releases/download/v1.2.0/Ant-Colony-Android-1.2.0.apk',
          },
        ],
      },
      '1.0.0',
      'demo',
      'ant-colony',
      true
    );

    assert.equal(newer.status, 'apk_update_required');
    assert.equal(newer.latestVersion, '1.2.0');
    assert.equal(
      newer.downloadUrl,
      'https://github.com/demo/ant-colony/releases/download/v1.2.0/Ant-Colony-Android-1.2.0.apk'
    );
    assert.equal(isBlockingUpdateState(newer), true);

    const upToDate = parseGitHubReleaseForAndroid(
      {
        tag_name: 'v1.2.0',
        assets: [],
      },
      '1.2.0',
      'demo',
      'ant-colony',
      true
    );
    assert.equal(upToDate.status, 'up_to_date');
    assert.equal(isBlockingUpdateState(upToDate), false);
  });

  it('formats byte counts and transfer speeds cleanly in French units', () => {
    assert.equal(formatBytes(0), '0 Mo');
    assert.equal(formatBytes(512), '512 o');
    assert.equal(formatBytes(2048), '2 Ko');
    assert.equal(formatBytes(10 * 1024 * 1024), '10.0 Mo');
    assert.equal(formatTransferRate(0), '—');
    assert.equal(formatTransferRate(2.5 * 1024 * 1024), '2.5 Mo/s');
  });

  it('parses preview query params for both Windows desktop and Android APK visual UI verification', () => {
    assert.equal(resolvePreviewUpdateState(''), null);
    const dl = resolvePreviewUpdateState('?previewUpdate=downloading');
    assert.ok(dl);
    assert.equal(dl.status, 'downloading');
    assert.equal(isBlockingUpdateState(dl), true);

    const apk = resolvePreviewUpdateState('?previewUpdate=apk');
    assert.ok(apk);
    assert.equal(apk.status, 'apk_update_required');
    assert.equal(apk.platform, 'android');
    assert.equal(isBlockingUpdateState(apk), true);
  });

  it('desktop-release.config.json, capacitor.config.json, electron files, and dual-platform GitHub workflow are valid', () => {
    const root = process.cwd();
    const cfg = JSON.parse(fs.readFileSync(path.join(root, 'desktop-release.config.json'), 'utf8'));
    assert.equal(cfg.mandatoryUpdate, true, 'Mandatory updates must be enabled by default');

    const cap = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
    assert.equal(cap.appId, 'com.antcolony.rts');
    assert.equal(cap.webDir, 'dist');
    assert.equal(cap.server?.androidScheme, 'https');

    assert.equal(fs.existsSync(path.join(root, 'electron', 'main.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, 'electron', 'preload.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, 'electron-builder.config.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, '.github', 'workflows', 'release-windows.yml')), true);

    const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-windows.yml'), 'utf8');
    assert.ok(workflow.includes('windows-latest'), 'Workflow must run Windows build on windows-latest');
    assert.ok(workflow.includes('ubuntu-latest'), 'Workflow must run Android APK build on ubuntu-latest');
    assert.ok(workflow.includes('electron-builder --win'), 'Workflow must compile Windows .exe');
    assert.ok(workflow.includes('latest.yml'), 'Workflow must archive latest.yml for electron-updater');
    assert.ok(workflow.includes('Ant-Colony-Android-'), 'Workflow must output named Android APK');
    assert.ok(workflow.includes('gh release upload'), 'Workflow must attach Android APK to GitHub Release');
  });
});
