import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { linkedPackPaths } from '../scripts/sync-catalog-counts.mjs'
import { PACK_DOCS } from '../src/data/pack-docs.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('linked pack paths cover canonical docs and every capability evidence path', () => {
  const paths = linkedPackPaths()
  for (const doc of Object.values(PACK_DOCS)) assert.ok(paths.includes(doc.path), doc.path)
  const capabilities = fs.readFileSync(path.join(root, 'src/data/capabilities.ts'), 'utf8')
  const evidence = [...capabilities.matchAll(/\bevidence:\s*'([^']+)'/g)].map((m) => m[1])
  assert.ok(evidence.length > 0)
  for (const rel of evidence) assert.ok(paths.includes(rel), rel)
  assert.deepEqual(linkedPackPaths("evidence: 'a/b.cjs'").filter((p) => p === 'a/b.cjs'), ['a/b.cjs'])
})

test('sync check fails when a linked pack path is missing from the pack checkout', () => {
  const pack = fs.mkdtempSync(path.join(os.tmpdir(), 'site-pack-'))
  try {
    fs.mkdirSync(path.join(pack, 'agents/subagents/core-development'), { recursive: true })
    fs.writeFileSync(path.join(pack, 'agents/subagents/core-development/a.md'), '# a\n')
    fs.writeFileSync(path.join(pack, 'README.md'), '# pack\n')
    const run = spawnSync(process.execPath, ['scripts/sync-catalog-counts.mjs', '--check'], {
      cwd: root,
      env: { PATH: process.env.PATH, AGENTIC_SWE_PACK: pack },
      encoding: 'utf8',
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /MISSING-IN-PACK: docs\/roadmap\.md/)
    assert.match(run.stderr, /MISSING-IN-PACK: scripts\/work-engine\.cjs/)
    assert.doesNotMatch(run.stderr, /MISSING-IN-PACK: README\.md/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})
