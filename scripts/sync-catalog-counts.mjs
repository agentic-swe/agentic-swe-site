#!/usr/bin/env node
/**
 * Sync catalog counts from a local agentic-swe pack into this site:
 *   - rewrites src/data/catalog-counts.ts
 *   - rewrites <!-- catalog-counts:start kind=... --> ... <!-- catalog-counts:end --> blocks
 *     in docs and HTML files
 *
 * Usage:
 *   AGENTIC_SWE_PACK=/path/to/agentic-swe node scripts/sync-catalog-counts.mjs
 *   AGENTIC_SWE_PACK=/path/to/agentic-swe node scripts/sync-catalog-counts.mjs --check
 *
 * If AGENTIC_SWE_PACK is not set, defaults to "../agentic-swe" relative to repo root.
 *
 * It also writes src/data/pack-facts.ts (version, tracks, skill counts) from the
 * pack checkout, which must be at DOCS_REF. The check fails on drift in either
 * generated module, when the pack checkout is at another ref, when
 * scripts/claims-rules.mjs no longer matches the pack's claims-lint rules, and
 * when a pack path the site links (src/data/pack-docs.js
 * PACK_DOCS, `evidence:` paths in capabilities.ts and positioning.ts, and literal
 * packFileUrl / packTreeUrl paths under src/) is missing from
 * the pack checkout.
 *
 * src/data/pack-release.ts names the latest stable release tag at or below the
 * pack version. The pack version may be bumped before its tag exists, or be an
 * -rc.N pre-release; the site then keeps presenting the last stable release.
 * The checkout needs its v* tags (CI fetches them); with none, the sync fails.
 *
 * Cross-repo SoT note:
 *   The truth lives in the agentic-swe pack at agents/subagents/. This script reads it
 *   and propagates downstream. Run after the pack ships a new version.
 *   The agentic-swe pack itself uses scripts/render-catalog-counts.cjs for its own
 *   docs; this script mirrors that pattern.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { DOCS_REF, PACK_DOCS } from '../src/data/pack-docs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_ROOT = path.resolve(__dirname, '..');

const PACK_ROOT = process.env.AGENTIC_SWE_PACK
  ? path.resolve(process.env.AGENTIC_SWE_PACK)
  : path.resolve(SITE_ROOT, '..', 'agentic-swe');

const SUBAGENTS_ROOT = path.join(PACK_ROOT, 'agents', 'subagents');

const CATEGORY_LABELS = {
  'language-specialists': 'Language Specialists',
  'infrastructure': 'Infrastructure',
  'quality-security': 'Quality & Security',
  'data-ai': 'Data & AI',
  'developer-experience': 'Developer Experience',
  'specialized-domains': 'Specialized Domains',
  'business-product': 'Business & Product',
  'core-development': 'Core Development',
  'meta-orchestration': 'Meta & Orchestration',
  'research-analysis': 'Research & Analysis',
};

const DOC_TARGETS = [
  // index.html has no counts or version; test/generated-facts.test.mjs fails if
  // one is hard-coded there or anywhere else outside these markers.
  'src/content/docs/usage.md',
  'src/content/docs/adoption-one-pager.md',
  'src/content/docs/subagent-catalog.md',
  'src/content/docs/distribution.md',
  'src/content/docs/release-checklist.md',
  'src/content/docs/install-guide/overview.md',
  'src/content/docs/host-support-tiers.md',
];

const TS_DATA_FILE = 'src/data/catalog-counts.ts';

const MARKER_RE = /<!--\s*catalog-counts:start\s+kind=([\w-]+)\s*-->(\r?\n)?([\s\S]*?)(\r?\n)?<!--\s*catalog-counts:end\s*-->/g;

function computeCounts() {
  if (!fs.existsSync(SUBAGENTS_ROOT)) {
    throw new Error(
      `agentic-swe pack not found at ${PACK_ROOT}. Set AGENTIC_SWE_PACK=/path/to/agentic-swe`
    );
  }
  const byCategory = {};
  for (const dirent of fs.readdirSync(SUBAGENTS_ROOT, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name === 'custom') continue;
    const dir = path.join(SUBAGENTS_ROOT, dirent.name);
    const count = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).length;
    if (count > 0) byCategory[dirent.name] = count;
  }
  const categories = Object.entries(byCategory)
    .map(([slug, count]) => ({ slug, label: CATEGORY_LABELS[slug] || slug, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const total = categories.reduce((sum, c) => sum + c.count, 0);
  return { total, categories };
}

function renderTable(counts) {
  return [
    '| Category | Count |',
    '|----------|------:|',
    ...counts.categories.map((c) => `| ${c.label} | ${c.count} |`),
  ].join('\n');
}

function renderInline(counts) {
  const parts = counts.categories.map((c) => `${c.label} (${c.count})`);
  return `Across ${counts.categories.length} categories — ${parts.join(', ')}.`;
}

function renderShortTotal(counts) { return `${counts.total} subagents`; }
function renderTotalLine(counts) { return `${counts.total} specialized subagents`; }
function renderTotal(counts) { return `${counts.total}`; }
function renderPackVersion(counts) {
  if (!counts.packVersion) throw new Error('pack-version marker needs the pack facts');
  return counts.packVersion;
}
function renderCategoryCount(counts, slug) {
  const cat = counts.categories.find((c) => c.slug === slug);
  if (!cat) throw new Error(`Unknown category slug: ${slug}`);
  return String(cat.count);
}

function renderForKind(kind, counts) {
  if (kind.startsWith('cat-')) {
    const slug = kind.slice(4);
    return renderCategoryCount(counts, slug);
  }
  switch (kind) {
    case 'table': return renderTable(counts);
    case 'inline': return renderInline(counts);
    case 'short-total': return renderShortTotal(counts);
    case 'total-line': return renderTotalLine(counts);
    case 'total': return renderTotal(counts);
    case 'category-count': return String(counts.categories.length);
    case 'pack-version': return renderPackVersion(counts);
    default: throw new Error(`Unknown kind: ${kind}`);
  }
}

function renderTsModule(counts) {
  const lines = [
    '/**',
    ' * Single source of truth for agentic-swe catalog counts on the marketing/docs site.',
    ' *',
    ' * DO NOT EDIT BY HAND.',
    ' *',
    ' * Regenerate from a local agentic-swe pack checkout:',
    ' *',
    ' *   AGENTIC_SWE_PACK=/path/to/agentic-swe npm run sync:counts',
    ' *',
    ' * Or, if @agentic-swe/agentic-swe is installed locally:',
    ' *',
    ' *   npm run sync:counts',
    ' *',
    ' * The script reads agents/subagents/ from the pack and rewrites this file +',
    ' * the marker blocks in docs.',
    ' */',
    '',
    'export interface CatalogCategory {',
    '  slug: string;',
    '  label: string;',
    '  count: number;',
    '}',
    '',
    'export interface CatalogCounts {',
    '  total: number;',
    '  categories: CatalogCategory[];',
    '}',
    '',
    'export const CATALOG_COUNTS: CatalogCounts = {',
    `  total: ${counts.total},`,
    '  categories: [',
    ...counts.categories.map(
      (c) => `    { slug: '${c.slug}', label: '${c.label.replace(/'/g, "\\'")}', count: ${c.count} },`
    ),
    '  ],',
    '};',
    '',
    'export const CATALOG_TOTAL = CATALOG_COUNTS.total;',
    '',
  ];
  return lines.join('\n');
}

