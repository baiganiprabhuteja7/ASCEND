import { createRequire } from 'node:module'
import { dirname } from 'node:path'

const require = createRequire(import.meta.url)
const nextBin = require.resolve('next/dist/bin/next')
const command = process.argv[2] ?? 'dev'

if (process.platform === 'win32' && !process.env.NEXT_TEST_WASM_DIR) {
  try {
    require('@next/swc-win32-x64-msvc')
  } catch {
    const wasmPkgJson = require.resolve('@next/swc-wasm-nodejs/package.json')
    process.env.NEXT_TEST_WASM_DIR = dirname(wasmPkgJson)
    if (
      (command === 'dev' || command === 'build') &&
      !process.argv.includes('--webpack') &&
      !process.argv.includes('--turbopack')
    ) {
      process.argv.push('--webpack')
    }
  }
}

require(nextBin)
