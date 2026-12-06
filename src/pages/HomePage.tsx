import { Link } from 'react-router-dom'
import { Hero, InstallPlatforms } from '../components/Hero'
import { PipelineViz } from '../components/PipelineViz'
import { SetupButton } from '../components/SetupButton'
import { CATALOG_COUNTS, CATALOG_TOTAL } from '../data/catalog-counts'
import { packFileUrl } from '../data/pack-docs.js'
import { LEARNING, PILLARS, type Evidence } from '../data/positioning'

const AUDIENCE_PATHS: ReadonlyArray<{ id: string; title: string; note: string }> = [
  { id: 'developers', title: 'Developers', note: 'Install it and run one work item' },
  { id: 'managers', title: 'Engineering managers', note: 'Tracks, budgets, and review gates' },
  { id: 'security', title: 'Security and compliance', note: 'Evidence, actors, and privacy limits' },
  { id: 'stakeholders', title: 'Non-technical readers', note: 'What the record is, in plain language' },
  { id: 'business', title: 'Business evaluators', note: 'Adoption cost, without invented ROI' },
  { id: 'partners', title: 'Investors and partners', note: 'Project status, not a pitch deck' },
]

/**
 * Sample receipt values come from the checked-in fixture
 * `test/fixtures/receipt/lean-happy/` in the agentic-swe repository. The
 * fixture's duration and cost fields are synthetic, so they are left out
 * (PD-70: no cost or speed figures).
 */
const RECEIPT_META: ReadonlyArray<readonly [string, string]> = [
  ['Work ID', 'add-retry-logic'],
  ['Track', 'lean'],
  ['Status', 'completed'],
  ['PR', 'example/repo#142'],
]

const RECEIPT_DECISIONS: ReadonlyArray<{ edge: string; evidence: string }> = [
  { edge: 'feasibility → lean-track-check', evidence: 'lean signal → feasibility.md#L1-L20' },
  { edge: 'lean-track-check → lean-track-implementation', evidence: 'verdict: simple' },
  { edge: 'lean-track-implementation → validation', evidence: 'implementation complete → implementation.md' },
  { edge: 'validation → pr-creation', evidence: 'tests green' },
  { edge: 'pr-creation → approval-wait', evidence: 'PR opened' },
  { edge: 'approval-wait → completed', evidence: 'approved by a human reviewer' },
]

function EvidenceLinks({ items }: { items: ReadonlyArray<Evidence> }) {
  return (
    <ul className="evidence-links" aria-label="Evidence in the Agentic SWE repository">
      {items.map((item) => (
        <li key={`${item.id}-${item.evidence}`}>
          <a href={packFileUrl(item.evidence)} target="_blank" rel="noopener noreferrer">
            <span className="evidence-links__id">{item.id}</span> <code>{item.evidence}</code>
          </a>
        </li>
      ))}
    </ul>
  )
}

const DESCENT_DEFAULT_CONFIG = packFileUrl('config/descent.default.json')

const LADDER: ReadonlyArray<{
  tier: string
  name: string
  cost: string
  desc: string
}> = [
  {
    tier: 'L0',
    name: 'Reflex',
    cost: 'default budget estimate (configurable)',
    desc: 'Replay a recorded procedure, the repo map, an engine transition, or the lint and test oracle. No model call at all.',
  },
  {
    tier: 'L1',
    name: 'Recall',
    cost: 'default budget estimate (configurable)',
    desc: 'A procedure matches closely enough to verify rather than re-derive. Memory supplies the context.',
  },
  {
    tier: 'L2',
    name: 'Assist',
    cost: 'default budget estimate (configurable)',
    desc: 'Memory-guided verification and repo-map test selection narrow the work before the model sees it.',
  },
  {
    tier: 'L3',
    name: 'Deliberate',
    cost: 'default budget estimate (configurable)',
    desc: 'The frontier model reasons from scratch. This is the tier every new problem starts on.',
  },
]

