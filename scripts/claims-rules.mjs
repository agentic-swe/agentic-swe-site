/**
 * Claims rules for site text, mirrored from the pack's scripts/claims-lint.cjs
 * (agentic-swe/agentic-swe, AE-046f; PD-70 / PD-64 / PD-31 / PD-62 C3). Keep the
 * RULES bodies identical to the pack: `npm run sync:counts:check` runs every
 * example in the pack's docs/claims-register.json through both and fails on any
 * difference.
 */

export const VISION_LINE = 'One Dev Model. Unlimited Skills. Autonomous Agents.';
const LABEL = /\b(?:direction|vision|planned|not (?:yet )?(?:available|implemented))\b/i;
const PLANNED_LABEL = /\b(?:planned|not (?:yet )?implemented)\b/i;
const NEGATED_BEFORE = /(?:\b(?:not|no|never|without|cannot)\s+(?:[\w-]+\s+){0,2}|n't\s+(?:[\w-]+\s+){0,2})$/i;
const LIMITED_BEFORE = /(?:\b(?:not|no|never|without|blocks?|prevents?|refuses?)\s+(?:[\w-]+\s+)?|\bnon-)$/i;
const PERF_WORDS = /\b(?:faster|slower|quicker|speed(?:s|up|-up)?|latency|throughput|cheaper|costs?|sav(?:e|es|ed|ing|ings)|reduc(?:e|es|ed|ing|tion)|fewer|less|lower|tokens?|accura(?:te|cy)|precision|recall|success(?:ful)?|pass(?:es|ing)? rate|win rate|improve(?:s|d|ment)?|better|efficien(?:t|cy)|productiv(?:e|ity)|wall[- ]clock)\b/i;
const SAVING_WORDS = /\b(?:sav(?:e|es|ed|ing|ings)|cheaper|less|lower|reduc\w*|cut(?:s|ting)?|fraction)\b/i;

function before(text, index) {
  return text.slice(0, index);
}

function labelled(ctx) {
  return LABEL.test(ctx.line.replace(VISION_LINE, '')) || LABEL.test(ctx.heading || '');
}

function plannedLabel(ctx) {
  return PLANNED_LABEL.test(ctx.line) || PLANNED_LABEL.test(ctx.heading || '');
}

function visionLineAllowed(ctx, index) {
  const at = ctx.line.indexOf(VISION_LINE);
  return at !== -1 && index >= at && index < at + VISION_LINE.length && labelled(ctx);
}

function findAll(re, text) {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  const g = new RegExp(re.source, flags);
  const out = [];
  let m;
  while ((m = g.exec(text)) !== null) {
    out.push({ index: m.index, text: m[0], groups: m.slice(1) });
    if (m[0] === '') g.lastIndex += 1;
  }
  return out;
}

function sentences(line) {
  const out = [];
  let offset = 0;
  for (const part of line.split(/(?<=[.!?;])\s+/)) {
    const index = line.indexOf(part, offset);
    out.push({ index, text: part });
    offset = index + part.length;
  }
  return out;
}

/**
 * Each rule returns [{ index, phrase }] for one line of surface text.
 * ctx = { line, heading, generatedBlock, catalogTotal }
 */
export const RULES = {
  unlimited: {
    check(ctx) {
      return findAll(/\b(?:unlimited|limitless)\b/i, ctx.line)
        .filter((m) => !visionLineAllowed(ctx, m.index))
        .map((m) => ({ index: m.index, phrase: m.text }));
    },
  },

  'autonomous-capability': {
    check(ctx) {
      return findAll(/\bautonom(?:ous|ously|y)\b/i, ctx.line)
        .filter((m) => !visionLineAllowed(ctx, m.index))
        .filter((m) => !LIMITED_BEFORE.test(before(ctx.line, m.index)))
        .map((m) => ({ index: m.index, phrase: m.text }));
    },
  },

  'absolute-guarantee': {
    check(ctx) {
      const hits = [];
      const always = [
        /\bnothing\s+(?:ships|merges|lands|deploys|goes out|is merged|gets merged)\s+without\b/i,
        /\b(?:zero|no)[- ]risk\b/i,
        /\brisk[- ]free\b/i,
        /\b100\s?%\s+(?:safe|secure|accurate|reliable|correct)\b/i,
        /\bnever\s+(?:fails?|leaks?|breaks?|hallucinates?)\b/i,
        /\b(?:cannot|can't|can not)\s+be\s+bypassed\b/i,
        /\bimpossible\s+to\s+bypass\b/i,
        /\bno\s+hallucinat\w*/i,
        /\b(?:bullet|tamper|fool)[- ]?proof\b/i,
        /\bfully\s+(?:secure|safe)\b/i,
        /\bcatch(?:es)?\s+(?:all|every)\s+(?:bugs?|vulnerabilit\w+|issues?|errors?)\b/i,
      ];
      for (const re of always) {
        for (const m of findAll(re, ctx.line)) hits.push({ index: m.index, phrase: m.text });
      }
      for (const m of findAll(/\bguarantee(?:s|d)?\b/i, ctx.line)) {
        if (!NEGATED_BEFORE.test(before(ctx.line, m.index))) hits.push({ index: m.index, phrase: m.text });
      }
      return hits;
    },
  },

  'performance-number': {
    check(ctx) {
      const hits = [];
      for (const m of findAll(/(?<![\w.])~?\d[\d,]*(?:\.\d+)?\s?[kKmM]?\s?-?tokens?\b/, ctx.line)) {
        hits.push({ index: m.index, phrase: m.text });
      }
      for (const s of sentences(ctx.line)) {
        const numeric = [
          ...findAll(/(?<![\w%])\d+(?:\.\d+)?\s?(?:%(?![0-9A-Fa-f]{2})|percent\b)/i, s.text),
          ...findAll(/(?<![\w.])\d+(?:\.\d+)?\s?[x×](?!\w)/, s.text),
          ...findAll(/\b(?:\d+|two|three|four|five|ten)\s+times\s+(?:faster|cheaper|quicker|more efficient)\b/i, s.text),
        ];
        if (numeric.length && PERF_WORDS.test(s.text)) {
          for (const m of numeric) hits.push({ index: s.index + m.index, phrase: m.text });
        }
        if (SAVING_WORDS.test(s.text)) {
          for (const m of findAll(/\$\s?\d[\d,]*(?:\.\d+)?/, s.text)) hits.push({ index: s.index + m.index, phrase: m.text });
        }
      }
      const seen = new Set();
      return hits.filter((h) => !seen.has(h.index) && seen.add(h.index));
    },
  },

  'sandbox-overclaim': {
    check(ctx) {
      if (plannedLabel(ctx)) return [];
      const res = [
        /\b(?:container|docker|vm|virtual[- ]machine|micro-?vm|os|kernel|hardware|gvisor|firecracker)[- ](?:level[- ])?(?:isolation|isolated|sandbox(?:ed|ing|es)?)\b/i,
        /\bsandboxed\s+(?:execution|environments?|runtimes?|containers?)\b/i,
        /\b(?:fully|completely|strongly|hermetically)\s+(?:sandboxed|isolated)\b/i,
        /\bisolated\s+(?:containers?|vms?|environments?|sandbox(?:es)?)\b/i,
        /\bsecure\s+sandbox\b/i,
      ];
      const hits = [];
      for (const re of res) {
        for (const m of findAll(re, ctx.line)) {
          if (!NEGATED_BEFORE.test(before(ctx.line, m.index))) hits.push({ index: m.index, phrase: m.text });
        }
      }
      return hits;
    },
  },

  'managed-plane': {
    check(ctx) {
      if (plannedLabel(ctx)) return [];
      const res = [
        /\bcontrol[- ]plane\b/i,
        /\b(?:managed|hybrid)\s+(?:plane|service|offering|deployment|mode|cloud|tier|version|platform|saas)\b/i,
        /\bSaaS\b/,
        /(?<!self-)\bhosted\s+(?:by us|for you|saas|cloud|offering|service)\b/i,
      ];
      const hits = [];
      for (const re of res) {
        for (const m of findAll(re, ctx.line)) {
          if (!NEGATED_BEFORE.test(before(ctx.line, m.index))) hits.push({ index: m.index, phrase: m.text });
        }
      }
      return hits;
    },
  },

  'autoeng-unlabelled': {
    check(ctx) {
      if (labelled(ctx)) return [];
      return findAll(/\bauto-?eng\b/i, ctx.line).map((m) => ({ index: m.index, phrase: m.text }));
    },
  },

  'stale-catalog-count': {
    check(ctx) {
      if (ctx.generatedBlock || !Number.isInteger(ctx.catalogTotal)) return [];
      const res = [
        /\b(\d+)\+\s+(?:specialist\s+)?(?:sub-?agents?|specialists?|agents?|prompts?)\b/i,
        /\b(\d+)\s+specialist\s+(?:sub-?agents?|agents|prompts)\b/i,
      ];
      const hits = [];
      for (const re of res) {
        for (const m of findAll(re, ctx.line)) {
          if (Number(m.groups[0]) !== ctx.catalogTotal) {
            hits.push({ index: m.index, phrase: m.text, detail: `generated total is ${ctx.catalogTotal}` });
          }
        }
      }
      return hits;
    },
  },
};

export function lintLine(ctx) {
  const findings = [];
  for (const [rule, def] of Object.entries(RULES)) {
    for (const hit of def.check(ctx)) findings.push({ rule, ...hit });
  }
  return findings;
}

