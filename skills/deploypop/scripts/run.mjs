import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const [command, ...args] = process.argv.slice(2)
function fail(message) {
  console.error(JSON.stringify({status:'setup_failed',message}))
  process.exitCode = 1
}
async function main() {
  if (Number(process.versions.node.split('.')[0]) < 20) return fail('DeployPop requires Node.js 20+ and npm.')
  if (!['guide','version','preview','diagnose','agent','status'].includes(command)) {
    return fail('Expected guide, version, preview, diagnose, agent or status.')
  }
  let selected, fallbackCLI
  try {
    const { select, bundled } = await import('./updates.mjs')
    fallbackCLI = bundled.cli
    selected = await select(!['guide','version'].includes(command))
  } catch {
    const pkg = fallbackCLI ? 'deploypop@'+fallbackCLI : 'DeployPop'
    return fail('Cannot load '+pkg+'. Check npm, network and ~/.deploypop permissions. 首次安装需要联网或已有 npm 缓存。')
  }
  const {candidate, runtime, cli, check} = selected
  const {version, dir} = candidate
  if (check.status==='manual_update') {
    console.error('manual_update: A new DeployPop Skill requires a manual install. 当前版本继续可用，新版需手动安装。')
  }
  if (command==='version') {
    console.log(JSON.stringify({version,cli:candidate.cli,check:check.status||'not_checked',latest:check.latest}))
  } else if (command==='guide') {
    console.log('# DeployPop Skill '+version+' · CLI '+candidate.cli)
    for (const doc of ['guide','failures']) console.log(readFileSync(join(dir,'references',doc+'.md'),'utf8'))
  } else {
    await runtime.execute(cli, command, args)
  }
}
await main()
