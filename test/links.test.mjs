/**
 * Link check over every rendered public route, offline. Internal links must
 * reach a registered route and, with a fragment, an element with that id.
 * Links into the pack repository must name a path the sync check verifies
 * against the pack checkout at DOCS_REF (`sync:counts:check` in CI), so a
 * docs link that is not checked there fails here.
 */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { publicRoutes } from '../scripts/site-routes.mjs'
import { linkedPackPaths, markdownPackPaths } from '../scripts/sync-catalog-counts.mjs'
import { closeRenderer, decodeEntities, hrefs, loadModule, renderLoadedRoute } from './helpers/render.mjs'

/** Generated next to the route pages; test/emit-route-pages.test.mjs checks they are written. */
const GENERATED = new Set(['/sitemap.xml', '/rss.xml'])

const pages = new Map()
let PACK_REPO
let DOCS_REF

/** Installation guide tabs: the URL hash selects one, and only the selected tab's content renders. */
const HASH_TAB = /\bid="install-tab-([a-z0-9-]+)"/g

before(async () => {
  ;({ PACK_REPO, DOCS_REF } = await loadModule('/src/data/pack-docs.js'))
  for (const route of publicRoutes()) pages.set(route.path, await renderLoadedRoute(route.path))
  for (const [routePath, html] of [...pages]) {
    for (const m of html.matchAll(HASH_TAB)) pages.set(`${routePath}#${m[1]}`, await renderLoadedRoute(`${routePath}#${m[1]}`))
  }
})

after(closeRenderer)

const normalize = (target) => (target.length > 1 ? target.replace(/\/$/, '') : target)
const ids = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => decodeEntities(m[1])))
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** True when the page rendered at `#fragment` (key `path#fragment`) shows the tab that hash names as selected. */
function selectsTab(pageMap, target, fragment) {
  const state = pageMap.get(`${target}#${fragment}`)
  if (!state) return false
  return [...state.matchAll(/<[a-z]+\b[^>]*>/g)].some(
    ([tag]) => new RegExp(`\\sid="[^"]*-${escape(fragment)}"`).test(tag) && /\saria-selected="true"/.test(tag),
  )
}

/**
 * Internal hrefs whose route or fragment target is missing. Keys are route
 * paths, plus `path#hash` for a page state a hash selects.
 */
export function brokenInternal(pageMap) {
  const idCache = new Map()
  const idsOf = (routePath) => {
    if (!idCache.has(routePath)) idCache.set(routePath, ids(pageMap.get(routePath)))
    return idCache.get(routePath)
  }
  const broken = []
  for (const [source, html] of pageMap) {
    const routePath = source.split('#', 1)[0]
    for (const href of hrefs(html)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) continue
      const hash = href.indexOf('#')
      const target = normalize((hash === -1 ? href : href.slice(0, hash)).split('?', 1)[0] || routePath)
      const fragment = hash === -1 ? '' : decodeURIComponent(href.slice(hash + 1))
      if (!target.startsWith('/')) {
        broken.push(`${source} → ${href} (relative link)`)
        continue
      }
      if (GENERATED.has(target)) continue
      // A same-page #fragment resolves in the page state it appears in (a heading hash keeps the selected tab).
      const scope = href.startsWith('#') ? source : target
      if (!pageMap.has(target)) broken.push(`${source} → ${href} (no such route)`)
      else if (fragment && !idsOf(scope).has(fragment) && !selectsTab(pageMap, target, fragment)) {
        broken.push(`${source} → ${href} (no #${fragment} on ${target})`)
      }
    }
  }
  return [...new Set(broken)]
}

