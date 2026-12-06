import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { RULES, lintLine } from '../scripts/claims-rules.mjs'
import { SITE_CLAIM_EXEMPTIONS, applyExemptions, formatFindings, headUnits, lintUnits } from '../scripts/site-claims.mjs'
import { publicRoutes } from '../scripts/site-routes.mjs'
import { htmlToLines } from '../scripts/site-text.mjs'
import { closeRenderer, loadModule, renderRoute, renderToHtml, root } from './helpers/render.mjs'

after(closeRenderer)

/** One failing and one passing example per rule, from the pack's docs/claims-register.json. */
const REGISTER_EXAMPLES = {
  unlimited: ['Unlimited skills for every repo.', 'Direction (not a capability): One Dev Model. Unlimited Skills. Autonomous Agents.'],
  'autonomous-capability': ['An open-source autonomous SWE pipeline.', 'A fail-closed eval gate blocks autonomous use of unevaluated skills.'],
  'absolute-guarantee': ['Nothing ships without a person.', 'approval-wait requires a human approval record.'],
  'performance-number': ['Cuts token use by 40%.', 'Cost-attributed decisions.'],
  'sandbox-overclaim': ['Every run executes in an isolated container.', 'Planned: sandboxed execution environments for verification'],
  'managed-plane': ['Run it on our managed control plane.', 'Managed and hybrid modes: Planned — not implemented.'],
  'autoeng-unlabelled': ['AutoEng runs your agents.', 'Direction: AutoEng, built on the open-source Agentic SWE engine.'],
  'stale-catalog-count': ['135+ specialist agents (generated total 138)', '138 specialist prompts'],
}

const catalogTotal = async () => (await loadModule('/src/data/catalog-counts.ts')).CATALOG_TOTAL

test('the mirrored rules are the pack rule set and catch each register example in rendered HTML', async () => {
  assert.deepEqual(Object.keys(RULES).sort(), Object.keys(REGISTER_EXAMPLES).sort())
  for (const [rule, [fails, passes]] of Object.entries(REGISTER_EXAMPLES)) {
    const ctx = (line) => ({ line, heading: '', generatedBlock: false, catalogTotal: 138 })
    assert.ok(lintLine(ctx(fails)).some((f) => f.rule === rule), `${rule} missed: ${fails}`)
    assert.ok(!lintLine(ctx(passes)).some((f) => f.rule === rule), `${rule} flagged: ${passes}`)
    const html = `<main><section><h2>Example</h2><p>${fails.replace(/&/g, '&amp;')}</p></section></main>`
    const found = lintUnits(htmlToLines(html), { source: 'fixture', catalogTotal: 138 })
    assert.ok(found.some((f) => f.rule === rule), `${rule} missed after HTML extraction`)
  }
})

test('extraction keeps heading scope, splits blocks, and reads aria-label and alt text', () => {
  const lines = htmlToLines(
    '<main><section><h2>Planned</h2><p>Sandboxed <strong>execution</strong> environments</p></section>' +
      '<p>After the section</p><button aria-label="Pause the reel">x</button><img alt="Logo &amp; mark"></main>',
  )
  assert.deepEqual(lines.find((l) => l.line === 'Sandboxed execution environments'), {
    line: 'Sandboxed execution environments',
    heading: 'Planned',
  })
  assert.equal(lines.find((l) => l.line === 'After the section').heading, '')
  assert.ok(lines.some((l) => l.line === 'Pause the reel'))
  assert.ok(lines.some((l) => l.line === 'Logo & mark'))
  const unlabelled = lintUnits([{ line: 'Every run executes in an isolated container.', heading: '' }], {
    source: 'x',
    catalogTotal: 138,
  })
  assert.equal(unlabelled.length, 1)
})

test('exemptions are exact, scoped to one route, and fail when stale', () => {
  const finding = { source: '/a', rule: 'unlimited', line: 'Unlimited skills', heading: '' }
  const exemption = { rule: 'unlimited', source: '/a', text: 'Unlimited skills', reason: 'test' }
  assert.deepEqual(applyExemptions([finding], [exemption]), { violations: [], unused: [] })
  assert.equal(applyExemptions([{ ...finding, source: '/b' }], [exemption]).violations.length, 1)
  assert.deepEqual(applyExemptions([], [exemption]).unused, [exemption])
  for (const ex of SITE_CLAIM_EXEMPTIONS) assert.ok(ex.reason.length > 20, `exemption without a reason: ${ex.text}`)
})

