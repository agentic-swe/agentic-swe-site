/**
 * Claims check over site text, using the pack's rules (scripts/claims-rules.mjs).
 * test/claims.test.mjs runs it over every rendered public route, route metadata,
 * index.html, and every docs markdown file rendered through MarkdownBody (doc
 * routes load their markdown after mount, so the route render alone misses it);
 * `npm run audit` runs it over the built pages' <head>.
 */
import { lintLine } from './claims-rules.mjs'
import { decodeEntities } from './site-text.mjs'

/**
 * Each exemption is one exact phrase on one route, with the reason it is not a
 * claim. An exemption that no longer matches anything fails the check.
 */
export const SITE_CLAIM_EXEMPTIONS = [
  {
    rule: 'autonomous-capability',
    source: '/docs/installation',
    text: '<!-- BEGIN autonomous-swe-pipeline policy',
    reason:
      "Literal marker that the pack's scripts/merge-claude-policy.js writes into CLAUDE.md; readers have to find it verbatim to remove the block.",
  },
  {
    rule: 'autonomous-capability',
    source: 'src/content/docs/install-guide/overview.md',
    text: '<!-- BEGIN autonomous-swe-pipeline policy',
    reason:
      "Literal marker that the pack's scripts/merge-claude-policy.js writes into CLAUDE.md; readers have to find it verbatim to remove the block.",
  },
]

/**
 * @param {{ line: string, heading?: string }[]} units
 * @param {{ source: string, catalogTotal: number }} opts
 */
export function lintUnits(units, { source, catalogTotal }) {
  const findings = []
  for (const unit of units) {
    const ctx = { line: unit.line, heading: unit.heading || '', generatedBlock: false, catalogTotal }
    for (const hit of lintLine(ctx)) findings.push({ source, rule: hit.rule, line: unit.line, heading: ctx.heading })
  }
  return findings
}

/** Split findings into violations and the exemptions that matched nothing. */
export function applyExemptions(findings, exemptions = SITE_CLAIM_EXEMPTIONS) {
  const used = new Set()
  const violations = findings.filter((finding) => {
    const index = exemptions.findIndex(
      (ex) => ex.rule === finding.rule && ex.source === finding.source && finding.line.includes(ex.text),
    )
    if (index < 0) return true
    used.add(index)
    return false
  })
  return { violations, unused: exemptions.filter((_, index) => !used.has(index)) }
}

const HEAD_META = /<meta\b[^>]*\b(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"[^>]*\bcontent="([^"]*)"[^>]*>/gi

/** Title and description-like meta text from an HTML document's head. */
export function headUnits(html) {
  const units = []
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)
  if (title) units.push({ line: decodeEntities(title[1]).trim(), heading: '' })
  for (const m of html.matchAll(HEAD_META)) units.push({ line: decodeEntities(m[1]).replace(/\s+/g, ' ').trim(), heading: '' })
  return units.filter((unit) => unit.line)
}

export function formatFindings(findings) {
  return findings.map((f) => `${f.source} [${f.rule}] ${f.line}${f.heading ? `  (heading: ${f.heading})` : ''}`).join('\n')
}
