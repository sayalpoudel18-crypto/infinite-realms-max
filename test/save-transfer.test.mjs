import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBackup, readBackup} from '../public/save-transfer.js';

test('portable backups encrypt the key, validate worlds, and reject wrong or modified backups', async () => {
  const passphrase = 'A staging-only test passphrase';
  const source = {world:'h', key:'ab'.repeat(32), privateNotes:'not part of backup'};
  const sealed = await createBackup(source,passphrase);
  assert.doesNotMatch(sealed, /staging-only|(?:ab){32}|privateNotes/);
  assert.deepEqual(await readBackup(sealed,passphrase),{world:'h',key:source.key});
  assert.notEqual(await createBackup(source,passphrase),sealed);
  await assert.rejects(readBackup(sealed,'another trial passphrase'),/wrong/);
  const journal = JSON.parse(sealed);
  journal.payload = (journal.payload[0] === 'A' ? 'B' : 'A') + journal.payload.slice(1);
  await assert.rejects(readBackup(JSON.stringify(journal),passphrase),/changed/);
  await assert.rejects(createBackup({...source, world:'https://example.test/'},passphrase),/not supported/);
  await assert.rejects(readBackup('{"type":"unknown"}',passphrase),/not an Infinite Realms/);
});
