import { CATALOG_COUNTS, CATALOG_TOTAL } from './catalog-counts'

/**
 * Capability lists for the Available now / Planned component.
 *
 * An available item names the pack file (code, test, or document) that backs it;
 * `npm run sync:counts:check` fails when that path is missing from the pack.
 * Whether the item is in the release or only on main is generated from
 * the release tag (src/data/pack-release.ts), never typed by hand.
 * Planned items carry no dates, pricing, or commitments.
 */
export type CapabilityItem = {
  label: string
  detail?: string
  /** Pack path at DOCS_REF that backs an available item. */
  evidence?: string
  /** Pack test file at DOCS_REF that exercises the item. */
  tests?: string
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

/** Tested enterprise controls (ADR-017, PD-62). Managed and hybrid stay Planned (PD-62 C3). */
export const ENTERPRISE_CAPABILITIES: CapabilitySet = {
  available: [
    {
      label: 'Per-tenant store paths for a self-hosted install',
      detail:
        "The engine runs on your machines and in your CI; this project hosts nothing. A helper resolves each pilot tenant's store to its own directory and refuses a tenant id that would escape the store root. It is tested as library behaviour; the CLI and work engine do not apply it at runtime. Keep each tenant's store on its own volume, under its own OS user and file permissions.",
      evidence: 'scripts/lib/deployment/modes.cjs',
      tests: 'test/deployment-modes.test.js',
    },
    {
      label: 'Private-runner allow-list profile',
      detail:
        "A profile for your own CI runners admits only listed environment variables, drops secret-named ones, and denies network hosts that are not on its allow-list. It is tested as library behaviour; the CLI and work engine do not apply it at runtime, so installing the pack filters neither an agent's environment nor its network. Enforce the same environment and egress allow-lists at your runner and network. It is a process-level allow-list: isolating the runner stays with your CI provider.",
      evidence: 'scripts/lib/deployment/modes.cjs',
      tests: 'test/deployment-modes.test.js',
    },
    {
      label: 'Organisation role bindings in the policy check',
      detail:
        'Org-scoped operations need a role binding stored on disk and checked by the policy decision point. A missing binding denies, a binding for another tenant does not apply, and grants supplied by the caller cannot raise access.',
      evidence: 'scripts/lib/policy/org-rbac.cjs',
      tests: 'test/policy-org-rbac.test.js',
    },
    {
      label: 'Organisation memory shared inside one pilot tenant',
      detail:
        'Write tenant_id in .agentic-swe/tenant.json and set share_org_memory to share organisation and team memory inside that tenant only. Without the opt-in, memory stays local and private, and enabling it never turns private records public.',
      evidence: 'scripts/lib/memory/org-share.cjs',
      tests: 'test/org-share.test.js',
    },
    {
      label: 'Private, team, and organisation skills',
      detail:
        'Skill visibility is enforced when the registry searches and lists, so private, team, and organisation skills never appear in public search, and a request cannot widen what it sees.',
      evidence: 'scripts/lib/skills/skill-visibility.cjs',
      tests: 'test/skill-registry-search-visibility.test.js',
    },
  ],
  planned: [
    {
      label: 'Managed control plane',
      detail: 'Planned — not implemented. The pack has no managed plane; its threat model is written down as a documented limit.',
    },
    {
      label: 'Hybrid deployment with a remote service',
      detail:
        'Planned — not implemented. A fail-closed check is tested as library behaviour against a stub remote only; the engine never contacts a remote. Enforce fail-closed at your network.',
    },
    { label: 'SSO and data-retention controls', detail: 'Planned — not implemented.' },
  ],
}
