import { Link } from 'react-router-dom'
import { HOST_BOUNDARIES, STABLE_LIFECYCLE_HOSTS } from '../data/host-coverage'
import { CROSS_HOST_PR, SOURCE_VERSION } from '../data/project-status'
import { CATALOG_TOTAL } from '../data/catalog-counts'

const LAYERS: ReadonlyArray<{ name: string; role: string; where: string }> = [
  {
    name: 'Root policy',
    role: 'The operating rules the primary session follows: the transition graph, budget caps, gate definitions, and the enforcement steps that cannot be skipped.',
    where: 'CLAUDE.md in your repository root',
  },
  {
    name: 'Hypervisor session',
    role: 'The chat you are already in. It owns state, chooses the next legal edge, runs the checks, delegates bounded work, and stays accountable for the result.',
    where: 'Your editor or CLI session',
  },
  {
    name: 'Phases and commands',
    role: 'One markdown file per pipeline state and per slash command. The session reads the file for the current state and does what it says.',
    where: 'phases/ and commands/ in the pack',
  },
  {
    name: 'Agents',
    role: `Three core agents — developer, git-operations, pr-manager — plus ${CATALOG_TOTAL} catalog specialists, all markdown prompts invoked for bounded work.`,
    where: 'agents/ and agents/subagents/ in the pack',
  },
  {
    name: 'Work state',
    role: 'Everything a run produces, written to disk so the work can be resumed, audited, replayed, or rendered as a receipt. Commit the directory, or leave it gitignored.',
    where: '.worklogs/<id>/ in your repository',
  },
]

const TRACK_ROWS: ReadonlyArray<{ track: string; verdict: string; shape: string }> = [
  {
    track: 'lean',
    verdict: 'simple',
    shape: 'lean-track-implementation → validation → pr-creation → approval-wait',
  },
  {
    track: 'standard',
    verdict: 'standard',
    shape: 'design → verification → test-strategy → implementation → self-review → validation → pr-creation → approval-wait',
  },
  {
    track: 'rigorous',
    verdict: 'complex',
    shape: 'adds design-review, code-review, and permissions-check around the standard shape',
  },
]

