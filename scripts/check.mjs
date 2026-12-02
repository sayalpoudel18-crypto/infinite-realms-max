import {readdirSync, readFileSync} from 'node:fs';
import {SourceTextModule} from 'node:vm';
import {HTML} from '../api/lib/ui.js';

const tags = [...HTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
if (!tags.length) throw Error('Rendered page is missing its browser script');
for (const [, attributes, code] of tags) {
  const src = attributes.match(/\bsrc="(\/[^"]+)"/)?.[1];
  const input = src ? readFileSync('public' + src) : code;
  new SourceTextModule(String(input));
}
for (const directory of ['api', 'api/lib', 'public', 'scripts']) {
  for (const name of readdirSync(directory).filter(name => /\.m?js$/.test(name))) {
    new SourceTextModule(readFileSync(directory + '/' + name, 'utf8'));
  }
}
console.log('Source and rendered browser scripts parse.');
