import test from 'node:test';
import assert from 'node:assert/strict';
import {OPENAL_DOLBY_ATMOS_INIT_SCRIPT, validatePublicUrl} from './playwright-manager';
import {sanitizeFileName, sanitizeServerFileId, saveBufferToVault, readVaultFile} from './file-vault';
import {decodePcm16Base64} from '../app/core/services/pcm-decoder';

test('validatePublicUrl blocks loopback, private IPs, metadata, and non-http protocols', () => {
  assert.equal(validatePublicUrl('http://localhost:3000').ok, false);
  assert.equal(validatePublicUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(validatePublicUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validatePublicUrl('http://192.168.1.1').ok, false);
  assert.equal(validatePublicUrl('http://10.0.0.5').ok, false);
  assert.equal(validatePublicUrl('file:///etc/passwd').ok, false);
  assert.equal(validatePublicUrl('javascript:alert(1)').ok, false);
  const valid = validatePublicUrl('perplexity.ai');
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.url, 'https://perplexity.ai/');
});

test('file-vault sanitizes filenames and confines IDs against path traversal', () => {
  assert.equal(sanitizeFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeServerFileId('../secret'), null);
  assert.equal(sanitizeServerFileId('mhf_abc123_XYZ'), 'mhf_abc123_XYZ');

  const saved = saveBufferToVault({
    name: 'hello.txt',
    mimeType: 'text/plain',
    folder: 'Documents',
    sourceApp: 'UnitTest',
    buffer: Buffer.from('Mahigo Dynami OS Test', 'utf8'),
  });
  const loaded = readVaultFile(saved.serverFileId);
  assert.ok(loaded);
  assert.equal(loaded.buffer.toString('utf8'), 'Mahigo Dynami OS Test');
});

test('Playwright OpenAL Dolby Atmos init script parses cleanly and PCM16 decoder reconstructs stereo frames', () => {
  assert.ok(OPENAL_DOLBY_ATMOS_INIT_SCRIPT.includes('MahigoOpenAL'));
  assert.ok(OPENAL_DOLBY_ATMOS_INIT_SCRIPT.includes('Dolby Atmos 7.1.4'));
  // Ensure init script parses as valid JS
  assert.doesNotThrow(() => new Function(OPENAL_DOLBY_ATMOS_INIT_SCRIPT));

  // Encode 2 stereo Int16 frames (+0.5 / -0.5)
  const pcm = new Int16Array([16384, -16384, 16384, -16384]);
  const b64 = Buffer.from(pcm.buffer).toString('base64');
  const decoded = decodePcm16Base64(b64);
  assert.equal(decoded.left.length, 2);
  assert.equal(decoded.right.length, 2);
  assert.ok(Math.abs(decoded.left[0] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded.right[0] + 0.5) < 0.001);
  assert.ok(decoded.rms > 0.45);
});
