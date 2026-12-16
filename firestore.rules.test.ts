import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const rulesContent = readFileSync('firestore.rules', 'utf8');

test('firestore.rules uses rules_version 2 and default deny safety net', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules enforces PII isolation and denies root user listing', () => {
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
});

test('firestore.rules validates all 4 collections with Eight Pillars helpers', () => {
  for (const helper of [
    'isValidUserProfile',
    'isValidOsState',
    'isValidFileEntry',
    'isValidDynamicScript',
    'isValidId',
    'isValidTheme',
    'isValidFolder',
  ]) {
    assert.ok(rulesContent.includes(helper), `Missing helper ${helper}`);
  }
});
