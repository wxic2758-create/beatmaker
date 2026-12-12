import { rmSync } from 'node:fs'
// Retain the original workspace files for provenance review. No release may bundle them.
rmSync(new URL('../dist/drums/', import.meta.url), { recursive: true, force: true })
