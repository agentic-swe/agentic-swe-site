export type PackDoc = {
  path: string
  kind?: 'tree'
  title: string
  description: string
}

export const PACK_REPO: string
export const DOCS_REF: string
export function packFileUrl(path: string, hash?: string): string
export function packTreeUrl(path?: string): string
export const PACK_DOCS: {
  readonly readme: PackDoc
  readonly docsIndex: PackDoc
  readonly roadmap: PackDoc
  readonly skillsCatalog: PackDoc
  readonly skillContribution: PackDoc
  readonly adr: PackDoc
  readonly changelog: PackDoc
  readonly license: PackDoc
  readonly notice: PackDoc
  readonly contributing: PackDoc
  readonly dco: PackDoc
  readonly codeOfConduct: PackDoc
  readonly governance: PackDoc
  readonly support: PackDoc
  readonly security: PackDoc
  readonly tenancyAdr: PackDoc
  readonly deploymentModes: PackDoc
  readonly hostedMode: PackDoc
}
export function packDocUrl(doc: PackDoc): string
export const PACK_ISSUES_URL: string
export const PACK_DISCUSSIONS_URL: string
export const PACK_SECURITY_ADVISORY_URL: string
