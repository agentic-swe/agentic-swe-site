import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, test } from 'node:test'
import { renderRss } from '../scripts/emit-route-pages.mjs'
import { BLOG_POSTS, SITE_ORIGIN, publicRoutes } from '../scripts/site-routes.mjs'
import { htmlToLines } from '../scripts/site-text.mjs'
import { closeRenderer, hrefs, loadModule, renderRoute, renderToHtml, root } from './helpers/render.mjs'

after(closeRenderer)

const blogDir = path.join(root, 'src/content/blog')

test('every registered post has markdown and every markdown file is registered', () => {
  const slugs = BLOG_POSTS.map((post) => post.slug)
  assert.ok(slugs.length > 0)
  assert.equal(new Set(slugs).size, slugs.length, 'duplicate blog slug')
  const files = fs.readdirSync(blogDir).filter((name) => name.endsWith('.md'))
  assert.deepEqual(
    files.map((name) => name.replace(/\.md$/, '')).sort(),
    [...slugs].sort(),
  )
  for (const post of BLOG_POSTS) {
    assert.match(post.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, post.slug)
    assert.match(post.date, /^\d{4}-\d{2}-\d{2}$/, post.slug)
    assert.equal(new Date(`${post.date}T00:00:00Z`).toISOString().slice(0, 10), post.date, post.slug)
    assert.ok(post.title.trim(), post.slug)
    assert.ok(post.description.length > 20, post.slug)
  }
  const dates = BLOG_POSTS.map((post) => post.date)
  assert.deepEqual(dates, [...dates].sort().reverse(), 'BLOG_POSTS is newest first')
})

test('site links in blog posts point at registered routes', () => {
  const routePaths = new Set(publicRoutes().map((route) => route.path))
  const failures = []
  for (const name of fs.readdirSync(blogDir).filter((file) => file.endsWith('.md'))) {
    const source = fs.readFileSync(path.join(blogDir, name), 'utf8')
    for (const match of source.matchAll(/\[[^\]]*]\(([^)]+)\)/g)) {
      const target = match[1].trim().split('#', 1)[0].split('?', 1)[0]
      if (!target.startsWith('/')) continue
      const normalized = target.length > 1 ? target.replace(/\/$/, '') : target
      if (!routePaths.has(normalized)) failures.push(`${name} → unknown route ${target}`)
    }
  }
  assert.deepEqual(failures, [])
})

test('the blog listing links every post, newest first, with its date and the RSS feed', async () => {
  const html = await renderRoute('/blog')
  const links = hrefs(html)
  const postLinks = links.filter((href) => /^\/blog\/[^/]+$/.test(href))
  assert.deepEqual(postLinks, BLOG_POSTS.map((post) => `/blog/${post.slug}`))
  const text = htmlToLines(html).map((l) => l.line)
  const { formatPostDate } = await loadModule('/src/blog/format.ts')
  for (const post of BLOG_POSTS) {
    assert.ok(text.includes(post.title), post.title)
    assert.ok(html.includes(`dateTime="${post.date}"`) || html.includes(`datetime="${post.date}"`), post.date)
    assert.ok(text.some((line) => line.includes(formatPostDate(post.date))), formatPostDate(post.date))
  }
  assert.ok(links.some((href) => href.endsWith('rss.xml')), 'listing links the feed')
  assert.match(html, /<h1[^>]*>Blog<\/h1>/)
})

test('a post page has route metadata, a breadcrumb, and renders its markdown', async () => {
  const { routeForPath, blogRoute } = await loadModule('/src/seo/public-routes.ts')
  const { BlogPostView } = await loadModule('/src/pages/BlogPostPage.tsx')
  const { formatPostDate } = await loadModule('/src/blog/format.ts')
  const React = (await import('react')).default
  const { MemoryRouter } = await import('react-router-dom')
  const routePaths = new Set(publicRoutes().map((r) => r.path))
  for (const post of BLOG_POSTS) {
    const route = routeForPath(`/blog/${post.slug}/`)
    assert.deepEqual(route, { path: `/blog/${post.slug}`, title: `${post.title} · Agentic SWE`, description: post.description })
    const shell = htmlToLines(await renderRoute(`/blog/${post.slug}`)).map((l) => l.line)
    assert.ok(shell.includes(`Loading ${post.title}`), 'the post route resolves to the post page')
    const markdown = fs.readFileSync(path.join(blogDir, `${post.slug}.md`), 'utf8')
    const html = await renderToHtml(React.createElement(MemoryRouter, null, React.createElement(BlogPostView, { post, markdown })))
    assert.match(html, /<h1 class="doc-article__title">/)
    const text = htmlToLines(html).map((l) => l.line)
    assert.ok(text.includes(post.title))
    assert.ok(text.includes(formatPostDate(post.date)))
    assert.match(html, /<nav class="doc-breadcrumb" aria-label="Breadcrumb">[\s\S]*?href="\/blog"/)
    assert.ok(text.length > 6, `${post.slug} rendered no body`)
    const links = hrefs(html)
    assert.ok(links.some((href) => href.endsWith('rss.xml')), 'post links the feed')
    for (const href of links.filter((h) => h.startsWith('/') && !h.endsWith('.xml'))) {
      assert.ok(routePaths.has(href.length > 1 ? href.replace(/\/$/, '') : href), href)
    }
  }
  assert.equal(blogRoute('no-such-post'), null)
  assert.equal(routeForPath('/blog/no-such-post'), null)
})

