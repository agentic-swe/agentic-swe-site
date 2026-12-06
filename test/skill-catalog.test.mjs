import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { validateSchema } from '../scripts/json-schema-lite.mjs'
import { lintUnits } from '../scripts/site-claims.mjs'
import { htmlToLines } from '../scripts/site-text.mjs'
import { VENDORED, catalogErrors, syncFromPack, validateFiles } from '../scripts/sync-skill-catalog.mjs'
import { DOCS_REF, PACK_SECURITY_ADVISORY_URL, packFileUrl } from '../src/data/pack-docs.js'
import { MARKETING_ROUTES } from '../src/seo/marketing-routes.js'
import { closeRenderer, decodeEntities, firstText, hrefs, loadModule, renderRoute, renderToHtml, root } from './helpers/render.mjs'

after(closeRenderer)

const FIXTURES = path.join(root, 'test/fixtures/skill-catalog')
const readJson = (abs) => JSON.parse(fs.readFileSync(abs, 'utf8'))
const fixture = (name) => readJson(path.join(FIXTURES, name))
const vendored = (i) => path.join(root, VENDORED[i].site)
const schema = () => readJson(vendored(1))
const clone = (value) => structuredClone(value)

const catalogModule = () => loadModule('/src/data/skill-catalog.ts')

async function renderCatalog(catalog, url = '/skills/catalog') {
  const { SkillCatalogPage } = await loadModule('/src/pages/SkillCatalogPage.tsx')
  return renderToHtml(
    React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(SkillCatalogPage, { catalog })),
  )
}

const renderedNames = (html) => [...html.matchAll(/<article\b[^>]*\bdata-skill="([^"]+)"/g)].map((m) => m[1])
const renderedCounts = (html) =>
  Object.fromEntries([...html.matchAll(/data-count="(\w+)">(\d+)</g)].map((m) => [m[1], Number(m[2])]))
const shownCount = (html) => Number(/data-shown="[^"]*">(\d+)</.exec(html)?.[1])

function article(html, name) {
  const m = new RegExp(`<article\\b[^>]*\\bdata-skill="${name}"[^>]*>([\\s\\S]*?)</article>`).exec(html)
  assert.ok(m, `${name} not rendered`)
  return decodeEntities(m[1].replace(/<!-- -->/g, ''))
}

test('the vendored catalog is valid against the vendored schema and its counts match its entries', () => {
  assert.deepEqual(validateFiles(), [])
  const catalog = readJson(vendored(0))
  assert.equal(catalog.generator, 'scripts/skill-catalog.cjs')
  assert.equal(catalog.visibility, 'public')
  assert.ok(catalog.skills.length > 0)
  assert.deepEqual(validateFiles(path.join(FIXTURES, 'catalog.json')), [], 'the fixture must be a valid catalog')
})

