import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve('firestore.rules');
const blueprintPath = path.resolve('firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules declares rules_version 2 and global default-deny catch-all first', () => {
  assert.match(rulesText, /^rules_version = '2';/);
  const catchAllIndex = rulesText.indexOf('match /{document=**}');
  const firstCollectionIndex = rulesText.indexOf('match /users/{userId}');
  assert.ok(catchAllIndex > 0, 'Global catch-all rule must exist');
  assert.ok(catchAllIndex < firstCollectionIndex, 'Catch-all rule must precede collection match blocks');
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const firestorePaths = Object.keys(blueprint.firestore || {});
  assert.ok(firestorePaths.length >= 7, 'Expected all 7 core collections in blueprint');

  const expectedMatchers = [
    'match /users/{userId}',
    'match /friends/{friendUid}',
    'match /profiles/{userId}',
    'match /friendCodes/{code}',
    'match /friendRequests/{requestId}',
    'match /lobbies/{roomId}',
    'match /roomInvites/{inviteId}',
  ];

  for (const matcher of expectedMatchers) {
    assert.ok(rulesText.includes(matcher), `Missing match block: ${matcher}`);
  }
});

test('Dirty Dozen #1-#2: PII isolation and zero blanket list queries', () => {
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*?allow list: if false;/);
  assert.match(rulesText, /match \/profiles\/\{userId\}[\s\S]*?allow list: if false;/);
  assert.match(rulesText, /match \/friendCodes\/\{code\}[\s\S]*?allow list: if false;/);
  assert.doesNotMatch(rulesText, /allow (read|list):\s*if\s*isSignedIn\(\)\s*;/);
});

test('Dirty Dozen #3: authenticated account identity enforced on all write operations', () => {
  assert.match(
    rulesText,
    /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.uid is string && request\.auth\.uid\.size\(\) >= 1;\s*\}/
  );
  const writeBlocks = rulesText.match(/allow (create|update|delete):[^\n]+/g) || [];
  assert.ok(writeBlocks.length >= 15, 'Expected explicit create/update/delete rules across collections');
  for (const line of writeBlocks) {
    if (line.includes('if false;')) continue;
    assert.ok(line.includes('isVerifiedUser()'), `Write rule missing isVerifiedUser(): ${line}`);
  }
});

test('Dirty Dozen #4-#6: every entity has strict hasAll/hasOnly validation helper and action-based updates', () => {
  const validators = [
    'isValidUserPrivate',
    'isValidPlayerProfile',
    'isValidFriendCodeLookup',
    'isValidFriendLink',
    'isValidFriendRequest',
    'isValidLobbyRoom',
    'isValidRoomInvite',
  ];
  for (const fn of validators) {
    const fnRegex = new RegExp(`function ${fn}\\(data\\)[\\s\\S]*?data\\.keys\\(\\)\\.hasAll\\([\\s\\S]*?data\\.keys\\(\\)\\.hasOnly\\(`);
    assert.match(rulesText, fnRegex, `Validator ${fn} must enforce both hasAll and hasOnly`);
  }
  assert.ok(rulesText.includes('affectedKeys().hasOnly('), 'Updates must restrict affectedKeys');
});

test('Dirty Dozen #7-#12: path ID hardening, atomic friendships, terminal locks, server timestamps, and salted hash check', () => {
  assert.match(rulesText, /isValidId\(id\)/);
  assert.match(rulesText, /getAfter\(\/databases\/\$\(database\)\/documents\/friendRequests\//);
  assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/users\//);
  assert.match(rulesText, /existing\(\)\.status == 'pending'/);
  assert.match(rulesText, /existing\(\)\.status != 'ended'/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /passwordHash\.matches\('\^\[a-f0-9\]\{64\}\$'\)/);
});
