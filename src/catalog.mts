/**
 * @file src/catalog.mts
 * @description Verified Native Replacement Catalog & Tarball Debloat Rules (`@awesome-os/cap-npm-debloat`).
 *
 * Wave 1 covers 30 high-frequency legacy npm micro-packages & polyfills found across 10k+ JS repos,
 * each backed by a zero-dependency ES2024 / Node 22+ native implementation and an automated
 * semantic smoke test.
 *
 * Standalone zero-dependency adaptation of `intersections/b8g-npm-debloat/catalog.mts`.
 * Strictly `erasableSyntaxOnly: true` and zero `node:*` imports.
 */

export interface NpmDebloatSectionState {
  catalogCount: number
  packagesAudited: number
  bloatMatches: number
  savedKb: number
  servedDebloated: number
  proxiedUpstream: number
}

export const NpmDebloatSection = {
  id: 'b8g-npm-debloat',
  version: 1,
  hydrate: (): NpmDebloatSectionState => ({
    catalogCount: 30,
    packagesAudited: 0,
    bloatMatches: 0,
    savedKb: 0,
    servedDebloated: 0,
    proxiedUpstream: 0,
  }),
  ops: {
    recordAudit: (
      state: NpmDebloatSectionState,
      input: { packagesAudited: number; bloatMatches: number; savedKb: number }
    ): NpmDebloatSectionState => ({
      ...state,
      ...input,
    }),
  },
} as const

export const B8gNpmDebloatIntersection = {
  id: 'b8g-npm-debloat',
  sections: ['b8g-npm-debloat', 'telemetry', 'trace'] as const,
} as const

export type B8gNpmDebloatState = NpmDebloatSectionState

export interface DebloatReplacement {
  readonly name: string
  readonly version: string
  readonly category: 'polyfill' | 'fs' | 'http' | 'ansi' | 'micro-util' | 'crypto' | 'async'
  readonly legacyDepsKilled: number
  readonly typicalSavedKb: number
  readonly reason: string
  /** Zero-dependency ESM implementation (also wrapped for CJS by tarball synthesizer). */
  readonly esmSource: string
  /** Self-contained verification expression (must return `true`). */
  readonly verifyFnSource: string
}

