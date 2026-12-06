import type { ReactNode } from 'react'
import { packDocUrl, type PackDoc } from '../data/pack-docs.js'

/** External link to a canonical pack document at DOCS_REF. */
export function PackDocLink({ doc, children }: { doc: PackDoc; children?: ReactNode }) {
  return (
    <a href={packDocUrl(doc)} target="_blank" rel="noopener noreferrer">
      {children ?? doc.title}
    </a>
  )
}

/** Card grid of canonical pack documents. */
export function PackDocCards({ docs }: { docs: readonly PackDoc[] }) {
  return (
    <ul className="hub-grid hub-grid--two pack-doc-cards">
      {docs.map((doc) => (
        <li key={doc.path}>
          <a className="hub-card" href={packDocUrl(doc)} target="_blank" rel="noopener noreferrer">
            <h3>{doc.title}</h3>
            <p>{doc.description}</p>
          </a>
        </li>
      ))}
    </ul>
  )
}
