import { AvailablePlanned } from '../components/AvailablePlanned'
import { PackDocCards } from '../components/PackDocLink'
import { ENTERPRISE_CAPABILITIES } from '../data/capabilities'
import { PACK_DOCS, packFileUrl } from '../data/pack-docs.js'

export function EnterprisePage() {
  return (
    <main id="main-content" className="page-main reveal visible enterprise-page">
      <p className="section-label">// enterprise</p>
      <h1>Enterprise</h1>
      <p className="product-lede">
        Agentic SWE is an MIT-licensed engine you run yourself, on your machines and in your CI. This page lists
        only controls that are implemented and covered by tests in the repository. Each one links its code and
        its tests, and says when it is a library helper the engine does not apply at runtime.
      </p>

      <AvailablePlanned
        id="enterprise-status"
        title="Deployment and controls"
        intro={<p>These controls follow ADR-017: one controlled pilot tenant per self-hosted install.</p>}
        {...ENTERPRISE_CAPABILITIES}
      />

      <section aria-labelledby="enterprise-limits">
        <h2 id="enterprise-limits">Documented limits</h2>
        <ul>
          <li>
            The deployment-mode helpers (tenant store paths, the private-runner profile, and the fail-closed check
            against a stub remote) are tested as library behaviour. No CLI, hook, or work-engine code path loads
            them, so the pack does not enforce them at runtime. Enforce the equivalent at your runner, host, and
            network.{' '}
            <a href={packFileUrl('test/deployment-modes-runtime-status.test.js')} target="_blank" rel="noopener noreferrer">
              A test
            </a>{' '}
            fails if any non-test file starts loading them.
          </li>
          <li>
            One pilot tenant per install. Access across tenants is denied, and serving several organisations from
            one install is out of scope.
          </li>
          <li>
            The tenant id is a value a person writes in project config. It is not taken from caller input, the git
            remote, or the organisation name.
          </li>
          <li>
            Inside Claude Code, Cursor, Codex, and other hosts, the policy hook is cooperative: an agent with
            unrestricted shell access can still edit local files. Hosted mode moves the journal to a separate local
            OS user; it is a setup you do, not something the engine turns on.
          </li>
          <li>
            Sandbox profiles are process-level. They are not OS-user isolation, not container isolation, and not VM
            isolation.
          </li>
          <li>Isolating your CI runners, hosts, and disks stays with you.</li>
        </ul>
      </section>

      <section aria-labelledby="enterprise-decisions">
        <h2 id="enterprise-decisions">Read the decision</h2>
        <PackDocCards docs={[PACK_DOCS.tenancyAdr, PACK_DOCS.deploymentModes, PACK_DOCS.hostedMode]} />
      </section>

      <p>There is no waitlist, no pricing, and no sales contact.</p>
    </main>
  )
}
