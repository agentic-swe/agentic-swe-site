/**
 * Accessibility, keyboard, and viewport checks in a real browser over the
 * production build. Run with `npm run test:browser` (CI runs it after the build).
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { after, before, test } from 'node:test'
import axe from 'axe-core'
import { publicRoutes } from '../../scripts/site-routes.mjs'
import { NAV_COLLAPSE_MAX, VIEWPORTS, buildSite, gotoRoute, launchChrome, openPage, serve } from '../helpers/browser.mjs'
import { closeRenderer } from '../helpers/render.mjs'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
const BLOCKING = new Set(['serious', 'critical'])
const routes = publicRoutes()

let distDir
let site
let browser
const offsite = []

before(async () => {
  distDir = await buildSite()
  site = await serve(distDir)
  browser = await launchChrome()
})

after(async () => {
  await browser?.close()
  await site?.close()
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true })
  await closeRenderer()
})

async function withPage(viewport, fn) {
  const { page, context, errors } = await openPage(browser, site.origin, viewport, offsite)
  try {
    await fn(page)
  } finally {
    await context.close()
  }
  assert.deepEqual(errors, [], `uncaught page errors at ${viewport.name}`)
}

/** Serious and critical axe violations on the page as it is now, one line per node. */
async function blockingViolations(page, label) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: axe.source })
  const result = await page.evaluate(
    (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] }),
    AXE_TAGS,
  )
  return result.violations
    .filter((violation) => BLOCKING.has(violation.impact))
    .flatMap((violation) =>
      violation.nodes.map((node) => `${label}: ${violation.impact} ${violation.id} ${node.target.join(' ')}`),
    )
}

const viewport = (name) => VIEWPORTS.find((v) => v.name === name)
const HEADER_SETUP_TOGGLE = '.site-header .setup-split__toggle'

test('every route has no serious or critical axe violations at mobile, tablet, and desktop', async () => {
  const found = []
  for (const vp of VIEWPORTS) {
    await withPage(vp, async (page) => {
      for (const route of routes) {
        const response = await gotoRoute(page, site.origin, route.path)
        assert.equal(response.status(), 200, `${route.path} status`)
        found.push(...(await blockingViolations(page, `${vp.name} ${route.path}`)))
      }
    })
  }
  assert.deepEqual(found, [])
  assert.deepEqual(offsite, [], 'requests left the loopback server')
})

test('open menus, dialogs, and every installation tab have no serious or critical axe violations', async () => {
  const found = []
  await withPage(viewport('mobile'), async (page) => {
    await gotoRoute(page, site.origin, '/')
    await page.click('.mobile-toggle')
    await page.waitForSelector('#primary-menu.open')
    found.push(...(await blockingViolations(page, 'mobile menu')))
  })
  await withPage(viewport('desktop'), async (page) => {
    await gotoRoute(page, site.origin, '/')
    await page.click(HEADER_SETUP_TOGGLE)
    await page.waitForSelector('.site-header [role="menu"]')
    found.push(...(await blockingViolations(page, 'setup menu')))
    await page.keyboard.press('Escape')
    await page.click('.install-picker__tile')
    await page.waitForSelector('[role="dialog"]')
    found.push(...(await blockingViolations(page, 'install dialog')))
    await page.keyboard.press('Escape')

    await gotoRoute(page, site.origin, '/docs/installation')
    const tabs = await page.$$eval('[role="tab"]', (els) => els.map((el) => el.id))
    assert.ok(tabs.length >= 10, 'installation tabs')
    for (const id of tabs) {
      await page.click(`#${id}`)
      await page.waitForSelector(`#${id}[aria-selected="true"]`)
      found.push(...(await blockingViolations(page, `installation tab ${id}`)))
    }
  })
  assert.deepEqual(found, [])
})

/**
 * Press Tab until focus wraps, leaves the document, or `limit` presses. Each
 * stop records whether it shows a focus ring (WCAG 2.4.7) and whether another
 * element, such as the sticky header, hides all of it (WCAG 2.4.11).
 */
