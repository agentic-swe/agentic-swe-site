/**
 * Server-render site modules for tests through Vite's module loader, using only
 * the site's existing dependencies. React and the router are loaded by Node so
 * the test and the rendered components share one React instance.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { prerenderToNodeStream } from 'react-dom/static'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

let serverPromise

/**
 * node --test runs test files in parallel processes, each with its own server.
 * A shared cache dir makes their dependency-optimizer renames collide (ENOTEMPTY).
 */
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-vite-'))

function server() {
  serverPromise ??= createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    cacheDir,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  return serverPromise
}

export async function loadModule(id) {
  return (await server()).ssrLoadModule(id)
}

export async function closeRenderer() {
  if (serverPromise) {
    const s = await serverPromise
    serverPromise = undefined
    await s.close()
  }
  fs.rmSync(cacheDir, { recursive: true, force: true })
}

/**
 * Render an element to HTML. The prerender pass resolves every lazy route; the
 * string pass then emits the page inline (prerender may outline large
 * boundaries into hidden segments).
 */
export async function renderToHtml(element) {
  const { prelude } = await prerenderToNodeStream(element)
  for await (const chunk of prelude) void chunk
  return renderToString(element)
}

/** Render one site path through the real route table. */
export async function renderRoute(pathname) {
  const { AppRoutes } = await loadModule('/src/App.tsx')
  return renderToHtml(
    React.createElement(MemoryRouter, { initialEntries: [pathname] }, React.createElement(AppRoutes)),
  )
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' }

export function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name) => {
    const key = name.toLowerCase()
    if (key in ENTITIES) return ENTITIES[key]
    if (key.startsWith('#x')) return String.fromCodePoint(Number.parseInt(key.slice(2), 16))
    if (key.startsWith('#')) return String.fromCodePoint(Number(key.slice(1)))
    return match
  })
}

/** Every anchor's href, decoded. */
export function hrefs(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => decodeEntities(m[1]))
}

/** Text of the first element matching a tag, stripped of markup. */
export function firstText(html, tag) {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(html)
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : null
}
