// This loader and its trust anchor change only through an explicit reinstall.
import { createHash, verify, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const origin = 'https://github.com/deploypop/skills/releases/latest/download/deploypop-skill.json'
export const installed = fileURLToPath(new URL('../', import.meta.url))
export const files = ['references/guide.md', 'references/failures.md', 'scripts/runtime.mjs',
  'scripts/diagnose.mjs', 'scripts/cli-lock.json']
const loader = ['SKILL.md', 'agents/openai.yaml', 'scripts/run.mjs', 'scripts/updates.mjs', 'scripts/release.pub']
const cache = join(homedir(), '.deploypop', 'skill-updates', 'v1')
const day = 86400000
const limit = 512 * 1024
const digest = b => createHash('sha256').update(b).digest('hex')
const read = file => readFileSync(file, 'utf8')
const publicKey = read(join(installed, 'scripts/release.pub'))
const base = JSON.parse(read(join(installed, 'scripts/version.json')))
export const loaderID = digest(JSON.stringify(loader.map(f => read(join(installed, f)).replaceAll('\r\n','\n'))))
const stable = v => typeof v === 'string' && /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(v)
const parts = v => v.split('.').map(Number)
function newer(v, old) {
  const [a,b,c] = parts(v), [x,y,z] = parts(old)
  return (a-x || b-y || c-z) > 0
}
function cliVersion(text) {
  const packages = JSON.parse(text).packages
  const v = packages[''].dependencies.deploypop
  if (!stable(v) || packages['node_modules/deploypop'].version !== v) throw Error('Invalid CLI lock')
  return v
}
export const bundled = { ...base, dir: installed, cli: cliVersion(read(join(installed,'scripts/cli-lock.json'))) }

export function inspect(raw) {
  if (Buffer.byteLength(raw) > limit) throw Error('Oversized release')
  const { payload, signature } = JSON.parse(raw)
  if (typeof payload !== 'string' || typeof signature !== 'string' ||
      !verify(null, Buffer.from(payload), publicKey, Buffer.from(signature,'base64'))) throw Error('Bad release signature')
  const p = JSON.parse(payload)
  if (p.name !== 'deploypop-skill' || !stable(p.version)) throw Error('Invalid release')
  if (p.protocol !== base.protocol || parts(p.version)[0] !== parts(base.version)[0] ||
      p.loader !== loaderID || p.manual !== false) return {version:p.version, manual:true}
  if (Object.keys(p.files).length !== files.length ||
      files.some(f => typeof p.files[f] !== 'string' || !p.files[f].trim())) throw Error('Incomplete release')
  const cli = cliVersion(p.files['scripts/cli-lock.json'])
  if (parts(cli)[0] !== parts(bundled.cli)[0]) return {version:p.version, manual:true}
  return {version:p.version, cli, files:p.files, id:digest(raw)}
}

async function download() {
  // Fixed URL, no user/project data, authentication or cookies. Only GitHub asset redirects.
  const signal = AbortSignal.timeout(5000)
  let url = new URL(origin)
  for (let i=0; i<4; i++) {
    const res = await fetch(url, {signal, redirect:'manual', credentials:'omit'})
    if ([301,302,303,307,308].includes(res.status)) {
      await res.body?.cancel()
      url = new URL(res.headers.get('location'), url)
      if (url.protocol !== 'https:' || url.port || url.username || url.password ||
          !['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(url.hostname)) throw Error()
      continue
    }
    if (res.status !== 200 || !res.body || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel()
      throw Error()
    }
    let size = 0
    const chunks = []
    for await (const chunk of res.body) {
      if ((size += chunk.length) > limit) throw Error()
      chunks.push(chunk)
    }
    return Buffer.concat(chunks).toString('utf8')
  }
  throw Error()
}

function atomic(name, data) {
  const tmp = join(cache, randomUUID()+'.tmp')
  try {
    writeFileSync(tmp, data, {flag:'wx', mode:0o600})
    renameSync(tmp,join(cache,name))
  } finally { rmSync(tmp,{force:true}) }
}

function cached(name) {
  try {
    const id = read(join(cache,name))
    if (!/^[a-f0-9]{64}$/.test(id)) return
    const dir = join(cache,id)
    if (![dir,join(dir,'references'),join(dir,'scripts')].every(d=>lstatSync(d).isDirectory())) return
    const pkg = inspect(read(join(dir,'bundle.json')))
    if (pkg.id !== id || !newer(pkg.version,base.version)) return
    // Check the on-disk bytes again before importing an installed update.
    for (const f of files) {
      const path = join(dir,f)
      if (!lstatSync(path).isFile() || read(path) !== pkg.files[f]) return
    }
    return {dir, id, version:pkg.version, cli:pkg.cli}
  } catch { return }
}

export async function loadRuntime(dir) {
  const runtime = await import(pathToFileURL(join(dir,'scripts/runtime.mjs')))
  const diagnosis = await import(pathToFileURL(join(dir,'scripts/diagnose.mjs')))
  if (typeof runtime.prepare !== 'function' || typeof runtime.execute !== 'function' ||
      typeof diagnosis.diagnose !== 'function') throw Error('Incompatible runtime')
  return runtime
}

async function activate(raw,pkg,old) {
  const tmp = mkdtempSync(join(cache,'stage-'))
  try {
    for (const d of ['references','scripts']) mkdirSync(join(tmp,d))
    for (const f of files) writeFileSync(join(tmp,f),pkg.files[f],{flag:'wx'})
    writeFileSync(join(tmp,'bundle.json'),raw)
    // No project path or action is dispatched while validating a new release.
    const runtime = await loadRuntime(tmp)
    await runtime.prepare(true)
    const dest = join(cache,pkg.id)
    if (existsSync(dest)) renameSync(dest,join(cache,'invalid-'+randomUUID()))
    renameSync(tmp,dest)
    if (old.id) atomic('previous',old.id)
    atomic('current',pkg.id)
  } finally { rmSync(tmp,{recursive:true, force:true}) }
}

function lastCheck() {
  try { return JSON.parse(read(join(cache,'check.json'))) ?? {} } catch { return {} }
}
function recent({at}) {
  const elapsed = Date.now()-at
  return Number.isSafeInteger(at) && elapsed>=0 && elapsed<day
}
async function refresh() {
  if (process.env.DEPLOYPOP_SKILL_AUTO_UPDATE === '0' ||
      /^(1|true)$/i.test(process.env.npm_config_offline || process.env.NPM_CONFIG_OFFLINE || '')) return
  if (recent(lastCheck())) return
  mkdirSync(cache,{recursive:true,mode:0o700})
  const lock = join(cache,'checking')
  try { mkdirSync(lock) } catch (err) {
    if (err.code!=='EEXIST' || Date.now()-lstatSync(lock).mtimeMs < 300000) return
    renameSync(lock,join(cache,'stale-'+randomUUID()))
    mkdirSync(lock)
  }
  try {
    if (recent(lastCheck())) return
    const at = Date.now()
    // Record attempts before I/O, so outages and crashes do not cause retry storms.
    atomic('check.json', JSON.stringify({at,status:'unavailable'}))
    const old = cached('current') || cached('previous') || bundled
    const raw = await download()
    const pkg = inspect(raw)
    let status = 'current'
    if (newer(pkg.version,old.version)) {
      if (pkg.manual) status = 'manual_update'
      else {
        await activate(raw,pkg,old)
        status = 'updated'
      }
    }
    atomic('check.json',JSON.stringify({at,status,latest:pkg.version}))
  } finally { rmSync(lock,{recursive:true,force:true}) }
}

export async function select(needCLI) {
  try { await refresh() } catch { /* Offline and read-only installations stay usable. */ }
  const check = lastCheck()
  for (const candidate of [cached('current'),cached('previous'),bundled]) {
    if (!candidate) continue
    try {
      const runtime = await loadRuntime(candidate.dir)
      const cli = needCLI ? await runtime.prepare(candidate!==bundled) : null
      return {candidate, runtime, cli, check}
    } catch { /* Only setup can fall back. Never replay an action. */ }
  }
  throw Error('No usable installation')
}
