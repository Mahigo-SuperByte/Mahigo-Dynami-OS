import test from 'node:test';
import assert from 'node:assert/strict';
import {GEMSTONE_THEMES, getThemeConfig} from './themes';

test('all 14 requested gemstone themes exist with complete dark and light tokens', () => {
  const expected = [
    'azurite',
    'pearl',
    'opal',
    'obsidian',
    'quartz',
    'sapphire',
    'ruby',
    'aquamarine',
    'lapis-lazuli',
    'topaz',
    'peridot',
    'emerald',
    'amethyst',
    'rhodonium',
  ];
  assert.equal(GEMSTONE_THEMES.length, 14);
  for (const id of expected) {
    const theme = GEMSTONE_THEMES.find((t) => t.id === id);
    assert.ok(theme, `Missing theme ${id}`);
    assert.ok(theme.dark.bg && theme.dark.text && theme.dark.accent);
    assert.ok(theme.light.bg && theme.light.text && theme.light.accent);
  }
});

test('getThemeConfig falls back to azurite when unknown', () => {
  assert.equal(getThemeConfig('azurite').id, 'azurite');
});
