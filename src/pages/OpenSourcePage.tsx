import { Link } from 'react-router-dom'
import { PackDocCards } from '../components/PackDocLink'
import { PLANNED_FOOTER } from '../data/capabilities'
import { PACK_DOCS, PACK_REPO, packFileUrl } from '../data/pack-docs.js'

export function OpenSourcePage() {
  return (
    <main id="main-content" className="page-main reveal visible open-source-page">
      <p className="section-label">// open source</p>
      <h1>Open Source</h1>
      <p className="product-lede">
        The Agentic SWE engine is open source under the MIT License. The source, issues, and every release live in
        the{' '}
        <a href={PACK_REPO} target="_blank" rel="noopener noreferrer">
          agentic-swe/agentic-swe
        </a>{' '}
        repository.
      </p>

      <section aria-labelledby="open-source-license">
        <h2 id="open-source-license">License</h2>
        <p>
          You may use, change, and redistribute the engine, including commercially, as long as the copyright and
          permission notice stay with it. Plain-language notes are on <Link to="/docs/licensing">licensing</Link>.
        </p>
        <PackDocCards docs={[PACK_DOCS.license, PACK_DOCS.notice]} />
        <p>
          The <Link to="/roadmap">roadmap</Link> lists Planned items. {PLANNED_FOOTER}
        </p>
      </section>

      <section aria-labelledby="open-source-contributing">
        <h2 id="open-source-contributing">Contributing</h2>
        <p>
          Every commit carries a <code>Signed-off-by:</code> trailer (<code>git commit -s</code>) under the
          Developer Certificate of Origin 1.1; there is no CLA. CI checks the trailer on pull requests. The sign-off
          is an attestation by the author, not a cryptographic signature.
        </p>
        <PackDocCards docs={[PACK_DOCS.contributing, PACK_DOCS.dco]} />
      </section>

      <section aria-labelledby="open-source-governance">
        <h2 id="open-source-governance">Governance and support</h2>
        <p>
          One maintainer reviews and merges every change. Help is best effort, with no service-level agreement. If
          the maintainer is unavailable, reviews and releases wait until they return.
        </p>
        <PackDocCards docs={[PACK_DOCS.governance, PACK_DOCS.support, PACK_DOCS.codeOfConduct, PACK_DOCS.security]} />
      </section>

      <section aria-labelledby="open-source-sandbox">
        <h2 id="open-source-sandbox">What the sandbox is</h2>
        <p>
          Sandbox profiles are process-level and opt-in: commands run from an argument list without a shell, with a
          minimal environment, a policy check on every run, and no network unless the profile allows it. They are
          not OS-user isolation, not container isolation, and not VM isolation. The profiles are defined in{' '}
          <a href={packFileUrl('scripts/lib/tools/sandbox-profile.cjs')} target="_blank" rel="noopener noreferrer">
            <code>scripts/lib/tools/sandbox-profile.cjs</code>
          </a>
          .
        </p>
      </section>
    </main>
  )
}
