import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertInternalRouteCoverage, assertOriginSync, assertResponsiveCss, assertSetupHosts } from './audit-checks.mjs'
import { escapeHtml } from './emit-route-pages.mjs'
import { formatFindings, headUnits, lintUnits } from './site-claims.mjs'
import { SITE_ORIGIN, absoluteRouteUrl, publicRoutes, readRegistrySource } from './site-routes.mjs'
import { thirdPartyFindings } from './third-party-check.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(message)
  process.exitCode = 1
}

/** Read the Pages base from the Vite asset URLs so audit does not rebuild with a different base. */
function baseFromBuiltHtml(html) {
  const match = html.match(/(?:src|href)="(\/[^"]*?)assets\//)
  if (!match) return '/'
  return match[1].endsWith('/') ? match[1] : `${match[1]}/`
}

assertOriginSync()
assertSetupHosts()
assertResponsiveCss(fs.readFileSync(path.join(root, 'src/index.css'), 'utf8'))
assertInternalRouteCoverage()

const distIndex = path.join(root, 'dist/index.html')
if (!fs.existsSync(distIndex)) {
  console.log('audit: source checks passed; dist/ is absent so generated files were not rechecked')
} else {
  const base = baseFromBuiltHtml(fs.readFileSync(distIndex, 'utf8'))
  const routes = publicRoutes(readRegistrySource())
  const missing = []
  const claims = []
  const catalogTotal = Number(
    /total: (\d+),/.exec(fs.readFileSync(path.join(root, 'src/data/catalog-counts.ts'), 'utf8'))?.[1],
  )
  if (!Number.isInteger(catalogTotal)) fail('audit: could not read the catalog total from src/data/catalog-counts.ts')
  for (const route of routes) {
    const file = route.path === '/'
      ? distIndex
      : path.join(root, 'dist', route.path.slice(1), 'index.html')
    if (!fs.existsSync(file)) {
      missing.push(route.path)
      continue
    }
    const html = fs.readFileSync(file, 'utf8')
    const url = absoluteRouteUrl(route.path, base)
    if (!html.includes(`<title>${escapeHtml(route.title)}</title>`)) missing.push(`${route.path} title`)
    if (!html.includes(`rel="canonical" href="${url}"`)) missing.push(`${route.path} canonical`)
    if (!html.includes(`property="og:url" content="${url}"`)) missing.push(`${route.path} og:url`)
    if (!html.includes(`name="twitter:url" content="${url}"`)) missing.push(`${route.path} twitter:url`)
    if (!html.includes('name="twitter:description"')) missing.push(`${route.path} twitter:description`)
    claims.push(...lintUnits(headUnits(html), { source: `dist ${route.path}`, catalogTotal }))
  }
  if (claims.length) fail(`claims check failed on built page metadata:\n${formatFindings(claims)}`)
  const sitemap = fs.existsSync(path.join(root, 'dist/sitemap.xml'))
    ? fs.readFileSync(path.join(root, 'dist/sitemap.xml'), 'utf8')
    : ''
  const robots = fs.existsSync(path.join(root, 'dist/robots.txt'))
    ? fs.readFileSync(path.join(root, 'dist/robots.txt'), 'utf8')
    : ''
  const sitemapUrl = `${absoluteRouteUrl('/', base).replace(/\/$/, '')}/sitemap.xml`
  if (!sitemap.includes(`<loc>${absoluteRouteUrl('/evaluate', base)}</loc>`)) missing.push('sitemap evaluate')
  if (!sitemap.includes(absoluteRouteUrl('/docs/installation', base))) missing.push('sitemap installation')
  if (!robots.includes(`Sitemap: ${sitemapUrl}`)) missing.push('robots sitemap')
  const rssPath = path.join(root, 'dist/rss.xml')
  const rss = fs.existsSync(rssPath) ? fs.readFileSync(rssPath, 'utf8') : ''
  if (!rss.includes(`<link>${absoluteRouteUrl('/blog', base)}</link>`)) missing.push('rss feed')
  const thirdParty = thirdPartyFindings(path.join(root, 'dist'), { origin: SITE_ORIGIN })
  if (thirdParty.length) fail(`third-party request or tracker in dist/ (PD-70):\n${thirdParty.join('\n')}`)
  if (missing.length) fail(`generated route audit failed:\n${missing.join('\n')}`)
  else if (!claims.length && !thirdParty.length) {
    console.log(`audit: ${routes.length} routes, sitemap, robots, RSS feed, head claims, and same-origin loads checked under dist/ (base ${base})`)
  }
}

if (process.exitCode) process.exit(process.exitCode)
