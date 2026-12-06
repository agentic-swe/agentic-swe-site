/** Static public routes. Doc slugs (src/docs/registry.ts) and blog posts (src/blog/posts.js) are added at build time. */
export const MARKETING_ROUTES = [
  {
    path: '/',
    title: 'Agentic SWE — AI engineering work with a record a person can review',
    description:
      'Open-source local workflow for AI coding. It records decisions in your repository, requires a human approval record before work counts as approved, and replays a procedure only after it passes an eval. No hosted runtime.',
  },
  {
    path: '/product',
    title: 'Product · Agentic SWE',
    description:
      'Agentic SWE is a local workflow and runtime package. Completing work requires a human approval record. No hosted service and no invented ROI.',
  },
  {
    path: '/capabilities',
    title: 'Capabilities · Agentic SWE',
    description:
      'Track routing, memory replay, and governance, plus current host coverage: stable native lifecycle, partial Copilot, VS Code maintenance, and an explicit MCP fallback.',
  },
  {
    path: '/guide',
    title: 'How it works · Agentic SWE',
    description:
      'The local state machine, setup CLI, human gates, memory lifecycle, and which hosts actually capture transcripts.',
  },
  {
    path: '/documentation',
    title: 'Documentation · Agentic SWE',
    description:
      'Install, usage, and reference for Agentic SWE. Maintainer checklists are separate from the evaluation path.',
  },
  {
    path: '/support',
    title: 'Support · Agentic SWE',
    description:
      'Fixes for install, hosts, gates, and validation, and where to ask for help with the open-source pack.',
  },
  {
    path: '/workspace',
    title: 'Workspace demo · Agentic SWE',
    description:
      'Static demonstration of a governed work item: phases, a diff, tests, and an approval gate. Nothing on this page changes a repository.',
  },
  {
    path: '/evaluate',
    title: 'Evaluate the project · Agentic SWE',
    description:
      'A plain-language evaluation path for developers, managers, security, stakeholders, and partners. Open source, no hosted runtime, no fabricated traction or ROI.',
  },
  {
    path: '/skills',
    title: 'Skills · Agentic SWE',
    description:
      'Specialist subagent prompts, the first-party skill library, catalog lint, and the eval gate, with what ships today separated from what is planned.',
  },
  {
    path: '/skills/catalog',
    title: 'Skill catalog · Agentic SWE',
    description:
      'Search and filter the public skills in the generated catalog: version history, validation status, maintainer, content digest, origin, and revoked state.',
  },
  {
    path: '/open-source',
    title: 'Open Source · Agentic SWE',
    description:
      'The Agentic SWE engine is MIT licensed. License, DCO sign-off, governance, support, and what the process-level sandbox does and does not isolate.',
  },
  {
    path: '/roadmap',
    title: 'Roadmap · Agentic SWE',
    description:
      'Released capabilities next to planned work. Each available item links the file that implements it; planned items have no dates or pricing.',
  },
  {
    path: '/enterprise',
    title: 'Enterprise · Agentic SWE',
    description:
      'Self-hosted controls for one pilot tenant, each linked to its code and tests. Managed and hybrid modes are Planned — not implemented. No waitlist and no pricing.',
  },
  {
    path: '/community',
    title: 'Community · Agentic SWE',
    description:
      'Issues, Discussions, private vulnerability reports, the Code of Conduct, governance, and support for the open-source pack.',
  },
  {
    path: '/privacy',
    title: 'Privacy · Agentic SWE',
    description:
      'No site tracking, no cookies, no third-party requests, and no CLI telemetry. What basic analytics means for this project.',
  },
  {
    path: '/blog',
    title: 'Blog · Agentic SWE',
    description:
      'Release notes, design decisions, and field notes for the Agentic SWE local workflow pack. Available as an RSS feed.',
  },
]
