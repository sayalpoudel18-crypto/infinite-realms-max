import {execFile} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promisify} from 'node:util';
import {redisStore} from '../api/lib/store.js';

const exec = promisify(execFile);
const port = process.env.IR_TEST_REDIS_PORT;
const cli = process.env.IR_TEST_REDIS_CLI || 'redis-cli';

test('Redis REST command contract and atomic receipt compare-and-set', {skip: !port}, async t => {
  const id = randomBytes(16).toString('hex');
  const redis = async args => {
    const {stdout} = await exec(cli, ['-h', '127.0.0.1', '-p', port, '--json', ...args]);
    return JSON.parse(stdout);
  };
  t.after(() => redis(['DEL', 'irm:v1:' + id]));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://redis.invalid');
    assert.equal(options.headers.Authorization, 'Bearer local-fixture');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({result: await redis(JSON.parse(options.body))});
  });

  const store = redisStore('https://redis.invalid', 'local-fixture');
  assert.deepEqual(await store.read(id, 'first'), {record: null, receipt: null});
  assert.equal(await store.commit(id, -1, 'create', 'opening', '{}'), true);
  const results = await Promise.all([
    store.commit(id, 0, 'first', 'one', 'first receipt'),
    store.commit(id, 0, 'second', 'two', 'second receipt'),
  ]);
  assert.deepEqual([...results].sort(), [false, true]);
  const winner = results[0] ? ['first', 'one', 'first receipt'] : ['second', 'two', 'second receipt'];
  assert.deepEqual(await store.read(id, winner[0]), {record: winner[1], receipt: winner[2]});
  assert.equal(await store.commit(id, 1, winner[0], 'overwrite', 'overwrite'), false);
  assert.equal(await store.commit(id, 1, 'third', 'latest', 'third receipt'), true);
  assert.deepEqual(await store.read(id, winner[0]), {record: 'latest', receipt: winner[2]});
});
