import { PACK_REPO } from './pack-docs.js'

export type Section = { label: string; to?: string; href?: string; end?: boolean }

/** The ten top-level sections, in order. GitHub is the external pack repository. */
export const PRIMARY_SECTIONS: ReadonlyArray<Section> = [
  { label: 'Home', to: '/', end: true },
  { label: 'Product', to: '/product' },
  { label: 'How It Works', to: '/guide' },
  { label: 'Skills', to: '/skills' },
  { label: 'Open Source', to: '/open-source' },
  { label: 'Documentation', to: '/documentation' },
  { label: 'Roadmap', to: '/roadmap' },
  { label: 'Enterprise', to: '/enterprise' },
  { label: 'Community', to: '/community' },
  { label: 'GitHub', href: PACK_REPO },
]