async function tabThrough(page, limit) {
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    document.activeElement?.blur()
  })
  const stops = []
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab')
    const stop = await page.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const el = document.activeElement
      if (!el || el === document.body) return null
      el.dataset.tabStop ??= String(document.querySelectorAll('[data-tab-stop]').length)
      const style = getComputedStyle(el)
      const ring = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none'
      const box = el.getClientRects()[0] ?? el.getBoundingClientRect()
      const inset = (lo, hi) => [lo + Math.min(4, (hi - lo) / 2), (lo + hi) / 2, hi - Math.min(4, (hi - lo) / 2)]
      const points = inset(box.left, box.right).flatMap((x) => inset(box.top, box.bottom).map((y) => [x, y]))
        .filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight)
      const shows = ([x, y]) => {
        const hit = document.elementFromPoint(x, y)
        return Boolean(hit && (hit === el || el.contains(hit) || hit.contains(el)))
      }
      const covered = points.length === 0 || !points.some(shows)
      const label = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.split(/\s+/)[0]}` : ''} "${(el.textContent ?? '').trim().slice(0, 40)}"`
      return { id: el.dataset.tabStop, label, ring, covered }
    })
    if (!stop || stops.some((s) => s.id === stop.id)) break
    stops.push(stop)
  }
  return stops
}

/** Rendered, enabled elements in the tab order: what a keyboard user must be able to reach. */
async function reachable(page) {
  return page.evaluate(() => {
    const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary, [tabindex]'
    return [...document.querySelectorAll(selector)]
      .filter((el) => el.tabIndex >= 0 && !el.closest('[inert], [hidden], [aria-hidden="true"]'))
      .filter((el) => el.checkVisibility({ visibilityProperty: true }))
      .filter((el) => el.matches('summary') || !el.closest('details:not([open])'))
      .map((el) => {
        el.dataset.mustReach = '1'
        return `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`
      })
  })
}

test('keyboard: Tab reaches every control on every route, each with a visible, unobscured focus ring, and no trap', async () => {
  const problems = []
  for (const vp of [viewport('mobile'), viewport('desktop')]) {
    await withPage(vp, async (page) => {
      for (const route of routes) {
        await gotoRoute(page, site.origin, route.path)
        const positive = await page.evaluate(() => [...document.querySelectorAll('[tabindex]')].filter((el) => el.tabIndex > 0).length)
        if (positive) problems.push(`${vp.name} ${route.path}: ${positive} positive tabindex`)
        const expected = await reachable(page)
        const stops = await tabThrough(page, expected.length + 10)
        const where = `${vp.name} ${route.path}`
        if (!stops[0]?.label.startsWith('a.skip-link')) problems.push(`${where}: first Tab is ${stops[0]?.label}, not the skip link`)
        for (const stop of stops) {
          if (!stop.ring) problems.push(`${where}: no focus ring on ${stop.label}`)
          if (stop.covered) problems.push(`${where}: focus hidden under another element at ${stop.label}`)
        }
        const missed = await page.evaluate(() =>
          [...document.querySelectorAll('[data-must-reach]:not([data-tab-stop])')].map(
            (el) => `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`,
          ),
        )
        for (const label of missed) problems.push(`${where}: Tab never reaches ${label}`)
        if (stops.length > expected.length) problems.push(`${where}: ${stops.length} stops for ${expected.length} controls`)
      }
    })
  }
  assert.deepEqual(problems, [])
})

test('keyboard: the skip link moves focus into the main content on every route', async () => {
  const problems = []
  await withPage(viewport('desktop'), async (page) => {
    for (const route of routes) {
      await gotoRoute(page, site.origin, route.path)
      await page.keyboard.press('Tab')
      const skip = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        const el = document.activeElement
        const rect = el.getBoundingClientRect()
        return { skip: el.classList.contains('skip-link'), visible: rect.top >= 0 && rect.bottom <= innerHeight && rect.height > 0 }
      })
      if (!skip.skip || !skip.visible) {
        problems.push(`${route.path}: skip link not focused and visible on first Tab`)
        continue
      }
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      const inMain = await page.evaluate(() => Boolean(document.activeElement?.closest('#main-content')))
      if (!inMain) problems.push(`${route.path}: Tab after the skip link lands outside #main-content`)
    }
  })
  assert.deepEqual(problems, [])
})

