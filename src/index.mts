/**
 * @file src/index.mts
 * @description Public entrypoint for `@awesome-os/cap-npm-debloat`.
 */
export * from './catalog.mts'
export * from './lsp-lint.mts'
export * from './overlay-server.host.mts'
export { verifyCatalogLive } from './cli.host.mts'
export { capabilityManifest, createNpmDebloatCapability } from './capability.mts'