const GOVERNANCE: ReadonlyArray<{
  title: string
  items: ReadonlyArray<{ term: string; desc: string }>
}> = [
  {
    title: 'Gates',
    items: [
      { term: 'ambiguity-wait', desc: 'The task is underspecified. Work stops and an ambiguity report is written instead of a guess.' },
      { term: 'approval-wait', desc: 'A real PR exists. Moving to completed requires a human approval record; pair it with branch protection.' },
      { term: 'escalate-code · escalate-validation', desc: 'A loop is exhausted or the environment is blocked. The problem surfaces instead of repeating.' },
    ],
  },
  {
    title: 'Enforcement',
    items: [
      { term: '/check budget', desc: 'Runs before each phase. Caps are per track, so lean work cannot spend at rigorous scale.' },
      { term: '/check transition', desc: 'Runs before each state change. The edge must be legal for the active track.' },
      { term: '/check artifacts', desc: 'Runs after a phase writes. Required files must exist before the state moves.' },
    ],
  },
  {
    title: 'Record',
    items: [
      { term: 'state.json', desc: 'Current state, track, budgets, loop counters, and transition history with actor and reason.' },
      { term: 'audit.log', desc: 'Append-only trail of every delegation and gate outcome.' },
      { term: 'progress.md', desc: 'Human-readable timeline with a context summary every third transition.' },
    ],
  },
]

const COMMANDS: ReadonlyArray<readonly [string, string]> = [
  ['/work <task|id>', 'Start a work item or resume one from its files'],
  ['/goal <objective>', 'Governed outer loop that plans and schedules work items up to the gate'],
  ['/receipt', 'Render the shareable audit summary for a finished work item'],
  ['/check budget | transition | artifacts', 'The three enforcement steps the pipeline cannot skip'],
  ['/doubt <claim>', 'Bounded adversarial verification, capped at three cycles'],
  ['/subagent', 'Browse or directly invoke a catalog specialist'],
  ['/plan-only <task>', 'Feasibility and design with no implementation branch'],
  ['/policy show | check', 'Inspect the merged policy or validate this repository against it'],
]

