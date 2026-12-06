import { AvailablePlanned } from '../components/AvailablePlanned'
import { PackDocLink } from '../components/PackDocLink'
import { ENTERPRISE_CAPABILITIES } from '../data/capabilities'
import { PACK_DOCS } from '../data/pack-docs.js'

export function EnterprisePage() {
  return (
    <main id="main-content" className="page-main reveal visible enterprise-page">
      <p className="section-label">// enterprise</p>
      <h1>Enterprise</h1>
      <p className="product-lede">
        Agentic SWE is an MIT-licensed engine you run yourself. This page lists only what is implemented and
        tested in the repository; everything else is marked Planned.
      </p>

      <AvailablePlanned id="enterprise-status" title="Deployment and controls" {...ENTERPRISE_CAPABILITIES} />

      <p>
        The tenancy decision behind these limits is recorded in the{' '}
        <PackDocLink doc={PACK_DOCS.adr}>architecture decisions</PackDocLink> (ADR-017). There is no waitlist and
        no pricing.
      </p>
    </main>
  )
}
