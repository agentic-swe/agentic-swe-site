/**
 * Canonical documentation lives in the pack repository's docs/ (PD-69). Every
 * link from this site into the pack goes through DOCS_REF.
 *
 * DOCS_REF is `main` until the 4.0.0 release ships. At 4.0.0 it switches to the
 * release tag (for example `v4.0.0`) so the site links the docs of the version
 * people install.
 */
export const PACK_REPO = 'https://github.com/agentic-swe/agentic-swe'
export const DOCS_REF = 'main'

const encodeRef = (ref) => ref.split('/').map(encodeURIComponent).join('/')

/** Link to a file in the pack at DOCS_REF. */
export function packFileUrl(path, hash = '') {
  return `${PACK_REPO}/blob/${encodeRef(DOCS_REF)}/${path.replace(/^\/+/, '')}${hash}`
}

/** Link to a directory in the pack at DOCS_REF. */
export function packTreeUrl(path = '') {
  const clean = path.replace(/^\/+|\/+$/g, '')
  return clean ? `${PACK_REPO}/tree/${encodeRef(DOCS_REF)}/${clean}` : `${PACK_REPO}/tree/${encodeRef(DOCS_REF)}`
}

/**
 * Canonical pack documents the site links to. `path` is relative to the pack
 * root; `npm run sync:counts:check` fails when one is missing from the pack.
 */
export const PACK_DOCS = {
  readme: { path: 'README.md', title: 'README and Quickstart', description: 'Install, set up a host, and run doctor.' },
  docsIndex: { path: 'docs', kind: 'tree', title: 'Documentation folder', description: 'Every versioned document in the pack repository.' },
  roadmap: { path: 'docs/roadmap.md', title: 'Roadmap', description: 'Sequenced work that is not built yet.' },
  skillsCatalog: { path: 'docs/catalog/skills.md', title: 'Skill catalog', description: 'Generated list of public skills with version, maintainer, and validation status.' },
  skillContribution: { path: 'docs/skill-contribution.md', title: 'Skill contribution', description: 'How to propose a skill and what review it gets.' },
  adr: { path: 'docs/adr', kind: 'tree', title: 'Architecture decisions', description: 'Accepted ADRs that the engine follows.' },
  changelog: { path: 'CHANGELOG.md', title: 'Changelog', description: 'What changed in each release.' },
  license: { path: 'LICENSE', title: 'MIT License', description: 'The license text that applies to the engine.' },
  notice: { path: 'NOTICE', title: 'NOTICE', description: 'Third-party attributions.' },
  contributing: { path: 'CONTRIBUTING.md', title: 'Contributing', description: 'Branches, tests, and pull requests.' },
  dco: { path: 'DCO.md', title: 'Developer Certificate of Origin', description: 'Sign-off rules every commit follows.' },
  codeOfConduct: { path: 'CODE_OF_CONDUCT.md', title: 'Code of Conduct', description: 'Contributor Covenant 2.1 and how to report a problem.' },
  governance: { path: 'GOVERNANCE.md', title: 'Governance', description: 'Who maintains the project and how decisions are made.' },
  support: { path: 'SUPPORT.md', title: 'Support', description: 'Where to ask for help and what response to expect.' },
  security: { path: 'SECURITY.md', title: 'Security policy', description: 'How to report a vulnerability privately.' },
  tenancyAdr: { path: 'docs/adr/0017-enterprise-tenancy.md', title: 'ADR-017: enterprise tenancy', description: 'One controlled pilot tenant per self-hosted install, and why.' },
  deploymentModes: { path: 'docs/ops/deployment-modes.md', title: 'Deployment modes', description: 'Threat model, operator duties, and what is tested for each of the four modes.' },
  hostedMode: { path: 'docs/hosted-mode.md', title: 'Hosted mode', description: 'Running the journal under a separate local OS user that the agent cannot write to.' },
}

/** URL for a PACK_DOCS entry. */
export function packDocUrl(doc) {
  return doc.kind === 'tree' ? packTreeUrl(doc.path) : packFileUrl(doc.path)
}

export const PACK_ISSUES_URL = `${PACK_REPO}/issues`
export const PACK_DISCUSSIONS_URL = `${PACK_REPO}/discussions`
export const PACK_SECURITY_ADVISORY_URL = `${PACK_REPO}/security/advisories/new`