function rewriteMarkers(filePath, counts) {
  if (!fs.existsSync(filePath)) return { status: 'missing' };
  const before = fs.readFileSync(filePath, 'utf8');
  MARKER_RE.lastIndex = 0;
  let touched = false;
  const after = before.replace(MARKER_RE, (_m, kind, lead, _body, trail) => {
    touched = true;
    const body = renderForKind(kind, counts);
    return `<!-- catalog-counts:start kind=${kind} -->${lead || ''}${body}${trail || ''}<!-- catalog-counts:end -->`;
  });
  if (!touched) return { status: 'no-marker' };
  if (after === before) return { status: 'unchanged' };
  return { status: 'changed', after };
}

const PACK_FACTS_FILE = 'src/data/pack-facts.ts';
const RECEIPT_FIXTURE = 'test/fixtures/receipt/lean-happy/';

function readPackJson(rel) {
  const abs = path.join(PACK_ROOT, rel);
  if (!fs.existsSync(abs)) throw new Error(`pack file missing: ${rel} (under ${PACK_ROOT})`);
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/;
const STABLE_TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/;

/** x.y.z, or x.y.z-alpha.N / -beta.N / -rc.N for a pre-release; null for anything else. */
export function parsePackVersion(version) {
  const m = VERSION_RE.exec(String(version ?? ''));
  if (!m) return null;
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], prerelease: m[4] ? `${m[4]}.${m[5]}` : null };
}