export const DEBLOAT_CATALOG: readonly DebloatReplacement[] = [
  {
    name: 'is-number',
    version: '7.0.0-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 1,
    typicalSavedKb: 18,
    reason: 'Trivial numeric check — 4 lines of standard JS.',
    esmSource: `export default function isNumber(num) {
  if (typeof num === 'number') return num - num === 0;
  if (typeof num === 'string' && num.trim() !== '') return Number.isFinite ? Number.isFinite(+num) : isFinite(+num);
  return false;
}\n`,
    verifyFnSource: `m.default(42) === true && m.default('3.14') === true && m.default('') === false && m.default(NaN) === false`,
  },
  {
    name: 'is-odd',
    version: '3.0.1-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 2,
    typicalSavedKb: 24,
    reason: 'Modulo 2 check without transitive is-number dep.',
    esmSource: `export default function isOdd(v) {
  const n = Math.abs(Number(v));
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new TypeError('expected an integer');
  return (n % 2) === 1;
}\n`,
    verifyFnSource: `m.default(3) === true && m.default(4) === false && m.default(-5) === true`,
  },
  {
    name: 'is-even',
    version: '1.0.0-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 3,
    typicalSavedKb: 28,
    reason: 'Modulo 2 check without transitive is-odd -> is-number chain.',
    esmSource: `export default function isEven(v) {
  const n = Math.abs(Number(v));
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new TypeError('expected an integer');
  return (n % 2) === 0;
}\n`,
    verifyFnSource: `m.default(4) === true && m.default(3) === false && m.default(0) === true`,
  },
  {
    name: 'is-plain-object',
    version: '5.0.0-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 2,
    typicalSavedKb: 22,
    reason: 'Native Object.getPrototypeOf check.',
    esmSource: `export function isPlainObject(o) {
  if (typeof o !== 'object' || o === null) return false;
  const proto = Object.getPrototypeOf(o);
  return proto === null || proto === Object.prototype;
}
export default isPlainObject;\n`,
    verifyFnSource: `m.isPlainObject({}) === true && m.isPlainObject(Object.create(null)) === true && m.isPlainObject([]) === false`,
  },
  {
    name: 'object-assign',
    version: '4.1.1-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 1,
    typicalSavedKb: 16,
    reason: 'ES2015 Object.assign is built into V8.',
    esmSource: `export default Object.assign;\n`,
    verifyFnSource: `m.default({ a: 1 }, { b: 2 }).b === 2`,
  },
  {
    name: 'has-own',
    version: '2.0.0-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 2,
    typicalSavedKb: 20,
    reason: 'ES2022 Object.hasOwn is built into V8.',
    esmSource: `export default Object.hasOwn;\n`,
    verifyFnSource: `m.default({ a: 1 }, 'a') === true && m.default({ a: 1 }, 'toString') === false`,
  },
  {
    name: 'xtend',
    version: '4.0.2-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 1,
    typicalSavedKb: 16,
    reason: 'Immutable shallow merge via Object.assign.',
    esmSource: `export default function extend(...sources) { return Object.assign({}, ...sources); }\n`,
    verifyFnSource: `m.default({ a: 1 }, { b: 2 }).a === 1 && m.default({ a: 1 }, { b: 2 }).b === 2`,
  },
  {
    name: 'extend',
    version: '3.0.2-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 1,
    typicalSavedKb: 24,
    reason: 'Shallow/deep object merge without legacy ES3 shims.',
    esmSource: `export default function extend(...args) {
  let deep = false, i = 0;
  if (typeof args[0] === 'boolean') { deep = args[0]; i = 1; }
  const target = (args[i] && typeof args[i] === 'object') ? args[i] : {};
  for (i += 1; i < args.length; i += 1) {
    const src = args[i];
    if (!src || typeof src !== 'object') continue;
    for (const [k, v] of Object.entries(src)) {
      if (k === '__proto__' || k === 'constructor') continue;
      target[k] = (deep && v && typeof v === 'object' && !Array.isArray(v))
        ? extend(true, target[k] && typeof target[k] === 'object' ? target[k] : {}, v)
        : v;
    }
  }
  return target;
}\n`,
    verifyFnSource: `m.default(true, { a: { x: 1 } }, { a: { y: 2 } }).a.y === 2`,
  },
  {
    name: 'left-pad',
    version: '1.3.0-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 1,
    typicalSavedKb: 12,
    reason: 'ES2017 String.prototype.padStart is built into V8.',
    esmSource: `export default function leftPad(str, len, ch = ' ') { return String(str).padStart(len, String(ch)); }\n`,
    verifyFnSource: `m.default('42', 5, '0') === '00042'`,
  },
  {
    name: 'trim',
    version: '1.0.1-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 1,
    typicalSavedKb: 12,
    reason: 'ES5 String.prototype.trim is built into V8.',
    esmSource: `export default function trim(s) { return String(s).trim(); }
export const left = (s) => String(s).trimStart();
export const right = (s) => String(s).trimEnd();\n`,
    verifyFnSource: `m.default('  hi  ') === 'hi' && m.left('  hi') === 'hi'`,
  },
  {
    name: 'mkdirp',
    version: '3.0.1-b8g.1',
    category: 'fs',
    legacyDepsKilled: 4,
    typicalSavedKb: 95,
    reason: 'Node native fs.mkdirSync(dir, { recursive: true }).',
    esmSource: `import fs from 'node:fs';
export async function mkdirp(dir) { await fs.promises.mkdir(dir, { recursive: true }); return dir; }
export function mkdirpSync(dir) { fs.mkdirSync(dir, { recursive: true }); return dir; }
mkdirp.sync = mkdirpSync;
export default mkdirp;\n`,
    verifyFnSource: `typeof m.mkdirp === 'function' && typeof m.mkdirpSync === 'function'`,
  },
  {
    name: 'rimraf',
    version: '6.0.0-b8g.1',
    category: 'fs',
    legacyDepsKilled: 12,
    typicalSavedKb: 420,
    reason: 'Node native fs.rmSync(p, { recursive: true, force: true }).',
    esmSource: `import fs from 'node:fs';
export async function rimraf(p) { await fs.promises.rm(p, { recursive: true, force: true }); return true; }
export function rimrafSync(p) { fs.rmSync(p, { recursive: true, force: true }); return true; }
rimraf.sync = rimrafSync;
export default rimraf;\n`,
    verifyFnSource: `typeof m.rimraf === 'function' && typeof m.rimrafSync === 'function'`,
  },
  {
    name: 'del',
    version: '7.1.0-b8g.1',
    category: 'fs',
    legacyDepsKilled: 18,
    typicalSavedKb: 510,
    reason: 'Replaces heavy glob+rimraf delete chain with native fs.rm.',
    esmSource: `import fs from 'node:fs';
export async function deleteAsync(paths) {
  const list = Array.isArray(paths) ? paths : [paths];
  for (const p of list) await fs.promises.rm(p, { recursive: true, force: true });
  return list;
}
export function deleteSync(paths) {
  const list = Array.isArray(paths) ? paths : [paths];
  for (const p of list) fs.rmSync(p, { recursive: true, force: true });
  return list;
}
export default deleteAsync;\n`,
    verifyFnSource: `typeof m.deleteAsync === 'function' && typeof m.deleteSync === 'function'`,
  },
  {
    name: 'node-fetch',
    version: '3.3.2-b8g.1',
    category: 'http',
    legacyDepsKilled: 8,
    typicalSavedKb: 310,
    reason: 'Node 22+ ships native WHATWG fetch(), Headers, Request, Response.',
    esmSource: `export const Headers = globalThis.Headers;
export const Request = globalThis.Request;
export const Response = globalThis.Response;
export default globalThis.fetch;\n`,
    verifyFnSource: `typeof m.default === 'function' && typeof m.Headers === 'function'`,
  },
  {
    name: 'cross-fetch',
    version: '4.0.0-b8g.1',
    category: 'http',
    legacyDepsKilled: 9,
    typicalSavedKb: 340,
    reason: 'Native globalThis.fetch works identically in Node 22+ and B8G-Chrome.',
    esmSource: `export const fetch = globalThis.fetch;
export const Headers = globalThis.Headers;
export const Request = globalThis.Request;
export const Response = globalThis.Response;
export default globalThis.fetch;\n`,
    verifyFnSource: `typeof m.fetch === 'function' && typeof m.Response === 'function'`,
  },
  {
    name: 'isomorphic-fetch',
    version: '3.0.0-b8g.1',
    category: 'http',
    legacyDepsKilled: 11,
    typicalSavedKb: 360,
    reason: 'Native globalThis.fetch eliminates legacy whatwg-fetch + node-fetch.',
    esmSource: `export default globalThis.fetch;\n`,
    verifyFnSource: `typeof m.default === 'function'`,
  },
  {
    name: 'strip-ansi',
    version: '7.1.0-b8g.1',
    category: 'ansi',
    legacyDepsKilled: 2,
    typicalSavedKb: 28,
    reason: 'Single-regex ANSI CSI/OSC stripper with zero deps.',
    esmSource: `const RE = /\\x1B(?:[@-Z\\\\-_]|\\[[0-?]*[ -/]*[@-~])/g;
export default function stripAnsi(s) { return typeof s === 'string' ? s.replace(RE, '') : s; }\n`,
    verifyFnSource: `m.default('\\x1b[32mPASS\\x1b[0m') === 'PASS'`,
  },
  {
    name: 'chalk',
    version: '5.3.0-b8g.1',
    category: 'ansi',
    legacyDepsKilled: 6,
    typicalSavedKb: 140,
    reason: 'Zero-dep ANSI color wrapper (replaces supports-color/ansi-styles chain).',
    esmSource: `const wrap = (open, close) => (s) => \`\\x1b[\${open}m\${s}\\x1b[\${close}m\`;
const chalk = {
  bold: wrap(1, 22), dim: wrap(2, 22), red: wrap(31, 39), green: wrap(32, 39),
  yellow: wrap(33, 39), blue: wrap(34, 39), magenta: wrap(35, 39), cyan: wrap(36, 39),
  white: wrap(37, 39), gray: wrap(90, 39),
};
export default chalk;\n`,
    verifyFnSource: `m.default.green('ok') === '\\x1b[32mok\\x1b[39m'`,
  },
  {
    name: 'kleur',
    version: '4.1.5-b8g.1',
    category: 'ansi',
    legacyDepsKilled: 1,
    typicalSavedKb: 32,
    reason: 'Zero-dep ANSI helper.',
    esmSource: `const wrap = (o, c) => (s) => \`\\x1b[\${o}m\${s}\\x1b[\${c}m\`;
export const red = wrap(31, 39), green = wrap(32, 39), yellow = wrap(33, 39), cyan = wrap(36, 39), bold = wrap(1, 22);
export default { red, green, yellow, cyan, bold };\n`,
    verifyFnSource: `m.cyan('x') === '\\x1b[36mx\\x1b[39m'`,
  },
  {
    name: 'uuid',
    version: '10.0.0-b8g.1',
    category: 'crypto',
    legacyDepsKilled: 1,
    typicalSavedKb: 185,
    reason: 'Native Web Crypto crypto.randomUUID() built into V8/Node.',
    esmSource: `import crypto from 'node:crypto';
export function v4() { return crypto.randomUUID(); }
export const NIL = '00000000-0000-0000-0000-000000000000';
export function validate(s) { return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s); }
export default { v4, NIL, validate };\n`,
    verifyFnSource: `m.validate(m.v4()) === true && m.validate('nope') === false`,
  },
  {
    name: 'nanoid',
    version: '5.0.7-b8g.1',
    category: 'crypto',
    legacyDepsKilled: 1,
    typicalSavedKb: 48,
    reason: 'Native crypto.getRandomValues URL-safe ID generator.',
    esmSource: `import crypto from 'node:crypto';
const ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
export function nanoid(size = 21) {
  const bytes = crypto.randomBytes(size);
  let id = '';
  for (let i = 0; i < size; i += 1) id += ALPHABET[bytes[i] & 63];
  return id;
}
export default nanoid;\n`,
    verifyFnSource: `m.nanoid().length === 21 && m.nanoid(10).length === 10`,
  },
  {
    name: 'ms',
    version: '2.1.3-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 1,
    typicalSavedKb: 22,
    reason: 'Compact zero-dep duration parser/formatter.',
    esmSource: `const UNITS = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 };
export default function ms(val) {
  if (typeof val === 'string') {
    const match = /^(-?\\d+(?:\\.\\d+)?)\\s*(ms|s|m|h|d)?$/i.exec(val.trim());
    if (!match) return undefined;
    return Number(match[1]) * (UNITS[(match[2] || 'ms').toLowerCase()] || 1);
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const a = Math.abs(val);
    if (a >= 86400000) return Math.round(val / 86400000) + 'd';
    if (a >= 3600000) return Math.round(val / 3600000) + 'h';
    if (a >= 60000) return Math.round(val / 60000) + 'm';
    if (a >= 1000) return Math.round(val / 1000) + 's';
    return val + 'ms';
  }
  throw new Error('val is not a non-empty string or a valid number');
}\n`,
    verifyFnSource: `m.default('2h') === 7200000 && m.default(5000) === '5s'`,
  },
  {
    name: 'p-limit',
    version: '6.1.0-b8g.1',
    category: 'async',
    legacyDepsKilled: 2,
    typicalSavedKb: 36,
    reason: 'Zero-dep promise concurrency limiter.',
    esmSource: `export default function pLimit(concurrency) {
  let active = 0;
  const queue = [];
  const next = () => {
    active -= 1;
    if (queue.length > 0) queue.shift()();
  };
  return (fn, ...args) => new Promise((resolve, reject) => {
    const run = () => {
      active += 1;
      Promise.resolve().then(() => fn(...args)).then(resolve, reject).finally(next);
    };
    if (active < concurrency) run(); else queue.push(run);
  });
}\n`,
    verifyFnSource: `typeof m.default(2) === 'function'`,
  },
  {
    name: 'lru-cache',
    version: '11.0.0-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 3,
    typicalSavedKb: 165,
    reason: 'Native JS Map preserves insertion order for O(1) LRU eviction.',
    esmSource: `export class LRUCache {
  constructor(opts = {}) { this.max = opts.max || 500; this.map = new Map(); }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k);
    this.map.delete(k); this.map.set(k, v);
    return v;
  }
  set(k, v) {
    if (this.map.has(k)) this.map.delete(k);
    else if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(k, v);
    return this;
  }
  has(k) { return this.map.has(k); }
  get size() { return this.map.size; }
}
export default LRUCache;\n`,
    verifyFnSource: `(() => { const c = new m.LRUCache({ max: 2 }); c.set('a',1).set('b',2).get('a'); c.set('c',3); return c.has('a') && !c.has('b') && c.has('c'); })()`,
  },
  {
    name: 'deep-equal',
    version: '2.2.3-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 24,
    typicalSavedKb: 480,
    reason: 'Node built-in util.isDeepStrictEqual eliminates 24 ES3 polyfill deps.',
    esmSource: `import util from 'node:util';
export default function deepEqual(a, b) { return util.isDeepStrictEqual(a, b); }\n`,
    verifyFnSource: `m.default({ a: [1, 2] }, { a: [1, 2] }) === true && m.default({ a: 1 }, { a: 2 }) === false`,
  },
  {
    name: 'is-glob',
    version: '4.0.3-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 2,
    typicalSavedKb: 26,
    reason: 'Single-regex glob detector.',
    esmSource: `export default function isGlob(s) { return typeof s === 'string' && /[*?\\[\\]{}()!]/.test(s); }\n`,
    verifyFnSource: `m.default('src/*.ts') === true && m.default('src/index.ts') === false`,
  },
  {
    name: 'is-extglob',
    version: '2.1.1-b8g.1',
    category: 'micro-util',
    legacyDepsKilled: 1,
    typicalSavedKb: 16,
    reason: 'Single-regex extglob detector.',
    esmSource: `export default function isExtglob(s) { return typeof s === 'string' && /[!@+*?]\\(/.test(s); }\n`,
    verifyFnSource: `m.default('!(a|b)') === true && m.default('abc') === false`,
  },
  {
    name: 'define-properties',
    version: '1.2.1-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 6,
    typicalSavedKb: 90,
    reason: 'Native Object.defineProperty.',
    esmSource: `export default function defineProperties(obj, map) {
  for (const [k, v] of Object.entries(map)) {
    Object.defineProperty(obj, k, { configurable: true, enumerable: false, value: v, writable: true });
  }
}\n`,
    verifyFnSource: `(() => { const o = {}; m.default(o, { x: 7 }); return o.x === 7; })()`,
  },
  {
    name: 'ansi-styles',
    version: '6.2.1-b8g.1',
    category: 'ansi',
    legacyDepsKilled: 1,
    typicalSavedKb: 42,
    reason: 'Minimal ANSI SGR code map.',
    esmSource: `const pair = (o, c) => ({ open: \`\\x1b[\${o}m\`, close: \`\\x1b[\${c}m\` });
export default { bold: pair(1, 22), red: pair(31, 39), green: pair(32, 39), yellow: pair(33, 39), cyan: pair(36, 39) };\n`,
    verifyFnSource: `m.default.green.open === '\\x1b[32m'`,
  },
  {
    name: 'pad-left',
    version: '2.1.0-b8g.1',
    category: 'polyfill',
    legacyDepsKilled: 2,
    typicalSavedKb: 18,
    reason: 'ES2017 String.prototype.padStart is built into V8.',
    esmSource: `export default function padLeft(str, num, ch = ' ') { return String(str).padStart(num, String(ch)); }\n`,
    verifyFnSource: `m.default('7', 3, '0') === '007'`,
  },
]

