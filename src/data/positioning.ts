/**
 * Approved positioning (PD-64 / PD-3 §6.3–§6.4), Stage 1 wording per PD-70:
 * Agentic SWE is named first and "AutoEng" does not appear. Every `evidence:`
 * path is checked against the pack by `npm run sync:counts:check`.
 */
import { CATALOG_TOTAL } from './catalog-counts'

export type Evidence = { id: string; evidence: string }

export type Pillar = {
  id: string
  title: string
  body: string
  guard: string
  evidence: ReadonlyArray<Evidence>
}

export const HERO = {
  eyebrow: 'Agentic SWE · open-source engine (MIT) · local by default',
  headline: 'AI engineering work with a record a person can review.',
  subhead:
    'Agentic SWE runs your coding agent through an explicit state machine. It writes every decision, cost, and piece of evidence into your repository, and stops for a human before work counts as approved. It is open source, local by default, and runs on the host you already use.',
} as const

export const PILLARS: ReadonlyArray<Pillar> = [
  {
    id: 'governed-execution',
    title: 'Governed execution',
    body: 'Work moves through lean, standard, or rigorous tracks. The engine rejects illegal transitions and missing artifacts. Validation runs your test command before a PR opens, and approval-wait requires a human approval record.',
    guard: 'The approval record lives in your repository. Turn on branch protection so the merge itself also needs a reviewer.',
    evidence: [
      { id: 'S1', evidence: 'scripts/work-engine.cjs' },
      { id: 'S4', evidence: 'scripts/lib/work-engine/acceptance.cjs' },
      { id: 'S5', evidence: 'scripts/lib/work-engine/engine.cjs' },
      { id: 'S6', evidence: 'scripts/lib/work-engine/budget.cjs' },
      { id: 'S22', evidence: 'scripts/lib/approval/human-approval.cjs' },
    ],
  },
  {
    id: 'reviewer-evidence',
    title: 'Evidence you can hand to a reviewer',
    body: 'Every transition writes state.json history and audit.log into your repo. /receipt renders them as markdown with no model-written summary. Policies merge deterministically and can be checked in CI.',
    guard: 'The receipt reflects the recorded artifacts. It does not independently verify external links such as the PR URL.',
    evidence: [
      { id: 'S2', evidence: 'scripts/render-receipt.cjs' },
      { id: 'S3', evidence: 'scripts/lib/state-machine-edges.cjs' },
      { id: 'S14', evidence: 'scripts/lib/replay/snapshot.cjs' },
      { id: 'S15', evidence: 'scripts/owai-conformance.cjs' },
      { id: 'S16', evidence: 'scripts/lib/policy/merge.cjs' },
    ],
  },
  {
    id: 'skills-compound',
    title: 'Skills that compound — carefully',
    body: `There are ${CATALOG_TOTAL} specialist prompts with catalog lint. Proven procedures can be replayed only after an eval gate, and they are demoted when they fail. Memory stays local unless you turn on an external provider.`,
    guard: 'Three optional features send data off the machine, and all three are off by default: embeddings, the LLM sliding summary, and the TypeSafe Jev classifier.',
    evidence: [
      { id: 'S11', evidence: 'scripts/lib/catalog/counts.cjs' },
      { id: 'S12', evidence: 'scripts/catalog-lint.cjs' },
      { id: 'S18', evidence: 'scripts/lib/descent/fingerprint.cjs' },
      { id: 'S19', evidence: 'scripts/lib/descent/ladder.cjs' },
      { id: 'S20', evidence: 'scripts/lib/skills/eval-gate.cjs' },
      { id: 'S21', evidence: 'scripts/lib/descent/promotion.cjs' },
      { id: 'S25', evidence: 'scripts/lib/memory' },
      { id: 'memory defaults', evidence: 'config/memory.default.json' },
      { id: 'Jev defaults', evidence: 'config/jev.default.json' },
    ],
  },
]

/** "Engineering that learns from verified executions." is approved only when backed by S18–S21. */
export const LEARNING = {
  title: 'Engineering that learns from verified executions.',
  evidence: [
    { id: 'S18', evidence: 'scripts/lib/descent/fingerprint.cjs' },
    { id: 'S19', evidence: 'scripts/lib/descent/ladder.cjs' },
    { id: 'S20', evidence: 'scripts/lib/skills/eval-gate.cjs' },
    { id: 'S21', evidence: 'scripts/lib/descent/promotion.cjs' },
  ],
} as const satisfies { title: string; evidence: ReadonlyArray<Evidence> }
