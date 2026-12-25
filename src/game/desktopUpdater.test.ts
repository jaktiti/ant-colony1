import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DesktopUpdateState,
  isBlockingUpdateState,
  formatBytes,
  formatTransferRate,
  resolvePreviewUpdateState,
} from './desktopUpdater';

function makeState(overrides: Partial<DesktopUpdateState>): DesktopUpdateState {
  return {
    status: 'up_to_date',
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
    releaseNotes: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('Desktop Mandatory Auto-Updater & Windows .exe Packaging Config', () => {
  it('blocks gameplay for checking, available, downloading, downloaded, and error when mandatory=true', () => {
    assert.equal(isBlockingUpdateState(null), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'up_to_date' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'dev_unconfigured' })), false);
    assert.equal(isBlockingUpdateState(makeState({ status: 'idle' })), false);

    assert.equal(isBlockingUpdateState(makeState({ status: 'checking' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'available', latestVersion: '1.1.0' })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloading', percent: 45 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'downloaded', percent: 100 })), true);
    assert.equal(isBlockingUpdateState(makeState({ status: 'error', errorMessage: 'Offline' })), true);
  });

  it('formats byte counts and transfer speeds cleanly in French units', () => {
    assert.equal(formatBytes(0), '0 Mo');
    assert.equal(formatBytes(512), '512 o');
    assert.equal(formatBytes(2048), '2 Ko');
    assert.equal(formatBytes(10 * 1024 * 1024), '10.0 Mo');
    assert.equal(formatTransferRate(0), '—');
    assert.equal(formatTransferRate(2.5 * 1024 * 1024), '2.5 Mo/s');
  });

  it('parses preview query params for visual UI verification', () => {
    assert.equal(resolvePreviewUpdateState(''), null);
    const dl = resolvePreviewUpdateState('?previewUpdate=downloading');
    assert.ok(dl);
    assert.equal(dl.status, 'downloading');
    assert.equal(isBlockingUpdateState(dl), true);

    const ready = resolvePreviewUpdateState('?previewUpdate=downloaded');
    assert.ok(ready);
    assert.equal(ready.status, 'downloaded');
    assert.equal(isBlockingUpdateState(ready), true);
  });

  it('desktop-release.config.json, electron-builder.config.cjs, electron files, and GitHub workflow are valid and consistent', () => {
    const root = process.cwd();
    const cfgPath = path.join(root, 'desktop-release.config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

    assert.equal(cfg.mandatoryUpdate, true, 'Mandatory updates must be enabled by default');
    assert.equal(typeof cfg.githubOwner, 'string');
    assert.equal(typeof cfg.githubRepo, 'string');
    assert.ok(cfg.appName.length > 0);
    assert.ok(cfg.appId.length > 0);

    // Ensure Electron entrypoints & GitHub Actions workflow exist
    assert.equal(fs.existsSync(path.join(root, 'electron', 'main.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, 'electron', 'preload.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, 'electron-builder.config.cjs')), true);
    assert.equal(fs.existsSync(path.join(root, '.github', 'workflows', 'release-windows.yml')), true);

    // Verify workflow publishes Windows exe & latest.yml
    const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-windows.yml'), 'utf8');
    assert.ok(workflow.includes('windows-latest'), 'Workflow must run on windows-latest');
    assert.ok(workflow.includes('electron-builder --win'), 'Workflow must compile Windows .exe');
    assert.ok(workflow.includes('latest.yml'), 'Workflow must archive latest.yml for electron-updater');
  });
});
