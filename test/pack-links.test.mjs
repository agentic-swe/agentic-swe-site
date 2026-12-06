import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { linkedPackPaths, packRefMismatch } from '../scripts/sync-catalog-counts.mjs'
import { DOCS_REF, PACK_DOCS } from '../src/data/pack-docs.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('linked pack paths cover canonical docs, evidence paths, and literal pack URL calls', () => {
  const paths = linkedPackPaths()
  for (const doc of Object.values(PACK_DOCS)) assert.ok(paths.includes(doc.path), doc.path)
  const capabilities = ['capabilities', 'positioning']
    .map((name) => fs.readFileSync(path.join(root, `src/data/${name}.ts`), 'utf8'))
    .join('\n')
  const evidence = [...capabilities.matchAll(/\bevidence:\s*'([^']+)'/g)].map((m) => m[1])
  assert.ok(evidence.length > 0)
  for (const rel of evidence) assert.ok(paths.includes(rel), rel)
  assert.deepEqual(linkedPackPaths("evidence: 'a/b.cjs'", '').filter((p) => p === 'a/b.cjs'), ['a/b.cjs'])
  const urls = linkedPackPaths('', "packFileUrl('c/d.json') packTreeUrl('e/f/') packFileUrl(name)")
  assert.ok(urls.includes('c/d.json') && urls.includes('e/f'))
  assert.ok(!linkedPackPaths('', "{ evidence: 'not a path' }").includes('not a path'))
  for (const rel of ['config/budget-thresholds.default.json', 'agents/subagents', 'docs/catalog/skills.md', 'package.json']) {
    assert.ok(paths.includes(rel), `hero link ${rel} is not checked against the pack`)
  }
})

/**
 * A pack checkout that satisfies the sync check: every linked path, the files
 * pack facts read, and a claims-lint.cjs built from the site's mirror.
 */
function fakePack({ version, branch = DOCS_REF, lintSource } = {}) {
  const pack = fs.mkdtempSync(path.join(os.tmpdir(), 'site-pack-'))
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(pack, rel)), { recursive: true })
    fs.writeFileSync(path.join(pack, rel), body)
  }
  const { CATALOG_COUNTS } = parseCatalogCounts()
  for (const c of CATALOG_COUNTS.categories) {
    for (let i = 0; i < c.count; i++) write(`agents/subagents/${c.slug}/a${i}.md`, '# a\n')
  }
  for (const rel of linkedPackPaths()) {
    if (PACK_DOCS_TREES.has(rel) || !path.extname(rel)) fs.mkdirSync(path.join(pack, rel), { recursive: true })
    else write(rel, 'x\n')
  }
  const facts = currentFacts()
  write('package.json', JSON.stringify({ version: version ?? facts.version }))
  write('docs/catalog/skills.json', JSON.stringify({ counts: { skills: facts.skills.total, active: facts.skills.active } }))
  write('config/budget-thresholds.default.json', JSON.stringify({ tracks: Object.fromEntries(facts.tracks.map((t) => [t, {}])) }))
  fs.mkdirSync(path.join(pack, facts.receiptFixture), { recursive: true })
  const mirror = fs.readFileSync(path.join(root, 'scripts/claims-rules.mjs'), 'utf8').replace(/^export /gm, '')
  write('scripts/claims-lint.cjs', lintSource ?? `${mirror}\nfunction compareVersions() {}\nmodule.exports = { RULES, lintLine, VISION_LINE };\n`)
  write('docs/claims-register.json', JSON.stringify({ rules: [{ id: 'unlimited', examples: { fails: ['Unlimited skills.'], passes: [] } }] }))
  const git = (...args) => spawnSync('git', ['-C', pack, ...args], { encoding: 'utf8' })
  git('init', '-q', '-b', branch)
  return pack
}

function parseCatalogCounts() {
  const src = fs.readFileSync(path.join(root, 'src/data/catalog-counts.ts'), 'utf8')
  const categories = [...src.matchAll(/slug: '([^']+)', label: '[^']*', count: (\d+)/g)].map((m) => ({ slug: m[1], count: Number(m[2]) }))
  return { CATALOG_COUNTS: { categories } }
}

function currentFacts() {
  const src = fs.readFileSync(path.join(root, 'src/data/pack-facts.ts'), 'utf8')
  return {
    version: /version: '([^']+)'/.exec(src)[1],
    tracks: [.../tracks: \[([^\]]*)\]/.exec(src)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
    skills: { total: Number(/total: (\d+)/.exec(src)[1]), active: Number(/active: (\d+)/.exec(src)[1]) },
    receiptFixture: /receiptFixture: '([^']+)'/.exec(src)[1],
  }
}

const PACK_DOCS_TREES = new Set(Object.values(PACK_DOCS).filter((doc) => doc.kind === 'tree').map((doc) => doc.path))

function check(pack) {
  return spawnSync(process.execPath, ['scripts/sync-catalog-counts.mjs', '--check'], {
    cwd: root,
    env: { PATH: process.env.PATH, AGENTIC_SWE_PACK: pack },
    encoding: 'utf8',
  })
}

test('sync check passes against a pack that matches the generated facts and claims rules', () => {
  const pack = fakePack()
  try {
    const run = check(pack)
    assert.equal(run.status, 0, run.stderr)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('sync check fails when the pack version drifts from pack-facts.ts', () => {
  const pack = fakePack({ version: '99.0.0' })
  try {
    const run = check(pack)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /DRIFT: src\/data\/pack-facts\.ts/)
    assert.match(run.stderr, /DRIFT: src\/content\/docs\/distribution\.md/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('sync check fails when the pack checkout is not at DOCS_REF', () => {
  const pack = fakePack({ branch: 'some-other-branch' })
  try {
    const run = check(pack)
    assert.equal(run.status, 1)
    assert.match(run.stderr, new RegExp(`REF-MISMATCH: .*DOCS_REF=${DOCS_REF}`))
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('the ref check never treats an untagged checkout or a blank ref as a match', () => {
  const pack = fakePack()
  try {
    assert.equal(packRefMismatch(pack, DOCS_REF), null)
    assert.match(packRefMismatch(pack, ''), /REF-MISMATCH: DOCS_REF is empty/)
    assert.match(packRefMismatch(pack, 'v9.9.9'), /REF-MISMATCH: pack checkout is at .*DOCS_REF=v9\.9\.9/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test("sync check fails when the site's claims rules differ from the pack's", () => {
  const pack = fakePack({
    lintSource:
      "const VISION_LINE = 'x';\nconst RULES = { unlimited: { check: () => [] } };\nfunction lintLine(ctx) {\n  return [];\n}\nfunction compareVersions() {}\nmodule.exports = { RULES, lintLine };\n",
  })
  try {
    const run = check(pack)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /CLAIMS-PARITY: scripts\/claims-rules\.mjs rules differ/)
    assert.match(run.stderr, /CLAIMS-PARITY: rule ids differ/)
    assert.match(run.stderr, /CLAIMS-PARITY: unlimited fails example "Unlimited skills\.": pack \[\] site \[unlimited\]/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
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
