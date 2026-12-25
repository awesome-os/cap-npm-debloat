#!/usr/bin/env node
/**
 * @file src/cli.host.mts
 * @description CLI for `@awesome-os/cap-npm-debloat` — Drop-In Verified Debloated npm Overlay Registry,
 * Repo Bloat Auditor, LSP Import Linter, and Folder-Scoped AI Migration Rule Emitter.
 *
 * Usage:
 *   node src/cli.host.mts audit <project-dir>
 *   node src/cli.host.mts lint <project-dir> [--json]
 *   node src/cli.host.mts emit-rules <project-dir>
 *   node src/cli.host.mts verify-catalog
 *   node src/cli.host.mts serve [--port 4873] [--upstream https://registry.npmjs.org]
 */

import fs from 'node:fs'
import path from 'node:path'
import { auditPackageJson, DEBLOAT_CATALOG } from './catalog.mts'
import { generateMigrationRuleMarkdown, lintSourceForLegacyImports, type LspDiagnostic } from './lsp-lint.mts'
import { startDebloatOverlayServer } from './overlay-server.host.mts'

function printHelp(): void {
  console.log(`b8g-npm-debloat — Verified Debloated npm Overlay Registry & LSP Migration Helper

Usage:
  b8g-npm-debloat audit <project-dir>         Audit package.json for replaceable legacy npm bloat
  b8g-npm-debloat lint <project-dir> [--json] Emit LSP diagnostics for legacy imports in JS/TS files
  b8g-npm-debloat emit-rules <project-dir>    Write .agents/rules/b8g-npm-debloat-migration.md
  b8g-npm-debloat verify-catalog              Execute live semantic smoke tests for all ${DEBLOAT_CATALOG.length} replacements
  b8g-npm-debloat serve [--port 4873]         Start drop-in npm overlay registry server
`)
}

export async function verifyCatalogLive(): Promise<{
  readonly passed: number
  readonly failed: readonly string[]
}> {
  let passed = 0
  const failed: string[] = []
  for (const entry of DEBLOAT_CATALOG) {
    try {
      const dataUrl = `data:text/javascript;base64,${Buffer.from(entry.esmSource, 'utf8').toString('base64')}`
      const mod = await import(dataUrl)
      const fn = new Function('m', `return Boolean(${entry.verifyFnSource});`)
      if (fn(mod) === true) {
        passed += 1
      } else {
        failed.push(`${entry.name}: assertion returned false`)
      }
    } catch (err) {
      failed.push(`${entry.name}: ${String(err)}`)
    }
  }
  return { passed, failed }
}

function collectSourceFiles(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 4) return out
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist' || ent.name === 'out') continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) collectSourceFiles(full, out, depth + 1)
    else if (/\.(js|mjs|cjs|ts|mts)$/.test(ent.name)) out.push(full)
  }
  return out
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const sub = args[0]
  if (!sub || sub === '-h' || sub === '--help') {
    printHelp()
    return
  }

  if (sub === 'verify-catalog') {
    const res = await verifyCatalogLive()
    console.log(`[b8g-npm-debloat] Verified ${res.passed}/${DEBLOAT_CATALOG.length} native replacements.`)
    if (res.failed.length > 0) {
      for (const f of res.failed) console.error(`  FAIL: ${f}`)
      process.exit(1)
    }
    return
  }

  if (sub === 'audit') {
    const targetDir = path.resolve(process.cwd(), args[1] ?? '.')
    const pkgPath = path.join(targetDir, 'package.json')
    if (!fs.existsSync(pkgPath)) {
      console.error(`[b8g-npm-debloat] package.json not found in ${targetDir}`)
      process.exit(1)
    }
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    const report = auditPackageJson(pkg)
    console.log(JSON.stringify(report, null, 2))
    return
  }

  if (sub === 'lint') {
    const targetDir = path.resolve(process.cwd(), args[1] ?? '.')
    const asJson = args.includes('--json')
    const files = collectSourceFiles(targetDir)
    const allDiags: LspDiagnostic[] = []
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      allDiags.push(...lintSourceForLegacyImports(path.relative(targetDir, f), text))
    }
    if (asJson) {
      console.log(JSON.stringify(allDiags, null, 2))
    } else {
      console.log(`[b8g-npm-debloat] Scanned ${files.length} files -> ${allDiags.length} legacy import diagnostic(s).`)
      for (const d of allDiags) {
        console.log(`  ${d.file}:${d.range.start.line + 1}:${d.range.start.character + 1} [${d.code}] ${d.message}`)
      }
    }
    return
  }

  if (sub === 'emit-rules') {
    const targetDir = path.resolve(process.cwd(), args[1] ?? '.')
    const rulesDir = path.join(targetDir, '.agents', 'rules')
    fs.mkdirSync(rulesDir, { recursive: true })
    const outPath = path.join(rulesDir, 'b8g-npm-debloat-migration.md')
    fs.writeFileSync(outPath, generateMigrationRuleMarkdown(), 'utf8')
    console.log(`[b8g-npm-debloat] Wrote folder-scoped AI/LSP migration rules -> ${outPath}`)
    return
  }

  if (sub === 'serve') {
    let port = 4873
    let upstream = 'https://registry.npmjs.org'
    for (let i = 1; i < args.length; i += 1) {
      if (args[i] === '--port' && args[i + 1]) port = Number(args[++i])
      else if (args[i] === '--upstream' && args[i + 1]) upstream = args[++i]!
    }
    const handle = await startDebloatOverlayServer({ port, upstream })
    // b8g-allow-http-ipc: externalWeb=true — external npm/pnpm .npmrc HTTP registry overlay banner
    const registryUrl = `http://127.0.0.1:${handle.port}`
    console.log(
      `[b8g-npm-debloat] Overlay Registry listening on ${registryUrl} (${DEBLOAT_CATALOG.length} verified replacements, fallback=${upstream})`
    )
    console.log(`  Use via .npmrc: registry=${registryUrl}`)
    return
  }

  printHelp()
  process.exit(1)
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((err) => {
    console.error('[b8g-npm-debloat] Fatal:', err)
    process.exit(1)
  })
}
