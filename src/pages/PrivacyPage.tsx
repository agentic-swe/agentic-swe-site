import { Link } from 'react-router-dom'
import { PACK_REPO, packFileUrl } from '../data/pack-docs.js'

const GITHUB_PRIVACY = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'

export function PrivacyPage() {
  return (
    <main id="main-content" className="page-main reveal visible privacy-page">
      <p className="section-label">// privacy</p>
      <h1>Privacy</h1>
      <p className="product-lede">
        This site has no tracking. It sets no cookies, loads no third-party scripts, fonts, or stylesheets, and has
        no forms. The Agentic SWE command-line tool sends no telemetry.
      </p>

      <section aria-labelledby="privacy-site">
        <h2 id="privacy-site">This site</h2>
        <ul>
          <li>No analytics or tracking script, no cookies, and no sign-up or contact forms.</li>
          <li>
            Text uses your system fonts. Every script, stylesheet, and image loads from this site&apos;s own origin.
            Links to GitHub and other sites are ordinary links; nothing loads from them until you follow one.
          </li>
          <li>
            The <strong>Set up in</strong> button remembers the editor you picked in your browser&apos;s local
            storage, under the key <code>agentic-swe:setup-host</code>. It stays in your browser and is not sent
            anywhere. Clearing this site&apos;s data in your browser removes it.
          </li>
          <li>
            The site is served by GitHub Pages. GitHub processes the requests that serve it, including IP
            addresses, under the{' '}
            <a href={GITHUB_PRIVACY} target="_blank" rel="noopener noreferrer">
              GitHub General Privacy Statement
            </a>
            . This project does not receive those request logs.
          </li>
        </ul>
      </section>

      <section aria-labelledby="privacy-cli">
        <h2 id="privacy-cli">The command-line tool</h2>
        <p>
          The pack has no telemetry: no install ping and no usage reporting. It reads and writes files in your
          repository and your home directory, listed on{' '}
          <Link to="/docs/privacy">what the pack stores on your machine</Link>. Your coding host sends prompts and
          model output to its own provider under that product&apos;s terms.
        </p>
        <p>
          A few features call a provider you choose, and they stay off until you turn them on: OpenAI embeddings,
          an LLM-written sliding summary, and cross-model review. The same page lists what each one sends.
        </p>
      </section>

      <section aria-labelledby="privacy-analytics">
        <h2 id="privacy-analytics">What basic analytics means here</h2>
        <p>The project looks only at numbers that need no tracking of visitors or users:</p>
        <ul>
          <li>
            <strong>GitHub traffic</strong>: the aggregate views, clones, and referrers that GitHub shows maintainers
            of the{' '}
            <a href={PACK_REPO} target="_blank" rel="noopener noreferrer">
              agentic-swe/agentic-swe
            </a>{' '}
            repository.
          </li>
          <li>
            <strong>npm downloads</strong>: the public download counts npm publishes for{' '}
            <code>@agentic-swe/agentic-swe</code>.
          </li>
          <li>
            <strong>Install-harness reports</strong>: results of clean-environment install runs done before a
            release, described in the{' '}
            <a href={packFileUrl('docs/RELEASE-CHECKLIST.md')} target="_blank" rel="noopener noreferrer">
              release checklist
            </a>
            .
          </li>
        </ul>
        <p>None of these identify a visitor to this site or a user of the pack.</p>
      </section>

      <section aria-labelledby="privacy-changes">
        <h2 id="privacy-changes">Changes</h2>
        <p>
          CLI telemetry and site tracking are listed under &ldquo;Not on this roadmap&rdquo; in the{' '}
          <a href={packFileUrl('docs/roadmap.md')} target="_blank" rel="noopener noreferrer">
            roadmap
          </a>
          . Any change to this page goes through a public pull request to the site repository.
        </p>
      </section>
    </main>
  )
}