test('a catalog that does not match the schema fails validation, and the build runs that validation first', () => {
  const base = fixture('catalog.json')
  const cases = [
    ['catalog_version', (c) => { c.catalog_version = 3 }, /\$\.catalog_version: must equal 2/],
    ['extra property', (c) => { c.skills[0].stars = 5 }, /unexpected property "stars"/],
    ['bad digest', (c) => { c.skills[0].digest = 'abc' }, /\$\.skills\[0\]\.digest: does not match/],
    ['missing maintainer', (c) => { delete c.skills[0].maintainer }, /missing required "maintainer"/],
    ['unknown state', (c) => { c.skills[0].state = 'hidden' }, /\$\.skills\[0\]\.state: must be one of/],
    ['no versions', (c) => { c.skills[0].versions = [] }, /fewer than 1 items/],
    ['tag present without commit', (c) => { c.skills[1].provenance.git.commit = null }, /oneOf/],
    ['counts drift', (c) => { c.counts.active += 1 }, /^COUNTS: counts\.active/],
    ['duplicate name', (c) => { c.skills[1].name = c.skills[0].name }, /^DUPLICATE:/],
  ]
  for (const [name, mutate, expected] of cases) {
    const bad = clone(base)
    mutate(bad)
    const errors = catalogErrors(bad, schema())
    assert.ok(errors.some((e) => expected.test(e)), `${name}: ${errors.join(' | ') || 'no errors'}`)
  }
  assert.throws(() => validateSchema({ type: 'object', patternProperties: {} }, {}), /unsupported schema keyword "patternProperties"/)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-catalog-bad-'))
  try {
    const bad = clone(base)
    bad.skills[0].validation.status = 'great'
    fs.writeFileSync(path.join(tmp, 'skills.json'), JSON.stringify(bad))
    const run = spawnSync(process.execPath, ['scripts/sync-skill-catalog.mjs', '--validate', '--catalog', path.join(tmp, 'skills.json')], {
      cwd: root,
      env: { PATH: process.env.PATH },
      encoding: 'utf8',
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /validation\.status: must be one of/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  const { scripts } = readJson(path.join(root, 'package.json'))
  assert.match(scripts.build, /^node scripts\/sync-skill-catalog\.mjs --validate && /, 'build must validate the catalog before compiling')
  assert.match(scripts['sync:counts:check'], /node scripts\/sync-skill-catalog\.mjs --check/, 'CI drift check must cover the catalog')
})

test('private, org, and team entries and versions are never shown', async () => {
  const leaky = fixture('non-public.json')
  const hidden = leaky.skills.filter((s) => s.visibility !== 'public').map((s) => s.name)
  assert.deepEqual(hidden.sort(), ['secret-org-skill', 'secret-private-skill', 'secret-team-skill'])
  assert.ok(catalogErrors(leaky, schema()).some((e) => e.startsWith('NON-PUBLIC:')), 'validation must reject it before render')

  const { publicSkills } = await catalogModule()
  const visible = publicSkills(leaky)
  assert.ok(visible.every((s) => s.visibility === 'public' && s.versions.every((v) => v.visibility === 'public')))
  assert.equal(visible.filter((s) => hidden.includes(s.name)).length, 0)
  assert.deepEqual(visible.find((s) => s.name === 'fixture-mixed-versions').versions.map((v) => v.version), ['1.0.0'])
  const pointsAtHidden = clone(leaky)
  const mixed = pointsAtHidden.skills.find((s) => s.name === 'fixture-mixed-versions')
  mixed.current_version = '1.1.0-secret'
  assert.equal(publicSkills(pointsAtHidden).some((s) => s.name === 'fixture-mixed-versions'), false, 'current version is not public')
  mixed.current_version = '1.0.0'
  mixed.provenance.version = '1.1.0-secret'
  assert.equal(publicSkills(pointsAtHidden).some((s) => s.name === 'fixture-mixed-versions'), false, 'provenance version is not public')

  const html = await renderCatalog(leaky)
  assert.equal(renderedNames(html).filter((name) => hidden.includes(name)).length, 0)
  assert.doesNotMatch(html, /secret|SECRET/)
  assert.equal(shownCount(html), visible.length)
  assert.equal(renderedCounts(html).skills, visible.length)

  const onlyPrivate = { ...clone(leaky), skills: leaky.skills.filter((s) => hidden.includes(s.name)) }
  const none = await renderCatalog(onlyPrivate)
  assert.equal(renderedNames(none).length, 0)
  assert.equal(renderedCounts(none).skills, 0)
  assert.match(none, /No skill matches these filters\./)
})

test('the page renders only from the catalog JSON, and its counts come from that data', async () => {
  const data = fs.readFileSync(path.join(root, 'src/data/skill-catalog.ts'), 'utf8')
  assert.deepEqual([...data.matchAll(/^import\b.*$/gm)].map((m) => m[0]), ["import catalogSource from './skill-catalog/skills.json?raw'"])
  const page = fs.readFileSync(path.join(root, 'src/pages/SkillCatalogPage.tsx'), 'utf8')
  const dataImports = [...page.matchAll(/from '(\.\.\/data\/[^']+)'/g)].map((m) => m[1]).sort()
  assert.deepEqual(dataImports, ['../data/pack-docs.js', '../data/skill-catalog'])
  for (const source of [data, page]) assert.doesNotMatch(source, /\bfetch\(|XMLHttpRequest|WebSocket|EventSource/)

  const hardCoded = /\b\d+\s+(?:public\s+|active\s+|first-party\s+)?skills?\b|data-count="\w+">\d/i
  assert.ok(hardCoded.test('10 public skills') && hardCoded.test('data-count="skills">10'), 'scan must catch a typed count')
  for (const [rel, source] of [['src/data/skill-catalog.ts', data], ['src/pages/SkillCatalogPage.tsx', page]]) {
    source.split('\n').forEach((line, i) => assert.doesNotMatch(line, hardCoded, `${rel}:${i + 1} hard-codes a count`))
  }

  const { SKILL_CATALOG, publicSkills, skillCounts } = await catalogModule()
  assert.deepEqual(SKILL_CATALOG, readJson(vendored(0)))
  const live = renderedCounts(await renderRoute('/skills/catalog'))
  assert.deepEqual(live, SKILL_CATALOG.counts, 'rendered counts differ from the catalog JSON counts')
  assert.deepEqual(live, skillCounts(publicSkills(SKILL_CATALOG)))

  const f = fixture('catalog.json')
  assert.notDeepEqual(f.counts, SKILL_CATALOG.counts, 'the fixture needs different counts to catch a hard-coded number')
  assert.deepEqual(renderedCounts(await renderCatalog(f)), f.counts)
})

test('each entry shows version history, validation status, maintainer, digest, origin, and revoked state', async () => {
  const f = fixture('catalog.json')
  const html = await renderCatalog(f)
  assert.deepEqual(renderedNames(html), f.skills.map((s) => s.name))
  for (const skill of f.skills) {
    const body = article(html, skill.name)
    assert.ok(body.includes(skill.maintainer), `${skill.name} maintainer`)
    assert.match(body, new RegExp(`data-validation="${skill.validation.status}"`), `${skill.name} validation status`)
    assert.ok(body.includes(`sha256:${skill.provenance.content_digest.value}`), `${skill.name} content digest`)
    assert.ok(body.includes(skill.provenance.content_digest.recomputed_from), `${skill.name} digest source`)
    assert.match(body, /<dt>Origin<\/dt><dd>(First-party|Third-party|Generated|Unknown)/, `${skill.name} origin`)
    assert.ok(body.includes(skill.provenance.git.tag), `${skill.name} tag`)
    const rows = [...body.matchAll(/<tr data-version="([^"]+)">([\s\S]*?)<\/tr>/g)]
    assert.deepEqual(rows.map((r) => r[1]), skill.versions.map((v) => v.version), `${skill.name} version history`)
    for (const [i, version] of skill.versions.entries()) assert.ok(rows[i][2].includes(version.digest))
    const revoked = /data-revoked="(\w+)"/.exec(body)?.[1]
    const expected = skill.state === 'revoked' ? 'yes' : skill.versions.some((v) => v.state === 'revoked') ? 'some' : 'no'
    assert.equal(revoked, expected, `${skill.name} revoked state`)
  }
  const lint = article(html, 'fixture-lint-runner')
  assert.match(lint, /<th scope="row">1\.0\.0<\/th><td>Revoked<\/td>/)
  assert.ok(lint.includes('Verified approval: https://github.com/agentic-swe/agentic-swe/pull/900'))
  assert.ok(lint.includes(`at commit ${'c'.repeat(40)}`))
  const bad = article(html, 'fixture-bad-uploader')
  assert.match(bad, /Revoked\. Do not install this skill/)
  assert.ok(bad.includes('None: every version is revoked'))
  assert.ok(bad.includes('Required but not verified (APPROVAL_REF_UNVERIFIED)'))
  assert.ok(article(html, 'fixture-api-helper').includes('derived from VoltAgent/awesome-claude-code-subagents (MIT); attribution in NOTICE'))
  assert.doesNotMatch(article(html, 'fixture-api-helper'), /Revoked\. Do not install/)
})

test('search and filters by name, category, validation status, origin, and revoked state run in the page', async () => {
  const { publicSkills, filterSkills, filterFromParams, paramsFromFilter } = await catalogModule()
  const entries = publicSkills(fixture('catalog.json'))
  const names = (filter) =>
    filterSkills(entries, { q: '', kind: '', validation: '', origin: '', state: '', ...filter }).map((s) => s.name)
  assert.equal(names({}).length, entries.length)
  assert.deepEqual(names({ q: 'LINT' }), ['fixture-lint-runner'])
  assert.deepEqual(names({ q: 'formats  old' }), ['fixture-old-formatter'])
  assert.deepEqual(names({ kind: 'subagent' }), ['fixture-api-helper'])
  assert.deepEqual(names({ validation: 'failed' }), ['fixture-bad-uploader'])
  assert.deepEqual(names({ origin: 'third-party' }), ['fixture-lint-runner', 'fixture-bad-uploader'])
  assert.deepEqual(names({ state: 'revoked' }), ['fixture-bad-uploader'])
  assert.deepEqual(names({ origin: 'third-party', state: 'active' }), ['fixture-lint-runner'])
  assert.deepEqual(names({ q: 'nothing-like-this' }), [])

  const filter = filterFromParams(new URLSearchParams('q=lint&origin=third-party&unused=x'))
  assert.deepEqual(filter, { q: 'lint', kind: '', validation: '', origin: 'third-party', state: '' })
  assert.equal(paramsFromFilter(filter).toString(), 'q=lint&origin=third-party')
  const typing = filterFromParams(paramsFromFilter({ ...filter, q: 'fixture ' }))
  assert.equal(typing.q, 'fixture ', 'the search box must keep a typed space between words')
  assert.deepEqual(names({ q: ' lint ' }), ['fixture-lint-runner'])

  const f = fixture('catalog.json')
  const revoked = await renderCatalog(f, '/skills/catalog?origin=third-party&state=revoked')
  assert.deepEqual(renderedNames(revoked), ['fixture-bad-uploader'])
  assert.equal(shownCount(revoked), 1)
  assert.match(revoked, /<option value="revoked" selected="">Revoked<\/option>/)
  assert.match(revoked, /Clear filters/)
  const searched = await renderCatalog(f, '/skills/catalog?q=uploads')
  assert.deepEqual(renderedNames(searched), ['fixture-bad-uploader'])
  assert.match(searched, /<input[^>]*id="skill-q"[^>]*value="uploads"/)
  const empty = await renderCatalog(f, '/skills/catalog?kind=no-such-kind')
  assert.equal(renderedNames(empty).length, 0)
  assert.match(empty, /No skill matches these filters\./)
  assert.match(empty, /<option value="no-such-kind" selected="">no-such-kind<\/option>/, 'an unknown URL value must show as selected, not as All')
  const all = await renderCatalog(f)
  assert.doesNotMatch(all, /Clear filters/)
  for (const id of ['skill-q', 'skill-kind', 'skill-validation', 'skill-origin', 'skill-state']) {
    assert.match(all, new RegExp(`<label for="${id}">`), `${id} has no label`)
  }
})

test('filter options are the schema enums', async () => {
  const { SKILL_STATES, VALIDATION_STATUSES, SKILL_ORIGINS } = await catalogModule()
  const defs = schema().definitions
  assert.deepEqual([...SKILL_STATES], defs.state.enum)
  assert.deepEqual([...VALIDATION_STATUSES], defs.validationStatus.enum)
  assert.deepEqual([...SKILL_ORIGINS], defs.entry.properties.origin.enum)
})

test('the page links the contribution guide and the private security report path', async () => {
  const links = hrefs(await renderRoute('/skills/catalog'))
  for (const href of [
    packFileUrl('docs/skill-contribution.md'),
    packFileUrl('docs/skill-contribution.md', '#reporting-a-malicious-or-vulnerable-skill'),
    packFileUrl('SECURITY.md', '#skills'),
    PACK_SECURITY_ADVISORY_URL,
    packFileUrl('docs/catalog/skills.json'),
    packFileUrl('schemas/skill-catalog.schema.json'),
  ]) {
    assert.ok(links.includes(href), `missing link ${href}`)
  }
  assert.ok(links.every((href) => !href.includes('/blob/') || href.includes(`/blob/${DOCS_REF}/`)))
})

test('the catalog route is registered, linked from Skills, and passes the claims rules with fixture data', async () => {
  const route = MARKETING_ROUTES.find((r) => r.path === '/skills/catalog')
  assert.ok(route && route.title.endsWith(' · Agentic SWE') && route.description.length > 20)
  const html = await renderRoute('/skills/catalog')
  assert.equal(firstText(html, 'h1'), 'Skill catalog')
  assert.match(html, /aria-current="page"[^>]*>Skills</)
  assert.ok(hrefs(await renderRoute('/skills')).includes('/skills/catalog'))
  const { CATALOG_TOTAL } = await loadModule('/src/data/catalog-counts.ts')
  for (const name of ['catalog.json', 'non-public.json']) {
    const findings = lintUnits(htmlToLines(await renderCatalog(fixture(name))), { source: name, catalogTotal: CATALOG_TOTAL })
    assert.deepEqual(findings, [])
  }
})

/** A pack checkout at `branch` holding the given catalog and schema bytes. */
function fakePack({ catalog = fs.readFileSync(vendored(0)), schemaBytes = fs.readFileSync(vendored(1)), branch = DOCS_REF, omit } = {}) {
  const pack = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-catalog-pack-'))
  for (const [file, bytes] of [[VENDORED[0], catalog], [VENDORED[1], schemaBytes]]) {
    if (file.pack === omit) continue
    fs.mkdirSync(path.dirname(path.join(pack, file.pack)), { recursive: true })
    fs.writeFileSync(path.join(pack, file.pack), bytes)
  }
  const git = (...args) => assert.equal(spawnSync('git', ['-C', pack, ...args], { encoding: 'utf8' }).status, 0, `git ${args[0]}`)
  git('init', '-q', '-b', branch)
  git('add', '-A')
  git('-c', 'user.name=site-test', '-c', 'user.email=site-test@example.invalid', 'commit', '-q', '-m', 'fake pack')
  return pack
}

function withPack(opts, fn) {
  const pack = fakePack(opts)
  try {
    return fn(pack)
  } finally {
    fs.rmSync(pack, { recursive: true, force: true })
  }
}

test('the sync check passes against the pinned pack and fails on drift, schema mismatch, a missing file, or another ref', () => {
  withPack({}, (pack) => {
    assert.deepEqual(syncFromPack(pack, { check: true }), { errors: [], warnings: [], drift: [], updated: [] })
  })
  withPack({ catalog: `${fs.readFileSync(vendored(0), 'utf8')}\n` }, (pack) => {
    const result = syncFromPack(pack, { check: true })
    assert.deepEqual(result.drift, [VENDORED[0].site])
    const run = spawnSync(process.execPath, ['scripts/sync-skill-catalog.mjs', '--check'], {
      cwd: root,
      env: { PATH: process.env.PATH, AGENTIC_SWE_PACK: pack },
      encoding: 'utf8',
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /DRIFT: src\/data\/skill-catalog\/skills\.json/)
  })
  const invalid = clone(readJson(vendored(0)))
  invalid.skills[0].visibility = 'org'
  withPack({ catalog: JSON.stringify(invalid) }, (pack) => {
    const { errors } = syncFromPack(pack, { check: true })
    assert.ok(errors.some((e) => e.startsWith('SCHEMA:')) && errors.some((e) => e.startsWith('NON-PUBLIC:')), errors.join(' | '))
  })
  withPack({ omit: VENDORED[1].pack }, (pack) => {
    assert.deepEqual(syncFromPack(pack, { check: true }).errors, [`MISSING-IN-PACK: ${VENDORED[1].pack} (under ${pack})`])
  })
  withPack({ branch: 'some-other-branch' }, (pack) => {
    assert.ok(syncFromPack(pack, { check: true }).errors.some((e) => e.startsWith('REF-MISMATCH')))
  })
})

test('sync copies the pack files byte for byte and writes nothing when the pack catalog is invalid', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-catalog-site-'))
  try {
    withPack({}, (pack) => {
      const result = syncFromPack(pack, { siteRoot: site })
      assert.deepEqual(result.updated, VENDORED.map((f) => f.site))
      for (const [i, file] of VENDORED.entries()) {
        assert.ok(fs.readFileSync(path.join(site, file.site)).equals(fs.readFileSync(vendored(i))))
      }
    })
    const invalid = clone(readJson(vendored(0)))
    invalid.counts.skills += 1
    fs.rmSync(path.join(site, 'src'), { recursive: true })
    withPack({ catalog: JSON.stringify(invalid) }, (pack) => {
      const result = syncFromPack(pack, { siteRoot: site })
      assert.ok(result.errors.some((e) => e.startsWith('COUNTS:')))
      assert.deepEqual(result.updated, [])
      assert.equal(fs.existsSync(path.join(site, 'src')), false)
    })
  } finally {
    fs.rmSync(site, { recursive: true, force: true })
  }
})