test('every rendered public route, its metadata, index.html, and every docs and blog markdown file pass the claims rules', async () => {
  const total = await catalogTotal()
  const findings = []
  const React = (await import('react')).default
  const { MemoryRouter } = await import('react-router-dom')
  const { MarkdownBody } = await loadModule('/src/docs/MarkdownBody.tsx')
  const docsDir = path.join(root, 'src/content/docs')
  const docs = fs.readdirSync(docsDir, { recursive: true }).filter((f) => f.endsWith('.md'))
  assert.ok(docs.length >= 30, `only ${docs.length} docs found`)
  for (const rel of docs) {
    const markdown = fs.readFileSync(path.join(docsDir, rel), 'utf8')
    const html = await renderToHtml(React.createElement(MemoryRouter, null, React.createElement(MarkdownBody, { markdown })))
    assert.ok(htmlToLines(html).length > 0, `${rel} rendered no text`)
    findings.push(...lintUnits(htmlToLines(html), { source: `src/content/docs/${rel}`, catalogTotal: total }))
  }
  const blogDir = path.join(root, 'src/content/blog')
  const posts = fs.readdirSync(blogDir).filter((f) => f.endsWith('.md'))
  assert.ok(posts.length > 0, 'no blog posts found')
  for (const rel of posts) {
    const markdown = fs.readFileSync(path.join(blogDir, rel), 'utf8')
    const html = await renderToHtml(React.createElement(MemoryRouter, null, React.createElement(MarkdownBody, { markdown })))
    findings.push(...lintUnits(htmlToLines(html), { source: `src/content/blog/${rel}`, catalogTotal: total }))
  }
  for (const route of publicRoutes()) {
    const html = await renderRoute(route.path)
    const units = [
      ...htmlToLines(html),
      { line: route.title, heading: '' },
      { line: route.description, heading: '' },
    ]
    findings.push(...lintUnits(units, { source: route.path, catalogTotal: total }))
  }
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  findings.push(...lintUnits(headUnits(indexHtml), { source: 'index.html', catalogTotal: total }))
  findings.push(...lintUnits(htmlToLines(indexHtml), { source: 'index.html', catalogTotal: total }))

  const { violations, unused } = applyExemptions(findings)
  assert.equal(violations.length, 0, `claims violations:\n${formatFindings(violations)}`)
  assert.deepEqual(unused, [], 'stale claims exemption')
})

test('the home page carries the approved hero and pillars, and no AutoEng or vision line', async () => {
  const html = await renderRoute('/')
  const text = htmlToLines(html).map((l) => l.line)
  const { HERO, PILLARS, LEARNING } = await loadModule('/src/data/positioning.ts')
  assert.ok(text.includes(HERO.headline), 'headline')
  assert.ok(text.includes(HERO.subhead), 'subhead')
  const actions = /<div class="hero__actions">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? ''
  const ctas = [...actions.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].trim())
  assert.deepEqual(ctas, ['Install Agentic SWE', 'See a real receipt', 'Read the roadmap'])
  for (const pillar of PILLARS) {
    assert.ok(text.includes(pillar.title), pillar.title)
    assert.ok(text.includes(pillar.guard), `${pillar.title} wording guard`)
  }
  assert.ok(text.includes(LEARNING.title))
  assert.ok(/TypeSafe Jev/.test(PILLARS.at(-1).guard) && /embeddings/.test(PILLARS.at(-1).guard))
  assert.doesNotMatch(html, /AutoEng|Unlimited Skills/i)
  assert.doesNotMatch(html, /showreel/i, 'the showreel video bakes in token figures')
})

test('the Planned component output passes the claims rules on its own', async () => {
  const React = (await import('react')).default
  const { AvailablePlanned } = await loadModule('/src/components/AvailablePlanned.tsx')
  const { ROADMAP_CAPABILITIES } = await loadModule('/src/data/capabilities.ts')
  const html = await renderToHtml(React.createElement(AvailablePlanned, { id: 'x', title: 'Roadmap', ...ROADMAP_CAPABILITIES }))
  const findings = lintUnits(htmlToLines(html), { source: 'AvailablePlanned', catalogTotal: await catalogTotal() })
  assert.deepEqual(findings, [])
})
