import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { MemoryRouter } from 'react-router-dom'
import { htmlToLines } from '../scripts/site-text.mjs'
import { PACK_DOCS, packDocUrl, packFileUrl } from '../src/data/pack-docs.js'
import { closeRenderer, loadModule, renderRoute, renderToHtml, root } from './helpers/render.mjs'

after(closeRenderer)

const MAIN_BADGE = 'On main, not in a release yet'

const decode = (s) => s.replace(/&amp;/g, '&')
const hrefs = (html) => [...html.matchAll(/\bhref="([^"]+)"/g)].map((m) => decode(m[1]))
const items = (html) => [...html.matchAll(/<li class="ap__item">([\s\S]*?)<\/li>/g)].map((m) => m[1])

test('every enterprise item names its code and its tests, and links both', async () => {
  const { ENTERPRISE_CAPABILITIES } = await loadModule('/src/data/capabilities.ts')
  const html = await renderRoute('/enterprise')
  const text = htmlToLines(html).map((l) => l.line).join('\n')
  const links = hrefs(html)
  assert.ok(ENTERPRISE_CAPABILITIES.available.length >= 5)
  for (const item of ENTERPRISE_CAPABILITIES.available) {
    assert.ok(item.evidence && item.tests, `${item.label} needs evidence and tests`)
    assert.match(item.tests, /^test\/.+\.test\.js$/)
    assert.ok(text.includes(item.label), item.label)
    assert.ok(links.includes(packFileUrl(item.evidence)), `${item.label} evidence link`)
    assert.ok(links.includes(packFileUrl(item.tests)), `${item.label} tests link`)
  }
  for (const doc of [PACK_DOCS.tenancyAdr, PACK_DOCS.deploymentModes, PACK_DOCS.hostedMode]) {
    assert.ok(links.includes(packDocUrl(doc)), doc.path)
  }
})

test('managed and hybrid modes are Planned — not implemented, with no waitlist or pricing', async () => {
  const { ENTERPRISE_CAPABILITIES } = await loadModule('/src/data/capabilities.ts')
  const planned = ENTERPRISE_CAPABILITIES.planned.map((item) => `${item.label} ${item.detail ?? ''}`)
  assert.ok(planned.some((line) => /^Managed\b/.test(line)), 'managed is listed as Planned')
  assert.ok(planned.some((line) => /^Hybrid\b/.test(line)), 'hybrid is listed as Planned')
  for (const line of planned) assert.match(line, /Planned — not implemented/, line)
  for (const item of ENTERPRISE_CAPABILITIES.available) {
    assert.doesNotMatch(`${item.label} ${item.detail}`, /\bmanaged\b|\bhybrid\b/i, item.label)
  }

  const html = await renderRoute('/enterprise')
  assert.doesNotMatch(html, /<form\b|<input\b|mailto:/i)
  assert.doesNotMatch(html, /[$€£]\s?\d|\bper (seat|user|month)\b|\/mo\b/i)
  for (const { line } of htmlToLines(html)) {
    if (/waitlist|pricing|price|sales/i.test(line)) {
      assert.match(line, /\bno (waitlist|pricing|dates or pricing)|have no dates or pricing/i, line)
    }
  }
})

test('deployment-mode helpers read as library behaviour the engine does not apply, as the pack doc says', async () => {
  const { ENTERPRISE_CAPABILITIES } = await loadModule('/src/data/capabilities.ts')
  const helpers = ENTERPRISE_CAPABILITIES.available.filter((item) => item.evidence === 'scripts/lib/deployment/modes.cjs')
  assert.equal(helpers.length, 2, 'tenant store paths and the private-runner profile')
  for (const item of helpers) {
    assert.match(item.detail, /tested as library behaviour; the CLI and work engine do not apply it at runtime/, item.label)
    assert.match(item.detail, /\b(Enforce|Keep)\b[^.]*\b(runner|network|volume|OS user)\b/, `${item.label} names what the operator enforces`)
  }
  const hybrid = ENTERPRISE_CAPABILITIES.planned.find((item) => /^Hybrid\b/.test(item.label))
  assert.match(hybrid.detail, /^Planned — not implemented\./)
  assert.match(hybrid.detail, /tested as library behaviour against a stub remote only; the engine never contacts a remote/)

  const html = await renderRoute('/enterprise')
  const text = htmlToLines(html).map((l) => l.line).join('\n')
  assert.ok(text.includes('so the pack does not enforce them at runtime. Enforce the equivalent at your runner, host, and network.'))
  assert.ok(hrefs(html).includes(packFileUrl('test/deployment-modes-runtime-status.test.js')), 'links the runtime-status test')
  assert.ok(hrefs(html).includes(packDocUrl(PACK_DOCS.deploymentModes)), 'links the deployment-modes doc')
})

