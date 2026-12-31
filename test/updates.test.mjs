import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const root = fileURLToPath(new URL('../', import.meta.url))
const exec = promisify(execFile)
const read = name=>readFileSync(name,'utf8')
const run = (args,options)=>spawnSync(process.execPath,args,{...options,encoding:'utf8'})

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(),'deploypop updates '))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const dir = join(home,'skills/deploypop')
  const cache = join(home,'.deploypop/skill-updates/v1')
  const project = join(home,'site')
  const log = join(home,'requests')
  const action = join(home,'actions')
  const server = join(home,'release.json')
  const hook = join(home,'fetch.mjs')
  const secret = join(home,'test-only.key')
  const script = join(dir,'scripts/run.mjs')
  const pack = join(home,'tools/release.mjs')
  const env = { ...process.env, HOME:home, USERPROFILE:home, npm_config_offline:'false',
    DEPLOYPOP_SKILL_AUTO_UPDATE:'1' }
  const opts = {cwd:project,env,timeout:10000}
  mkdirSync(project)
  writeFileSync(join(project,'index.html'),'original')
  cpSync(join(root,'skills/deploypop'),dir,{recursive:true})
  cpSync(join(root,'tools'),join(home,'tools'),{recursive:true})
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  writeFileSync(secret,privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600})
  writeFileSync(join(dir,'scripts/release.pub'),publicKey.export({format:'pem',type:'spki'}))
  const initial = JSON.parse(read(join(dir,'scripts/version.json'))).version
  const [major,minor,patch] = initial.split('.').map(Number)
  const version = n=>[major,minor,patch+n].join('.')
  const majorVersion = (major+1)+'.0.0'
  const fake = name => "export function prepare(){return 'ready'}; export function execute(_,cmd){requireAction(cmd)};"+
    "import {appendFileSync} from 'node:fs';function requireAction(cmd){appendFileSync("+JSON.stringify(action)+","+JSON.stringify(name+':')+"+cmd+'\\n')}"
  writeFileSync(join(dir,'scripts/runtime.mjs'),fake(initial))
  execFileSync(process.execPath,[pack,secret,server],opts)
  const release = JSON.parse(JSON.parse(read(server)).payload)
  const issue = (v,mutate=()=>{})=>{
    const p=structuredClone(release)
    p.version=v
    p.files['references/guide.md']='guide for '+v
    p.files['scripts/runtime.mjs']=fake(v)
    mutate(p)
    const payload=JSON.stringify(p)
    writeFileSync(server,JSON.stringify({payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64')}))
  }
  writeFileSync(hook,[
    "import {appendFileSync,readFileSync} from 'node:fs'",
    'globalThis.fetch=async(url,options)=>{',
    'appendFileSync('+JSON.stringify(log)+',String(url)+"\\n")',
    "if(options.redirect!=='manual'||options.credentials!=='omit'||!options.signal)throw Error()",
    "if(process.env.MODE==='redirect')return Response.redirect('https://example.org/other')",
    "if(process.env.MODE==='oversize')return new Response('a'.repeat(524289))",
    "if(process.env.MODE==='offline')throw Error()",
    'return new Response(readFileSync('+JSON.stringify(server)+'))}'
  ].join('\n'))
  const args=cmd=>['--import',pathToFileURL(hook).href,script,cmd]
  const call=(cmd,extra={})=>run(args(cmd),{...opts,env:{...env,...extra}})
  const info=extra=>{const r=call('version',extra);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)}
  const expire=()=>writeFileSync(join(cache,'check.json'),'{"at":1}')
  const requests=()=>existsSync(log)?read(log).trim().split('\n'):[]
  return {home,dir,project,cache,version,majorVersion,initial,issue,call,info,server,requests,expire,opts,action,args}
}

test('signed updates select one coherent guide, runtime and CLI lock without touching installs or projects',t=>{
  const f=fixture(t)
  const v=f.version(1)
  f.issue(v,p=>{
    const lock=JSON.parse(p.files['scripts/cli-lock.json'])
    lock.packages[''].dependencies.deploypop=lock.packages['node_modules/deploypop'].version='0.4.1'
    p.files['scripts/cli-lock.json']=JSON.stringify(lock)
  })
  const before=read(join(f.dir,'references/guide.md'))
  assert.deepEqual(f.info(),{version:v,cli:'0.4.1',check:'updated',latest:v})
  assert.ok(f.call('guide').stdout.includes('guide for '+v))
  assert.equal(f.call('preview').status,0)
  assert.equal(read(f.action),v+':preview\n')
  assert.equal(read(join(f.dir,'references/guide.md')),before)
  assert.equal(read(join(f.project,'index.html')),'original')
  assert.deepEqual(f.requests(),['https://github.com/deploypop/skills/releases/latest/download/deploypop-skill.json'])
  f.expire()
  f.issue(f.initial)
  assert.equal(f.info().version,v)
})
test('opt out, offline and failed checks preserve the working version and throttle attempts',t=>{
  const f=fixture(t)
  f.issue(f.version(1))
  assert.equal(f.info({DEPLOYPOP_SKILL_AUTO_UPDATE:'0'}).version,f.initial)
  assert.equal(f.info({npm_config_offline:'true'}).version,f.initial)
  assert.equal(f.requests().length,0)
  assert.equal(f.info().version,f.version(1))
  f.expire()
  assert.equal(f.info({MODE:'offline'}).check,'unavailable')
  assert.equal(f.info().version,f.version(1))
  assert.equal(f.requests().length,2)
})
test('invalid signature, oversize, external redirect, incomplete files and failed preparation stay bundled',t=>{
  const f=fixture(t)
  f.issue(f.version(1))
  writeFileSync(f.server,read(f.server).replace('guide for ','tampered '))
  assert.equal(f.info().check,'unavailable')
  for(const mode of ['oversize','redirect']){
    f.expire()
    assert.equal(f.info({MODE:mode}).version,f.initial)
  }
  assert.equal(f.requests().length,3)
  for(const mutate of [p=>delete p.files['references/guide.md'],p=>p.files['../site/index.html']='bad',
    p=>p.files['scripts/runtime.mjs']='export function execute(){}; export function prepare(){throw Error()}',
    p=>p.files['scripts/diagnose.mjs']='not-valid-js !!']){
    f.expire()
    f.issue(f.version(1),mutate)
    assert.equal(f.info().version,f.initial)
    assert.ok(!existsSync(join(f.cache,'current')))
  }
  assert.equal(read(join(f.project,'index.html')),'original')
})
test('major, incompatible loader, explicit manual release and new protocol require manual install',t=>{
  const f=fixture(t)
  for (const mutate of [p=>p.version=f.majorVersion,p=>p.loader='other',p=>p.manual=true,p=>p.protocol++]){
    f.issue(f.version(1),mutate)
    const v=f.info()
    assert.equal(v.version,f.initial)
    assert.equal(v.check,'manual_update')
    assert.match(f.call('preview').stderr,/manual_update/)
    f.expire()
  }
})
test('failed action is never replayed; tampered active cache falls back to the previous verified release',t=>{
  const f=fixture(t)
  f.issue(f.version(1))
  f.info()
  f.expire()
  f.issue(f.version(2),p=>p.files['scripts/runtime.mjs']=p.files['scripts/runtime.mjs'].replace('requireAction(cmd)}','requireAction(cmd);throw Error()}'))
  assert.notEqual(f.call('agent').status,0)
  assert.equal(read(f.action),f.version(2)+':agent\n')
  const active=join(f.cache,read(join(f.cache,'current')))
  writeFileSync(join(active,'scripts/runtime.mjs'),'throw Error("corrupt")')
  assert.equal(f.info().version,f.version(1))
  assert.equal(f.call('preview').status,0)
  assert.equal(read(f.action),f.version(2)+':agent\n'+f.version(1)+':preview\n')
})
test('parallel processes see complete releases and make at most one daily request',async t=>{
  const f=fixture(t)
  f.issue(f.version(1))
  const runs=await Promise.all(Array.from({length:6},()=>exec(process.execPath,f.args('version'),f.opts)))
  for(const {stdout} of runs)assert.ok([f.initial,f.version(1)].includes(JSON.parse(stdout).version))
  assert.equal(f.requests().length,1)
  assert.equal(f.info().version,f.version(1))
})

test('a broken CLI cannot become active even when the signed release has a valid package lock',t=>{
  const f=fixture(t)
  f.issue(f.version(1),p=>{
    p.files['scripts/runtime.mjs']=read(join(root,'skills/deploypop/scripts/runtime.mjs'))
    // No actual package downloads. A cached CLI reports an incompatible version.
    const lock=p.files['scripts/cli-lock.json']
    const cli=JSON.parse(lock).packages[''].dependencies.deploypop
    const hash=createHash('sha256').update(lock).digest('hex').slice(0,16)
    const pkg=join(f.home,'.deploypop','skill-cli',[cli,process.platform,process.arch,hash].join('-'),'node_modules','deploypop')
    mkdirSync(join(pkg,'bin'),{recursive:true})
    writeFileSync(join(pkg,'package.json'),JSON.stringify({name:'deploypop',version:cli}))
    writeFileSync(join(pkg,'bin','deploypop.js'),"console.log('0.0.1')")
  })
  assert.equal(f.info().version,f.initial)
  assert.equal(f.call('preview').status,0)
  assert.equal(read(f.action),f.initial+':preview\n')
})

test('a compatible patch supersedes a cached manual prompt without dispatching an action', t => {
  const f = fixture(t)
  const manual = f.version(1)
  const patch = f.version(2)
  f.issue(manual, p => { p.manual = true })
  assert.equal(f.info().check, 'manual_update')
  // Keep the daily interval even when a patch has already been published.
  f.issue(patch)
  assert.equal(f.info().version, f.initial)
  assert.equal(f.requests().length, 1)
  f.expire()
  const result = f.call('version')
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stderr, /manual_update/)
  const info = JSON.parse(result.stdout)
  assert.equal(info.version, patch)
  assert.equal(info.check, 'updated')
  assert.ok(f.call('guide').stdout.includes('guide for ' + patch))
  assert.equal(f.requests().length, 2)
  assert.equal(existsSync(f.action), false)
  assert.equal(f.call('preview').status, 0)
  assert.equal(read(f.action), patch + ':preview\n')
})