const expanded = (page, selector) => page.getAttribute(selector, 'aria-expanded')
const focusedLabel = (page) => page.evaluate(() => (document.activeElement?.textContent ?? '').trim())

test('keyboard: the mobile menu opens from the keyboard and following a link closes it', async () => {
  await withPage(viewport('mobile'), async (page) => {
    await gotoRoute(page, site.origin, '/')
    await page.focus('.mobile-toggle')
    assert.equal(await expanded(page, '.mobile-toggle'), 'false')
    assert.equal(await page.isVisible('#primary-menu a'), false, 'menu links hidden while closed')
    await page.keyboard.press('Enter')
    assert.equal(await expanded(page, '.mobile-toggle'), 'true')
    await page.keyboard.press('Tab')
    assert.equal(await focusedLabel(page), 'Home')
    await page.keyboard.press('Tab')
    assert.equal(await focusedLabel(page), 'Product')
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/product\/?$/)
    await page.waitForFunction(() => !document.querySelector('.route-loading'))
    assert.equal(await expanded(page, '.mobile-toggle'), 'false', 'menu closes after navigation')
  })
})

test('keyboard: the setup menu opens, moves with arrow keys, and Escape closes it and returns focus', async () => {
  await withPage(viewport('desktop'), async (page) => {
    await gotoRoute(page, site.origin, '/')
    const toggle = HEADER_SETUP_TOGGLE
    await page.focus(toggle)
    await page.keyboard.press('Enter')
    await page.waitForSelector('.site-header [role="menu"]')
    const first = await page.evaluate(() => document.activeElement?.getAttribute('role'))
    assert.equal(first, 'menuitem', 'opening the menu focuses an item')
    const start = await focusedLabel(page)
    await page.keyboard.press('ArrowDown')
    assert.notEqual(await focusedLabel(page), start, 'ArrowDown moves focus')
    await page.keyboard.press('End')
    const last = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.site-header [role="menuitem"]')]
      return items.at(-1) === document.activeElement
    })
    assert.ok(last, 'End focuses the last item')
    await page.keyboard.press('Escape')
    assert.equal(await page.isVisible('.site-header [role="menu"]'), false)
    assert.ok(await page.evaluate((sel) => document.activeElement === document.querySelector(sel), toggle), 'focus back on the toggle')
  })
})

test('keyboard: an install dialog opens from the keyboard, keeps Tab inside, and Escape returns focus', async () => {
  await withPage(viewport('desktop'), async (page) => {
    await gotoRoute(page, site.origin, '/')
    const tile = '.install-picker__tile'
    await page.focus(tile)
    await page.keyboard.press('Enter')
    await page.waitForSelector('[role="dialog"]')
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))
      assert.ok(inside, `Tab ${i + 1} left the dialog`)
    }
    await page.keyboard.press('Shift+Tab')
    assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), 'Shift+Tab stays inside')
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="dialog"]', { state: 'detached' })
    assert.ok(await page.evaluate((sel) => document.activeElement === document.querySelector(sel), tile), 'focus back on the opener')
  })
})

test('no route scrolls sideways or clips its heading at mobile, tablet, and desktop; navigation fits each width', async () => {
  const problems = []
  for (const vp of VIEWPORTS) {
    await withPage(vp, async (page) => {
      for (const route of routes) {
        await gotoRoute(page, site.origin, route.path)
        problems.push(...(await layoutProblems(page, vp, `${vp.name} ${route.path}`)))
      }
    })
  }
  assert.deepEqual(problems, [])
})

