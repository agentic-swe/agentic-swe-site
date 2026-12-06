import { useMemo, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PackDocLink } from '../components/PackDocLink'
import { DOCS_REF, PACK_DOCS, PACK_SECURITY_ADVISORY_URL, packFileUrl } from '../data/pack-docs.js'
import {
  FILTER_KEYS,
  SKILL_CATALOG,
  SKILL_ORIGINS,
  SKILL_STATES,
  VALIDATION_STATUSES,
  filterFromParams,
  filterSkills,
  paramsFromFilter,
  publicSkills,
  skillCounts,
  skillKinds,
  type ApprovalProvenance,
  type GitProvenance,
  type SkillCatalog,
  type SkillEntry,
  type SkillFilter,
  type SkillState,
} from '../data/skill-catalog'
import './SkillCatalogPage.css'

const LABELS: Record<string, string> = {
  active: 'Active',
  deprecated: 'Deprecated',
  revoked: 'Revoked',
  verified: 'Verified',
  reviewed: 'Reviewed',
  unreviewed: 'Unreviewed',
  failed: 'Failed',
  'first-party': 'First-party',
  'third-party': 'Third-party',
  generated: 'Generated',
  unknown: 'Unknown',
  'first-party-library': 'first-party library',
  registry: 'registry',
}

const label = (value: string) => LABELS[value] ?? value

function gitText(git: GitProvenance) {
  return git.status === 'present' && git.commit ? `${git.tag} at commit ${git.commit}` : `${git.tag} (tag not created yet)`
}

function approvalText(approval: ApprovalProvenance) {
  if (approval.status === 'verified') return `Verified approval: ${approval.ref}`
  if (approval.status === 'unverified') return `Required but not verified (${approval.code}); no approval reference is shown`
  return 'Not required for this origin'
}

function StateBadge({ state }: { state: SkillState }) {
  return <span className={`skill-badge skill-badge--${state}`}>{label(state)}</span>
}

function FilterSelect({
  id,
  name,
  text,
  value,
  options,
  onChange,
}: {
  id: string
  name: keyof SkillFilter
  text: string
  value: string
  options: readonly string[]
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void
}) {
  return (
    <div className="skill-filter__field">
      <label htmlFor={id}>{text}</label>
      <select id={id} name={name} value={value} onChange={onChange}>
        <option value="">All</option>
        {(value && !options.includes(value) ? [...options, value] : options).map((option) => (
          <option key={option} value={option}>
            {label(option)}
          </option>
        ))}
      </select>
    </div>
  )
}

