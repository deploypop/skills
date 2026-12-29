// Local evidence for a coding agent. No write, sign-in, remote fetch or release path.
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'

const mime = new Map(Object.entries({
  html:'text/html', htm:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css',
  webmanifest:'application/manifest+json', json:'application/json', xml:'application/xml',
  png:'image/png', svg:'image/svg+xml', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif',
  avif:'image/avif', webp:'image/webp', ico:'image/x-icon', woff:'font/woff', woff2:'font/woff2',
  otf:'font/otf', ttf:'font/ttf', wasm:'application/wasm', mp4:'video/mp4', webm:'video/webm',
  txt:'text/plain', pdf:'application/pdf', mp3:'audio/mpeg', ogg:'audio/ogg', wav:'audio/wav'
}))

async function render(cli, snapshot) {
  // The pinned CLI's sandbox expects a versioned origin. Intercept every
  // request in memory. These ephemeral identifiers never identify a live app.
  const { auditSite } = await import(new URL('../src/health/browser.mjs', pathToFileURL(cli)))
  const { unzipSync } = createRequire(cli)('fflate')
  const entries = unzipSync(snapshot.zip)
  const app = randomUUID(), version = randomUUID()
  const origin = 'https://' + app + '.apps.deploypop.com'
  const image = 'sha256:' + snapshot.digest
  const get = async (href, options) => {
    const u = new URL(href)
    if (options.method !== 'GET' || u.origin !== origin) return new Response(null, {status:403})
    const file = decodeURIComponent(u.pathname.slice(1)) + (u.pathname.endsWith('/') ? 'index.html' : '')
    if (!Object.hasOwn(entries, file)) return new Response(null, {status:404})
    return new Response(entries[file], {headers:{
      'content-type': mime.get(extname(file).slice(1).toLowerCase()) || 'application/octet-stream',
      'x-deploypop-release': version, 'x-deploypop-image': image
    }})
  }
  return auditSite({app_id:app, url:origin, release_id:version, verified_release_id:version, image_digest:image}, {get})
}

function hints(files, issues, safeAsset) {
  const result = []
  const fold = x => x.normalize('NFC').toLowerCase()
  const leaf = p => fold(p.split('/').at(-1))
  for (const {code, file, asset} of issues) {
    if (!['casing','missing'].includes(code) || !asset || !file || !files.includes(file) ||
        files.includes(asset) || asset.split('/').some(p => !p || p === '.' || p === '..')) continue
    const exact = files.filter(p => fold(p) === fold(asset))
    const matches = exact.length ? exact : files.filter(p => leaf(p) === leaf(asset))
    const hint = {file, asset}
    const path = matches[0]
    if (matches.length === 1 && safeAsset(path) === path && !path.split('/').some(p => p.startsWith('.')) &&
        (exact.length || /\.(css|png|gif|jpe?g|webp|svg|avif|ico|woff2?|ttf|otf)$/i.test(path))) {
      hint.candidate = path
    } else {
      hint.review = matches.length > 1 ? 'ambiguous' : 'no_safe_match'
    }
    result.push(hint)
  }
  return result
}

export async function diagnose(cli, args) {
  const [dir, ...flags] = args
  if (!dir || dir.startsWith('-')) throw Error('usage')
  const browser = flags.includes('--render')
  if (browser) flags.splice(flags.indexOf('--render'), 1)
  if (flags.length && (flags.length !== 2 || flags[0] !== '--runtime' ||
      !['static', 'vite', 'node', 'go'].includes(flags[1]))) throw Error('usage')
  const load = file => import(new URL('../src/' + file, pathToFileURL(cli)))
  const { snapshot, preview } = await load('preview.js')
  const { safeAsset, issueText } = await load('health/diagnostics.mjs')
  const source = (browser ? snapshot : preview)(dir, flags[1])
  const { runtime, diagnostics = [], data, warnings } = source
  const reviewData = data.status !== 'none' || data.storage.length > 0 || data.incomplete ||
    data.variables.length > 0 || data.initialization.length > 0
  const expected = new Set(diagnostics.map(issue => issueText(issue)))
  const hasReport = source.files.some(p => /(?:^|\/)deploypop-repair(?:[ (.-].*)?\.json$/i.test(p))
  const blocked = reviewData || hasReport || warnings.some(message => !expected.has(message))
  const report = {scope:'local', runtime, diagnostics, hints:hints(source.files, diagnostics, safeAsset)}
  if (blocked) {
    report.status = 'review'
    report.reason = reviewData ? 'data_review' : hasReport ? 'report_in_upload' : 'review_warnings'
  } else if (runtime !== 'static') {
    report.status = 'needs_project_tests'
  } else if (browser) {
    report.audit = await render(cli, source)
    report.status = report.audit.status === 'pass' && !diagnostics.length ? 'local_pass'
      : report.audit.status === 'issues' || diagnostics.length ? 'issues' : 'incomplete'
  } else {
    report.status = diagnostics.length ? 'issues' : 'not_rendered'
  }
  return report
}
