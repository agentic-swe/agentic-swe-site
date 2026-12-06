import { AvailablePlanned } from '../components/AvailablePlanned'
import { PackDocLink } from '../components/PackDocLink'
import { ROADMAP_CAPABILITIES } from '../data/capabilities'
import { PACK_DOCS } from '../data/pack-docs.js'

export function RoadmapPage() {
  return (
    <main id="main-content" className="page-main reveal visible roadmap-page">
      <p className="section-label">// roadmap</p>
      <h1>Roadmap</h1>
      <p className="product-lede">
        What you can install today sits next to what is planned. Each available item links the file in the
        Agentic SWE repository that implements it. Planned items are not available in any form yet.
      </p>

      <AvailablePlanned id="roadmap-status" title="Released and planned" {...ROADMAP_CAPABILITIES} />

      <h2>Sequencing</h2>
      <p>
        The order of planned work, and what each phase must prove before it counts as done, is in the{' '}
        <PackDocLink doc={PACK_DOCS.roadmap}>roadmap in the pack repository</PackDocLink>. Shipped changes are in
        the <PackDocLink doc={PACK_DOCS.changelog} />.
      </p>
    </main>
  )
}
