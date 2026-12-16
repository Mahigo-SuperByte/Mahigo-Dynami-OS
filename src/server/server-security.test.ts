import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePublicUrl} from './playwright-manager';
import {sanitizeFileName, sanitizeServerFileId, saveBufferToVault, readVaultFile} from './file-vault';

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
