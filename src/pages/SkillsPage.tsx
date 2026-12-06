import { Link } from 'react-router-dom'
import { AvailablePlanned } from '../components/AvailablePlanned'
import { PackDocCards, PackDocLink } from '../components/PackDocLink'
import { SKILLS_CAPABILITIES } from '../data/capabilities'
import { PACK_DOCS } from '../data/pack-docs.js'

export function SkillsPage() {
  return (
    <main id="main-content" className="page-main reveal visible skills-page">
      <p className="section-label">// skills</p>
      <h1>Skills</h1>
      <p className="product-lede">
        Agentic SWE ships specialist subagent prompts and a small first-party skill library. Skills are checked
        before they can run on their own: catalog lint on every change, and an eval gate that refuses a skill
        without a recorded evaluation.
      </p>

      <AvailablePlanned id="skills-status" title="What ships today" {...SKILLS_CAPABILITIES} />

      <h2>Browse the catalog</h2>
      <p>
        <Link to="/skills/catalog">Search the skill catalog</Link> on this site, or read the generated{' '}
        <PackDocLink doc={PACK_DOCS.skillsCatalog} /> in the pack. Both list every public skill with its version,
        maintainer, digest, origin, and validation status. The subagent prompts and how routing picks one
        are on <Link to="/docs/subagent-catalog">the subagent catalog</Link> and{' '}
        <Link to="/docs/catalog-routing">catalog routing</Link>.
      </p>

      <h2>Contribute a skill</h2>
      <PackDocCards docs={[PACK_DOCS.skillContribution, PACK_DOCS.contributing, PACK_DOCS.dco, PACK_DOCS.security]} />
    </main>
  )
}