function SkillCard({ entry }: { entry: SkillEntry }) {
  const headingId = `skill-${entry.name}`
  const revokedVersions = entry.versions.filter((v) => v.state === 'revoked').map((v) => v.version)
  const digest = entry.provenance.content_digest
  return (
    <li>
      <article className={`skill-card skill-card--${entry.state}`} aria-labelledby={headingId} data-skill={entry.name}>
        <header className="skill-card__head">
          <h3 id={headingId}>{entry.name}</h3>
          <StateBadge state={entry.state} />
        </header>
        {entry.state === 'revoked' && (
          <p className="skill-card__revoked">
            Revoked. Do not install this skill, and remove any copy you already have.
          </p>
        )}
        <p className="skill-card__description">{entry.description}</p>
        <dl className="skill-card__facts">
          <div>
            <dt>Current version</dt>
            <dd>{entry.current_version ?? 'None: every version is revoked'}</dd>
          </div>
          <div>
            <dt>Kind</dt>
            <dd>{entry.kind}</dd>
          </div>
          <div>
            <dt>Maintainer</dt>
            <dd>{entry.maintainer}</dd>
          </div>
          <div>
            <dt>Origin</dt>
            <dd>
              {label(entry.origin)}
              {entry.derived_from &&
                `, derived from ${entry.derived_from.upstream}${entry.derived_from.license ? ` (${entry.derived_from.license})` : ''}${entry.derived_from.notice ? `; attribution in ${entry.derived_from.notice}` : ''}`}
            </dd>
          </div>
          <div>
            <dt>License</dt>
            <dd>{entry.license ?? 'Not stated'}</dd>
          </div>
          <div>
            <dt>Validation</dt>
            <dd>
              <span data-validation={entry.validation.status}>{label(entry.validation.status)}</span> by{' '}
              <code>{entry.validation.method}</code>
              {entry.validation.rules.length > 0 && <> (checks: {entry.validation.rules.join(', ')})</>}
              {entry.validation.errors.length > 0 && <> Errors: {entry.validation.errors.join('; ')}</>}
            </dd>
          </div>
          <div>
            <dt>Content digest</dt>
            <dd>
              <code className="skill-digest">{`${digest.algorithm}:${digest.value}`}</code>{' '}
              {digest.verified ? 'recomputed' : 'recorded'} from <code>{digest.recomputed_from}</code> at catalog build
            </dd>
          </div>
          <div>
            <dt>Git tag</dt>
            <dd>
              <code className="skill-digest">{gitText(entry.provenance.git)}</code>
            </dd>
          </div>
          <div>
            <dt>Approval</dt>
            <dd>{approvalText(entry.provenance.approval)}</dd>
          </div>
          <div>
            <dt>Revoked</dt>
            <dd data-revoked={entry.state === 'revoked' ? 'yes' : revokedVersions.length ? 'some' : 'no'}>
              {entry.state === 'revoked'
                ? 'Yes, every version'
                : revokedVersions.length
                  ? `Versions ${revokedVersions.join(', ')}`
                  : 'No'}
            </dd>
          </div>
        </dl>
        <div className="skill-versions" role="region" aria-label={`Version history for ${entry.name}`} tabIndex={0}>
          <table>
            <caption>Version history</caption>
            <thead>
              <tr>
                <th scope="col">Version</th>
                <th scope="col">State</th>
                <th scope="col">Validation</th>
                <th scope="col">Content digest (sha256)</th>
                <th scope="col">Tag</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {entry.versions.map((version) => (
                <tr key={version.version} data-version={version.version}>
                  <th scope="row">{version.version}</th>
                  <td>{label(version.state)}</td>
                  <td>{label(version.validation_status)}</td>
                  <td>
                    <code className="skill-digest">{version.digest}</code>
                  </td>
                  <td>
                    <code className="skill-digest">{gitText(version.provenance.git)}</code>
                  </td>
                  <td>{version.sources.map(label).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </li>
  )
}

export function SkillCatalogPage({ catalog = SKILL_CATALOG }: { catalog?: SkillCatalog }) {
  const [params, setParams] = useSearchParams()
  const entries = useMemo(() => publicSkills(catalog), [catalog])
  const counts = useMemo(() => skillCounts(entries), [entries])
  const kinds = useMemo(() => skillKinds(entries), [entries])
  const filter = filterFromParams(params)
  const shown = filterSkills(entries, filter)
  const filtered = FILTER_KEYS.some((key) => filter[key])

  const update = (key: keyof SkillFilter) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setParams(paramsFromFilter({ ...filter, [key]: event.target.value }), { replace: true })

  const { sources, release_provenance: release } = catalog

  return (
    <main id="main-content" className="page-main reveal visible skill-catalog-page">
      <p className="section-label">// skills / catalog</p>
      <h1>Skill catalog</h1>
      <p className="product-lede">
        Public skills from the pack's generated catalog, each with its version history, validation status,
        maintainer, provenance, and revoked state. This page is built from that catalog file only; search and filters
        run in your browser.
      </p>
      <p className="skill-catalog__summary" data-counts>
        <span data-count="skills">{counts.skills}</span> public skills:{' '}
        <span data-count="active">{counts.active}</span> active,{' '}
        <span data-count="deprecated">{counts.deprecated}</span> deprecated,{' '}
        <span data-count="revoked">{counts.revoked}</span> revoked.
      </p>
      <p className="skill-catalog__source">
        Generated by <code>{catalog.generator}</code> in the pack at <code>{DOCS_REF}</code> from{' '}
        {sources.first_party_library ? <code>{sources.first_party_library}</code> : 'no first-party library'}
        {sources.registry ? ' and the local skill registry' : ''}, with version tags from <code>{sources.git_tags}</code>.
        Raw data:{' '}
        <a href={packFileUrl('docs/catalog/skills.json')} target="_blank" rel="noopener noreferrer">
          skills.json
        </a>{' '}
        and its{' '}
        <a href={packFileUrl('schemas/skill-catalog.schema.json')} target="_blank" rel="noopener noreferrer">
          schema
        </a>
        . Back to <Link to="/skills">Skills</Link>.
      </p>

      <h2 id="skill-search-heading">Search and filter</h2>
      <form className="skill-filter" role="search" aria-labelledby="skill-search-heading" onSubmit={(e) => e.preventDefault()}>
        <div className="skill-filter__field skill-filter__field--wide">
          <label htmlFor="skill-q">Name or description</label>
          <input id="skill-q" name="q" type="search" value={filter.q} onChange={update('q')} autoComplete="off" />
        </div>
        <FilterSelect id="skill-kind" name="kind" text="Category" value={filter.kind} options={kinds} onChange={update('kind')} />
        <FilterSelect
          id="skill-validation"
          name="validation"
          text="Validation status"
          value={filter.validation}
          options={VALIDATION_STATUSES}
          onChange={update('validation')}
        />
        <FilterSelect id="skill-origin" name="origin" text="Origin" value={filter.origin} options={SKILL_ORIGINS} onChange={update('origin')} />
        <FilterSelect id="skill-state" name="state" text="State (including revoked)" value={filter.state} options={SKILL_STATES} onChange={update('state')} />
        {filtered && (
          <button type="button" className="skill-filter__clear" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </button>
        )}
      </form>

      <h2>Skills</h2>
      <p className="skill-catalog__status" role="status">
        Showing <span data-shown>{shown.length}</span> of {entries.length} skills.
      </p>
      {shown.length ? (
        <ul className="skill-list">
          {shown.map((entry) => (
            <SkillCard key={entry.name} entry={entry} />
          ))}
        </ul>
      ) : (
        <p className="skill-catalog__empty">No skill matches these filters.</p>
      )}

      <h2>Release provenance</h2>
      <p>
        Release archives ({release.archives.scope}) are listed in <code>{release.archives.checksums_file}</code>, produced
        by <code>{release.archives.produced_by}</code>. Check a download with <code>{release.archives.verify_command}</code>.
        npm provenance: {release.npm.status}; {release.npm.note}.
      </p>

      <h2>Contribute a skill</h2>
      <p>
        The rules for sending a skill, who reviews it, and how it gets published are in{' '}
        <PackDocLink doc={PACK_DOCS.skillContribution}>the skill contribution guide</PackDocLink>.
      </p>

      <h2>Report a malicious or vulnerable skill</h2>
      <p>
        Report it privately with a{' '}
        <a href={PACK_SECURITY_ADVISORY_URL} target="_blank" rel="noopener noreferrer">
          private vulnerability report
        </a>
        , not a public issue. Include the skill name, version, and content digest from this page.{' '}
        <a
          href={packFileUrl('docs/skill-contribution.md', '#reporting-a-malicious-or-vulnerable-skill')}
          target="_blank"
          rel="noopener noreferrer"
        >
          What to include and how a skill is revoked
        </a>{' '}
        and the{' '}
        <a href={packFileUrl('SECURITY.md', '#skills')} target="_blank" rel="noopener noreferrer">
          security policy for skills
        </a>{' '}
        explain the rest.
      </p>
    </main>
  )
}