export function HomePage() {
  return (
    <main id="main-content">
      <Hero />

      <section id="pillars" className="home-section home-section--pillars" aria-labelledby="pillars-title">
        <header className="home-section__head">
          <p className="section-label">// what it does today</p>
          <h2 id="pillars-title" className="home-section__title">
            Three things you can check in the repository
          </h2>
        </header>
        <ul className="pillars">
          {PILLARS.map((pillar) => (
            <li key={pillar.id} id={pillar.id} className="pillar">
              <h3 className="pillar__title">{pillar.title}</h3>
              <p className="pillar__body">{pillar.body}</p>
              <p className="pillar__guard">{pillar.guard}</p>
              <EvidenceLinks items={pillar.evidence} />
            </li>
          ))}
        </ul>
      </section>

      <section id="audiences" className="home-section home-section--audiences" aria-labelledby="audiences-title">
        <header className="home-section__head">
          <p className="section-label">// who is reading</p>
          <h2 id="audiences-title" className="home-section__title">
            Start from the question you have
          </h2>
          <p className="home-section__lead">
            The same project reads differently for a developer, a reviewer, and someone deciding whether to try
            it. These paths stay honest: open source, local by default, no customer count hiding in the copy.
          </p>
        </header>
        <ul className="audience-paths">
          {AUDIENCE_PATHS.map((audience) => (
            <li key={audience.id}>
              <Link className="audience-path" to={`/evaluate#${audience.id}`}>
                <span className="audience-path__title">{audience.title}</span>
                <span className="audience-path__note">{audience.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section id="receipt" className="home-section home-section--receipt" aria-labelledby="receipt-title">
        <header className="home-section__head">
          <p className="section-label">// the outcome</p>
          <h2 id="receipt-title" className="home-section__title">
            You review a receipt, not a transcript
          </h2>
          <p className="home-section__lead">
            When a work item finishes, <code>/receipt</code> reads <code>.worklogs/&lt;id&gt;/</code> and renders
            what happened: which transitions were taken, what each one recorded, which evidence backed it, and who
            approved the merge. It is computed from files on disk — not summarised by a model. It reflects what
            was recorded and does not independently verify external links.
          </p>
        </header>

        <figure className="receipt">
          <div className="receipt__frame">
            <p className="receipt__title">/work add-retry-logic — Add retry logic to the API client</p>

            <dl className="receipt__meta">
              {RECEIPT_META.map(([term, value]) => (
                <div key={term} className="receipt__meta-row">
                  <dt className="receipt__meta-term">{term}</dt>
                  <dd className="receipt__meta-value">{value}</dd>
                </div>
              ))}
            </dl>

            <h3 className="receipt__subhead">Decisions made ({RECEIPT_DECISIONS.length})</h3>
            <ol className="receipt__decisions">
              {RECEIPT_DECISIONS.map((decision) => (
                <li key={decision.edge} className="receipt__decision">
                  <span className="receipt__decision-edge">{decision.edge}</span>
                  <span className="receipt__decision-evidence">{decision.evidence}</span>
                </li>
              ))}
            </ol>

            <h3 className="receipt__subhead">Human gates respected (1)</h3>
            <ul className="receipt__gates">
              <li className="receipt__gate">
                <code>approval-wait</code> resolved by a human reviewer before the merge
              </li>
            </ul>
          </div>
          <figcaption className="receipt__caption">
            Values above are the checked-in fixture <code>test/fixtures/receipt/lean-happy/</code>. Reproduce it
            with <code>node scripts/render-receipt.cjs --work-dir test/fixtures/receipt/lean-happy</code>. The
            fixture's duration and cost fields are synthetic and are not shown here.
          </figcaption>
        </figure>
      </section>

      <section id="topology" className="home-section home-section--topology" aria-labelledby="topology-title">
        <header className="home-section__head">
          <p className="section-label">// topology</p>
          <h2 id="topology-title" className="home-section__title">
            One state machine, three levels of ceremony
          </h2>
          <p className="home-section__lead">
            After feasibility, <code>lean-track-check</code> writes <code>pipeline.track</code> into{' '}
            <code>state.json</code>. The active track decides which transitions are legal, which artifacts are
            required, and how much budget the work may spend.
          </p>
        </header>

        <PipelineViz />
      </section>

      <section id="memory" className="home-section home-section--memory" aria-labelledby="memory-title">
        <header className="home-section__head">
          <p className="section-label">// muscle memory</p>
          <h2 id="memory-title" className="home-section__title">
            {LEARNING.title}
          </h2>
          <p className="home-section__lead">
            Agentic SWE fingerprints a task by its files, its verification command, and its failure signature,
            then picks a tier on a four-step ladder. A procedure captured from validated work is replayed only
            after it passes an eval, and it falls back up the ladder when the replay does not hold.
          </p>
        </header>

        <ol className="ladder">
          {LADDER.map((level) => (
            <li key={level.tier} className={`ladder__level ladder__level--${level.tier.toLowerCase()}`}>
              <p className="ladder__tier">{level.tier}</p>
              <h3 className="ladder__name">{level.name}</h3>
              <p className="ladder__cost">
                <a href={DESCENT_DEFAULT_CONFIG} target="_blank" rel="noopener noreferrer">
                  {level.cost}
                </a>
              </p>
              <p className="ladder__desc">{level.desc}</p>
            </li>
          ))}
        </ol>

        <p className="ladder__note">
          Procedures are captured from validated work and must pass a golden eval before they can be used;
          unevaluated procedures are not replayed, and a fail-closed gate blocks unevaluated skills. Two
          successful captures promote a procedure to L0, recorded as automatic confirmation and never as a human
          approval. A procedure that fails verification twice is demoted. Details:{' '}
          <Link to="/docs/durable-memory">durable memory</Link>.
        </p>
        <EvidenceLinks items={LEARNING.evidence} />
      </section>

      <section id="governance" className="home-section home-section--governance" aria-labelledby="governance-title">
        <header className="home-section__head">
          <p className="section-label">// governance</p>
          <h2 id="governance-title" className="home-section__title">
            Approval requires a human approval record.
          </h2>
          <p className="home-section__lead">
            The primary session is the Hypervisor: it owns <code>state.json</code>, runs the enforcement steps,
            and delegates bounded work to agents. Its policy keeps gate decisions and state transitions in that
            session, and the engine rejects illegal transitions and missing artifacts.
          </p>
        </header>

        <div className="governance">
          {GOVERNANCE.map((group) => (
            <section key={group.title} className="governance__group" aria-labelledby={`governance-${group.title.toLowerCase()}`}>
              <h3 id={`governance-${group.title.toLowerCase()}`} className="governance__group-title">
                {group.title}
              </h3>
              <dl className="governance__list">
                {group.items.map((item) => (
                  <div key={item.term} className="governance__item">
                    <dt className="governance__term">{item.term}</dt>
                    <dd className="governance__desc">{item.desc}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </section>

      <section id="agents" className="home-section home-section--agents" aria-labelledby="agents-title">
        <header className="home-section__head">
          <p className="section-label">// specialists</p>
          <h2 id="agents-title" className="home-section__title">
            {CATALOG_TOTAL} specialists, selected from repo signals
          </h2>
          <p className="home-section__lead">
            Feasibility writes a Subagent Signals section into its artifact; later phases map those signals to
            agents in the catalog. You can also call any of them directly with <code>/subagent invoke</code>.
          </p>
        </header>

        <div className="constellation">
          <p className="constellation__total">
            <span className="constellation__total-value">{CATALOG_TOTAL}</span>
            <span className="constellation__total-label">
              agents across {CATALOG_COUNTS.categories.length} categories
            </span>
          </p>
          <ul className="constellation__list">
            {CATALOG_COUNTS.categories.map((category) => (
              <li key={category.slug} className="constellation__item">
                <span className="constellation__label">{category.label}</span>
                <span className="constellation__count">{category.count}</span>
              </li>
            ))}
          </ul>
          <p className="constellation__note">
            Counts are generated from <code>agents/subagents/</code> in the pack, not maintained by hand. See{' '}
            <Link to="/docs/subagent-catalog">the catalog</Link> and{' '}
            <Link to="/docs/catalog-routing">how routing picks one</Link>.
          </p>
        </div>
      </section>

      <section id="commands" className="home-section home-section--commands" aria-labelledby="commands-title">
        <header className="home-section__head">
          <p className="section-label">// interaction</p>
          <h2 id="commands-title" className="home-section__title">
            The whole surface is a handful of commands
          </h2>
          <p className="home-section__lead">
            You drive the pipeline in the chat you already use. These are the ones worth memorising; the rest
            are listed in <Link to="/docs/usage">usage</Link>.
          </p>
        </header>

        <dl className="command-list">
          {COMMANDS.map(([name, desc]) => (
            <div key={name} className="command">
              <dt className="command__name">{name}</dt>
              <dd className="command__desc">{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="install" className="home-section home-section--install" aria-labelledby="install-title">
        <header className="home-section__head">
          <p className="section-label">// install</p>
          <h2 id="install-title" className="home-section__title">
            Install once, where you already work
          </h2>
          <p className="home-section__lead">
            Install the local package where you already work. Agentic SWE is a workflow and runtime for your
            repository — engines, host adapters, and the policy your session reads — not a hosted product and not
            only a set of markdown files. Setup gitignores <code>.worklogs/</code> unless you pass{' '}
            <code>--no-gitignore</code>.
          </p>
        </header>

        <SetupButton />
        <InstallPlatforms />
      </section>
    </main>
  )
}
