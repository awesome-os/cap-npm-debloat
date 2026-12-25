#!/usr/bin/env node
/**
 * @file src/capability.mts
 * @description Awesome-OS Capability entrypoint (`io.github.awesome-os.cap-npm-debloat`).
 *
 * Exposes the HTTP `.npmrc` overlay registry with 30 zero-dep ESM replacements,
 * package.json bloat auditor, tarball path stripper, LSP import linter, and
 * folder-scoped migration rule emitter.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  auditPackageJson,
  DEBLOAT_CATALOG,
  shouldStripTarballPath,
  type DebloatReplacement,
} from './catalog.mts'
import { verifyCatalogLive } from './cli.host.mts'
import { generateMigrationRuleMarkdown, lintSourceForLegacyImports } from './lsp-lint.mts'
import { startDebloatOverlayServer, synthesizeDebloatedTarball } from './overlay-server.host.mts'

const here = dirname(fileURLToPath(import.meta.url))
export const capabilityManifest = JSON.parse(
  readFileSync(join(here, '..', 'manifest.json'), 'utf8')
) as Record<string, unknown>

export function createNpmDebloatCapability() {
  return {
    'debloat.catalog': () => DEBLOAT_CATALOG,
    'debloat.audit': (pkg: {
      readonly name?: string
      readonly dependencies?: Record<string, string>
      readonly devDependencies?: Record<string, string>
    }) => auditPackageJson(pkg),
    'debloat.lint': (filePath: string, sourceText: string) =>
      lintSourceForLegacyImports(filePath, sourceText),
    'debloat.emitRules': (entries?: readonly DebloatReplacement[]) =>
      generateMigrationRuleMarkdown(entries),
    'debloat.shouldStripTarballPath': (relPath: string) => shouldStripTarballPath(relPath),
    'debloat.verifyCatalog': () => verifyCatalogLive(),
    'debloat.synthesizeTarball': (entry: DebloatReplacement) => synthesizeDebloatedTarball(entry),
    'debloat.startOverlayServer': (options: {
      readonly port: number
      readonly host?: string
      readonly upstream?: string
    }) => startDebloatOverlayServer(options),
  }
}
