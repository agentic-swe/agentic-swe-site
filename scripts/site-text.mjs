/**
 * Turn rendered HTML into claim-lintable lines: one line per block element,
 * plus alt / aria-label / title text, each with the nearest heading in scope.
 * A heading's scope ends when its enclosing section, article, or main closes.
 */

const BLOCK = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'button', 'caption', 'dd', 'details', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr',
  'label', 'legend', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'td', 'th', 'tr', 'ul',
])
const SCOPES = new Set(['section', 'article', 'main'])
const DROP = /<(script|style|svg|template|noscript)\b[\s\S]*?<\/\1>/gi
const ATTR_TEXT = /\b(?:alt|aria-label|title)="([^"]+)"/g

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name) => {
    const key = name.toLowerCase()
    if (key in ENTITIES) return ENTITIES[key]
    if (key.startsWith('#x')) return String.fromCodePoint(Number.parseInt(key.slice(2), 16))
    if (key.startsWith('#')) return String.fromCodePoint(Number(key.slice(1)))
    return match
  })
}

const clean = (text) => decodeEntities(text).replace(/\s+/g, ' ').trim()

/** @returns {{ line: string, heading: string }[]} */
export function htmlToLines(html) {
  const source = html.replace(/<!--[\s\S]*?-->/g, '').replace(DROP, ' ')
  const lines = []
  const scopes = []
  let heading = ''
  let buffer = ''
  let headingDepth = 0
  let headingText = ''

  const flush = () => {
    const text = clean(buffer)
    buffer = ''
    if (text) lines.push({ line: text, heading })
  }

  for (const m of source.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b([^>]*)>|([^<]+)/g)) {
    const [, closing, rawTag, attrs, text] = m
    if (text !== undefined) {
      buffer += text
      if (headingDepth) headingText += text
      continue
    }
    const tag = rawTag.toLowerCase()
    for (const a of (attrs || '').matchAll(ATTR_TEXT)) {
      const value = clean(a[1])
      if (value) lines.push({ line: value, heading })
    }
    if (!BLOCK.has(tag)) {
      buffer += ' '
      if (headingDepth) headingText += ' '
      continue
    }
    flush()
    if (/^h[1-6]$/.test(tag)) {
      if (!closing) {
        headingDepth += 1
        headingText = ''
      } else if (headingDepth) {
        headingDepth -= 1
        heading = clean(headingText)
        if (lines.length && lines.at(-1).line === heading) lines.at(-1).heading = heading
      }
    }
    if (SCOPES.has(tag)) {
      if (!closing) scopes.push(heading)
      else if (scopes.length) heading = scopes.pop()
    }
  }
  flush()
  return lines
}
