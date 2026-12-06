import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { htmlToLines } from '../scripts/site-text.mjs'
import { parsePackVersion } from '../scripts/sync-catalog-counts.mjs'
import { DOCS_REF } from '../src/data/pack-docs.js'
import { closeRenderer, loadModule, renderRoute, root } from './helpers/render.mjs'

after(closeRenderer)

const GENERATED = new Set(['src/data/catalog-counts.ts', 'src/data/pack-facts.ts', 'src/data/pack-release.ts'])
const MARKER = /<!--\s*catalog-counts:start\s+kind=[\w-]+\s*-->[\s\S]*?<!--\s*catalog-counts:end\s*-->/g

function siteFiles(dir = 'src') {
  const out = []
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...siteFiles(rel))
    else if (/\.(?:ts|tsx|js|md|css)$/.test(entry.name) && !GENERATED.has(rel)) out.push(rel)
  }
  return out
}

async function facts() {
  const { PACK_FACTS, PACK_VERSION } = await loadModule('/src/data/pack-facts.ts')
  const { CATALOG_COUNTS } = await loadModule('/src/data/catalog-counts.ts')
  return { PACK_FACTS, PACK_VERSION, CATALOG_COUNTS }
}

/** Patterns that mean a generated fact was typed by hand. */
function driftPatterns({ PACK_VERSION, PACK_FACTS, CATALOG_COUNTS }) {
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return [
    ['pack version', new RegExp(`(?<![\\d.])v?${esc(PACK_VERSION)}(?!\\.?\\d)`)],
    ['catalog total', new RegExp(`\\b${CATALOG_COUNTS.total}\\+?\\s+(?:specialist|specialized|subagent|agent|prompt)`, 'i')],
    ['category count', new RegExp(`\\b${CATALOG_COUNTS.categories.length}\\s+categories\\b`, 'i')],
    ['skill count', new RegExp(`\\b${PACK_FACTS.skills.active}\\s+(?:first-party\\s+)?skills\\b`, 'i')],
  ]
}

test('generated modules say so and match the pinned docs ref', async () => {
  for (const rel of GENERATED) assert.match(fs.readFileSync(path.join(root, rel), 'utf8'), /DO NOT EDIT BY HAND/, rel)
  const { PACK_FACTS } = await facts()
  assert.equal(PACK_FACTS.ref, DOCS_REF, 'pack-facts.ts was generated from a different ref; run npm run sync:counts')
  assert.ok(parsePackVersion(PACK_FACTS.version), PACK_FACTS.version)
  const { PACK_RELEASE } = await loadModule('/src/data/pack-release.ts')
  assert.equal(PACK_RELEASE.packVersion, PACK_FACTS.version, 'pack-release.ts was generated for a different version; run npm run sync:counts')
  assert.match(PACK_RELEASE.tag, /^v\d+\.\d+\.\d+$/, 'the release tag is a stable tag')
  const expected = parsePackVersion(PACK_FACTS.version).prerelease
    ? 'prerelease'
    : PACK_RELEASE.tag === `v${PACK_FACTS.version}`
      ? 'released'
      : 'unreleased'
  assert.equal(PACK_RELEASE.status, expected)
})

test('the release label never calls a pre-release or an untagged version the release', async () => {
  const { releaseLabel } = await loadModule('/src/data/project-status.ts')
  assert.equal(releaseLabel({ packVersion: '3.4.0', status: 'released' }, 'main'), 'latest release, the pack version at main')
  assert.equal(
    releaseLabel({ packVersion: '4.0.0', status: 'unreleased' }, 'main'),
    'latest release; main is at v4.0.0, not released yet',
  )
  const rc = releaseLabel({ packVersion: '4.0.0-rc.1', status: 'prerelease' }, 'main')
  assert.equal(rc, 'latest stable release; main is at v4.0.0-rc.1, a pre-release')
})

test('pages that say "in version X" use the latest stable release tag', async () => {
  const { SOURCE_VERSION } = await loadModule('/src/data/project-status.ts')
  const { PACK_RELEASE } = await loadModule('/src/data/pack-release.ts')
  assert.equal(`v${SOURCE_VERSION}`, PACK_RELEASE.tag)
})

test('no source file or index.html hard-codes a generated version or count', async () => {
  const patterns = driftPatterns(await facts())
  const hits = []
  for (const rel of [...siteFiles(), 'index.html']) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8').replace(MARKER, '')
    text.split('\n').forEach((line, i) => {
      for (const [name, re] of patterns) if (re.test(line)) hits.push(`${rel}:${i + 1} ${name}: ${line.trim()}`)
    })
  }
  assert.deepEqual(hits, [], 'use the generated modules or a catalog-counts marker')
})

test('the drift scan catches a hand-typed version and count', async () => {
  const f = await facts()
  const [version, total, categories, skills] = driftPatterns(f).map(([, re]) => re)
  assert.ok(version.test(`Current pack ${f.PACK_VERSION}.`))
  assert.ok(!version.test(`Current pack ${f.PACK_VERSION}1.`))
  assert.ok(total.test(`${f.CATALOG_COUNTS.total} specialist prompts`))
  assert.ok(categories.test(`${f.CATALOG_COUNTS.categories.length} categories`))
  assert.ok(skills.test(`${f.PACK_FACTS.skills.active} first-party skills`))
})

test('the hero proof strip shows the generated values and links the pack at DOCS_REF', async () => {
  const { PACK_FACTS, CATALOG_COUNTS } = await facts()
  const { PACK_RELEASE } = await loadModule('/src/data/pack-release.ts')
  const { releaseLabel } = await loadModule('/src/data/project-status.ts')
  const html = await renderRoute('/')
  const strip = /<ul class="hero__proof"[\s\S]*?<\/ul>/.exec(html)?.[0]
  assert.ok(strip, 'proof strip not rendered')
  const text = htmlToLines(strip).map((l) => l.line)
  for (const value of [String(PACK_FACTS.tracks.length), String(CATALOG_COUNTS.total), String(PACK_FACTS.skills.active), PACK_RELEASE.tag]) {
    assert.ok(text.some((line) => line.startsWith(`${value} `)), `proof strip is missing ${value}`)
  }
  assert.ok(text.some((line) => line === `${PACK_RELEASE.tag} ${releaseLabel()}`), 'the version item labels the release tag')
  assert.ok(text.some((line) => line.includes(PACK_FACTS.receiptFixture)))
  const links = [...strip.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
  assert.equal(links.length, 5)
  for (const href of links) assert.ok(href.includes(`/agentic-swe/agentic-swe/`) && href.includes(`/${DOCS_REF}/`), href)
})