export function GuidePage() {
  return (
    <main id="main-content" className="page-main reveal visible guide-page">
      <p className="section-label">// how it works</p>
      <h1>How it works</h1>
      <p className="guide-lede">
        Agentic SWE is a governed workflow backed by a finite state machine. Your assistant session reads the policy,
        moves through explicit states, writes an artifact at every step, and stops at the points where a person
        should decide. This page is the short version; each section links to the reference behind it.
      </p>

      <nav className="guide-toc" aria-label="On this page">
        <strong>On this page</strong>
        <ul>
          <li>
            <a href="#architecture">Architecture</a>
          </li>
          <li>
            <a href="#install">Install and first run</a>
          </li>
          <li>
            <a href="#pipeline">The loop</a>
          </li>
          <li>
            <a href="#gates">Gates and budgets</a>
          </li>
          <li>
            <a href="#memory">Memory and replay</a>
          </li>
          <li>
            <a href="#lifecycle">Lifecycle adapters</a>
          </li>
          <li>
            <a href="#commands">Commands</a>
          </li>
          <li>
            <a href="#agents">Agents</a>
          </li>
          <li>
            <a href="#platforms">Platforms</a>
          </li>
          <li>
            <a href="#examples">Examples</a>
          </li>
        </ul>
      </nav>

      <h2 id="architecture">Architecture</h2>
      <p>
        There are five moving parts and no server. Everything below ships as files, either in the installed pack
        or in your own repository.
      </p>
      <dl className="guide-architecture">
        {LAYERS.map((layer) => (
          <div key={layer.name} className="guide-architecture__layer">
            <dt className="guide-architecture__name">{layer.name}</dt>
            <dd className="guide-architecture__role">
              {layer.role}
              <span className="guide-architecture__where">{layer.where}</span>
            </dd>
          </div>
        ))}
      </dl>

      <h2 id="install">Install and first run</h2>
      <p>
        The setup CLI configures a host in the target repository. It installs the local package adapters and, by
        default, appends <code>.worklogs/</code> to <code>.gitignore</code>. Pass <code>--no-gitignore</code> when
        those work records should be committed.
      </p>
      <pre tabIndex={0}>
        {`curl -fsSL https://raw.githubusercontent.com/agentic-swe/agentic-swe/main/install.sh | bash
"$HOME/.local/bin/agentic-swe" setup --host claude-code --target "$PWD" --yes`}
      </pre>
      <p>
        <code>--host</code> accepts <code>claude-code</code>, <code>cursor</code>, <code>opencode</code>,{' '}
        <code>codex</code>, <code>antigravity</code>, <code>windsurf</code>, <code>kiro</code>,{' '}
        <code>copilot</code>, and <code>vscode</code>. Repeat the flag or pass <code>all</code>. Copilot is partial
        across its surfaces. <code>vscode</code> is generic maintenance and does not capture transcripts. In a
        Claude Code session, <code>/install</code> still merges policy and asks whether to gitignore{' '}
        <code>.worklogs/</code>. Then start work:
      </p>
      <pre tabIndex={0}>{`/work Add retry logic to the API client`}</pre>
      <p>
        When the run reaches <code>approval-wait</code>, a person reviews the PR. Approval, changes, or rejection
        are recorded. After approval the workflow can continue to <code>completed</code> and proceed to merge.
        Then run <code>/receipt</code> for the shareable summary. Full detail:{' '}
        <Link to="/docs/installation">installation guide</Link> ·{' '}
        <Link to="/docs/golden-path">golden path</Link>.
      </p>

      <h2 id="pipeline">The loop</h2>
      <p>Every iteration the Hypervisor does the same five things:</p>
      <ol className="guide-loop">
        <li>
          Read <code>current_state</code> and <code>pipeline.track</code> from <code>state.json</code>.
        </li>
        <li>
          Run <code>/check budget</code>, pick an allowed edge, run <code>/check transition</code>.
        </li>
        <li>
          Execute <code>phases/&lt;state&gt;.md</code>, write its artifacts, run <code>/check artifacts</code>.
        </li>
        <li>
          Update <code>state.json</code>, <code>progress.md</code>, and <code>audit.log</code> with the actor,
          reason, and evidence for the transition.
        </li>
        <li>Repeat until a gate, an escalation, or <code>completed</code>.</li>
      </ol>
      <p>
        After <code>feasibility</code>, the <code>lean-track-check</code> phase writes{' '}
        <code>pipeline.track</code>, and that value decides which edges are legal for the rest of the run.
      </p>
      <div className="doc-table" role="region" aria-label="Pipeline tracks" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Track</th>
              <th>Feasibility verdict</th>
              <th>Shape, abbreviated</th>
            </tr>
          </thead>
          <tbody>
            {TRACK_ROWS.map((row) => (
              <tr key={row.track}>
                <td>
                  <strong>{row.track}</strong>
                </td>
                <td>
                  <code>{row.verdict}</code>
                </td>
                <td>{row.shape}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The canonical edges live in <code>state-machine.json</code> and in the fenced graph in the root policy;
        CI checks that the two agree. If <code>pipeline.track</code> is missing on older work, treat it as{' '}
        <strong>rigorous</strong>.
      </p>

      <h2 id="gates">Gates and budgets</h2>
      <p>
        The pipeline runs <em>up to</em> a gate and stops there. <code>ambiguity-wait</code> halts when the
        task is underspecified and writes an ambiguity report instead of guessing.{' '}
        <code>approval-wait</code> requires a human approval record on a real PR before <code>completed</code>.{' '}
        <code>escalate-code</code> and <code>escalate-validation</code> surface exhausted loops or a blocked
        environment. Every outcome is recorded in <code>state.json</code> history with an actor.
      </p>
      <p>
        Budgets are per track and enforced before each phase. Review loops carry counters — lean review, design
        review, implementation against code review, self-review, approval rejections, merge conflicts — and the
        same failure twice escalates rather than burning the remaining budget. Rejections append to{' '}
        <code>reflection-log.md</code>, which the receiving phase must read. Reference:{' '}
        <Link to="/docs/check-commands">check commands</Link> ·{' '}
        <Link to="/docs/policy-as-code">policy as code</Link>.
      </p>

      <h2 id="memory">Memory and replay</h2>
      <p>
        A task is fingerprinted by the files it touches, its verification command, and its failure signature.
        The runtime then picks the lowest tier whose answer holds: <strong>L0</strong> replays a recorded
        procedure with no model call, <strong>L1</strong> verifies a close procedure match,{' '}
        <strong>L2</strong> uses memory-guided verification and repo-map test selection, and{' '}
        <strong>L3</strong> is full frontier reasoning. New problems start at L3.
      </p>
      <p>
        Procedures are captured from validated runs and must pass a golden evaluation before they can be used —
        unevaluated procedures are never replayed. Two successful captures promote a procedure to L0, recorded as
        automatic confirmation and never as a human approval, and a procedure that fails verification twice is
        demoted. Reference:{' '}
        <Link to="/docs/durable-memory">durable memory</Link> ·{' '}
        <Link to="/docs/context-packs">context packs</Link>.
      </p>

      <h2 id="lifecycle">Lifecycle adapters</h2>
      <p>
        Memory maintenance is host-specific. Stable native lifecycle adapters cover{' '}
        {STABLE_LIFECYCLE_HOSTS.join(', ')}. The cross-host runtime is in version {SOURCE_VERSION} through{' '}
        <a href={CROSS_HOST_PR}>pull request 71</a>. This is a capability statement, not an adoption number.
      </p>
      <dl className="host-boundaries">
        {HOST_BOUNDARIES.map((boundary) => (
          <div key={boundary.id}>
            <dt>{boundary.title}</dt>
            <dd>{boundary.body}</dd>
          </div>
        ))}
      </dl>

      <h2 id="commands">Commands</h2>
      <div className="doc-table" role="region" aria-label="Command reference" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Command</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>/work</code>
              </td>
              <td>Start a work item or resume one by id</td>
            </tr>
            <tr>
              <td>
                <code>/goal</code>
              </td>
              <td>Governed outer loop over an objective, stopping at the same gates</td>
            </tr>
            <tr>
              <td>
                <code>/plan-only</code> · <code>/write-plan</code> · <code>/execute-plan</code>
              </td>
              <td>Plan without implementing, refine the plan, then run it</td>
            </tr>
            <tr>
              <td>
                <code>/check budget</code> · <code>/check transition</code> · <code>/check artifacts</code>
              </td>
              <td>The three enforcement steps around every phase and transition</td>
            </tr>
            <tr>
              <td>
                <code>/receipt</code>
              </td>
              <td>Render the work item as a shareable audit summary</td>
            </tr>
            <tr>
              <td>
                <code>/doubt</code> · <code>/policy</code>
              </td>
              <td>Bounded adversarial verification; inspect or validate merged policy</td>
            </tr>
            <tr>
              <td>
                <code>/repo-scan</code> · <code>/test-runner</code> · <code>/lint</code>
              </td>
              <td>Evidence helpers the phases call when they need facts</td>
            </tr>
            <tr>
              <td>
                <code>/subagent</code>
              </td>
              <td>Browse or invoke a catalog specialist directly</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Full list with arguments: <Link to="/docs/usage">usage</Link>.
      </p>

      <h2 id="agents">Agents</h2>
      <p>
        Agents are markdown prompts. The Hypervisor delegates bounded work to them and remains accountable for
        state, transitions, and synthesis. Three core agents cover implementation, git operations, and pull
        requests. On the rigorous track a design panel — architect, security, adversarial — runs in parallel and
        merges into one review artifact, with the Hypervisor resolving conflicts.
      </p>
      <h3 id="subagent-selection">Subagent selection</h3>
      <p>
        Feasibility writes a <strong>Subagent Signals</strong> section into its artifact; later phases map those
        signals onto the {CATALOG_TOTAL}-agent catalog. A core agent may spawn at most one subagent per phase
        when it needs domain depth, and every spawn and return is logged in <code>audit.log</code>. When
        remaining budget is low, auto-selection may be skipped; <code>/subagent invoke</code> always works
        manually. Reference: <Link to="/docs/catalog-routing">catalog routing</Link> ·{' '}
        <Link to="/docs/subagent-catalog">subagent catalog</Link>.
      </p>

      <h2 id="platforms">Platforms</h2>
      <p>
        The policy files travel with the repo. Lifecycle coverage does not. Native adapters are stable for{' '}
        {STABLE_LIFECYCLE_HOSTS.join(', ')}. GitHub Copilot stays partial because transcript hooks are not on every
        Copilot surface. Generic VS Code maintains memory from file changes and does not capture transcripts. Other
        editors can read <code>AGENTS.md</code> or call the memory MCP server; that fallback is explicit and does
        not imply transcript capture. Human gates still need a person at an interactive host. Comparison:{' '}
        <Link to="/docs/multi-platform-support">multi-platform support</Link> ·{' '}
        <Link to="/docs/host-support-tiers">host support tiers</Link> ·{' '}
        <a href={CROSS_HOST_PR}>cross-host runtime pull request</a>.
      </p>

      <h2 id="examples">Examples</h2>
      <p>These are illustrative shapes, not recorded transcripts.</p>
      <h3>Bug fix, lean track</h3>
      <pre tabIndex={0}>/work Fix the off-by-one error in pagination logic in src/api/list.py</pre>
      <p>
        Runs <code>feasibility</code> → <code>lean-track-check</code> → <code>lean-track-implementation</code> →{' '}
        <code>validation</code> → <code>pr-creation</code> → <code>approval-wait</code>. Resume with{' '}
        <code>/work &lt;id&gt;</code> once the PR is reviewed.
      </p>
      <h3>New feature, rigorous track</h3>
      <pre tabIndex={0}>/work Add rate limiting middleware to the Express API with Redis backing</pre>
      <p>
        Multi-file scope and a new dependency usually yield <strong>complex</strong>, which adds the design
        panel, <code>design-review</code>, <code>code-review</code>, and <code>permissions-check</code>.
      </p>
      <h3>Plan without building</h3>
      <pre tabIndex={0}>/plan-only Evaluate adding OAuth2 to the public API</pre>
      <p>
        Stops after the planning phases. No implementation branch is created unless you start a new{' '}
        <code>/work</code>. More: <Link to="/docs/examples">examples collection</Link>.
      </p>

      <div className="doc-see-also">
        <strong>Canonical policy</strong> —{' '}
        <a href="https://github.com/agentic-swe/agentic-swe" target="_blank" rel="noopener noreferrer">
          the source repository
        </a>{' '}
        (root <code>CLAUDE.md</code> is the Hypervisor policy)
        <br />
        <strong>More</strong> — <Link to="/docs/usage">Usage</Link> ·{' '}
        <Link to="/docs/durable-memory">Durable memory</Link> ·{' '}
        <Link to="/docs/claude-code-plugin">Claude Code plugin</Link> ·{' '}
        <Link to="/support">Support</Link>
      </div>
    </main>
  )
}