test('available items say when they are on main only, from the generated release list', async () => {
  const React = (await import('react')).default
  const { AvailablePlanned } = await loadModule('/src/components/AvailablePlanned.tsx')
  const capabilities = await loadModule('/src/data/capabilities.ts')
  const { PACK_RELEASE, isReleased } = await loadModule('/src/data/pack-release.ts')
  for (const name of ['ROADMAP_CAPABILITIES', 'SKILLS_CAPABILITIES', 'ENTERPRISE_CAPABILITIES']) {
    const set = capabilities[name]
    const html = await renderToHtml(React.createElement(AvailablePlanned, { id: 'x', title: name, ...set }))
    const text = htmlToLines(html).map((l) => l.line)
    assert.ok(text.includes(`Available now in Agentic SWE ${PACK_RELEASE.tag} unless marked as on main`), `${name} heading`)
    const rendered = items(html)
    assert.equal(rendered.length, set.available.length, name)
    set.available.forEach((item, i) => {
      assert.ok(item.evidence, `${name}: ${item.label} has no evidence`)
      assert.equal(rendered[i].includes(MAIN_BADGE), !isReleased(item.evidence), `${name}: ${item.label}`)
    })
  }
  const bare = await renderToHtml(
    React.createElement(AvailablePlanned, { id: 'y', title: 'Bare', available: [{ label: 'No evidence' }], planned: [] }),
  )
  assert.ok(items(bare)[0].includes(MAIN_BADGE), 'an item without evidence is never presented as released')
  assert.ok(!isReleased('scripts/lib/policy/org-rbac.cjs'), 'org RBAC is not in the release')
  assert.ok(isReleased('scripts/work-engine.cjs'), 'the work engine is in the release')
})

test('the Open Source page links the license, DCO, governance, support, and Code of Conduct', async () => {
  const { PLANNED_FOOTER } = await loadModule('/src/data/capabilities.ts')
  const html = await renderRoute('/open-source')
  const text = htmlToLines(html).map((l) => l.line).join('\n')
  const links = hrefs(html)
  for (const doc of ['license', 'notice', 'contributing', 'dco', 'governance', 'support', 'codeOfConduct', 'security']) {
    assert.ok(links.includes(packDocUrl(PACK_DOCS[doc])), doc)
  }
  assert.match(text, /open source under the MIT License/)
  assert.ok(text.includes(PLANNED_FOOTER), 'the §6.5 footer')
  assert.ok(text.includes('Licensing for any future modules has not been decided.'))
  assert.match(text, /process-level and opt-in/)
  assert.match(text, /not container isolation, and not VM isolation/)
  assert.ok(links.includes(packFileUrl('scripts/lib/tools/sandbox-profile.cjs')))
})

test('the licensing doc carries the future-modules line', async () => {
  const React = (await import('react')).default
  const { MarkdownBody } = await loadModule('/src/docs/MarkdownBody.tsx')
  const markdown = fs.readFileSync(path.join(root, 'src/content/docs/licensing.md'), 'utf8')
  const html = await renderToHtml(React.createElement(MemoryRouter, null, React.createElement(MarkdownBody, { markdown })))
  assert.ok(htmlToLines(html).some((l) => l.line === 'Licensing for any future modules has not been decided.'))
})