/** Minimal XML well-formedness: every `<` opens a tag, tags nest and close, every `&` is an entity. */
function wellFormedErrors(xml) {
  const errors = []
  const body = xml.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n/, '')
  if (body === xml) errors.push('missing XML declaration')
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<&]*(?:&(?:amp|lt|gt|quot|apos);[^"<&]*)*")*)\s*(\/?)>/g
  const stack = []
  let last = 0
  for (const m of body.matchAll(tag)) {
    const between = body.slice(last, m.index)
    if (between.includes('<') || between.includes('>')) errors.push(`stray markup before <${m[2]}>`)
    if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(between)) errors.push(`bare & before <${m[2]}>`)
    last = m.index + m[0].length
    if (m[4]) continue
    if (!m[1]) stack.push(m[2])
    else if (stack.pop() !== m[2]) errors.push(`mismatched </${m[2]}>`)
  }
  if (body.slice(last).trim()) errors.push('content after the root element')
  if (stack.length) errors.push(`unclosed ${stack.join(', ')}`)
  return errors
}

const RFC822 = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} 00:00:00 GMT$/

/** RSS 2.0 required channel and item elements, absolute links under the published base. */
function rssErrors(xml, base) {
  const errors = wellFormedErrors(xml)
  const one = (src, name) => [...src.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))].map((m) => m[1])
  if (!/^<rss version="2\.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/m.test(xml)) errors.push('rss root')
  const channels = xml.match(/<channel>/g) ?? []
  if (channels.length !== 1) errors.push(`${channels.length} channels`)
  const channelHead = xml.split('<item>')[0]
  for (const name of ['title', 'link', 'description']) if (one(channelHead, name).length !== 1) errors.push(`channel ${name}`)
  const site = `${SITE_ORIGIN}${base}`
  if (one(channelHead, 'link')[0] !== `${site}blog/`) errors.push('channel link')
  if (!channelHead.includes(`<atom:link href="${site}rss.xml" rel="self" type="application/rss+xml" />`)) errors.push('atom self link')
  for (const item of xml.split('<item>').slice(1).map((s) => s.split('</item>')[0])) {
    for (const name of ['title', 'link', 'description', 'pubDate']) if (one(item, name).length !== 1) errors.push(`item ${name}`)
    const link = one(item, 'link')[0] ?? ''
    if (!link.startsWith(`${site}blog/`) || !link.endsWith('/')) errors.push(`item link ${link}`)
    if (!item.includes(`<guid isPermaLink="true">${link}</guid>`)) errors.push(`item guid ${link}`)
    if (!RFC822.test(one(item, 'pubDate')[0] ?? '')) errors.push(`item pubDate ${one(item, 'pubDate')[0]}`)
  }
  const last = one(channelHead, 'lastBuildDate')[0]
  if (last !== undefined && !RFC822.test(last)) errors.push(`lastBuildDate ${last}`)
  return errors
}

test('the RSS feed for the real posts is well-formed RSS 2.0', () => {
  for (const base of ['/agentic-swe/', '/']) {
    const xml = renderRss(BLOG_POSTS, base)
    assert.deepEqual(rssErrors(xml, base), [], base)
    assert.equal(xml.match(/<item>/g)?.length ?? 0, BLOG_POSTS.length)
  }
})

test('the feed checker rejects malformed feeds', () => {
  const good = renderRss(BLOG_POSTS, '/agentic-swe/')
  assert.ok(rssErrors(good.replace('</channel>', ''), '/agentic-swe/').some((e) => /mismatched|unclosed/.test(e)))
  assert.ok(rssErrors(good.replace(/<title>[^<]*<\/title>/, '<title>A & B</title>'), '/agentic-swe/').some((e) => /bare &/.test(e)))
  assert.ok(rssErrors(good.replace(/<pubDate>[^<]*/, '<pubDate>2026-12-06'), '/agentic-swe/').some((e) => /pubDate/.test(e)))
  assert.ok(rssErrors(good.replace(/<item>[\s\S]*?<link>[^<]*<\/link>/, (m) => m.replace(/<link>[^<]*/, '<link>/blog/x/')), '/agentic-swe/').length > 0)
})

