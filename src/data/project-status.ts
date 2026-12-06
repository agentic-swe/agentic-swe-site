import { PACK_FACTS } from './pack-facts'
import { PACK_RELEASE, type PackRelease } from './pack-release'

/** Facts a reader can check. Not adoption, revenue, or ROI. */

/** Latest stable release version, without the leading `v`. "In version X" on a page means this release. */
export const SOURCE_VERSION = PACK_RELEASE.tag.replace(/^v/, '')
export const SOURCE_REPO = 'https://github.com/agentic-swe/agentic-swe'
export const CROSS_HOST_PR = 'https://github.com/agentic-swe/agentic-swe/pull/71'
export const SITE_ORIGIN = 'https://agentic-swe.github.io'

/**
 * Label for the release tag: says whether the pack version at the docs ref is
 * that release, a bumped version not tagged yet, or a pre-release. A
 * pre-release is never called the release.
 */
export function releaseLabel(
  release: Pick<PackRelease, 'packVersion' | 'status'> = PACK_RELEASE,
  ref: string = PACK_FACTS.ref,
): string {
  switch (release.status) {
    case 'released':
      return `latest release, the pack version at ${ref}`
    case 'unreleased':
      return `latest release; ${ref} is at v${release.packVersion}, not released yet`
    case 'prerelease':
      return `latest stable release; ${ref} is at v${release.packVersion}, a pre-release`
  }
}
