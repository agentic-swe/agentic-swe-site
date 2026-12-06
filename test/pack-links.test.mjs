import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  capabilityEvidence,
  linkedPackPaths,
  packRefMismatch,
  parsePackVersion,
  releaseMembership,
  resolveRelease,
} from '../scripts/sync-catalog-counts.mjs'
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
 * pack facts read, a claims-lint.cjs built from the site's mirror, and a release
 * tag holding exactly the evidence paths pack-release.ts lists. `released`
 * overrides which evidence paths are committed at the tag; `tag: false` skips it;
 * `tags` replaces the default v<version> tag with that list.
 */
function fakePack({ version, branch = DOCS_REF, lintSource, released = currentRelease().paths, tag = true, tags } = {}) {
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
  const git = (...args) => {
    const run = spawnSync('git', ['-C', pack, ...args], { encoding: 'utf8' })
    assert.equal(run.status, 0, `git ${args.join(' ')}: ${run.stderr}`)
  }
  git('init', '-q', '-b', branch)
  git('add', '-A')
  const mainOnly = capabilityEvidence().filter((rel) => !released.includes(rel))
  if (mainOnly.length) git('rm', '-q', '--cached', '--', ...mainOnly)
  git('-c', 'user.name=site-test', '-c', 'user.email=site-test@example.invalid', 'commit', '-q', '-m', 'fake pack')
  for (const name of tags ?? (tag ? [`v${version ?? facts.version}`] : [])) git('tag', name)
  return pack
}

function currentRelease(src = fs.readFileSync(path.join(root, 'src/data/pack-release.ts'), 'utf8')) {
  return {
    tag: /tag: '([^']+)'/.exec(src)[1],
    packVersion: /packVersion: '([^']+)'/.exec(src)[1],
    status: /status: '([^']+)'/.exec(src)[1],
    paths: [.../evidencePaths: \[([^\]]*)\]/.exec(src)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
  }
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

