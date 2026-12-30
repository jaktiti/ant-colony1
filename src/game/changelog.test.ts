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

test('CHANGELOG_ENTRIES contains 1.1.0 release notes and preserves 1.0.9 and 1.0.8 history', () => {
  const latest = getLatestReleaseNote();
  assert.ok(latest, 'Latest release note must exist');
  assert.equal(latest.version, '1.1.0');
  assert.ok(latest.headline.toLowerCase().includes('patrouilles'));
  assert.ok(latest.items.length >= 4);
  for (const item of latest.items) {
    assert.ok(item.summary.length > 10);
    assert.ok(item.details.length >= 2);
  }
  assert.ok(latest.items.some((item) => item.title.includes('Groupes de Contrôle')));
  assert.ok(latest.items.some((item) => item.title.includes('Patrouille Multi-Points')));

  const v109 = getReleaseNoteForVersion('1.0.9', CHANGELOG_ENTRIES);
  assert.ok(v109, 'Version 1.0.9 entry must be preserved in changelog history');
  assert.equal(v109.version, '1.0.9');
  assert.ok(v109.headline.toLowerCase().includes('brouillard de guerre'));

  const v108 = getReleaseNoteForVersion('1.0.8', CHANGELOG_ENTRIES);
  assert.ok(v108, 'Version 1.0.8 entry must be preserved in changelog history');
  assert.equal(v108.version, '1.0.8');
  assert.ok(v108.items.some((item) => item.title.includes('Grenier de Stockage')));
  assert.ok(v108.items.some((item) => item.title.includes('Bastion de Soutien')));
  assert.ok(CHANGELOG_ENTRIES.length >= 3, 'Changelog must keep multiple versions for evolution history');
});

test('shouldShowReleaseNotesOnStartup triggers once per unseen version and respects skip flags', () => {
  // First launch (never seen)
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: null,
    }),
    true
  );

  // Returning player from previous version 1.0.9 -> must show 1.1.0 notes
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: '1.0.9',
    }),
    true
  );

  // Already acknowledged 1.1.0 -> stays hidden
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: '1.1.0',
    }),
    false
  );

  // Handles leading "v" prefix cleanly
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: 'v1.1.0',
      lastSeenVersion: 'v1.1.0',
    }),
    false
  );

  // Suppressed during autostart, lobby deep-link, or mandatory update gate
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: null,
      isAutostart: true,
    }),
    false
  );
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: null,
      isLobbyDeepLink: true,
    }),
    false
  );
  assert.equal(
    shouldShowReleaseNotesOnStartup({
      currentVersion: '1.1.0',
      lastSeenVersion: null,
      isUpdateBlocked: true,
    }),
    false
  );
});

test('loadLastSeenChangelogVersion and saveLastSeenChangelogVersion persist cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(loadLastSeenChangelogVersion(storage), null);

  saveLastSeenChangelogVersion('v1.1.0', storage);
  assert.equal(storage.getItem(CHANGELOG_STORAGE_KEY), '1.1.0');
  assert.equal(loadLastSeenChangelogVersion(storage), '1.1.0');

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
  assert.doesNotThrow(() => saveLastSeenChangelogVersion('1.1.0', brokenStorage));
});

test('getReleaseNoteForVersion matches requested version and falls back to latest', () => {
  const exact110 = getReleaseNoteForVersion('1.1.0', CHANGELOG_ENTRIES);
  assert.equal(exact110?.version, '1.1.0');

  const exact109 = getReleaseNoteForVersion('1.0.9', CHANGELOG_ENTRIES);
  assert.equal(exact109?.version, '1.0.9');

  const exact108 = getReleaseNoteForVersion('1.0.8', CHANGELOG_ENTRIES);
  assert.equal(exact108?.version, '1.0.8');

  const fallback = getReleaseNoteForVersion('9.9.9', CHANGELOG_ENTRIES);
  assert.equal(fallback?.version, CHANGELOG_ENTRIES[0].version);
});
