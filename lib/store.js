import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';

export function vault(key) {
  if (!/^[a-f0-9]{64}$/i.test(key || '')) throw Error('Campaign encryption key is unavailable');
  const secret = Buffer.from(key, 'hex');
  return {
    seal(id, campaign) {
      const {hidden, ...publicData} = campaign;
      const data = JSON.stringify(publicData);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', secret, iv);
      cipher.setAAD(Buffer.from(id + ':' + data));
      const bytes = Buffer.from(JSON.stringify(hidden), 'utf8');
      const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
      return JSON.stringify({data, box: Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64')});
    },
    open(id, record) {
      const {data, box} = JSON.parse(record);
      const buffer = Buffer.from(box, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', secret, buffer.subarray(0, 12));
      decipher.setAAD(Buffer.from(id + ':' + data));
      decipher.setAuthTag(buffer.subarray(12, 28));
      const hidden = JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]));
      return {...JSON.parse(data), hidden};
    },
  };
}

// Compare and update campaign state and its retry receipt in one atomic command.
const commitScript = `
if redis.call('HGET', KEYS[1], 'deleted') then return 0 end
local existing = redis.call('HGET', KEYS[1], ARGV[3])
if existing then return 0 end
local revision = redis.call('HGET', KEYS[1], 'revision') or '-1'
if revision ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'revision', ARGV[2], 'record', ARGV[4], ARGV[3], ARGV[5])
return 1
`;

const eraseScript = `
if redis.call('HGET', KEYS[1], 'deleted') then return 1 end
local revision = redis.call('HGET', KEYS[1], 'revision')
if not revision then return -1 end
if revision ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('HSET', KEYS[1], 'deleted', '1')
return 1
`;

export function redisStore(url, token) {
  if (!url?.startsWith('https://') || !token) throw Error('Durable campaign storage is unavailable');
  const run = async args => {
    const response = await fetch(url, {
      method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify(args), signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw Error('Campaign storage request failed');
    const reply = await response.json();
    if (reply.error) throw Error('Campaign storage command failed');
    return reply.result;
  };
  const key = id => 'irm:v1:' + id;
  return {
    async read(id, request = 'load') {
      const [record, receipt, deleted] = await run(['HMGET', key(id), 'record', 'request:' + request, 'deleted']);
      return {record, receipt, ...((deleted === '1' || deleted === 1) ? {deleted:true} : {})};
    },
    async erase(id, revision) {
      return await run(['EVAL', eraseScript, '1', key(id), String(revision)]);
    },
    async commit(id, revision, request, record, receipt) {
      return await run(['EVAL', commitScript, '1', key(id), String(revision), String(revision + 1),
        'request:' + request, record, receipt]) === 1;
    },
  };
}
