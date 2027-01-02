import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, access, mkdir, writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve, dirname, relative} from 'node:path';

test('preview uses a complete release-scoped module graph', async () => {
  const out=await mkdtemp('/tmp/irm-module-test-');
  try {
    const previous=resolve(out,'previous');
    await mkdir(resolve(previous,'public/releases/old-release'),{recursive:true});
    await writeFile(resolve(previous,'public/releases/old-release/game.js'),'old module');
    await promisify(execFile)(process.execPath,['scripts/browser-preview.mjs',out],{
      env:{...process.env,IR_PREVIOUS_PREVIEW:previous},
    });
    const root=resolve(out,'public');
    const html=await readFile(resolve(root,'index.html'),'utf8');
    const entry=html.match(/src="(\/releases\/[^"]+\/startup\.js)"/)?.[1];
    assert.ok(entry,'startup must use a versioned path');
    const prefix=resolve(root,entry.split('/').slice(0,-1).join('/').slice(1));
    const visited=new Set();
    async function visit(file) {
      const rel=relative(prefix,file);
      assert.ok(rel&&!rel.startsWith('..'), 'module must remain in this release: '+file);
      if(visited.has(file))return;
      visited.add(file);
      await access(file);
      const source=await readFile(file,'utf8');
      const imports=/^\s*(?:import\s+(?:[^;\n]*?\s+from\s+)?|export\s+[^;\n]*?\s+from\s+)['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/gm;
      for(const match of source.matchAll(imports)){
        const spec=match[1]??match[2];
        assert.ok(spec.startsWith('.'), 'unexpected external module '+spec);
        await visit(resolve(dirname(file),spec));
      }
    }
    await visit(resolve(root,entry.slice(1)));
    assert.equal(visited.size,2,'startup and the self-contained game bundle');
    const game=await readFile(resolve(prefix,'game.js'),'utf8');
    for(const marker of ['function resolveAdventure(', 'function localApi(', 'var browserStore'])
      assert.ok(game.includes(marker),'bundle must include '+marker);
    assert.equal(await readFile(resolve(root,'releases/old-release/game.js'),'utf8'),'old module');
  } finally {await rm(out,{recursive:true,force:true});}
});
