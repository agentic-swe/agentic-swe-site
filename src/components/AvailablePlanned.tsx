import type { ReactNode } from 'react'
import { PLANNED_FOOTER, type CapabilityItem, type CapabilitySet } from '../data/capabilities'
import { PACK_REPO, packFileUrl } from '../data/pack-docs.js'
import { PACK_RELEASE, isReleased } from '../data/pack-release'

type Props = CapabilitySet & {
  /** Section heading id; also prefixes the column heading ids. */
  id: string
  title: string
  intro?: ReactNode
}

function ItemBody({ item }: { item: CapabilityItem }) {
  return (
    <>
      <span className="ap__label">{item.label}</span>
      {item.detail ? <span className="ap__detail">{item.detail}</span> : null}
    </>
  )
}

/**
 * Released capabilities and roadmap items side by side. Every list of
 * capabilities on the site uses this, so Planned items are never mixed into
 * what ships.
 */
export function AvailablePlanned({ id, title, intro, available, planned }: Props) {
  return (
    <section className="ap" aria-labelledby={id}>
      <h2 id={id} className="ap__title">
        {title}
      </h2>
      {intro ? <div className="ap__intro">{intro}</div> : null}
      <div className="ap__columns">
        <div className="ap__col ap__col--available">
          <h3 id={`${id}-available`} className="ap__heading">
            Available now{' '}
            <span className="ap__heading-note">in Agentic SWE {PACK_RELEASE.tag} unless marked as on main</span>
          </h3>
          {available.length ? (
            <ul className="ap__list" aria-labelledby={`${id}-available`}>
              {available.map((item) => (
                <li key={item.label} className="ap__item">
                  {!item.evidence || !isReleased(item.evidence) ? (
                    <span className="ap__badge ap__badge--main">On main, not in a release yet</span>
                  ) : null}
                  <ItemBody item={item} />
                  {item.evidence ? (
                    <a
                      className="ap__evidence"
                      href={packFileUrl(item.evidence)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Evidence: <code>{item.evidence}</code>
                    </a>
                  ) : null}
                  {item.tests ? (
                    <a className="ap__evidence" href={packFileUrl(item.tests)} target="_blank" rel="noopener noreferrer">
                      Tests: <code>{item.tests}</code>
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="ap__empty">Nothing in this area ships yet.</p>
          )}
        </div>
        <div className="ap__col ap__col--planned">
          <h3 id={`${id}-planned`} className="ap__heading">
            Planned <span className="ap__heading-note">not available</span>
          </h3>
          {planned.length ? (
            <ul className="ap__list" aria-labelledby={`${id}-planned`}>
              {planned.map((item) => (
                <li key={item.label} className="ap__item ap__item--planned">
                  <span className="ap__badge">Planned</span>
                  <ItemBody item={item} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="ap__empty">No planned items in this area.</p>
          )}
        </div>
      </div>
      <p className="ap__footer">
        {PLANNED_FOOTER} Available items link the{' '}
        <a href={PACK_REPO} target="_blank" rel="noopener noreferrer">
          Agentic SWE repository
        </a>{' '}
        at the documented ref.
      </p>
    </section>
  )
}
