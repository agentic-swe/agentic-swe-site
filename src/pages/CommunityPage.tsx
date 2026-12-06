import { Link } from 'react-router-dom'
import { PackDocCards } from '../components/PackDocLink'
import { PACK_DISCUSSIONS_URL, PACK_DOCS, PACK_ISSUES_URL, PACK_SECURITY_ADVISORY_URL } from '../data/pack-docs.js'

const CHANNELS: ReadonlyArray<{ href: string; title: string; description: string }> = [
  { href: PACK_ISSUES_URL, title: 'GitHub Issues', description: 'Bugs, install problems, and concrete feature requests.' },
  { href: PACK_DISCUSSIONS_URL, title: 'GitHub Discussions', description: 'Questions, ideas, and show-and-tell.' },
  {
    href: PACK_SECURITY_ADVISORY_URL,
    title: 'Private vulnerability report',
    description: 'Report a security problem privately instead of opening an issue.',
  },
]

export function CommunityPage() {
  return (
    <main id="main-content" className="page-main reveal visible community-page">
      <p className="section-label">// community</p>
      <h1>Community</h1>
      <p className="product-lede">
        Agentic SWE is maintained in the open on GitHub. Ask, report, and contribute in the pack repository.
      </p>

      <h2>Where to talk</h2>
      <ul className="hub-grid hub-grid--two">
        {CHANNELS.map((channel) => (
          <li key={channel.href}>
            <a className="hub-card" href={channel.href} target="_blank" rel="noopener noreferrer">
              <h3>{channel.title}</h3>
              <p>{channel.description}</p>
            </a>
          </li>
        ))}
      </ul>

      <h2>How the project runs</h2>
      <PackDocCards
        docs={[PACK_DOCS.codeOfConduct, PACK_DOCS.governance, PACK_DOCS.support, PACK_DOCS.contributing]}
      />

      <p>
        Fixes for common setup problems are on <Link to="/support">support</Link>.
      </p>
    </main>
  )
}
