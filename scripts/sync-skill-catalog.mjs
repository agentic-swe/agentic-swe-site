#!/usr/bin/env node
/**
 * Vendor the pack's public skill catalog into the site (AE-044b). The catalog
 * page renders only from these two files, copied byte for byte from a pack
 * checkout at DOCS_REF:
 *
 *   docs/catalog/skills.json            -> src/data/skill-catalog/skills.json
 *   schemas/skill-catalog.schema.json   -> src/data/skill-catalog/skill-catalog.schema.json
 *
 * Usage:
 *   AGENTIC_SWE_PACK=/path/to/agentic-swe node scripts/sync-skill-catalog.mjs           copy, then validate
 *   AGENTIC_SWE_PACK=/path/to/agentic-swe node scripts/sync-skill-catalog.mjs --check   fail on drift, ref, or schema
 *   node scripts/sync-skill-catalog.mjs --validate [--catalog <file>]                  validate the committed copy (build)
 *
 * --validate needs no pack checkout and no network; `npm run build` runs it
 * first, so a catalog that does not match the vendored schema fails the build.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOCS_REF } from '../src/data/pack-docs.js'
import { validateSchema } from './json-schema-lite.mjs'
import { packRefMismatch } from './sync-catalog-counts.mjs'

const __filename = fileURLToPath(import.meta.url)
const SITE_ROOT = path.resolve(path.dirname(__filename), '..')

export const VENDORED = [
  { pack: 'docs/catalog/skills.json', site: 'src/data/skill-catalog/skills.json' },
  { pack: 'schemas/skill-catalog.schema.json', site: 'src/data/skill-catalog/skill-catalog.schema.json' },
]
const [CATALOG, SCHEMA] = VENDORED

const STATES = ['active', 'deprecated', 'revoked']

/**
 * Schema errors plus the checks the schema cannot express: counts that match
 * the entries, unique names, and no entry or version that is not public.
 */
export function catalogErrors(catalog, schema) {
  const errors = validateSchema(schema, catalog).map((e) => `SCHEMA: ${e}`)
  const skills = Array.isArray(catalog?.skills) ? catalog.skills : []
  for (const [i, entry] of skills.entries()) {
    if (entry?.visibility !== 'public') errors.push(`NON-PUBLIC: skills[${i}] ${entry?.name} is ${entry?.visibility}`)
    for (const [j, version] of (Array.isArray(entry?.versions) ? entry.versions : []).entries()) {
      if (version?.visibility !== 'public') {
        errors.push(`NON-PUBLIC: skills[${i}].versions[${j}] ${entry?.name}@${version?.version} is ${version?.visibility}`)
      }
    }
  }
  const names = skills.map((entry) => entry?.name)
  const duplicates = [...new Set(names.filter((name, i) => names.indexOf(name) !== i))]
  if (duplicates.length) errors.push(`DUPLICATE: ${duplicates.join(', ')}`)
  const counts = catalog?.counts ?? {}
  if (counts.skills !== skills.length) errors.push(`COUNTS: counts.skills is ${counts.skills}, the catalog lists ${skills.length}`)
  for (const state of STATES) {
    const actual = skills.filter((entry) => entry?.state === state).length
    if (counts[state] !== actual) errors.push(`COUNTS: counts.${state} is ${counts[state]}, the catalog lists ${actual}`)
  }
  return errors
}

function readJson(abs, label) {
  if (!fs.existsSync(abs)) throw new Error(`${label} missing: ${abs}`)
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'))
  } catch (err) {
    throw new Error(`${label} is not JSON: ${abs} (${err.message})`)
  }
}

/** Validate a catalog file against the vendored schema. Returns error strings. */
export function validateFiles(catalogPath = path.join(SITE_ROOT, CATALOG.site), schemaPath = path.join(SITE_ROOT, SCHEMA.site)) {
  return catalogErrors(readJson(catalogPath, 'catalog'), readJson(schemaPath, 'schema'))
}

/**
 * Compare (or copy) the pack's catalog and schema with the vendored copies.
 * Returns { errors, drift, updated }; nothing is written when there are errors.
 */
export function syncFromPack(packRoot, { check = false, siteRoot = SITE_ROOT, ref = DOCS_REF } = {}) {
  const errors = []
  const warnings = []
  const refProblem = packRefMismatch(packRoot, ref)
  if (refProblem?.startsWith('REF-MISMATCH')) errors.push(refProblem)
  else if (refProblem) warnings.push(refProblem)
  const missing = VENDORED.filter((file) => !fs.existsSync(path.join(packRoot, file.pack)))
  for (const file of missing) errors.push(`MISSING-IN-PACK: ${file.pack} (under ${packRoot})`)
  if (missing.length) return { errors, warnings, drift: [], updated: [] }

  errors.push(...validateFiles(path.join(packRoot, CATALOG.pack), path.join(packRoot, SCHEMA.pack)))
  const drift = []
  const updated = []
  const pending = []
  for (const file of VENDORED) {
    const expected = fs.readFileSync(path.join(packRoot, file.pack))
    const target = path.join(siteRoot, file.site)
    const actual = fs.existsSync(target) ? fs.readFileSync(target) : null
    if (actual && actual.equals(expected)) continue
    if (check) drift.push(file.site)
    else pending.push([target, expected, file.site])
  }
  if (!errors.length) {
    for (const [target, bytes, rel] of pending) {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, bytes)
      updated.push(rel)
    }
  }
  return { errors, warnings, drift, updated }
}

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function main() {
  if (process.argv.includes('--validate')) {
    const catalogPath = argValue('--catalog') ? path.resolve(argValue('--catalog')) : undefined
    const errors = validateFiles(catalogPath)
    if (errors.length) {
      process.stderr.write(`${errors.join('\n')}\n\nThe skill catalog does not match its schema; run npm run sync:skills against the pack.\n`)
      process.exit(1)
    }
    process.stdout.write(`skill catalog: valid against ${SCHEMA.site}\n`)
    return
  }
  const check = process.argv.includes('--check')
  const packRoot = process.env.AGENTIC_SWE_PACK
    ? path.resolve(process.env.AGENTIC_SWE_PACK)
    : path.resolve(SITE_ROOT, '..', 'agentic-swe')
  const { errors, warnings, drift, updated } = syncFromPack(packRoot, { check })
  for (const line of warnings) process.stderr.write(`${line}\n`)
  for (const line of errors) process.stderr.write(`${line}\n`)
  for (const rel of drift) process.stderr.write(`DRIFT: ${rel}\n`)
  for (const rel of updated) process.stdout.write(`UPDATED: ${rel}\n`)
  if (errors.length || drift.length) {
    process.stderr.write(check ? '\nFix with: npm run sync:skills\n' : '\nSync stopped: see the errors above.\n')
    process.exit(1)
  }
}

const isCli = process.argv[1] && __filename === path.resolve(process.argv[1])
if (isCli) {
  try {
    main()
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`)
    process.exit(1)
  }
}
