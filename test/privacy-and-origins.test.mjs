import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { build } from 'vite'
import { emitDistRoutePages } from '../scripts/emit-route-pages.mjs'
import { SITE_ORIGIN } from '../scripts/site-routes.mjs'
import { htmlToLines } from '../scripts/site-text.mjs'
import { cssFindings, htmlFindings, isSameOrigin, scriptFindings, thirdPartyFindings } from '../scripts/third-party-check.mjs'
import { closeRenderer, hrefs, renderRoute, root } from './helpers/render.mjs'

const BASE = '/agentic-swe/'
let distDir

/** A production build with the Pages base, plus the emitted route pages, in a temp dir. */
before(async () => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-built-'))
  await build({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    base: BASE,
    logLevel: 'silent',
    build: { outDir: distDir, emptyOutDir: true },
  })
  emitDistRoutePages({ distDir, base: BASE })
})

after(async () => {
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true })
  await closeRenderer()
})

function builtFiles(ext) {
  return fs.readdirSync(distDir, { recursive: true }).filter((rel) => rel.endsWith(ext)).map((rel) => path.join(distDir, rel))
}

test('the built site loads every script, stylesheet, font, and image from its own origin', () => {
  assert.ok(builtFiles('.html').length > 40, 'route pages were not emitted')
  assert.ok(builtFiles('.js').length > 0 && builtFiles('.css').length > 0)
  assert.deepEqual(thirdPartyFindings(distDir, { origin: SITE_ORIGIN }), [])
  for (const file of builtFiles('.html')) {
    const html = fs.readFileSync(file, 'utf8')
    for (const m of html.matchAll(/<(?:script|link)\b[^>]*\s(?:src|href)="([^"]+)"/g)) {
      assert.ok(m[1].startsWith(BASE) || m[1].startsWith(`${SITE_ORIGIN}${BASE}`), `${path.relative(distDir, file)}: ${m[1]}`)
    }
  }
})

test('the built output has no analytics globals, cookies, beacons, or font services', () => {
  const text = [...builtFiles('.html'), ...builtFiles('.js'), ...builtFiles('.css')].map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  for (const re of [/fonts\.(?:googleapis|gstatic)\.com/, /@font-face/, /document\.cookie/, /navigator\.sendBeacon/, /\bgtag\s*\(/, /dataLayer/, /plausible/i, /\b_paq\b/, /posthog/i]) {
    assert.doesNotMatch(text, re)
  }
})

test('the checker flags third-party loads, forms, and trackers, and allows same-origin and outbound links', () => {
  const origin = SITE_ORIGIN
  const bad = [
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link rel="stylesheet" href="https://cdn.example.com/x.css">',
    '<script src="https://cdn.example.com/a.js"></script>',
    '<script src="//cdn.example.com/a.js"></script>',
    '<img src="https://img.example.com/p.png">',
    '<img srcset="/a.png 1x, https://img.example.com/b.png 2x">',
    '<iframe src="https://www.youtube.com/embed/x"></iframe>',
    '<video poster="https://img.example.com/p.jpg"></video>',
    '<form action="/x"><input name="email"></form>',
    '<script>window.dataLayer = window.dataLayer || []</script>',
    '<div style="background:url(https://img.example.com/bg.png)"></div>',
  ]
  for (const html of bad) assert.ok(htmlFindings(html, { file: 'x.html', origin }).length > 0, html)
  const fine = [
    `<link rel="canonical" href="${origin}${BASE}">`,
    `<link rel="stylesheet" href="${BASE}assets/index.css">`,
    '<script type="module" src="/agentic-swe/assets/index.js"></script>',
    `<meta property="og:image" content="${origin}${BASE}media/social.png">`,
    '<img src="data:image/png;base64,AAAA">',
    '<a href="https://github.com/agentic-swe/agentic-swe" target="_blank" rel="noopener noreferrer">GitHub</a>',
  ]
  for (const html of fine) assert.deepEqual(htmlFindings(html, { file: 'x.html', origin }), [], html)

  for (const css of [
    "@import url('https://fonts.googleapis.com/css2?family=Sora');",
    '@import "https://cdn.example.com/x.css";',
    'a{background:url("https://img.example.com/bg.png")}',
    '@font-face{src:url(https://fonts.gstatic.com/s/x.woff2)}',
  ]) {
    assert.ok(cssFindings(css, { file: 'x.css', origin }).length > 0, css)
  }
  assert.deepEqual(cssFindings('a{background:url(./bg.png)} b{background:url(data:image/png;base64,AA)}', { file: 'x.css', origin }), [])

  for (const js of [
    "fetch('https://plausible.io/api/event',{method:'POST'})",
    's.src="https://cdn.example.com/tag.js"',
    "import('https://esm.sh/x')",
    'gtag("config","G-XXXX")',
    'window._paq=window._paq||[]',
    'document.cookie="a=b"',
    'navigator.sendBeacon(u,d)',
    'new WebSocket("wss://example.com/s")',
  ]) {
    assert.ok(scriptFindings(js, { file: 'x.js', origin }).length > 0, js)
  }
  for (const js of [
    "import('./HomePage-abc.js')",
    'const cmd=`curl -fsSL https://raw.githubusercontent.com/agentic-swe/agentic-swe/main/install.sh | bash`',
    'fetch(e.href,n)',
    'e.src=n.src',
  ]) {
    assert.deepEqual(scriptFindings(js, { file: 'x.js', origin }), [], js)
  }

  assert.equal(isSameOrigin(`${origin}.evil.com/x`, origin), false)
  assert.equal(isSameOrigin('javascript:alert(1)', origin), false)
})

test('the checker fails a directory with nothing to check', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'site-empty-'))
  try {
    assert.equal(thirdPartyFindings(empty, { origin: SITE_ORIGIN }).length, 1)
  } finally {
    fs.rmSync(empty, { recursive: true, force: true })
  }
})

