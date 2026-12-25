/**
 * @file src/overlay-server.host.mts
 * @description Drop-in Verified Debloated npm Overlay Registry HTTP Server.
 *
 * - Serves zero-dependency verified native replacements (as real POSIX ustar `.tar.gz` tarballs
 *   synthesized in RAM via `node:zlib` with valid `sha512` SRI integrity hashes) for every package
 *   in `DEBLOAT_CATALOG`.
 * - Transparently proxies all other packages to upstream (`https://registry.npmjs.org`) so
 *   existing projects get 100% Day-1 compatibility via `.npmrc` (`registry=<overlay-origin>:4873`).
 * - Exposes live telemetry at `GET /-/stats`.
 */

import crypto from 'node:crypto'
import http from 'node:http'
import zlib from 'node:zlib'
import { DEBLOAT_BY_NAME, DEBLOAT_CATALOG, type DebloatReplacement } from './catalog.mts'

function writeOctal(buf: Buffer, offset: number, length: number, value: number): void {
  const s = value.toString(8).padStart(length - 1, '0')
  buf.write(s, offset, length - 1, 'ascii')
  buf[offset + length - 1] = 0
}

/**
 * Pure in-RAM POSIX ustar `.tar.gz` synthesizer (zero external `tar` binary).
 */
export function buildTarGz(files: ReadonlyArray<{ readonly name: string; readonly content: string }>): Buffer {
  const blocks: Buffer[] = []

  for (const f of files) {
    const data = Buffer.from(f.content, 'utf8')
    const header = Buffer.alloc(512, 0)
    header.write(f.name, 0, Math.min(100, f.name.length), 'utf8')
    writeOctal(header, 100, 8, 0o644)
    writeOctal(header, 108, 8, 0)
    writeOctal(header, 116, 8, 0)
    writeOctal(header, 124, 12, data.length)
    writeOctal(header, 136, 12, Math.floor(Date.now() / 1000))
    header.fill(0x20, 148, 156) // checksum field filled with spaces during calc
    header[156] = 0x30 // '0' regular file
    header.write('ustar\0', 257, 6, 'ascii')
    header.write('00', 263, 2, 'ascii')

    let sum = 0
    for (let i = 0; i < 512; i += 1) sum += header[i]!
    writeOctal(header, 148, 7, sum)
    header[155] = 0x20

    blocks.push(header, data)
    const pad = (512 - (data.length % 512)) % 512
    if (pad > 0) blocks.push(Buffer.alloc(pad, 0))
  }

  // Two 512-byte EOF zero blocks
  blocks.push(Buffer.alloc(1024, 0))
  return zlib.gzipSync(Buffer.concat(blocks), { level: 6 })
}

export function synthesizeDebloatedTarball(entry: DebloatReplacement): {
  readonly tgz: Buffer
  readonly shasum: string
  readonly integrity: string
} {
  const pkgJson = JSON.stringify(
    {
      name: entry.name,
      version: entry.version,
      type: 'module',
      main: './index.mjs',
      exports: { '.': './index.mjs' },
      dependencies: {},
      description: `[B8G Debloated Overlay] ${entry.reason}`,
      license: 'MIT',
    },
    null,
    2
  )
  const tgz = buildTarGz([
    { name: 'package/package.json', content: `${pkgJson}\n` },
    { name: 'package/index.mjs', content: entry.esmSource },
  ])
  const shasum = crypto.createHash('sha1').update(tgz).digest('hex')
  const integrity = `sha512-${crypto.createHash('sha512').update(tgz).digest('base64')}`
  return { tgz, shasum, integrity }
}

export interface OverlayServerHandle {
  readonly server: http.Server
  readonly port: number
  readonly externalWeb?: true
  readonly close: () => Promise<void>
  readonly getStats: () => {
    readonly catalogSize: number
    readonly servedDebloated: number
    readonly proxiedUpstream: number
    readonly savedKb: number
    readonly legacyDepsKilled: number
  }
}

