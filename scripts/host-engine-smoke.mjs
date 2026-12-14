/**
 * Runs the built engine for a Hermes host (out/host/studio-engine.mjs, `pnpm build:host`) as the Conduit plugin
 * does: it must start under plain Node with nothing installed, say hello on the wire, ask the plugin for its
 * capabilities, and stop cleanly when the plugin closes its stdin.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const root = mkdtempSync(join(tmpdir(), 'studio-engine-'))
const engine = spawn(process.execPath, ['out/host/studio-engine.mjs'], { env: { ...process.env, STUDIO_ROOT: root }, stdio: ['pipe', 'pipe', 'inherit'] })
const seen = { hello: false, capabilities: false }
const fail = why => {
  console.error(`host engine smoke: ${why}`)
  engine.kill('SIGKILL')
  process.exit(1)
}
const timer = setTimeout(() => fail('no hello and capabilities ask within 20 s'), 20_000)
createInterface({ input: engine.stdout }).on('line', line => {
  let m
  try {
    m = JSON.parse(line)
  } catch {
    fail(`a line that isn't JSON on the wire: ${line.slice(0, 200)}`)
  }
  if (m.t === 'hello') seen.hello = m.v === 1 && m.computer === 'hermes-host'
  if (m.t === 'http' && m.path === '/api/plugins/conduit_push/capabilities') seen.capabilities = true
  if (typeof m.id === 'number') engine.stdin.write(JSON.stringify({ id: m.id, ok: false, status: 404, error: 'Not Found' }) + '\n')
  if (seen.hello && seen.capabilities) {
    clearTimeout(timer)
    engine.stdin.end()
  }
})
engine.on('exit', code => {
  rmSync(root, { recursive: true, force: true })
  if (!seen.hello || !seen.capabilities) fail(`it exited (${code}) before its hello and first ask`)
  if (code !== 0) fail(`it exited with ${code} when its stdin closed`)
  console.log('host engine smoke: started, said hello, asked for capabilities, stopped')
})