async function layoutProblems(page, vp, where) {
  const problems = []
  const layout = await page.evaluate(() => {
    const doc = document.documentElement
    const h1 = document.querySelector('#main-content h1')
    const h1Rect = h1?.getBoundingClientRect()
    const toggle = document.querySelector('.mobile-toggle')
    const links = [...document.querySelectorAll('#primary-menu > a')]
    const shown = (el) => Boolean(el?.checkVisibility({ visibilityProperty: true }))
    return {
      scrollWidth: doc.scrollWidth,
      width: doc.clientWidth,
      h1: Boolean(h1),
      h1Clipped: h1 ? h1.scrollWidth > h1.clientWidth + 1 || h1Rect.left < -1 || h1Rect.right > doc.clientWidth + 1 : false,
      toggle: shown(toggle),
      linksShown: links.filter(shown).length,
      linksTotal: links.length,
      navRight: Math.max(0, ...links.filter(shown).map((el) => el.getBoundingClientRect().right)),
    }
  })
  if (layout.scrollWidth > layout.width + 1) problems.push(`${where}: page is ${layout.scrollWidth}px wide in a ${layout.width}px viewport`)
  if (!layout.h1) problems.push(`${where}: no h1 in main`)
  if (layout.h1Clipped) problems.push(`${where}: h1 is clipped`)
  if (vp.width <= NAV_COLLAPSE_MAX) {
    if (!layout.toggle) problems.push(`${where}: menu toggle hidden`)
    if (layout.linksShown) problems.push(`${where}: ${layout.linksShown} nav links shown with the menu closed`)
  } else {
    if (layout.toggle) problems.push(`${where}: menu toggle shown at a desktop width`)
    if (layout.linksShown !== layout.linksTotal) problems.push(`${where}: ${layout.linksShown}/${layout.linksTotal} nav links shown`)
    if (layout.navRight > layout.width + 1) problems.push(`${where}: nav overflows to ${layout.navRight}px`)
  }
  return problems
}

const BROKEN_FIXTURE = `<!doctype html><html lang="en"><head><title>fixture</title>
<style>
  body { margin: 0; font: 16px sans-serif; background: #111; color: #eee; }
  header { position: fixed; top: 0; left: 0; right: 0; height: 120px; background: #000; z-index: 9; }
  .faint { color: #333; }
  .no-ring:focus { outline: none; }
  .under { position: absolute; top: 20px; left: 20px; }
  .wide { width: 2000px; }
  pre { width: 120px; overflow: auto; }
</style></head><body>
<header><a class="mobile-toggle" href="#m">Menu</a></header>
<main id="main-content">
  <a class="under" href="#u">Under the header</a>
  <div style="height: 200px"></div>
  <h1 class="faint">Low contrast heading</h1>
  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">
  <pre>a very long line that has to scroll sideways inside a narrow box</pre>
  <a class="no-ring" href="#r">No focus ring</a>
  <span tabindex="3">Positive tabindex</span>
  <details><summary>More</summary><a href="#d">Inside closed details</a></details>
  <div class="wide">Too wide</div>
</main></body></html>`

test('the checks catch known failures on a fixture page', async () => {
  await withPage(viewport('mobile'), async (page) => {
    await page.setContent(BROKEN_FIXTURE)
    const axeIds = (await blockingViolations(page, 'fixture')).map((line) => line.split(' ')[2])
    for (const id of ['color-contrast', 'image-alt', 'scrollable-region-focusable']) assert.ok(axeIds.includes(id), `axe reports ${id}`)

    const expected = await reachable(page)
    assert.ok(!expected.some((label) => label.includes('Inside closed details')), 'closed details content is not required')
    assert.ok(expected.some((label) => label.includes('More')), 'the summary is required')
    const stops = await tabThrough(page, expected.length + 10)
    assert.equal(stops[0].label.includes('Positive tabindex'), true, 'positive tabindex jumps the order')
    assert.equal(stops.find((s) => s.label.includes('No focus ring')).ring, false, 'a removed focus ring is caught')
    assert.equal(stops.find((s) => s.label.includes('Under the header')).covered, true, 'focus under a fixed header is caught')
    assert.equal(stops.find((s) => s.label.includes('More')).covered, false)

    const layout = await layoutProblems(page, viewport('mobile'), 'fixture')
    assert.ok(layout.some((p) => p.includes('px wide in a 375px viewport')), 'sideways scroll is caught')
  })
})
