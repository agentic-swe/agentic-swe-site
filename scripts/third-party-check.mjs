/**
 * Built-output check for PD-70 (no site tracking): every resource the pages
 * load comes from the site's own origin, and no analytics global or tracker
 * host appears. Anchors (<a href>) are outbound links a reader follows, not
 * loads, so any origin is allowed there. test/privacy-and-origins.test.mjs
 * runs this over a fresh build; `npm run audit` runs it over dist/.
 */
import fs from 'node:fs'
import path from 'node:path'

/** Hosts that mean a tracker, a font service, or a script CDN, wherever they appear. */
const BLOCKED_HOSTS =
  /\b(?:fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|fonts\.bunny\.net|googletagmanager\.com|google-analytics\.com|analytics\.google\.com|plausible\.io|cloud\.umami\.is|static\.cloudflareinsights\.com|cdn\.segment\.com|cdn\.mxpnl\.com|cdn\.amplitude\.com|posthog\.com|static\.hotjar\.com|script\.hotjar\.com|clarity\.ms|connect\.facebook\.net|snap\.licdn\.com|js\.hs-scripts\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\b/i

/** Analytics globals and calls, plus cookie and beacon APIs. */
const ANALYTICS_GLOBALS =
  /\b(?:gtag\s*\(|dataLayer\s*\.push|window\.(?:dataLayer|gtag|ga|_gaq|_paq|plausible|umami|posthog|mixpanel|amplitude|analytics|fbq|_hsq|hj|clarity)\b|_paq\.push|plausible\s*\(|posthog\.init|mixpanel\.init|fbq\s*\(|document\.cookie|navigator\.sendBeacon)/

/** Resource loads in script: an absolute URL passed to a loader or assigned as a src. */
const SCRIPT_EXTERNAL_LOAD =
  /(?:\b(?:fetch|import|importScripts|Worker|SharedWorker|WebSocket|EventSource)\s*\(\s*|\.src\s*=\s*|setAttribute\(\s*['"`]src['"`]\s*,\s*)['"`](?:https?:|wss?:)?\/\/[^'"`]+/g

/** HTML attributes that make the browser load something. */
const LOADING_ATTRS = [
  ['script', 'src'],
  ['link', 'href'],
  ['img', 'src'],
  ['img', 'srcset'],
  ['source', 'src'],
  ['source', 'srcset'],
  ['video', 'src'],
  ['video', 'poster'],
  ['audio', 'src'],
  ['track', 'src'],
  ['iframe', 'src'],
  ['embed', 'src'],
  ['object', 'data'],
  ['input', 'src'],
]

/** Relative, root-relative, data:, or absolute on the site's own origin. */
export function isSameOrigin(url, origin) {
  const value = url.trim()
  if (!value) return true
  if (value.startsWith('//')) return false
  if (/^data:/i.test(value)) return true
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return true
  return value === origin || value.startsWith(`${origin}/`)
}

function attr(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  return m ? (m[1] ?? m[2] ?? m[3]) : null
}

/** Findings for one HTML document. */
export function htmlFindings(html, { file, origin }) {
  const findings = []
  for (const [tagName, attrName] of LOADING_ATTRS) {
    for (const m of html.matchAll(new RegExp(`<${tagName}\\b[^>]*>`, 'gi'))) {
      const value = attr(m[0], attrName)
      if (value === null) continue
      const urls = /srcset/i.test(attrName) ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value]
      for (const url of urls) {
        if (!isSameOrigin(url, origin)) findings.push(`${file}: <${tagName} ${attrName}="${url}"> loads from another origin`)
      }
    }
  }
  if (/<form\b/i.test(html)) findings.push(`${file}: contains a <form>`)
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) findings.push(...cssFindings(m[1], { file, origin }))
  for (const m of html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)) findings.push(...cssFindings(m[1], { file, origin }))
  for (const m of html.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    findings.push(...scriptFindings(m[1], { file: `${file} inline script`, origin }))
  }
  findings.push(...commonFindings(html, file))
  return findings
}

/** Findings for one stylesheet. */
export function cssFindings(css, { file, origin }) {
  const findings = []
  for (const m of css.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/gi)) {
    if (!isSameOrigin(m[1], origin)) findings.push(`${file}: @import ${m[1]} loads from another origin`)
  }
  for (const m of css.matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/gi)) {
    if (!isSameOrigin(m[1], origin)) findings.push(`${file}: url(${m[1]}) loads from another origin`)
  }
  findings.push(...commonFindings(css, file))
  return findings
}

/** Findings for one script. */
export function scriptFindings(js, { file, origin }) {
  const findings = []
  for (const m of js.matchAll(SCRIPT_EXTERNAL_LOAD)) {
    const url = /['"`]([^'"`]+)$/.exec(m[0])?.[1] ?? m[0]
    if (!isSameOrigin(url, origin)) findings.push(`${file}: script loads ${url}`)
  }
  findings.push(...commonFindings(js, file))
  return findings
}

function commonFindings(text, file) {
  const findings = []
  const host = BLOCKED_HOSTS.exec(text)
  if (host) findings.push(`${file}: references ${host[0]}`)
  const global = ANALYTICS_GLOBALS.exec(text)
  if (global) findings.push(`${file}: analytics or tracking API ${global[0]}`)
  return findings
}

function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(abs))
    else out.push(abs)
  }
  return out
}

/**
 * Every finding across a built site directory. `origin` is the scheme and host
 * the site is served from (for example https://agentic-swe.github.io).
 */
export function thirdPartyFindings(distDir, { origin }) {
  const findings = []
  let checked = 0
  for (const abs of walk(distDir)) {
    const file = path.relative(distDir, abs)
    const ext = path.extname(abs).toLowerCase()
    if (!['.html', '.css', '.js', '.mjs', '.svg', '.xml'].includes(ext)) continue
    const text = fs.readFileSync(abs, 'utf8')
    checked++
    if (ext === '.html' || ext === '.svg') findings.push(...htmlFindings(text, { file, origin }))
    else if (ext === '.css') findings.push(...cssFindings(text, { file, origin }))
    else if (ext === '.xml') findings.push(...commonFindings(text, file))
    else findings.push(...scriptFindings(text, { file, origin }))
  }
  if (!checked) findings.push(`${distDir}: no HTML, CSS, or JS files to check`)
  return findings
}