export async function startDebloatOverlayServer(options: {
  readonly port: number
  readonly host?: string
  readonly upstream?: string
}): Promise<OverlayServerHandle> {
  const host = options.host ?? '127.0.0.1'
  const upstream = (options.upstream ?? 'https://registry.npmjs.org').replace(/\/+$/, '')

  // Pre-cache synthesized tarballs in RAM for <1ms serving
  const tarballCache = new Map<string, ReturnType<typeof synthesizeDebloatedTarball>>()
  let servedDebloated = 0
  let proxiedUpstream = 0
  let savedKb = 0
  let legacyDepsKilled = 0

  const getTarball = (entry: DebloatReplacement) => {
    let cached = tarballCache.get(entry.name)
    if (!cached) {
      cached = synthesizeDebloatedTarball(entry)
      tarballCache.set(entry.name, cached)
    }
    return cached
  }

  // b8g-allow-http-ipc: externalWeb=true — npm/pnpm-compatible HTTP registry overlay proxy (external package managers require HTTP registry= URL)
  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0]!

    if (urlPath === '/' || urlPath === '/-/stats') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify(
          {
            service: 'b8g-npm-debloat-overlay',
            catalogSize: DEBLOAT_CATALOG.length,
            servedDebloated,
            proxiedUpstream,
            savedKb,
            legacyDepsKilled,
            upstream,
          },
          null,
          2
        )
      )
      return
    }

    if (urlPath.startsWith('/-/b8g-tgz/') && urlPath.endsWith('.tgz')) {
      const pkgName = decodeURIComponent(urlPath.slice('/-/b8g-tgz/'.length, -'.tgz'.length))
      const entry = DEBLOAT_BY_NAME.get(pkgName)
      if (!entry) {
        res.writeHead(404)
        res.end('Not found')
        return
      }
      const { tgz } = getTarball(entry)
      res.writeHead(200, {
        'content-type': 'application/gzip',
        'content-length': String(tgz.length),
      })
      res.end(tgz)
      return
    }

    const pkgName = decodeURIComponent(urlPath.replace(/^\/+/, ''))
    const entry = DEBLOAT_BY_NAME.get(pkgName)
    if (entry) {
      const { shasum, integrity } = getTarball(entry)
      const baseOrigin = `http://${req.headers.host ?? `${host}:${actualPort}`}`
      servedDebloated += 1
      savedKb += entry.typicalSavedKb
      legacyDepsKilled += entry.legacyDepsKilled

      const packument = {
        name: entry.name,
        description: `[B8G Debloated] ${entry.reason}`,
        'dist-tags': { latest: entry.version },
        versions: {
          [entry.version]: {
            name: entry.name,
            version: entry.version,
            type: 'module',
            main: './index.mjs',
            dependencies: {},
            dist: {
              shasum,
              integrity,
              tarball: `${baseOrigin}/-/b8g-tgz/${encodeURIComponent(entry.name)}.tgz`,
            },
          },
        },
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(packument))
      return
    }

    // Transparent fallback proxy to upstream npm registry
    proxiedUpstream += 1
    try {
      const upRes = await fetch(`${upstream}${urlPath}`, {
        headers: { accept: 'application/json' },
      })
      const body = Buffer.from(await upRes.arrayBuffer())
      res.writeHead(upRes.status, {
        'content-type': upRes.headers.get('content-type') ?? 'application/json',
      })
      res.end(body)
    } catch (err) {
      res.writeHead(502, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'upstream_unreachable', detail: String(err) }))
    }
  })

  await new Promise<void>((resolve) => server.listen(options.port, host, resolve))
  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : options.port

  return {
    server,
    port: actualPort,
    externalWeb: true,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    getStats: () => ({
      catalogSize: DEBLOAT_CATALOG.length,
      servedDebloated,
      proxiedUpstream,
      savedKb,
      legacyDepsKilled,
    }),
  }
}
