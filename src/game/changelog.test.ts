import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHANGELOG_ENTRIES,
  CHANGELOG_STORAGE_KEY,
  StorageLike,
  getLatestReleaseNote,
  getReleaseNoteForVersion,
  loadLastSeenChangelogVersion,
  saveLastSeenChangelogVersion,
  shouldShowReleaseNotesOnStartup,
} from './changelog';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('CHANGELOG_ENTRIES contains 1.0.8 release notes describing both new buildings', () => {
  const latest = getLatestReleaseNote();
  assert.ok(latest, 'Latest release note must exist');
  assert.equal(latest.version, '1.0.8');
  assert.ok(latest.items.some((item) => item.title.includes('Grenier de Stockage')));
  assert.ok(latest.items.some((item) => item.title.includes('Bastion de Soutien')));
  for (const item of latest.items) {
    assert.ok(item.summary.length > 10);
    assert.ok(item.details.length >= 3);
  }
});

test('shouldShowReleaseNotesOnStartup triggers once per unseen version and respects skip flags', () => {
  // First launch (never seen)
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: null,
    }),
    true
  );

  // Returning player from previous version 1.0.7 -> must show 1.0.8 notes
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: '1.0.7',
    }),
    true
  );

  // Already acknowledged 1.0.8 -> stays hidden
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: '1.0.8',
    }),
    false
  );

  // Handles leading "v" prefix cleanly
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: 'v1.0.8',
      lastSeenVersion: 'v1.0.8',
    }),
    false
  );

  // Suppressed during autostart, lobby deep-link, or mandatory update gate
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: null,
      isAutostart: true,
    }),
    false
  );
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: null,
      isLobbyDeepLink: true,
    }),
    false
  );
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.0.8',
      lastSeenVersion: null,
      isUpdateBlocked: true,
    }),
    false
  );
});

test('loadLastSeenChangelogVersion and saveLastSeenChangelogVersion persist cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(loadLastSeenChangelogVersion(storage), null);

  saveLastSeenChangelogVersion('v1.0.8', storage);
  assert.equal(storage.getItem(CHANGELOG_STORAGE_KEY), '1.0.8');
  assert.equal(loadLastSeenChangelogVersion(storage), '1.0.8');

  // Resilient against throwing storage implementations
  const brokenStorage: StorageLike = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.equal(loadLastSeenChangelogVersion(brokenStorage), null);
  assert.doesNotThrow(() => saveLastSeenChangelogVersion('1.0.8', brokenStorage));
});

test('getReleaseNoteForVersion matches requested version and falls back to latest', () => {
  const exact = getReleaseNoteForVersion('1.0.8', CHANGELOG_ENTRIES);
  assert.equal(exact?.version, '1.0.8');

  const fallback = getReleaseNoteForVersion('9.9.9', CHANGELOG_ENTRIES);
  assert.equal(fallback?.version, CHANGELOG_ENTRIES[0].version);
});
