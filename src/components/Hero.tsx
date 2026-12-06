import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { InstallPlatformModal, type InstallPlatformId } from './InstallPlatformModal'
import { CATALOG_TOTAL } from '../data/catalog-counts'
import { packFileUrl, packTreeUrl } from '../data/pack-docs.js'
import { PACK_FACTS } from '../data/pack-facts'
import { PACK_RELEASE } from '../data/pack-release'
import { HERO } from '../data/positioning'
import { releaseLabel } from '../data/project-status'

const INSTALL_DOC_PATHS: Record<InstallPlatformId, string> = {
  claude: '../content/docs/claude-code-plugin.md',
  cursor: '../content/docs/cursor-plugin.md',
  codex: '../content/docs/README.codex.md',
  opencode: '../content/docs/README.opencode.md',
  antigravity: '../content/docs/antigravity.md',
}

const rawInstallDocs = import.meta.glob<string>(
  [
    '../content/docs/claude-code-plugin.md',
    '../content/docs/cursor-plugin.md',
    '../content/docs/README.codex.md',
    '../content/docs/README.opencode.md',
    '../content/docs/antigravity.md',
  ],
  { query: '?raw', import: 'default', eager: true },
)

const PLATFORMS: { id: InstallPlatformId; label: string; hint: string }[] = [
  { id: 'claude', label: 'Claude Code', hint: 'Setup CLI + plugin lifecycle' },
  { id: 'cursor', label: 'Cursor', hint: 'Setup CLI + session hooks' },
  { id: 'codex', label: 'Codex', hint: 'Setup CLI; trust hooks to run' },
  { id: 'opencode', label: 'OpenCode', hint: 'Setup CLI + chat-turn lifecycle' },
  { id: 'antigravity', label: 'Antigravity', hint: 'PreInvocation + Stop lifecycle' },
]

function installMarkdown(id: InstallPlatformId): string {
  const path = INSTALL_DOC_PATHS[id]
  const raw = rawInstallDocs[path]
  if (typeof raw !== 'string') {
    throw new Error(`Missing install doc bundle for ${path}`)
  }
  return raw
}

/**
 * Approved hero (PD-64 §6.3, Stage 1 wording). Every proof-strip value comes from
 * a generated module (`catalog-counts.ts`, `pack-facts.ts`) and links to the pack
 * at `DOCS_REF`.
 */
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__inner">
        <p className="hero__eyebrow">
          <span className="hero__eyebrow-dot" aria-hidden />
          <span className="hero__eyebrow-text">{HERO.eyebrow}</span>
        </p>

        <h1 id="hero-title" className="hero__title">
          AI engineering work with a record{' '}
          <span className="hero__title-accent">a person can review.</span>
        </h1>

        <p className="hero__lead">{HERO.subhead}</p>

        <div className="hero__actions">
          <a className="btn btn-primary" href="#install">
            Install Agentic SWE
          </a>
          <a className="btn btn-ghost" href="#receipt">
            See a real receipt
          </a>
          <Link className="btn btn-ghost" to="/roadmap">
            Read the roadmap
          </Link>
        </div>

        <ul className="hero__proof" aria-label="Facts generated from the Agentic SWE pack">
          <li className="hero__proof-item">
            <span className="hero__proof-value">{PACK_FACTS.tracks.length}</span>
            <span className="hero__proof-label">
              <a href={packFileUrl('config/budget-thresholds.default.json')} target="_blank" rel="noopener noreferrer">
                tracks over one state machine
              </a>
            </span>
          </li>
          <li className="hero__proof-item">
            <span className="hero__proof-value">{CATALOG_TOTAL}</span>
            <span className="hero__proof-label">
              <a href={packTreeUrl('agents/subagents')} target="_blank" rel="noopener noreferrer">
                specialist prompts (generated count)
              </a>
            </span>
          </li>
          <li className="hero__proof-item">
            <span className="hero__proof-value">{PACK_FACTS.skills.active}</span>
            <span className="hero__proof-label">
              <a href={packFileUrl('docs/catalog/skills.md')} target="_blank" rel="noopener noreferrer">
                first-party skills in the generated catalog
              </a>
            </span>
          </li>
          <li className="hero__proof-item">
            <span className="hero__proof-value">/receipt</span>
            <span className="hero__proof-label">
              reproducible from{' '}
              <a href={packTreeUrl(PACK_FACTS.receiptFixture)} target="_blank" rel="noopener noreferrer">
                <code>{PACK_FACTS.receiptFixture}</code>
              </a>
            </span>
          </li>
          <li className="hero__proof-item">
            <span className="hero__proof-value">{PACK_RELEASE.tag}</span>
            <span className="hero__proof-label">
              <a href={packFileUrl('package.json')} target="_blank" rel="noopener noreferrer">
                {releaseLabel()}
              </a>
            </span>
          </li>
        </ul>
      </div>
    </section>
  )
}

/**
 * Platform picker + install instructions modal. Rendered below the first
 * viewport by `HomePage`; also safe to reuse on other marketing pages.
 */
export function InstallPlatforms() {
  const [modalId, setModalId] = useState<InstallPlatformId | null>(null)

  const close = useCallback(() => setModalId(null), [])

  const modalTitle = useMemo(() => {
    if (!modalId) return ''
    const platform = PLATFORMS.find((p) => p.id === modalId)
    return platform ? `Install · ${platform.label}` : ''
  }, [modalId])

  const modalMarkdown = useMemo(() => (modalId ? installMarkdown(modalId) : ''), [modalId])

  return (
    <div className="install-picker">
      <ul className="install-picker__grid">
        {PLATFORMS.map((platform) => (
          <li key={platform.id} className="install-picker__cell">
            <button
              type="button"
              className="install-picker__tile"
              onClick={() => setModalId(platform.id)}
              aria-haspopup="dialog"
            >
              <span className="install-picker__name">{platform.label}</span>
              <span className="install-picker__hint">{platform.hint}</span>
            </button>
          </li>
        ))}
      </ul>

      <p className="install-picker__note">
        Pick a host to read its install notes. Windsurf, Kiro, GitHub Copilot, and generic VS Code are in the
        setup menu — Copilot is partial, and VS Code does not capture transcripts. Every native
        host runs the same local package. See the <Link to="/docs/installation">installation guide</Link>, the{' '}
        <Link to="/docs/golden-path">golden path</Link>, or <Link to="/capabilities">host boundaries</Link>.
      </p>

      <InstallPlatformModal
        open={modalId !== null}
        title={modalTitle}
        markdown={modalMarkdown}
        onClose={close}
      />
    </div>
  )
}
