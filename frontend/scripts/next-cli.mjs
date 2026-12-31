import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'

const require = createRequire(import.meta.url)
const nextBin = require.resolve('next/dist/bin/next')
const args = process.argv.slice(2)
const command = args[0] ?? 'dev'
const env = { ...process.env }

if (process.platform === 'win32' && !env.NEXT_TEST_WASM_DIR) {
  try {
    require('@next/swc-win32-x64-msvc')
  } catch {
    const wasmPkgJson = require.resolve('@next/swc-wasm-nodejs/package.json')
    env.NEXT_TEST_WASM_DIR = dirname(wasmPkgJson)
    if (
      (command === 'dev' || command === 'build') &&
      !args.includes('--webpack') &&
      !args.includes('--turbopack')
    ) {
      args.push('--webpack')
    }
  }
}

const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: 'inherit',
  env,
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
  }
  process.exit(code ?? 1)
})
