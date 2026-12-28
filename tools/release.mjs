// Run from the reviewed release checkout. The signing key is never bundled.
import { readFileSync, writeFileSync, lstatSync } from 'node:fs'
import { createPrivateKey, sign } from 'node:crypto'
import { join } from 'node:path'
import { installed, inspect, files, loaderID } from '../skills/deploypop/scripts/updates.mjs'

const [keyFile, output, flag] = process.argv.slice(2)
if (!keyFile || !output || (flag && flag !== '--manual')) throw Error('release.mjs <key-path> <new-output> [--manual]')
const stat = lstatSync(keyFile)
if (!stat.isFile() || (process.platform!=='win32' && (stat.mode & 0o077))) throw Error('Use an owner-only signing key')
const key = createPrivateKey(readFileSync(keyFile))
if (key.asymmetricKeyType!=='ed25519') throw Error('Expected an Ed25519 key')
const read = f => readFileSync(join(installed,f),'utf8')
const {version,protocol} = JSON.parse(read('scripts/version.json'))
const payload = JSON.stringify({name:'deploypop-skill', version, protocol, loader:loaderID, manual:flag==='--manual',
  files:Object.fromEntries(files.map(f=>[f,read(f)]))})
const raw = JSON.stringify({payload,signature:sign(null,Buffer.from(payload),key).toString('base64')})
const checked = inspect(raw)
if (!!checked.manual !== (flag==='--manual')) throw Error('Unexpected update policy')
writeFileSync(output,raw,{flag:'wx'})
console.log(version,checked.manual?'manual':'compatible',Buffer.byteLength(raw))