function compareCore(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Facts the proof strip shows, read from the pack's own generated files. */
export function computePackFacts() {
  const { version } = readPackJson('package.json');
  if (!parsePackVersion(version)) throw new Error(`pack package.json version is not x.y.z or x.y.z-rc.N: ${version}`);
  const skills = readPackJson('docs/catalog/skills.json').counts;
  if (!Number.isInteger(skills?.skills) || !Number.isInteger(skills?.active)) {
    throw new Error('pack docs/catalog/skills.json has no integer counts.skills / counts.active');
  }
  const tracks = Object.keys(readPackJson('config/budget-thresholds.default.json').tracks || {});
  if (!tracks.length) throw new Error('pack config/budget-thresholds.default.json lists no tracks');
  if (!fs.existsSync(path.join(PACK_ROOT, RECEIPT_FIXTURE))) throw new Error(`pack fixture missing: ${RECEIPT_FIXTURE}`);
  return { version, ref: DOCS_REF, tracks, skills: { total: skills.skills, active: skills.active }, receiptFixture: RECEIPT_FIXTURE };
}

/** The pack checkout must be at DOCS_REF, or the generated facts describe a different pack. */
export function packRefMismatch(packRoot = PACK_ROOT, ref = DOCS_REF) {
  if (!ref) return 'REF-MISMATCH: DOCS_REF is empty';
  if (!fs.existsSync(path.join(packRoot, '.git'))) return `REF-UNVERIFIED: ${packRoot} is not a git checkout`;
  const git = (...args) => spawnSync('git', ['-C', packRoot, ...args], { encoding: 'utf8' }).stdout || '';
  const tags = git('tag', '--points-at', 'HEAD').split('\n').map((t) => t.trim()).filter(Boolean);
  const branch = git('symbolic-ref', '--short', '-q', 'HEAD').trim();
  if (tags.includes(ref) || branch === ref) return null;
  const at = `${branch || 'a detached HEAD'}${tags.length ? ` (tags ${tags.join(', ')})` : ''}`;
  return `REF-MISMATCH: pack checkout is at ${at}; the site pins DOCS_REF=${ref}`;
}

function renderPackFacts(facts) {
  return [
    '/**',
    ' * Pack facts for the proof strip. DO NOT EDIT BY HAND.',
    ' *',
    ' * Generated by `npm run sync:counts` from an agentic-swe checkout at DOCS_REF',
    ' * (src/data/pack-docs.js): package.json, docs/catalog/skills.json and',
    ' * config/budget-thresholds.default.json. `npm run sync:counts:check` fails on drift.',
    ' */',
    '',
    'export const PACK_FACTS = {',
    `  version: '${facts.version}',`,
    `  ref: '${facts.ref}',`,
    `  tracks: [${facts.tracks.map((t) => `'${t}'`).join(', ')}],`,
    `  skills: { total: ${facts.skills.total}, active: ${facts.skills.active} },`,
    `  receiptFixture: '${facts.receiptFixture}',`,
    '} as const',
    '',
    'export const PACK_VERSION = PACK_FACTS.version',
    '',
  ].join('\n');
}

function siteSources(dir = path.join(SITE_ROOT, 'src')) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...siteSources(abs));
    else if (/\.(?:ts|tsx|js)$/.test(entry.name)) out.push(fs.readFileSync(abs, 'utf8'));
  }
  return out;
}

const EVIDENCE_FILES = ['src/data/capabilities.ts', 'src/data/positioning.ts'];

function markdownSources(dir = path.join(SITE_ROOT, 'src/content')) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownSources(abs));
    else if (entry.name.endsWith('.md')) out.push(fs.readFileSync(abs, 'utf8'));
  }
  return out;
}