test('fonts are a system font stack: no font links in index.html and no webfont names in the CSS variables', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.doesNotMatch(index, /fonts\.|preconnect|\.woff2?\b/)
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8')
  assert.doesNotMatch(css, /@font-face|@import/)
  for (const name of ['display', 'body', 'mono']) {
    const value = new RegExp(`--font-${name}:\\s*([^;]+);`).exec(css)?.[1]
    assert.ok(value, `--font-${name}`)
    assert.match(value, /^(?:system-ui|ui-monospace)\b/, `--font-${name} starts with a system font`)
    assert.doesNotMatch(value, /Sora|IBM Plex|JetBrains|Inter\b/, `--font-${name}`)
  }
})

test('the privacy page states no tracking, no cookies, no CLI telemetry, and what basic analytics means', async () => {
  const html = await renderRoute('/privacy')
  const text = htmlToLines(html).map((l) => l.line).join('\n')
  for (const phrase of [
    'This site has no tracking.',
    'It sets no cookies, loads no third-party scripts, fonts, or stylesheets, and has no forms.',
    'The Agentic SWE command-line tool sends no telemetry.',
    'The pack has no telemetry: no install ping and no usage reporting.',
    'they stay off until you turn them on',
    'GitHub traffic',
    'npm downloads',
    'Install-harness reports',
    'Text uses your system fonts.',
  ]) {
    assert.ok(text.includes(phrase), phrase)
  }
  assert.ok(hrefs(html).includes('/docs/privacy'), 'links what the pack stores locally')
  const home = await renderRoute('/')
  assert.ok(hrefs(home).includes('/privacy'), 'the footer links the privacy page')
})

test('the privacy page discloses the only browser storage the site uses', async () => {
  const setup = fs.readFileSync(path.join(root, 'src/components/SetupButton.tsx'), 'utf8')
  const key = /HOST_STORAGE_KEY = '([^']+)'/.exec(setup)?.[1]
  assert.ok(key, 'SetupButton storage key')
  const text = htmlToLines(await renderRoute('/privacy')).map((l) => l.line).join('\n')
  assert.ok(text.includes(key), `privacy page names the ${key} local storage key`)

  const uses = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(rel)
      else if (/\.(?:ts|tsx|js)$/.test(entry.name)) {
        const src = fs.readFileSync(path.join(root, rel), 'utf8')
        for (const m of src.matchAll(/\b(?:localStorage|sessionStorage|indexedDB|document\.cookie|caches\.open|serviceWorker)\b/g)) uses.push(`${rel}: ${m[0]}`)
      }
    }
  }
  walk('src')
  assert.ok(uses.length > 0 && uses.every((u) => u.startsWith('src/components/SetupButton.tsx: localStorage')), uses.join('\n'))
})
