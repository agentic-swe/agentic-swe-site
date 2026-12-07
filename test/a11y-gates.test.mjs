/**
 * AE-042c. Markup scan of every public route, keyboard reachability of the
 * primary navigation, and the mobile / tablet / desktop CSS bands.
 * Broken internal links: test/sections.test.mjs.
 * Broken docs links: test/content-integrity.test.mjs.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { publicRoutes } from '../scripts/site-routes.mjs'
import { closeRenderer, decodeEntities, renderRoute, root } from './helpers/render.mjs'

after(closeRenderer)

function attr(attrs, name) {
  const match = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attrs)
  return match ? decodeEntities(match[1]) : null
}

function visibleText(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function accessibleName(attrs, inner) {
  return attr(attrs, 'aria-label') || attr(attrs, 'alt') || visibleText(inner)
}

/** Serious issues only: unnamed controls, images without alt, positive tabindex, duplicate ids. */
export function seriousViolations(html) {
  const issues = []
  for (const match of html.matchAll(/<img\b([^>]*)>/gi)) {
    if (attr(match[1], 'alt') == null) issues.push('img missing alt')
  }
  for (const name of ['a', 'button']) {
    const re = new RegExp(`<${name}\\b([^>]*)>([\\s\\S]*?)</${name}>`, 'gi')
    for (const match of html.matchAll(re)) {
      if (attr(match[1], 'aria-hidden') === 'true') continue
      if (!accessibleName(match[1], match[2])) issues.push(`${name} has no accessible name`)
    }
  }
  for (const match of html.matchAll(/\btabindex="(-?\d+)"/gi)) {
    if (Number(match[1]) > 0) issues.push(`tabindex ${match[1]}`)
  }
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
  const seen = new Set()
  for (const id of ids) {
    if (seen.has(id)) issues.push(`duplicate id ${id}`)
    seen.add(id)
  }
  return issues
}

test('the scan fails closed on unnamed controls, missing alt, a positive tabindex, and a duplicate id', () => {
  const issues = seriousViolations(
    '<img src="a.png"><a href="/x"></a><button type="button"></button><div id="a"></div><div id="a"></div><span tabindex="2"></span>',
  )
  for (const needle of ['img missing alt', 'a has no accessible name', 'button has no accessible name', 'tabindex 2', 'duplicate id a']) {
    assert.ok(issues.includes(needle), issues.join(', '))
  }
})

test('every public route has no serious accessibility violations', async () => {
  const failures = []
  for (const route of publicRoutes()) {
    const html = await renderRoute(route.path)
    const issues = seriousViolations(html)
    if (issues.length) failures.push(`${route.path}: ${issues.join('; ')}`)
  }
  assert.deepEqual(failures, [])
})

test('primary navigation is reachable from the keyboard on every public route', async () => {
  const failures = []
  for (const route of publicRoutes()) {
    const html = await renderRoute(route.path)
    if (!/<a\b[^>]*class="skip-link"[^>]*href="#main-content"/.test(html)) {
      failures.push(`${route.path}: missing skip link`)
    }
    const mains = [...html.matchAll(/\bid="main-content"/g)]
    if (mains.length !== 1) failures.push(`${route.path}: ${mains.length} #main-content`)
    const toggle = /<button\b([^>]*class="mobile-toggle"[^>]*)>/.exec(html)
    if (!toggle) failures.push(`${route.path}: missing menu button`)
    else {
      const attrs = toggle[1]
      if (attr(attrs, 'aria-expanded') == null) failures.push(`${route.path}: menu button missing aria-expanded`)
      if (attr(attrs, 'aria-controls') !== 'primary-menu') failures.push(`${route.path}: menu button missing aria-controls`)
      if (!attr(attrs, 'aria-label')) failures.push(`${route.path}: menu button missing aria-label`)
    }
    const nav = /<nav\b[^>]*aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/.exec(html)
    if (!nav) failures.push(`${route.path}: missing primary nav`)
    else if (!/<a\b[^>]*\bhref=/.test(nav[1])) failures.push(`${route.path}: primary nav has no links`)
  }
  assert.deepEqual(failures, [])
})

test('styles cover a phone, a tablet, and a desktop width', () => {
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8')
  assert.match(css, /@media \(max-width: 480px\)/, 'phone')
  assert.match(css, /@media \(max-width: 760px\)/, 'tablet')
  assert.match(css, /@media \(max-width: 1400px\)/, 'desktop')
  const shells = css.match(/\/\* responsive-shells \*\/[\s\S]*?\n\}/)
  assert.ok(shells, 'responsive shells missing')
  assert.doesNotMatch(shells[0], /@media/, 'desktop layout is the default, not a narrow query')
})
