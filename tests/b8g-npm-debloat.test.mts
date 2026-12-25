import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import {
  auditPackageJson,
  B8gNpmDebloatIntersection,
  capabilityManifest,
  createNpmDebloatCapability,
  DEBLOAT_CATALOG,
  generateMigrationRuleMarkdown,
  lintSourceForLegacyImports,
  shouldStripTarballPath,
  startDebloatOverlayServer,
  verifyCatalogLive,
} from '../src/index.mts'

const here = dirname(fileURLToPath(import.meta.url))
const pkgJson = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')) as {
  name: string
  version: string
  license: string
}

test('all 30 curated Wave-1 native npm replacements pass live semantic smoke tests', async () => {
  assert.equal(B8gNpmDebloatIntersection.id, 'b8g-npm-debloat')
  assert.equal(DEBLOAT_CATALOG.length, 30)
  const res = await verifyCatalogLive()
  assert.deepEqual(res.failed, [])
  assert.equal(res.passed, DEBLOAT_CATALOG.length)
})

test('auditPackageJson, tarball stripper, and LSP import linter detect legacy bloat accurately', () => {
  const report = auditPackageJson({
    name: 'legacy-app',
    dependencies: {
      rimraf: '^5.0.0',
      'node-fetch': '^2.7.0',
      'deep-equal': '^2.2.0',
      uuid: '^9.0.0',
      'is-odd': '^3.0.1',
      react: '^19.0.0',
    },
  })
  assert.equal(report.replaceableCount, 5)
  assert.ok(report.totalLegacyDepsKilled >= 40)
  assert.ok(report.totalEstimatedSavedKb >= 1000)

  assert.equal(shouldStripTarballPath('package/.github/workflows/ci.yml'), true)
  assert.equal(shouldStripTarballPath('package/dist/index.js.map'), true)
  assert.equal(shouldStripTarballPath('package/src/index.mjs'), false)

  const diags = lintSourceForLegacyImports(
    'src/cleanup.ts',
    `import rimraf from 'rimraf'\nimport fetch from 'node-fetch'\nimport fs from 'node:fs'\n`
  )
  assert.equal(diags.length, 2)
  assert.equal(diags[0]!.code, 'b8g-debloat/rimraf')
  assert.equal(diags[0]!.range.start.line, 0)
  assert.equal(diags[1]!.code, 'b8g-debloat/node-fetch')
  assert.equal(diags[1]!.range.start.line, 1)

  const md = generateMigrationRuleMarkdown()
  assert.match(md, /\| `rimraf` \|/)
  assert.match(md, /\| `deep-equal` \|/)
})

test('live HTTP drop-in overlay registry serves zero-dep packument and valid sha512 .tar.gz', async () => {
  const handle = await startDebloatOverlayServer({ port: 0 })
  try {
    const base = `http://127.0.0.1:${handle.port}`
    const packRes = await fetch(`${base}/rimraf`)
    assert.equal(packRes.status, 200)
    const pack = (await packRes.json()) as {
      name: string
      'dist-tags': { latest: string }
      versions: Record<string, { dependencies: Record<string, string>; dist: { tarball: string; integrity: string } }>
    }
    assert.equal(pack.name, 'rimraf')
    const latest = pack['dist-tags'].latest
    const verMeta = pack.versions[latest]!
    assert.deepEqual(verMeta.dependencies, {})

    const tgzRes = await fetch(verMeta.dist.tarball)
    assert.equal(tgzRes.status, 200)
    const tgzBuf = Buffer.from(await tgzRes.arrayBuffer())

    // Verify SRI sha512 integrity matches exact tarball bytes
    const expectedIntegrity = `sha512-${crypto.createHash('sha512').update(tgzBuf).digest('base64')}`
    assert.equal(verMeta.dist.integrity, expectedIntegrity)

    // Verify valid gzipped POSIX tar archive containing package/index.mjs
    const tarText = zlib.gunzipSync(tgzBuf).toString('utf8')
    assert.match(tarText, /package\/package\.json/)
    assert.match(tarText, /package\/index\.mjs/)
    assert.match(tarText, /fs\.promises\.rm/)

    const stats = handle.getStats()
    assert.equal(stats.servedDebloated, 1)
    assert.equal(stats.legacyDepsKilled, 12)
  } finally {
    await handle.close()
  }
})

test('capability manifest and SemVer-Triplet are consistent and capability surface is wired', () => {
  assert.equal(capabilityManifest.id, 'io.github.awesome-os.cap-npm-debloat')
  assert.equal(capabilityManifest.zone, 'toolchain')
  assert.equal(capabilityManifest.plane, 'core')
  assert.equal(capabilityManifest.specialize, false)
  assert.equal(capabilityManifest.defaultProfile, 'x86_64-v3-b8g_v1@dispatch')
  assert.equal(pkgJson.name, '@awesome-os/cap-npm-debloat')
  assert.equal(pkgJson.license, 'Apache-2.0')
  assert.equal(capabilityManifest.version, pkgJson.version)
  assert.match(pkgJson.version, /^0\.0\.0-t[0-9a-f]{8}\.[0-9a-f]{8}\.[0-9a-f]{8}\.0$/)

  const cap = createNpmDebloatCapability()
  assert.equal(cap['debloat.catalog']().length, 30)
  assert.equal(cap['debloat.shouldStripTarballPath']('package/README.md'), false)
  assert.equal(cap['debloat.shouldStripTarballPath']('package/.github/ci.yml'), true)
})
