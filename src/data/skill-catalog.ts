/**
 * The public skill catalog (AE-044b). The only data source is the pack's
 * generated docs/catalog/skills.json, vendored byte for byte into
 * src/data/skill-catalog/ by `npm run sync:skills` from the pack at DOCS_REF.
 * `npm run build` validates it against the vendored schema first, and
 * `npm run sync:counts:check` fails when it drifts from the pack.
 */
import catalogSource from './skill-catalog/skills.json?raw'

export const SKILL_STATES = ['active', 'deprecated', 'revoked'] as const
export const VALIDATION_STATUSES = ['verified', 'reviewed', 'unreviewed', 'failed'] as const
export const SKILL_ORIGINS = ['first-party', 'third-party', 'generated', 'unknown'] as const

export type SkillState = (typeof SKILL_STATES)[number]
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number]
export type SkillOrigin = (typeof SKILL_ORIGINS)[number]

export interface ContentDigest {
  algorithm: 'sha256'
  value: string
  recomputed_from: string
  verified: boolean
}

export interface GitProvenance {
  tag: string
  status: 'present' | 'not-created'
  commit: string | null
}

export interface ApprovalProvenance {
  required: boolean
  status: 'verified' | 'unverified' | 'not-required'
  ref: string | null
  kind: 'work' | 'github_pr' | null
  code: string | null
}

export interface SkillVersion {
  version: string
  state: SkillState
  visibility: string
  digest: string
  tag: string
  tag_present: boolean
  commit: string | null
  validation_status: ValidationStatus
  sources: string[]
  provenance: { content_digest: ContentDigest; git: GitProvenance; approval: ApprovalProvenance }
}

export interface SkillEntry {
  name: string
  description: string
  kind: string
  visibility: string
  state: SkillState
  current_version: string | null
  maintainer: string
  digest: string
  origin: SkillOrigin
  license: string | null
  derived_from: { upstream: string; license: string | null; notice: string | null } | null
  validation: { status: ValidationStatus; method: string; rules: string[]; errors: string[] }
  provenance: { version: string; content_digest: ContentDigest; git: GitProvenance; approval: ApprovalProvenance }
  versions: SkillVersion[]
}

export interface SkillCatalog {
  catalog_version: number
  generator: string
  visibility: string
  sources: {
    first_party_library: string | null
    first_party_attestation_digest: string | null
    registry: boolean
    git_tags: string
  }
  counts: { skills: number; active: number; deprecated: number; revoked: number }
  release_provenance: {
    archives: { checksums_file: string; produced_by: string; verify_command: string; scope: string }
    npm: { status: string; attestation: null; note: string }
  }
  skills: SkillEntry[]
}

export const SKILL_CATALOG: SkillCatalog = JSON.parse(catalogSource)

/**
 * Entries a visitor may see: public entries with their public versions only.
 * An entry left with no public version, or whose current or provenance version
 * is not public, is dropped. The generator already excludes private, org, and
 * team skills; this holds even if a catalog does not.
 */
export function publicSkills(catalog: SkillCatalog): SkillEntry[] {
  return (catalog.skills ?? [])
    .filter((entry) => entry.visibility === 'public')
    .map((entry) => ({ ...entry, versions: (entry.versions ?? []).filter((v) => v.visibility === 'public') }))
    .filter((entry) => {
      const shown = new Set(entry.versions.map((v) => v.version))
      return (
        shown.size > 0 &&
        shown.has(entry.provenance?.version) &&
        (entry.current_version === null || shown.has(entry.current_version))
      )
    })
}

export type SkillCounts = { skills: number } & Record<SkillState, number>

export function skillCounts(entries: readonly SkillEntry[]): SkillCounts {
  const counts: SkillCounts = { skills: entries.length, active: 0, deprecated: 0, revoked: 0 }
  for (const entry of entries) if (SKILL_STATES.includes(entry.state)) counts[entry.state] += 1
  return counts
}

/** Distinct kinds (the catalog's category field), sorted. */
export function skillKinds(entries: readonly SkillEntry[]): string[] {
  return [...new Set(entries.map((entry) => entry.kind))].sort()
}

export interface SkillFilter {
  q: string
  kind: string
  validation: string
  origin: string
  state: string
}

export const FILTER_KEYS = ['q', 'kind', 'validation', 'origin', 'state'] as const satisfies ReadonlyArray<keyof SkillFilter>

/** `q` is kept as typed so the search box does not drop a space between words. */
export function filterFromParams(params: URLSearchParams): SkillFilter {
  const read = (key: keyof SkillFilter) => params.get(key) ?? ''
  return { q: read('q'), kind: read('kind'), validation: read('validation'), origin: read('origin'), state: read('state') }
}

/** Search params for a filter; empty fields are left out so the URL stays short. */
export function paramsFromFilter(filter: SkillFilter): URLSearchParams {
  const params = new URLSearchParams()
  for (const key of FILTER_KEYS) if (filter[key]) params.set(key, filter[key])
  return params
}

/**
 * Entries matching every set field. `q` matches name, description, and kind,
 * case-insensitively; every word in it has to match.
 */
export function filterSkills(entries: readonly SkillEntry[], filter: SkillFilter): SkillEntry[] {
  const words = filter.q.toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((entry) => {
    if (filter.kind && entry.kind !== filter.kind) return false
    if (filter.validation && entry.validation.status !== filter.validation) return false
    if (filter.origin && entry.origin !== filter.origin) return false
    if (filter.state && entry.state !== filter.state) return false
    if (!words.length) return true
    const haystack = `${entry.name} ${entry.description} ${entry.kind}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}