const PACK_MAIN_URL = /https:\/\/github\.com\/agentic-swe\/agentic-swe\/(?:blob|tree)\/main\/([^\s)<>"'#?]+)/g;

/**
 * Pack paths the mirrored markdown links, as src/docs/resolveDocHref.ts renders
 * them: absolute pack URLs and `../` links to files other than markdown (a
 * markdown target becomes an in-site doc route instead).
 */
export function markdownPackPaths(markdown) {
  const paths = new Set();
  const add = (rel) => {
    const clean = decodeURIComponent(rel).replace(/\/+$/, '');
    if (clean && !/\.md$/i.test(clean)) paths.add(clean);
  };
  for (const m of markdown.matchAll(PACK_MAIN_URL)) add(m[1]);
  for (const m of markdown.matchAll(/\]\(\s*<?(\.\.\/[^)\s>#?]+)/g)) add(m[1].replace(/^\.\.\/(?:\.\.\/)?/, ''));
  return paths;
}

/**
 * Pack-relative paths the site links: canonical docs, the receipt fixture,
 * `evidence: '...'` entries in the capability and positioning data, every
 * literal packFileUrl('...') / packTreeUrl('...') call under src/, and pack
 * links in the mirrored markdown under src/content/.
 */
export function linkedPackPaths(
  evidenceSource = EVIDENCE_FILES.map((rel) => fs.readFileSync(path.join(SITE_ROOT, rel), 'utf8')).join('\n'),
  source = siteSources().join('\n'),
  markdown = markdownSources().join('\n'),
) {
  const paths = new Set(Object.values(PACK_DOCS).map((doc) => doc.path));
  paths.add(RECEIPT_FIXTURE.replace(/\/+$/, ''));
  for (const m of evidenceSource.matchAll(/\b(?:evidence|tests):\s*'([^']+)'/g)) paths.add(m[1]);
  for (const m of source.matchAll(/\bpack(?:File|Tree)Url\(\s*'([^']+)'/g)) paths.add(m[1].replace(/\/+$/, ''));
  for (const rel of markdownPackPaths(markdown)) paths.add(rel);
  return [...paths].sort();
}

function missingPackPaths() {
  return linkedPackPaths().filter((rel) => !fs.existsSync(path.join(PACK_ROOT, rel)));
}

const PACK_RELEASE_FILE = 'src/data/pack-release.ts';
const CAPABILITIES_FILE = 'src/data/capabilities.ts';

/** Evidence paths of the Available now / Planned lists. */
export function capabilityEvidence(source = fs.readFileSync(path.join(SITE_ROOT, CAPABILITIES_FILE), 'utf8')) {
  return [...new Set([...source.matchAll(/\bevidence:\s*'([^']+)'/g)].map((m) => m[1]))].sort();
}

const FETCH_TAGS = "git -C <pack> fetch --depth 1 origin '+refs/tags/v*:refs/tags/v*'";

/**
 * The release the site presents: the highest stable tag vX.Y.Z in the pack
 * checkout at or below the pack version, strictly below it for a pre-release.
 * A pre-release tag is never the release. `status` is 'released' when that tag
 * is v<version>, 'unreleased' when a stable version was bumped before its tag
 * exists, and 'prerelease' for an -alpha/-beta/-rc version.
 */
export function resolveRelease(version, packRoot = PACK_ROOT) {
  const parsed = parsePackVersion(version);
  if (!parsed) return { error: `PACK-VERSION-INVALID: ${version} is not x.y.z or x.y.z-rc.N` };
  if (!fs.existsSync(path.join(packRoot, '.git'))) {
    return { error: `RELEASE-TAG-MISSING: ${packRoot} is not a git checkout` };
  }
  const git = (...args) => spawnSync('git', ['-C', packRoot, ...args], { encoding: 'utf8' });
  const listed = git('tag', '--list', 'v*');
  if (listed.status !== 0) return { error: `RELEASE-TAG-MISSING: git tag --list failed in ${packRoot}: ${listed.stderr.trim()}` };
  const candidates = listed.stdout
    .split('\n')
    .map((tag) => [tag.trim(), STABLE_TAG_RE.exec(tag.trim())])
    .filter(([, m]) => m)
    .map(([tag, m]) => ({ tag, core: [Number(m[1]), Number(m[2]), Number(m[3])] }))
    .filter(({ core }) => (parsed.prerelease ? compareCore(core, parsed.core) < 0 : compareCore(core, parsed.core) <= 0))
    .sort((a, b) => compareCore(b.core, a.core));
  const found = candidates.find(({ tag }) => git('rev-parse', '-q', '--verify', `refs/tags/${tag}^{commit}`).status === 0);
  if (!found) {
    return { error: `RELEASE-TAG-MISSING: no stable release tag at or below ${version} in the pack checkout at ${packRoot}; fetch the tags with ${FETCH_TAGS}` };
  }
  const status = parsed.prerelease ? 'prerelease' : found.tag === `v${version}` ? 'released' : 'unreleased';
  return { tag: found.tag, packVersion: String(version), status };
}

/**
 * Which capability evidence paths exist at the release tag (resolveRelease).
 * The rest are on DOCS_REF only, and the site labels them as not in a release yet.
 */
export function releaseMembership(version, packRoot = PACK_ROOT, evidence = capabilityEvidence()) {
  const release = resolveRelease(version, packRoot);
  if (release.error) return release;
  const git = (...args) => spawnSync('git', ['-C', packRoot, ...args], { encoding: 'utf8' });
  return { ...release, paths: evidence.filter((rel) => git('cat-file', '-e', `${release.tag}:${rel}`).status === 0) };
}

function renderPackRelease({ tag, packVersion, status, paths }) {
  return [
    '/**',
    ' * The latest stable release of the pack and the capability evidence paths that exist at its tag.',
    ' * DO NOT EDIT BY HAND.',
    ' *',
    ' * Generated by `npm run sync:counts` from the pack checkout and its tags. `tag` is the highest',
    ' * stable vX.Y.Z tag at or below the pack version; `status` says how the pack version at DOCS_REF',
    " * relates to it: 'released' (same version), 'unreleased' (bumped, not tagged yet) or 'prerelease'",
    ' * (an -rc/-beta/-alpha version, never presented as the stable release). Evidence paths not listed',
    ' * here exist on DOCS_REF only. `npm run sync:counts:check` fails on drift.',
    ' */',
    '',
    "export type ReleaseStatus = 'released' | 'unreleased' | 'prerelease'",
    '',
    'export interface PackRelease {',
    '  tag: string',
    '  packVersion: string',
    '  status: ReleaseStatus',
    '  evidencePaths: readonly string[]',
    '}',
    '',
    'export const PACK_RELEASE: PackRelease = {',
    `  tag: '${tag}',`,
    `  packVersion: '${packVersion}',`,
    `  status: '${status}',`,
    `  evidencePaths: [${paths.map((p) => `\n    '${p}',`).join('')}${paths.length ? '\n  ' : ''}],`,
    '}',
    '',
    'const RELEASED: ReadonlySet<string> = new Set(PACK_RELEASE.evidencePaths)',
    '',
    '/** True when the evidence path exists at PACK_RELEASE.tag, not only on main. */',
    'export function isReleased(evidence: string): boolean {',
    '  return RELEASED.has(evidence)',
    '}',
    '',
  ].join('\n');
}

const CLAIMS_MIRROR = 'scripts/claims-rules.mjs';

/** Source from `const VISION_LINE` through the end of `lintLine`, without `export`. */
function rulesBlock(source) {
  const start = source.indexOf('const VISION_LINE');
  const lint = source.indexOf('function lintLine(');
  const end = lint < 0 ? -1 : source.indexOf('\n}\n', lint);
  if (start < 0 || end < 0) return null;
  return source.slice(start, end + 2).replace(/^export /gm, '').trim();
}

/** The site's claims rules must be the pack's rules: same source, same verdict on every register example. */
export async function claimsParityErrors(catalogTotal) {
  const packLint = path.join(PACK_ROOT, 'scripts/claims-lint.cjs');
  const registerPath = path.join(PACK_ROOT, 'docs/claims-register.json');
  if (!fs.existsSync(packLint) || !fs.existsSync(registerPath)) {
    return [`CLAIMS-PARITY: pack has no scripts/claims-lint.cjs or docs/claims-register.json`];
  }
  const errors = [];
  const mirrorSource = fs.readFileSync(path.join(SITE_ROOT, CLAIMS_MIRROR), 'utf8');
  if (rulesBlock(fs.readFileSync(packLint, 'utf8')) !== rulesBlock(mirrorSource)) {
    errors.push(`CLAIMS-PARITY: ${CLAIMS_MIRROR} rules differ from the pack's scripts/claims-lint.cjs (copy its rule block from const VISION_LINE through lintLine)`);
  }
  const pack = createRequire(import.meta.url)(packLint);
  const site = await import(path.join(SITE_ROOT, CLAIMS_MIRROR));
  const packIds = Object.keys(pack.RULES).sort().join(',');
  const siteIds = Object.keys(site.RULES).sort().join(',');
  if (packIds !== siteIds) errors.push(`CLAIMS-PARITY: rule ids differ (pack ${packIds}; site ${siteIds})`);
  const register = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
  for (const rule of register.rules || []) {
    for (const [kind, lines] of Object.entries(rule.examples || {})) {
      for (const line of lines) {
        const ctx = { line, heading: '', generatedBlock: false, catalogTotal };
        const verdict = (lint) => lint(ctx).map((f) => f.rule).sort().join(',');
        const packVerdict = verdict(pack.lintLine);
        const siteVerdict = verdict(site.lintLine);
        if (packVerdict !== siteVerdict) {
          errors.push(`CLAIMS-PARITY: ${rule.id} ${kind} example "${line}": pack [${packVerdict}] site [${siteVerdict}]`);
        }
      }
    }
  }
  return errors;
}

/** Write or check one generated file: 'same', 'drift' (under --check), or 'updated'. */
function syncGenerated(rel, expected, check) {
  const abs = path.join(SITE_ROOT, rel);
  const actual = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
  if (actual === expected) return 'same';
  if (check) {
    process.stderr.write(`DRIFT: ${rel}\n`);
    return 'drift';
  }
  fs.writeFileSync(abs, expected);
  process.stdout.write(`UPDATED: ${rel}\n`);
  return 'updated';
}

async function main() {
  const check = process.argv.includes('--check');
  const counts = computeCounts();
  let drift = false;
  let updates = 0;

  for (const rel of missingPackPaths()) {
    process.stderr.write(`MISSING-IN-PACK: ${rel} (linked by the site; fix the path or the pack)\n`);
    drift = true;
  }

  const refProblem = packRefMismatch();
  if (refProblem?.startsWith('REF-MISMATCH')) {
    process.stderr.write(`${refProblem}\n`);
    drift = true;
  } else if (refProblem) {
    process.stderr.write(`${refProblem}\n`);
  }

  for (const err of await claimsParityErrors(counts.total)) {
    process.stderr.write(`${err}\n`);
    drift = true;
  }

  const facts = computePackFacts();
  const release = releaseMembership(facts.version);
  if (release.error) {
    process.stderr.write(`${release.error}\n`);
    process.stderr.write(check ? '\nFix with: npm run sync:counts\n' : '\nSync stopped: see the errors above.\n');
    process.exit(1);
  }

  // Generated TS data modules
  for (const [rel, expected] of [
    [TS_DATA_FILE, renderTsModule(counts)],
    [PACK_FACTS_FILE, renderPackFacts(facts)],
    [PACK_RELEASE_FILE, renderPackRelease(release)],
  ]) {
    const status = syncGenerated(rel, expected, check);
    if (status === 'drift') drift = true;
    if (status === 'updated') updates++;
  }

  // Marker blocks
  for (const rel of DOC_TARGETS) {
    const abs = path.join(SITE_ROOT, rel);
    const r = rewriteMarkers(abs, { ...counts, packVersion: facts.version });
    if (r.status === 'missing') { process.stderr.write(`MISSING: ${rel}\n`); drift = true; continue; }
    if (r.status === 'no-marker') { process.stderr.write(`NO-MARKER: ${rel}\n`); drift = true; continue; }
    if (r.status === 'changed') {
      if (check) { process.stderr.write(`DRIFT: ${rel}\n`); drift = true; }
      else { fs.writeFileSync(abs, r.after); process.stdout.write(`UPDATED: ${rel}\n`); updates++; }
    } else if (!check) {
      process.stdout.write(`OK: ${rel}\n`);
    }
  }

  if (drift) {
    process.stderr.write(check ? '\nFix with: npm run sync:counts\n' : '\nSync stopped: see the errors above.\n');
    process.exit(1);
  }
  if (!check) {
    process.stdout.write(`\nPack: ${PACK_ROOT}\nTotal subagents: ${counts.total}\nUpdated ${updates} file(s).\n`);
  }
}

const isCli = process.argv[1] && __filename === path.resolve(process.argv[1]);
if (isCli) {
  main().catch((err) => {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  });
}
