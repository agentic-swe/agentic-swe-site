/**
 * Build the site into a temp dir, serve it on loopback the way GitHub Pages
 * does, and drive it with the installed Chrome. Requests to any other host are
 * aborted and recorded, so a browser test never touches the network.
 */
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { emitDistRoutePages } from '../../scripts/emit-route-pages.mjs'
import { root } from './render.mjs'

export const BASE = '/agentic-swe/'

export const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
]

/** `@media (max-width: 1400px)` in src/index.css folds the primary nav behind the menu button. */
export const NAV_COLLAPSE_MAX = 1400

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

export async function buildSite() {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-browser-'))
  await build({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    base: BASE,
    logLevel: 'silent',
    build: { outDir: distDir, emptyOutDir: true },
  })
  emitDistRoutePages({ distDir, base: BASE })
  return distDir
}

/** Pages semantics: a directory URL without a slash redirects; a missing file is 404.html with status 404. */
export function serve(distDir) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (!url.pathname.startsWith(BASE)) {
      res.writeHead(404).end()
      return
    }
    const rel = decodeURIComponent(url.pathname.slice(BASE.length))
    let file = path.join(distDir, rel)
    if (!file.startsWith(distDir)) {
      res.writeHead(403).end()
      return
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end()
        return
      }
      file = path.join(file, 'index.html')
    }
    if (!fs.existsSync(file)) {
      const notFound = path.join(distDir, '404.html')
      res.writeHead(404, { 'Content-Type': TYPES['.html'] })
      res.end(fs.existsSync(notFound) ? fs.readFileSync(notFound) : '')
      return
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
    res.end(fs.readFileSync(file))
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ origin: `http://127.0.0.1:${port}`, close: () => new Promise((done) => server.close(done)) })
    })
  })
}

/**
 * The Chrome already on the machine (GitHub's Ubuntu runners ship it), or
 * CHROME_PATH. No browser download.
 */
export async function launchChrome() {
  const executablePath = process.env.CHROME_PATH?.trim()
  try {
    return await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
  } catch (error) {
    throw new Error(`browser tests need Google Chrome installed, or CHROME_PATH set to a Chrome binary.\n${error.message}`)
  }
}

/** A page whose requests outside `origin` are aborted and listed in `offsite`. */
export async function openPage(browser, origin, viewport, offsite) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await context.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(`${origin}/`) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
    offsite.push(url)
    return route.abort('blockedbyclient')
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  return { page, context, errors }
}

export function routeUrl(origin, routePath) {
  return routePath === '/' ? `${origin}${BASE}` : `${origin}${BASE}${routePath.replace(/^\//, '')}/`
}

/** Navigate and wait until the route's lazy page has replaced the loading state. */
export async function gotoRoute(page, origin, routePath) {
  const response = await page.goto(routeUrl(origin, routePath), { waitUntil: 'load' })
  await page.waitForSelector('#main-content')
  await page.waitForFunction(() => !document.querySelector('.route-loading'))
  await page.evaluate(() => document.fonts.ready)
  return response
}
