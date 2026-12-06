import { CATALOG_COUNTS, CATALOG_TOTAL } from './catalog-counts'

/**
 * Capability lists for the Available now / Planned component.
 *
 * An available item names the pack file (code, test, or document) that backs it;
 * `npm run sync:counts:check` fails when that path is missing from the pack.
 * Planned items carry no dates, pricing, or commitments.
 */
export type CapabilityItem = {
  label: string
  detail?: string
  /** Pack path at DOCS_REF that backs an available item. */
  evidence?: string
}

export type CapabilitySet = {
  available: readonly CapabilityItem[]
  planned: readonly CapabilityItem[]
}

/** Released-vs-roadmap footer (approved positioning, §6.5). */
export const PLANNED_FOOTER =
  'Planned items are under consideration, have no dates or pricing, and may change. Licensing for any future modules has not been decided.'

export const ROADMAP_CAPABILITIES: CapabilitySet = {
  available: [
    {
      label: 'Three-track state machine with engine-enforced transitions',
      detail: 'Lean, standard, and rigorous tracks over one graph. Illegal edges and missing artifacts are rejected.',
      evidence: 'scripts/work-engine.cjs',
    },
    {
      label: 'Acceptance-command gate before PR creation',
      detail: 'Validation runs your test command and refuses to continue on a non-zero exit.',
      evidence: 'scripts/lib/work-engine/acceptance.cjs',
    },
    {
      label: 'Human approval record required at approval-wait',
      detail: 'Leaving approval-wait needs a human approval record. Branch protection is still your control for merges.',
      evidence: 'scripts/lib/approval/human-approval.cjs',
    },
    {
      label: 'Deterministic /receipt and append-only audit.log',
      detail: 'The receipt is rendered from recorded files, with no model-written summary.',
      evidence: 'scripts/render-receipt.cjs',
    },
    {
      label: 'Policy-as-Code (org > repo > pack)',
      detail: 'Policies merge deterministically and can be checked in CI.',
      evidence: 'scripts/lib/policy/merge.cjs',
    },
    {
      label: `${CATALOG_TOTAL} specialist prompts with catalog lint`,
      detail: `Across ${CATALOG_COUNTS.categories.length} categories. Counts are generated from the pack.`,
      evidence: 'scripts/catalog-lint.cjs',
    },
    {
      label: 'Local durable memory and eval-gated procedure replay',
      detail: 'Unevaluated procedures are not replayed, and a procedure that keeps failing is demoted.',
      evidence: 'scripts/lib/descent/ladder.cjs',
    },
    {
      label: 'Multi-host setup',
      detail: 'Claude Code, Cursor, Codex, OpenCode, Antigravity, Windsurf, and Kiro; GitHub Copilot is partial.',
      evidence: 'scripts/setup.cjs',
    },
  ],
  planned: [
    { label: 'Sandboxed execution environments for verification' },
    { label: 'Gold benchmark corpus with regression merge gates' },
    { label: 'Signed or attested approvals and signed receipts' },
    { label: 'Cross-repository team view and policy drift reports' },
    { label: 'SSO and data-retention controls' },
    { label: 'Managed and hybrid deployment modes' },
    { label: 'One development model shared across every host' },
    { label: 'Jira and Linear integration' },
  ],
}

export const SKILLS_CAPABILITIES: CapabilitySet = {
  available: [
    {
      label: `${CATALOG_TOTAL} specialist subagent prompts`,
      detail: `Across ${CATALOG_COUNTS.categories.length} categories, counted from agents/subagents/ in the pack.`,
      evidence: 'scripts/lib/catalog/counts.cjs',
    },
    {
      label: 'Catalog lint in npm run verify',
      detail: 'Duplicate names, overlapping purposes, and missing required tools fail the check.',
      evidence: 'scripts/catalog-lint.cjs',
    },
    {
      label: 'First-party skill library with eval attestations',
      detail: 'Each library skill pins a digest and records how it was validated.',
      evidence: 'config/first-party-skill-library.json',
    },
    {
      label: 'Generated public skill catalog',
      detail: 'Name, version, maintainer, digest, origin, and validation status, generated from the library and git tags.',
      evidence: 'docs/catalog/skills.md',
    },
    {
      label: 'Local skill registry',
      detail: 'Publish, install, resolve, deprecate, and revoke skills locally, with visibility enforced on search.',
      evidence: 'scripts/lib/skills/skill-registry.cjs',
    },
    {
      label: 'Fail-closed eval gate',
      detail: 'The gate blocks autonomous use of unevaluated skills.',
      evidence: 'scripts/lib/skills/eval-gate.cjs',
    },
  ],
  planned: [
    { label: 'Skill catalog browsable on this site', detail: 'Rendered from the generated catalog JSON.' },
    { label: 'Release provenance for published artifacts', detail: 'Release checksums and npm provenance attestations.' },
  ],
}

export const ENTERPRISE_CAPABILITIES: CapabilitySet = {
  available: [
    {
      label: 'Self-hosted install',
      detail: 'The engine runs on your machines and in your CI. This project hosts nothing.',
      evidence: 'docs/adr/0017-enterprise-tenancy.md',
    },
  ],
  planned: [
    { label: 'Managed and hybrid deployment modes', detail: 'Planned — not implemented.' },
  ],
}