test('release membership comes from the tag: main-only evidence is not listed', () => {
  const pack = fakePack()
  try {
    const release = currentRelease()
    assert.deepEqual(releaseMembership(currentFacts().version, pack), release)
    assert.ok(release.paths.length > 0 && release.paths.length < capabilityEvidence().length)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('sync check fails when the pack checkout has no release tags at all', () => {
  const pack = fakePack({ tag: false })
  try {
    const run = check(pack)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /RELEASE-TAG-MISSING: no stable release tag at or below \S+ in the pack checkout/)
    assert.match(run.stderr, /fetch --depth 1 origin '\+refs\/tags\/v\*:refs\/tags\/v\*'/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('the release is the highest stable tag at or below the pack version; a pre-release tag never is', () => {
  const cases = [
    { name: 'tag exists', version: '4.0.0', tags: ['v3.4.0', 'v4.0.0'], want: { tag: 'v4.0.0', status: 'released' } },
    { name: 'bumped, unreleased', version: '4.0.0', tags: ['v3.3.1', 'v3.4.0'], want: { tag: 'v3.4.0', status: 'unreleased' } },
    { name: 'rc, rc tag exists', version: '4.0.0-rc.1', tags: ['v3.4.0', 'v4.0.0-rc.1'], want: { tag: 'v3.4.0', status: 'prerelease' } },
    { name: 'rc, no rc tag', version: '4.0.0-rc.2', tags: ['v3.4.0', 'v4.0.0-rc.1'], want: { tag: 'v3.4.0', status: 'prerelease' } },
    { name: 'higher tags ignored', version: '4.0.0', tags: ['v3.4.0', 'v4.0.1', 'v10.0.0'], want: { tag: 'v3.4.0', status: 'unreleased' } },
    { name: 'numeric order', version: '3.11.0', tags: ['v3.9.0', 'v3.10.0'], want: { tag: 'v3.10.0', status: 'unreleased' } },
  ]
  for (const { name, version, tags, want } of cases) {
    const pack = fakePack({ tags })
    try {
      assert.deepEqual(resolveRelease(version, pack), { ...want, packVersion: version }, name)
    } finally {
      fs.rmSync(pack, { recursive: true, force: true })
    }
  }
})

test('the release resolver fails closed on an invalid version or with only a pre-release tag', () => {
  const pack = fakePack({ tags: ['v4.0.0-rc.1'] })
  try {
    assert.match(resolveRelease('4.0.0-rc.1', pack).error, /^RELEASE-TAG-MISSING: no stable release tag at or below 4\.0\.0-rc\.1/)
    assert.match(resolveRelease('4.0.0', pack).error, /^RELEASE-TAG-MISSING/)
    for (const bad of ['4.0', '4.0.0-foo', '4.0.0-rc', 'v4.0.0', '', undefined, null]) {
      assert.match(resolveRelease(bad, pack).error, /^PACK-VERSION-INVALID/, String(bad))
      assert.equal(parsePackVersion(bad), null, String(bad))
    }
    assert.deepEqual(parsePackVersion('4.0.0-rc.1'), { core: [4, 0, 0], prerelease: 'rc.1' })
    assert.deepEqual(parsePackVersion('3.4.0'), { core: [3, 4, 0], prerelease: null })
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

/** Run the sync, then the check, in a scratch copy of the site against `pack`; return the generated release module. */
function syncInScratchSite(pack) {
  // realpath: the script only runs as a CLI when argv[1] equals its resolved module path.
  const site = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'site-copy-')))
  try {
    for (const dir of ['scripts', 'src']) fs.cpSync(path.join(root, dir), path.join(site, dir), { recursive: true })
    const run = (...args) =>
      spawnSync(process.execPath, [path.join(site, 'scripts/sync-catalog-counts.mjs'), ...args], {
        cwd: site,
        env: { PATH: process.env.PATH, AGENTIC_SWE_PACK: pack },
        encoding: 'utf8',
      })
    const sync = run()
    assert.equal(sync.status, 0, sync.stderr)
    assert.match(sync.stdout, /UPDATED: src\/data\/pack-release\.ts/, 'the sync did not run or wrote nothing')
    const recheck = run('--check')
    assert.equal(recheck.status, 0, recheck.stderr)
    return {
      release: currentRelease(fs.readFileSync(path.join(site, 'src/data/pack-release.ts'), 'utf8')),
      facts: fs.readFileSync(path.join(site, 'src/data/pack-facts.ts'), 'utf8'),
    }
  } finally {
    fs.rmSync(site, { recursive: true, force: true })
  }
}

test('a pack version bumped before its tag exists syncs to the last release, labelled unreleased', () => {
  const pack = fakePack({ version: '4.0.0', tags: [currentRelease().tag] })
  try {
    const { release, facts } = syncInScratchSite(pack)
    assert.equal(release.tag, currentRelease().tag)
    assert.equal(release.status, 'unreleased')
    assert.equal(release.packVersion, '4.0.0')
    assert.match(facts, /version: '4\.0\.0'/)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('an rc pack version syncs to the last stable release, labelled prerelease', () => {
  const pack = fakePack({ version: '4.0.0-rc.1', tags: [currentRelease().tag, 'v4.0.0-rc.1'] })
  try {
    const { release } = syncInScratchSite(pack)
    assert.equal(release.tag, currentRelease().tag)
    assert.equal(release.status, 'prerelease')
    assert.equal(release.packVersion, '4.0.0-rc.1')
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('once the tag exists the sync presents it as released', () => {
  const pack = fakePack({ version: '4.0.0', tags: [currentRelease().tag, 'v4.0.0-rc.1', 'v4.0.0'] })
  try {
    const { release } = syncInScratchSite(pack)
    assert.deepEqual([release.tag, release.status, release.packVersion], ['v4.0.0', 'released', '4.0.0'])
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
})

test('CI fetches every release tag, not only v<pack version>', () => {
  const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8')
  assert.match(ci, /fetch --depth 1 origin '\+refs\/tags\/v\*:refs\/tags\/v\*'/)
  assert.doesNotMatch(ci, /origin tag "v\$version"/)
})

test('sync check fails when an item moves into or out of the release', () => {
  const { paths } = currentRelease()
  const mainOnly = capabilityEvidence().filter((rel) => !paths.includes(rel))
  for (const released of [[...paths, mainOnly[0]], paths.slice(1)]) {
    const pack = fakePack({ released })
    try {
      const run = check(pack)
      assert.equal(run.status, 1)
      assert.match(run.stderr, /DRIFT: src\/data\/pack-release\.ts/)
    } finally {
      fs.rmSync(pack, { recursive: true, force: true })
    }
  }
})
