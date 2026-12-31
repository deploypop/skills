// A skills installer copies only this skill directory. Resolve the matching
// CLI outside the user's website, even if it has its own npm configuration.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname, delimiter, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'

// First-party package from https://github.com/deploypop/cli/releases/tag/v0.6.0
// The lock pins SHA-512 for the CLI and each dependency, including optional binaries.
const lock = readFileSync(new URL('./cli-lock.json', import.meta.url))
const manifest = JSON.parse(lock).packages['']
const version = manifest.dependencies.deploypop
const revision = createHash('sha256').update(lock).digest('hex').slice(0, 16)
const cache = join(homedir(), '.deploypop', 'skill-cli')
const target = join(cache, version + '-' + process.platform + '-' + process.arch + '-' + revision)

function entry(dir) {
  const root = join(dir, 'node_modules', 'deploypop')
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const file = join(root, 'bin', 'deploypop.js')
  if (pkg.name !== 'deploypop' || pkg.version !== version || !existsSync(file)) throw Error()
  return file
}

export function prepare(updating = false) {
  const file = install(updating)
  if (updating) {
    // Exercise a new CLI's imports without touching the project or invoking the user action.
    const probe = spawnSync(process.execPath, [file, '--version'], {
      cwd: target, encoding: 'utf8', timeout: 4000, windowsHide: true, stdio: ['ignore','pipe','ignore']
    })
    if (probe.status !== 0 || probe.stdout.trim() !== version) throw Error('CLI version check failed')
  }
  return file
}

function install(updating) {
  if (existsSync(target)) return entry(target)
  mkdirSync(cache, { recursive: true, mode: 0o700 })
  const tmp = mkdtempSync(join(cache, 'install-'))
  try {
    writeFileSync(join(tmp, 'package.json'), JSON.stringify({ ...manifest, private: true }))
    writeFileSync(join(tmp, 'package-lock.json'), lock)
    const args = ['ci', '--prefix', '.', '--global=false', '--ignore-scripts', '--include=optional',
      '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org/']
    if (updating) args.push('--fetch-retries=0', '--fetch-timeout=8000')
    const windows = process.platform === 'win32'
    // No project path, command arguments or file contents are passed to npm.
    const paths = (process.env.PATH || '').split(delimiter).filter(p =>
      isAbsolute(p) && p !== process.cwd() && !/[\\/]node_modules[\\/]\.bin[\\/]?$/.test(p))
    const env = { ...process.env, PATH: [dirname(process.execPath), ...paths].join(delimiter) }
    for (const key of Object.keys(env)) {
      if (/^npm_config_/i.test(key) && !/^npm_config_(cache|offline|prefer_offline|fetch_retries)$/i.test(key)) delete env[key]
    }
    const child = spawnSync(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm.cmd', ...args] : args,
      { cwd: tmp, env, timeout: updating ? 20000 : 120000, stdio: 'ignore', windowsHide: true })
    if (child.status !== 0) throw Error()
    entry(tmp)
    // Parallel first runs may finish together. Only use a complete installation.
    try { renameSync(tmp, target) }
    catch (err) { if (!existsSync(target)) throw err }
    return entry(target)
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

export async function execute(cli, command, args) {
  if (command === 'diagnose') {
    try {
      const { diagnose } = await import('./diagnose.mjs')
      console.log(JSON.stringify(await diagnose(cli, args)))
    } catch {
      console.error(JSON.stringify({status:'diagnosis_failed', scope:'local',
        message:'Check preview first. Usage: diagnose <project> [--runtime static|vite|node|go] [--render]'}))
      process.exitCode = 1
    }
  } else {
    process.argv = [process.execPath, cli, command, ...args]
    await import(pathToFileURL(cli).href)
  }
}
