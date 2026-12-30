import {createServer} from 'node:http';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createHandler} from '../api/index.js';

const data = resolve(process.env.IR_DATA_DIR || '.campaign-data');
mkdirSync(data, {recursive: true, mode: 0o700});
const keyPath = resolve(data, 'vault.key');
try {
  writeFileSync(keyPath, randomBytes(32).toString('hex'), {flag: 'wx', mode: 0o600});
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const db = new DatabaseSync(resolve(data, 'campaigns.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS campaigns (id TEXT PRIMARY KEY, revision INTEGER, record TEXT);
CREATE TABLE IF NOT EXISTS receipts (id TEXT, request TEXT, receipt TEXT, PRIMARY KEY(id, request));`);
const lookup = db.prepare('SELECT receipt FROM receipts WHERE id = ? AND request = ?');
const create = db.prepare('INSERT OR IGNORE INTO campaigns VALUES (?, 0, ?)');
const update = db.prepare('UPDATE campaigns SET revision = revision + 1, record = ? WHERE id = ? AND revision = ?');
const remember = db.prepare('INSERT INTO receipts VALUES (?, ?, ?)');
const getRevision = db.prepare('SELECT revision FROM campaigns WHERE id = ?');
const tombstone = db.prepare("UPDATE campaigns SET revision = -1, record = '' WHERE id = ?");
const clearReceipts = db.prepare('DELETE FROM receipts WHERE id = ?');

const store = {
  read(id, request = 'load') {
    const row = db.prepare(`SELECT campaigns.record, campaigns.revision, receipts.receipt FROM campaigns
      LEFT JOIN receipts ON receipts.id = campaigns.id AND receipts.request = ? WHERE campaigns.id = ?`).get(request, id);
    return row?.revision === -1 ? {deleted:true} : row ?? {};
  },
  erase(id, revision) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = getRevision.get(id)?.revision;
      let result = current === -1 ? 1 : current === undefined ? -1 : 0;
      if (current === revision) {
        tombstone.run(id);
        clearReceipts.run(id);
        result = 1;
      }
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
  commit(id, revision, request, record, receipt) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const changed = !lookup.get(id, request) && (revision === -1 ?
        create.run(id, record).changes : update.run(record, id, revision).changes);
      if (changed) remember.run(id, request, receipt);
      db.exec('COMMIT');
      return Boolean(changed);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};
const handler = createHandler({store, key: readFileSync(keyPath, 'utf8')});
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (['/startup.js', '/game.js', '/worlds.js', '/realm.css', '/save-transfer.js', '/inventory.js', '/custom-setup.js'].includes(path)) {
    res.setHeader('Content-Type', path.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
    return res.end(readFileSync(new URL('../public' + path, import.meta.url)));
  }
  // Fixed public image allowlist. Assets are standalone, cacheable, and never
  // routed through the story API; arbitrary filesystem paths are refused.
  if(/^\/art\/(?:cover-(?:h(?:-(?:dual|fire|wood|earth|metal))?|t|n|v|a|s|p(?:[1-9]|1[0-4]))|portrait-(?:jae|lin|wen|mei|sui|kade|pike|eun))\.svg$/.test(path)){
    try {
      const art=readFileSync(new URL('../public'+path,import.meta.url));
      res.setHeader('Content-Type','image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control','public, max-age=3600');
      return res.end(art);
    } catch(error) {
      if(error.code!=='ENOENT')throw error;
      res.statusCode=404;
      return res.end('Artwork unavailable');
    }
  }
  const routes = {'/': 'home', '/api/health': 'health', '/api/adventures': 'adventures', '/api/roll': 'roll', '/api/story': 'story', '/api/campaign': 'campaign'};
  req.query = {route: routes[path] || 'missing'};
  res.status = code => { res.statusCode = code; return res; };
  res.json = body => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
  res.send = text => res.end(text);
  await handler(req, res);
});
server.listen(Number(process.env.PORT ?? 3000), process.env.IR_HOST || '127.0.0.1', () =>
  console.log('Infinite Realms listening on ' + server.address().port));