test('rss feed lists posts newest first with absolute links and escaped text', () => {
  const posts = [
    { slug: 'older', title: 'Older', date: '2026-01-02', description: 'First post for the feed test.' },
    { slug: 'newer', title: 'Ship & <review>', date: '2026-03-04', description: 'Uses "quotes" & brackets.' },
  ]
  const xml = renderRss(posts, '/agentic-swe/')
  assert.deepEqual(rssErrors(xml, '/agentic-swe/'), [])
  assert.match(xml, /<title>Ship &amp; &lt;review&gt;<\/title>/)
  assert.match(xml, /<description>Uses &quot;quotes&quot; &amp; brackets\.<\/description>/)
  assert.match(xml, /<guid isPermaLink="true">https:\/\/agentic-swe\.github\.io\/agentic-swe\/blog\/newer\/<\/guid>/)
  assert.match(xml, /<pubDate>Wed, 04 Mar 2026 00:00:00 GMT<\/pubDate>/)
  assert.match(xml, /<lastBuildDate>Wed, 04 Mar 2026 00:00:00 GMT<\/lastBuildDate>/)
  assert.ok(xml.indexOf('/blog/newer/') < xml.indexOf('/blog/older/'), 'newest post first')
  assert.equal(xml.match(/<item>/g).length, 2)
})

test('rss feed rejects an invalid post date', () => {
  for (const date of ['2026-13-40', '2026-02-30', '26-1-2', '']) {
    assert.throws(
      () => renderRss([{ slug: 'bad', title: 'Bad', date, description: 'Not a real date.' }], '/'),
      /invalid blog post date/,
      date,
    )
  }
})

/** Detectors name the trackers they reject, so they are not shipped source. */
const DETECTORS = new Set(['scripts/claims-rules.mjs', 'scripts/third-party-check.mjs'])

/** Source the site ships or builds from; tests and the detectors are excluded. */
function shippedSources() {
  const out = ['index.html', 'vite.config.ts', 'package.json']
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(rel)
      else if (/\.(?:ts|tsx|js|mjs|md|css|html|json)$/.test(entry.name) && !DETECTORS.has(rel)) out.push(rel)
    }
  }
  walk('src')
  walk('scripts')
  return out
}

const TRACKING = /plausible|data-domain|VITE_PLAUSIBLE|googletagmanager|google-analytics|gtag\(|umami|matomo|posthog|segment\.com|hotjar|doNotTrack|analytics\.js/i
const WAITLIST = /VITE_WAITLIST|formspree|_gotcha|WaitlistPage|\/waitlist\b|join the waitlist/i

test('no analytics script or waitlist ships: no route, page, form endpoint, or tracker reference', () => {
  assert.ok(!publicRoutes().some((route) => /waitlist|signup|sign-up/i.test(route.path)), 'waitlist route')
  assert.ok(!fs.existsSync(path.join(root, 'src/pages/WaitlistPage.tsx')))
  const hits = []
  for (const rel of shippedSources()) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8')
    if (TRACKING.test(text)) hits.push(`${rel}: tracking (${TRACKING.exec(text)[0]})`)
    if (WAITLIST.test(text)) hits.push(`${rel}: waitlist (${WAITLIST.exec(text)[0]})`)
  }
  assert.deepEqual(hits, [])
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const scripts = [...index.matchAll(/<script\b[^>]*>/g)].map((m) => m[0])
  assert.deepEqual(scripts, ['<script type="module" src="/src/main.tsx">'], 'index.html loads only the app entry')
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8'), /transformIndexHtml/, 'no build-time script injection')
})

test('the blog pages and the footer carry no form, script, or waitlist link', async () => {
  for (const pathname of ['/blog', ...BLOG_POSTS.map((post) => `/blog/${post.slug}`)]) {
    const html = await renderRoute(pathname)
    assert.doesNotMatch(html, /<form\b|<script\b|<iframe\b/i, pathname)
    assert.ok(!hrefs(html).some((href) => /waitlist/i.test(href)), pathname)
  }
  const shell = fs.readFileSync(path.join(root, 'src/components/PageShell.tsx'), 'utf8')
  assert.match(shell, /to="\/blog"/)
  assert.doesNotMatch(shell, /waitlist/i)
})
