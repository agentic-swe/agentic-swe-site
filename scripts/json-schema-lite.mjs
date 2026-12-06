/**
 * Draft-07 JSON Schema validator for the keywords the pack's catalog schema
 * uses. The site has no schema dependency, so this covers exactly that subset
 * and rejects any other keyword instead of ignoring it.
 */

const ANNOTATIONS = new Set(['$schema', '$id', 'title', 'description', 'definitions'])
const SUPPORTED = new Set([
  ...ANNOTATIONS,
  '$ref',
  'type',
  'const',
  'enum',
  'pattern',
  'minLength',
  'minimum',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'minItems',
  'uniqueItems',
  'oneOf',
])

function typeOf(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (Number.isInteger(value)) return 'integer'
  return typeof value
}

function typeMatches(value, type) {
  const actual = typeOf(value)
  return actual === type || (type === 'number' && actual === 'integer')
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`unsupported $ref ${ref}`)
  let node = root
  for (const part of ref.slice(2).split('/')) {
    node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')]
    if (node === undefined) throw new Error(`unresolvable $ref ${ref}`)
  }
  return node
}

function check(schema, value, at, root, errors) {
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key)) throw new Error(`unsupported schema keyword "${key}" at ${at}`)
  }
  if (schema.$ref) {
    check(resolveRef(root, schema.$ref), value, at, root, errors)
    return
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!types.some((type) => typeMatches(value, type))) {
      errors.push(`${at}: expected ${types.join(' or ')}, got ${typeOf(value)}`)
      return
    }
  }
  if ('const' in schema && !deepEqual(value, schema.const)) {
    errors.push(`${at}: must equal ${JSON.stringify(schema.const)}`)
  }
  if (schema.enum && !schema.enum.some((option) => deepEqual(option, value))) {
    errors.push(`${at}: must be one of ${schema.enum.map((option) => JSON.stringify(option)).join(', ')}`)
  }
  if (typeof value === 'string') {
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push(`${at}: does not match ${schema.pattern}`)
    }
    if (schema.minLength !== undefined && [...value].length < schema.minLength) {
      errors.push(`${at}: shorter than ${schema.minLength}`)
    }
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${at}: below minimum ${schema.minimum}`)
  }
  if (typeOf(value) === 'object') {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) errors.push(`${at}: missing required "${key}"`)
    }
    const properties = schema.properties ?? {}
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) check(properties[key], child, `${at}.${key}`, root, errors)
      else if (schema.additionalProperties === false) errors.push(`${at}: unexpected property "${key}"`)
      else if (typeOf(schema.additionalProperties) === 'object') {
        check(schema.additionalProperties, child, `${at}.${key}`, root, errors)
      }
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${at}: fewer than ${schema.minItems} items`)
    }
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) {
      errors.push(`${at}: items are not unique`)
    }
    if (schema.items) value.forEach((item, i) => check(schema.items, item, `${at}[${i}]`, root, errors))
  }
  if (schema.oneOf) {
    const passing = schema.oneOf.filter((branch) => {
      const branchErrors = []
      check(branch, value, at, root, branchErrors)
      return branchErrors.length === 0
    }).length
    if (passing !== 1) errors.push(`${at}: matches ${passing} of the oneOf branches (needs exactly 1)`)
  }
}

/** Every way `value` fails `schema`, as `$.path: reason` strings. Throws on a keyword it does not implement. */
export function validateSchema(schema, value) {
  const errors = []
  check(schema, value, '$', schema, errors)
  return errors
}