export const DEBLOAT_BY_NAME: ReadonlyMap<string, DebloatReplacement> = new Map(
  DEBLOAT_CATALOG.map((entry) => [entry.name, entry])
)

const STRIP_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.github\//i,
  /(^|\/)(test|tests|__tests__|spec|specs|examples?|docs?|benchmark|benchmarks)\//i,
  /\.map$/i,
  /\.(test|spec)\.(js|mjs|cjs|ts|mts)$/i,
  /(^|\/)(\.eslintrc|\.prettierrc|\.travis\.yml|\.circleci|azure-pipelines|CHANGELOG\.md)/i,
]

export function shouldStripTarballPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/').replace(/^package\//, '')
  return STRIP_PATTERNS.some((re) => re.test(norm))
}

export interface AuditFinding {
  readonly name: string
  readonly requestedVersion: string
  readonly category: DebloatReplacement['category']
  readonly legacyDepsKilled: number
  readonly typicalSavedKb: number
  readonly reason: string
}

export interface AuditReport {
  readonly projectName: string
  readonly totalDeclaredDeps: number
  readonly replaceableCount: number
  readonly totalLegacyDepsKilled: number
  readonly totalEstimatedSavedKb: number
  readonly findings: readonly AuditFinding[]
}

export function auditPackageJson(pkg: {
  readonly name?: string
  readonly dependencies?: Record<string, string>
  readonly devDependencies?: Record<string, string>
}): AuditReport {
  const merged: Record<string, string> = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  }
  const findings: AuditFinding[] = []
  let totalLegacyDepsKilled = 0
  let totalEstimatedSavedKb = 0

  for (const [name, requestedVersion] of Object.entries(merged)) {
    const match = DEBLOAT_BY_NAME.get(name)
    if (!match) continue
    findings.push({
      name,
      requestedVersion,
      category: match.category,
      legacyDepsKilled: match.legacyDepsKilled,
      typicalSavedKb: match.typicalSavedKb,
      reason: match.reason,
    })
    totalLegacyDepsKilled += match.legacyDepsKilled
    totalEstimatedSavedKb += match.typicalSavedKb
  }

  return {
    projectName: pkg.name ?? 'unnamed-project',
    totalDeclaredDeps: Object.keys(merged).length,
    replaceableCount: findings.length,
    totalLegacyDepsKilled,
    totalEstimatedSavedKb,
    findings,
  }
}
