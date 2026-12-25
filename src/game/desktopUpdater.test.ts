import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DesktopUpdateState,
  compareSemver,
  parseGitHubReleaseForAndroid,
  isBlockingUpdateState,
  getUpdaterStepIndex,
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

describe('Cross-Platform (Windows .exe + Android .apk) Native Auto-Updater & Signing', () => {
  it('blocks gameplay for checking, available, downloading, verifying, downloaded, permission_required, installing, apk_update_required, and error when mandatory=true', () => {
    assert.equal(isBlockingUpdateState(null), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'up_to_date' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'dev_unconfigured' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'idle' })), false);

    assert.equal(isBlockingUpdateState(makeState({ status: 'checking' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'available', latestVersion: '1.1.0' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloading', percent: 45 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'verifying', percent: 100 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloaded', percent: 100 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'permission_required', platform: 'android' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'installing', percent: 100 })), true);
    assert.equal(
      isBlockingUpdateState(makeState({ status: 'apk_update_required', platform: 'android', latestVersion: '1.1.0' })),
      true
    );
    assert.equal(isBlockingUpdateState(makeState({ status: 'error', errorMessage: 'Offline' })), true);
  });

  it('maps updater statuses cleanly to the 3-step progression indicator', () => {
    assert.equal(getUpdaterStepIndex('checking'), 0);
    assert.equal(getUpdaterStepIndex('error'), 0);
    assert.equal(getUpdaterStepIndex('available'), 1);
    assert.equal(getUpdaterStepIndex('apk_update_required'), 1);
    assert.equal(getUpdaterStepIndex('downloading'), 1);
    assert.equal(getUpdaterStepIndex('verifying'), 1);
    assert.equal(getUpdaterStepIndex('downloaded'), 2);
    assert.equal(getUpdaterStepIndex('permission_required'), 2);
    assert.equal(getUpdaterStepIndex('installing'), 2);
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

  it('parses preview query params for Windows desktop and native Android APK updater states', () => {
    assert.equal(resolvePreviewUpdateState(''), null);

    const dl = resolvePreviewUpdateState('?previewUpdate=downloading');
    assert.ok(dl);
    assert.equal(dl.status, 'downloading');
    assert.equal(dl.platform, 'desktop');
    assert.equal(isBlockingUpdateState(dl), true);

    const androidDl = resolvePreviewUpdateState('?previewUpdate=android-downloading');
    assert.ok(androidDl);
    assert.equal(androidDl.status, 'downloading');
    assert.equal(androidDl.platform, 'android');
    assert.equal(isBlockingUpdateState(androidDl), true);

    const androidPerm = resolvePreviewUpdateState('?previewUpdate=android-permission');
    assert.ok(androidPerm);
    assert.equal(androidPerm.status, 'permission_required');
    assert.equal(androidPerm.platform, 'android');
    assert.equal(isBlockingUpdateState(androidPerm), true);

    const androidInst = resolvePreviewUpdateState('?previewUpdate=android-installing');
    assert.ok(androidInst);
    assert.equal(androidInst.status, 'installing');
    assert.equal(androidInst.platform, 'android');
    assert.equal(isBlockingUpdateState(androidInst), true);
  });

  it('has permanent Android signing keystore, native Android updater bridge, silent Windows NSIS config, and valid CI workflow', () => {
    const root = process.cwd();
    const cfg = JSON.parse(fs.readFileSync(path.join(root, 'desktop-release.config.json'), 'utf8'));
    assert.equal(cfg.mandatoryUpdate, true, 'Mandatory updates must be enabled by default');

    const cap = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
    assert.equal(cap.appId, 'com.antcolony.rts');
    assert.equal(cap.webDir, 'dist');
    assert.equal(cap.server?.androidScheme, 'https');

    // Permanent Android signing keystore prevents "Application non installée" certificate mismatch across builds
    const keystorePath = path.join(root, 'build-assets', 'android-release.p12');
    assert.equal(fs.existsSync(keystorePath), true, 'Permanent Android signing keystore must exist');
    assert.ok(fs.statSync(keystorePath).size > 1500, 'Keystore file must be non-empty');

    // Native Android BridgeActivity with FileProvider in-app APK updater
    const mainActivityPath = path.join(root, 'android-native', 'MainActivity.java');
    assert.equal(fs.existsSync(mainActivityPath), true);
    const mainActivity = fs.readFileSync(mainActivityPath, 'utf8');
    assert.ok(mainActivity.includes('antAndroidUpdater'), 'Must expose antAndroidUpdater JavascriptInterface');
    assert.ok(mainActivity.includes('FileProvider.getUriForFile'), 'Must launch PackageInstaller via FileProvider');
    assert.ok(mainActivity.includes('ACTION_MANAGE_UNKNOWN_APP_SOURCES'), 'Must guide Unknown Sources permission');
    assert.ok(mainActivity.includes('WindowInsetsCompat.Type.systemBars()'), 'Must preserve Android 15+ safe-area insets');

    // Windows silent one-click NSIS updater config
    const electronBuilder = fs.readFileSync(path.join(root, 'electron-builder.config.cjs'), 'utf8');
    assert.ok(electronBuilder.includes('oneClick: true'), 'Windows NSIS must use oneClick: true for silent updates');
    assert.ok(electronBuilder.includes('runAfterFinish: true'), 'Windows NSIS must auto-relaunch after update');

    const electronMain = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
    assert.ok(electronMain.includes('quitAndInstall(true, true)'), 'Windows autoUpdater must install silently and relaunch');
    assert.ok(electronMain.includes('isValidWindowsExecutable'), 'Windows downloader must verify PE MZ header');

    const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-windows.yml'), 'utf8');
    assert.ok(workflow.includes('REQUEST_INSTALL_PACKAGES'), 'Android manifest must request install packages permission');
    assert.ok(workflow.includes('build-assets/android-release.p12'), 'Workflow must use consistent signing keystore');
    assert.ok(workflow.includes('assembleRelease'), 'Workflow must build consistently signed Release APK');
    assert.ok(!workflow.includes('assembleDebug'), 'Workflow must never fall back to ephemeral assembleDebug keys');
    assert.ok(workflow.includes('android-native'), 'Workflow must install native MainActivity.java');
  });
});
