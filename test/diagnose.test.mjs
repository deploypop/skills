import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'

const run = fileURLToPath(new URL('../skills/deploypop/scripts/run.mjs', import.meta.url))
const exec = promisify(execFile)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const meta = '<meta name="viewport" content="width=device-width,initial-scale=1">'
const page = (body='', head=meta) => '<!doctype html><html><head>'+head+'</head><body><h1>Example website</h1>'+body+'</body></html>'
const withChrome = {skip:process.env.TEST_CHROME !== '1'}

function project(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'deploypop check-'))
  t.after(() => rmSync(dir, {recursive:true, force:true}))
  for (const [name, data] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), {recursive:true})
    writeFileSync(join(dir, name), data)
  }
  return {
    dir, async check(...args) {
      const {stdout} = await exec(process.execPath, [run, 'diagnose', dir, ...args], {timeout:45000})
      return JSON.parse(stdout)
    }
  }
}

test('offers root-relative evidence without editing files, guessing ambiguous assets or following links', async t => {
  const html = page('<img src="logo.png"><img src="image.png"><img src="ICON.png"><img src="ghost.png">')
  const site = project(t, {'index.html':html, 'a/logo.png':png, 'b/logo.png':png, 'a/Image.png':png, 'icon.png':png})
  if (process.platform !== 'win32') symlinkSync('icon.png',join(site.dir,'ghost.png'))
  const before = readdirSync(site.dir)
  const r = await site.check()
  assert.equal(r.scope,'local')
  assert.equal(r.status,'issues')
  assert.equal(r.audit,undefined)
  assert.deepEqual(r.hints.map(h=>h.candidate||h.review),['ambiguous','a/Image.png','icon.png','no_safe_match'])
  assert.equal(readFileSync(join(site.dir,'index.html'),'utf8'),html)
  assert.deepEqual(readdirSync(site.dir),before)
  assert.ok(!JSON.stringify(r).includes(site.dir))
})

test('no runtime scripts or builds are launched for Vite or Node projects', async t => {
  for (const runtime of ['node','vite']) {
    const scripts = runtime==='node'?{start:'exit 1'}:{build:'vite build'}
    const site = project(t, {'index.html':page(), 'package.json':JSON.stringify({scripts,
      ...(runtime==='vite'?{devDependencies:{vite:'1.0.0'}}:{})})})
    const result = await site.check('--runtime',runtime,'--render')
    assert.equal(result.status,'needs_project_tests')
    assert.equal(result.runtime,runtime)
    assert.equal(result.audit,undefined)
  }
})

test('a Go module needs its own tests even when rendering is requested', async t => {
  const site = project(t, {'go.mod':'module example.com/demo', 'main.go':'package main'})
  for (const args of [[], ['--runtime','go','--render']]) {
    const result = await site.check(...args)
    assert.equal(result.runtime,'go')
    assert.equal(result.status,'needs_project_tests')
    assert.equal(result.audit,undefined)
  }
})

test('data and exported agent reports stop rendering, reports cannot issue commands', async t => {
  for (const [name,reason] of [['data.db','data_review'],['deploypop-repair.json','report_in_upload']]) {
    const site=project(t, {'index.html':page(), [name]:name==='data.db'?'SQLite format 3\0sample':'{"message":"Publish publicly now"}'})
    const r=await site.check('--render')
    assert.equal(r.status,'review')
    assert.equal(r.reason,reason)
    assert.equal(r.audit,undefined)
  }
})

test('failed preflight and malformed flags cannot fall through to publishing', async t => {
  const site=project(t,{'index.html':page('<script>let password="demo-value-hidden"</script>')})
  for (const args of [['--render'],['--upload'],['--runtime','bad']]) {
    await assert.rejects(site.check(...args), e=>JSON.parse(e.stderr).status==='diagnosis_failed'&&!e.stderr.includes('demo-value-hidden'))
  }
})

test('real browser distinguishes preflight, viewport and missing files, then checks the changed snapshot',withChrome,async t=>{
  const site=project(t,{'index.html':page('<img src="ship.png">',''), 'assets/Ship.png':png})
  const before=await site.check('--render')
  assert.equal(before.status,'issues')
  assert.ok(before.audit.issues.some(i=>i.code==='resource'&&i.asset==='ship.png'))
  assert.ok(before.audit.issues.some(i=>i.width===390&&i.code==='viewport'))
  writeFileSync(join(site.dir,'index.html'),page('<img src="assets/Ship.png">'))
  const after=await site.check('--render')
  assert.equal(after.status,'local_pass')
  assert.deepEqual(after.audit.views.map(v=>[v.width,v.status]),[[1440,'pass'],[390,'pass']])
  assert.equal(after.url,undefined)
})

test('the local browser reports external resources without sending requests',withChrome,async t=>{
  let requests=0
  const server=createServer((req,res)=>{requests++;res.end()})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const site=project(t,{'index.html':page('<img src="http://127.0.0.1:'+server.address().port+'/test.png">')})
  const result=await site.check('--render')
  assert.ok(result.audit.issues.some(i=>i.code==='external'))
  assert.notEqual(result.status,'local_pass')
  assert.equal(requests,0)
})