/** Pack blob/tree links whose path the sync check does not verify, or that use another ref. */
export function uncheckedPackLinks(pageMap, { repo, ref, checked }) {
  const prefix = `${repo}/`
  const known = new Set(checked)
  const out = []
  for (const [routePath, html] of pageMap) {
    for (const href of hrefs(html)) {
      if (!href.startsWith(prefix)) continue
      const m = /^(blob|tree)\/([^/]+)\/([^#?]*)/.exec(href.slice(prefix.length))
      if (!m) continue
      const rel = decodeURIComponent(m[3]).replace(/\/+$/, '')
      if (decodeURIComponent(m[2]) !== ref) out.push(`${routePath} → ${href} (ref ${m[2]}, not ${ref})`)
      else if (!known.has(rel)) out.push(`${routePath} → ${rel} (not verified against the pack)`)
    }
  }
  return out
}

test('every route renders its loaded content, and every installation tab is checked', () => {
  const routes = [...pages.keys()].filter((key) => !key.includes('#'))
  assert.equal(routes.length, publicRoutes().length)
  for (const [key, html] of pages) assert.doesNotMatch(html, /class="route-loading"/, `${key} rendered its loading state`)
  const tabs = [...pages.keys()].filter((key) => key.startsWith('/docs/installation#'))
  assert.ok(tabs.length >= 10, `installation tabs checked: ${tabs.join(', ')}`)
  for (const key of tabs) assert.ok(selectsTab(pages, '/docs/installation', key.split('#')[1]), `${key} renders its tab`)
})

test('no internal link is broken: every route exists and every #fragment has its target id', () => {
  const fragments = [...pages.values()].flatMap((html) => hrefs(html).filter((h) => h.includes('#') && !/^[a-z]+:/i.test(h)))
  assert.ok(fragments.length > 20, 'fragment links were found')
  assert.deepEqual(brokenInternal(pages), [])
})

test('every docs link into the pack repository names a path verified against the pack at DOCS_REF', () => {
  const packLinks = [...pages.values()].flatMap((html) => hrefs(html).filter((h) => h.startsWith(`${PACK_REPO}/blob/`) || h.startsWith(`${PACK_REPO}/tree/`)))
  assert.ok(packLinks.length > 20, 'pack links were found')
  assert.deepEqual(uncheckedPackLinks(pages, { repo: PACK_REPO, ref: DOCS_REF, checked: linkedPackPaths() }), [])
})

test('the link checks catch a missing route, a missing fragment, a relative link, and unchecked pack paths', () => {
  const fixture = new Map([
    ['/', '<main id="main-content"><a href="/a#top">ok</a><a href="#nope">x</a><a href="/missing">x</a><a href="docs/x">x</a><a href="/rss.xml">feed</a><a href="/t#two">tab</a><a href="/t#three">no tab</a></main>'],
    ['/a', '<h2 id="top">A</h2><a href="/#main-content">home</a><a href="https://example.com/#x">out</a>'],
    ['/t', '<button role="tab" id="install-tab-one" aria-selected="true"></button><button role="tab" id="install-tab-two" aria-selected="false"></button>'],
    ['/t#two', '<button role="tab" id="install-tab-one" aria-selected="false"></button><button role="tab" id="install-tab-two" aria-selected="true"></button><a href="/gone">x</a><h3 id="in-two">h</h3><a href="#in-two">ok</a><a href="/t#in-two">x</a>'],
  ])
  assert.deepEqual(brokenInternal(fixture), [
    '/ → #nope (no #nope on /)',
    '/ → /missing (no such route)',
    '/ → docs/x (relative link)',
    '/ → /t#three (no #three on /t)',
    '/t#two → /gone (no such route)',
    '/t#two → /t#in-two (no #in-two on /t)',
  ])
  const repo = 'https://github.com/o/r'
  const packFixture = new Map([
    ['/', `<a href="${repo}/blob/main/docs/a.md#h">a</a><a href="${repo}/tree/main/dir/">d</a><a href="${repo}/blob/main/gone.md">g</a><a href="${repo}/blob/v1/docs/a.md">old</a><a href="${repo}/issues">i</a>`],
  ])
  assert.deepEqual(uncheckedPackLinks(packFixture, { repo, ref: 'main', checked: ['docs/a.md', 'dir'] }), [
    '/ → gone.md (not verified against the pack)',
    `/ → ${repo}/blob/v1/docs/a.md (ref v1, not main)`,
  ])
})

test('pack links in mirrored markdown are verified the way the docs renderer rewrites them', () => {
  const md = [
    '[demo](https://github.com/agentic-swe/agentic-swe/tree/main/examples/demo/)',
    '[ci](https://github.com/agentic-swe/agentic-swe/blob/main/.github/workflows/ci.yml#L3)',
    '[doc](https://github.com/agentic-swe/agentic-swe/blob/main/docs/usage.md)',
    '[script](../scripts/x.cjs) [deep](../../config/y.json#k) [sibling](usage.md) [up-md](../README.md)',
    '[ext](https://example.com/agentic-swe/agentic-swe/blob/main/z.js)',
  ].join('\n')
  assert.deepEqual([...markdownPackPaths(md)].sort(), ['.github/workflows/ci.yml', 'config/y.json', 'examples/demo', 'scripts/x.cjs'])
  const all = linkedPackPaths()
  for (const rel of ['examples/golden-path-demo', '.github/workflows/ci.yml']) assert.ok(all.includes(rel), rel)
})
