import { Link } from 'react-router-dom'
import { PackDocCards } from '../components/PackDocLink'
import { PACK_DOCS, PACK_REPO } from '../data/pack-docs.js'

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

      <h2>License and contribution</h2>
      <PackDocCards docs={[PACK_DOCS.license, PACK_DOCS.notice, PACK_DOCS.contributing, PACK_DOCS.dco]} />

      <p>
        Plain-language notes on what the license covers are on <Link to="/docs/licensing">licensing</Link>.
      </p>
    </main>
  )
}
