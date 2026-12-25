# `@awesome-os/cap-npm-debloat`

Drop-in **HTTP `.npmrc` overlay registry** with **30 curated zero-dependency ESM replacements** for legacy npm micro-packages and polyfills, plus a `package.json` bloat auditor, tarball path stripper, LSP import linter, and folder-scoped migration rule emitter.

> **What this is (and is not):** This package is a lightweight Node.js HTTP registry overlay proxy (`registry=http://127.0.0.1:4873`) that intercepts packument/tarball requests for 30 known legacy packages and proxies everything else transparently to upstream (`https://registry.npmjs.org`). It is **not** a `pnpm` fork, **not** a replacement package manager binary, and has **zero** npm dependencies.

## Features

1. **HTTP Overlay Registry (`serve`)** — Synthesizes real POSIX ustar `.tar.gz` tarballs in RAM via `node:zlib` with valid `sha512` SRI integrity hashes for all 30 Wave-1 replacements (`rimraf`, `mkdirp`, `del`, `node-fetch`, `cross-fetch`, `isomorphic-fetch`, `deep-equal`, `uuid`, `nanoid`, `chalk`, `kleur`, `strip-ansi`, `ansi-styles`, `lru-cache`, `p-limit`, `ms`, `is-number`, `is-odd`, `is-even`, `is-plain-object`, `is-glob`, `is-extglob`, `object-assign`, `has-own`, `xtend`, `extend`, `left-pad`, `pad-left`, `trim`, `define-properties`). All other packages proxy to upstream. Exposes live stats at `GET /-/stats`.
2. **Package Auditor (`audit`)** — Scans a project's `package.json` dependencies/devDependencies and reports replaceable packages, estimated legacy transitive deps killed, and typical KB saved.
3. **Tarball Stripper (`shouldStripTarballPath`)** — Pure helper identifying non-runtime paths (`.github/`, `tests/`, `docs/`, `*.map`, `*.test.*`, `CHANGELOG.md`, CI dotfiles).
4. **LSP Import Linter (`lint`)** — Scans `.js`/`.mjs`/`.cjs`/`.ts`/`.mts` source files for legacy imports and emits LSP-compatible `Diagnostic` objects with line/column ranges and replacement hints.
5. **Migration Rule Emitter (`emit-rules`)** — Generates `.agents/rules/b8g-npm-debloat-migration.md` for repository-level AI/editor alignment.
6. **Live Catalog Verifier (`verify-catalog`)** — Executes the built-in semantic smoke test for every replacement in `DEBLOAT_CATALOG`.

## Usage

```bash
npm test
npm run verify-catalog
node src/cli.host.mts audit <project-dir>
node src/cli.host.mts lint <project-dir> [--json]
node src/cli.host.mts emit-rules <project-dir>
node src/cli.host.mts serve --port 4873
```

To use the overlay registry with `npm` or `pnpm`, point `.npmrc` to the running server:

```ini
registry=http://127.0.0.1:4873
```

## Architecture & Constraints

- Zero npm dependencies (Node.js built-ins only: `node:crypto`, `node:fs`, `node:http`, `node:path`, `node:url`, `node:zlib`).
- Strictly `erasableSyntaxOnly: true` native `.mts` TypeScript modules.
- Packaged standalone from `E:\awesome-os\intersections\b8g-npm-debloat`.
- Capability metadata:
  - `id`: `io.github.awesome-os.cap-npm-debloat`
  - `zone`: `toolchain`
  - `plane`: `core`
  - `specialize`: `false`
  - `defaultProfile`: `x86_64-v3-b8g_v1@dispatch`
  - `version`: `0.0.0-taf89e21a.6676b9a9.18c1ffb6.0`

## License

Apache-2.0
