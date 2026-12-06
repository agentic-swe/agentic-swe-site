import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import React from 'react'
import { parseLegacyRedirects, publicRoutes, readRegistrySource } from '../scripts/site-routes.mjs'
import { DOCS_REF, PACK_REPO, packFileUrl } from '../src/data/pack-docs.js'
import { MARKETING_ROUTES } from '../src/seo/marketing-routes.js'
import { closeRenderer, decodeEntities, firstText, hrefs, loadModule, renderRoute, renderToHtml, root } from './helpers/render.mjs'

after(closeRenderer)

const SECTIONS = [
  ['Home', '/'],
  ['Product', '/product'],
  ['How It Works', '/guide'],
  ['Skills', '/skills'],
  ['Open Source', '/open-source'],
  ['Documentation', '/documentation'],
  ['Roadmap', '/roadmap'],
  ['Enterprise', '/enterprise'],
  ['Community', '/community'],
  ['GitHub', PACK_REPO],
]

function primaryNav(html) {
  const m = /<nav\b[^>]*aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/.exec(html)
  assert.ok(m, 'primary navigation not rendered')
  return [...m[1].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
    .map(([, attrs, inner]) => ({
      href: decodeEntities(/\bhref="([^"]*)"/.exec(attrs)?.[1] ?? ''),
      attrs,
      label: decodeEntities(inner.replace(/<[^>]+>/g, '')).trim(),
    }))
    .filter((link) => !link.attrs.includes('class="logo"'))
}

const knownPaths = () => {
  const known = new Set(publicRoutes().map((route) => route.path))
  for (const redirect of parseLegacyRedirects(readRegistrySource())) known.add(redirect.from)
  return known
}

test('top navigation lists the ten sections in order, GitHub as the external pack repo', async () => {
  const nav = primaryNav(await renderRoute('/'))
  assert.deepEqual(nav.map((link) => [link.label, link.href]), SECTIONS)
  const known = knownPaths()
  for (const link of nav.slice(0, -1)) {
    assert.ok(known.has(link.href), `${link.label} → ${link.href} is not a registered route`)
  }
  const github = nav.at(-1)
  assert.match(github.attrs, /target="_blank"/)
  assert.match(github.attrs, /rel="noopener noreferrer"/)
})

test('every section route renders its own page with the matching nav item active', async () => {
  const homeTitle = firstText(await renderRoute('/'), 'h1')
  for (const [label, routePath] of SECTIONS.slice(0, -1)) {
    const html = await renderRoute(routePath)
    assert.ok(MARKETING_ROUTES.some((route) => route.path === routePath), `${routePath} has no route metadata`)
    assert.match(html, /<main id="main-content"/, `${routePath} rendered no main landmark`)
    assert.doesNotMatch(html, /Loading interface/, `${routePath} rendered the loading fallback`)
    const active = primaryNav(html).filter((link) => /aria-current="page"/.test(link.attrs))
    assert.deepEqual(active.map((link) => link.label), [label], `${routePath} active nav item`)
    const title = firstText(html, 'h1')
    assert.ok(title, `${routePath} has no h1`)
    if (routePath !== '/') assert.notEqual(title, homeTitle, `${routePath} fell back to the home page`)
  }
})

test('Available now / Planned component renders both columns', async () => {
  const { AvailablePlanned } = await loadModule('/src/components/AvailablePlanned.tsx')
  const { PLANNED_FOOTER } = await loadModule('/src/data/capabilities.ts')
  const html = await renderToHtml(
    React.createElement(AvailablePlanned, {
      id: 'demo',
      title: 'Demo status',
      available: [{ label: 'Shipped thing', detail: 'Works today.', evidence: 'scripts/work-engine.cjs' }],
      planned: [{ label: 'Future thing' }],
    }),
  )
  const available = /class="ap__col ap__col--available">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? ''
  const planned = /class="ap__col ap__col--planned">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? ''
  assert.match(available, /Available now/)
  assert.match(available, /Shipped thing/)
  assert.doesNotMatch(available, /Future thing/)
  assert.ok(hrefs(available).includes(packFileUrl('scripts/work-engine.cjs')), 'evidence link missing')
  assert.match(planned, /<h3[^>]*>Planned/)
  assert.match(planned, /Future thing/)
  assert.match(planned, /class="ap__badge">Planned</)
  assert.doesNotMatch(planned, /Shipped thing/)
  assert.ok(decodeEntities(html).includes(PLANNED_FOOTER), 'released-vs-roadmap footer missing')

  const empty = await renderToHtml(
    React.createElement(AvailablePlanned, { id: 'empty', title: 'Empty', available: [], planned: [] }),
  )
  assert.match(empty, /ap__col--available[\s\S]*class="ap__empty"/)
  assert.match(empty, /ap__col--planned[\s\S]*class="ap__empty"/)
})

test('capability pages list capabilities through the component', async () => {
  for (const routePath of ['/skills', '/roadmap', '/enterprise']) {
    const html = await renderRoute(routePath)
    assert.match(html, /class="ap__col ap__col--available"/, `${routePath} available column`)
    assert.match(html, /class="ap__col ap__col--planned"/, `${routePath} planned column`)
  }
})

test('no rendered page links an internal route that does not exist', async () => {
  const known = knownPaths()
  const broken = []
  for (const route of publicRoutes()) {
    const html = await renderRoute(route.path)
    for (const href of hrefs(html)) {
      if (!href.startsWith('/') || href.startsWith('//')) continue
      const target = href.split('#', 1)[0].split('?', 1)[0]
      // Generated by writeRoutePages; test/emit-route-pages.test.mjs checks both are written.
      if (!target || target === '/sitemap.xml' || target === '/rss.xml') continue
      const normalized = target.length > 1 ? target.replace(/\/$/, '') : target
      if (!known.has(normalized)) broken.push(`${route.path} → ${href}`)
    }
  }
  assert.deepEqual(broken, [])
})

test('pack repository links use the single docs ref', async () => {
  const source = fs.readFileSync(path.join(root, 'src/data/pack-docs.js'), 'utf8')
  assert.match(source, /export const DOCS_REF = 'main'/)
  assert.match(source, /4\.0\.0/, 'pack-docs.js must document the switch to the release tag')

  const { pinPackRef } = await loadModule('/src/docs/resolveDocHref.ts')
  assert.equal(pinPackRef(`${PACK_REPO}/blob/main/docs/roadmap.md`), packFileUrl('docs/roadmap.md'))
  assert.equal(pinPackRef('https://example.com/blob/main/x'), 'https://example.com/blob/main/x')

  const pinned = new RegExp(`^${PACK_REPO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(?:blob|tree)/([^/#?]+)`)
  const wrong = []
  for (const route of publicRoutes()) {
    for (const href of hrefs(await renderRoute(route.path))) {
      const m = pinned.exec(href)
      if (m && m[1] !== encodeURIComponent(DOCS_REF)) wrong.push(`${route.path} → ${href}`)
    }
  }
  assert.deepEqual(wrong, [])
})
