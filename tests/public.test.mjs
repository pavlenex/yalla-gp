import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

// These checks complement GitHub secret scanning. Only report the file, never its contents.
test('the public Worker config uses a named database and only the game origin', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  assert.deepEqual(Object.keys(config.vars), ['ALLOWED_ORIGINS'])
  assert.equal(config.vars.ALLOWED_ORIGINS, 'https://yallagp.com')
  assert.equal(config.d1_databases.length, 1)
  assert.equal(config.d1_databases[0].binding, 'DB')
  assert(config.d1_databases[0].database_name)
  assert(!/"(?:account_id|(?:preview_)?database_id|api_token)"\s*:/.test(JSON.stringify(config)))
  assert.equal(config.preview_urls, false)
  assert.equal(config.observability.enabled, false)
})

test('the lockfile contains only integrity-pinned public npm tarballs', () => {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  for (const [name, pkg] of Object.entries(packages)) {
    if (!name) continue
    const url = new URL(pkg.resolved)
    assert(url.origin === 'https://registry.npmjs.org' && !url.username && !url.password && !url.search)
    assert(/^sha512-[A-Za-z0-9+/]+=*$/.test(pkg.integrity))
  }
})

test(
  'Git excludes local data, generated builds and common credentials',
  { skip: !existsSync('.git') },
  () => {
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
    const files = git('ls-files', '--stage', '-z').split('\0').filter(Boolean)
    const privatePath =
      /(^|\/)(?:\.env(?:$|\.)|\.dev\.vars|\.wrangler\/|\.npmrc$|\.netrc$|secrets?[./]|credentials[./]|node_modules\/|offline\/|dist\/)|\.(?:db|sqlite\d*|log|key|pem|pfx|p12|har|bak|dump|zip|map|csv)$/i
    const secret =
      /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|github_pat_[a-zA-Z0-9_]{20,}|gh[pousr]_[a-zA-Z0-9]{20,}|AKIA[A-Z0-9]{16}|(?:CLOUDFLARE_API_TOKEN|[A-Z_]*PASSWORD|_authToken)\s*[:=]\s*["']?[\w-]{10,}|https?:\/\/[^\s/@:]+:[^\s/@]+@/
    for (const entry of files) {
      const file = entry.slice(entry.indexOf('\t') + 1)
      assert(entry.startsWith('100644 ') || entry.startsWith('100755 '), 'Unexpected Git entry type')
      assert(
        !privatePath.test(file) && (!file.endsWith('.sql') || /^api\/migrations\/\d{4}_\w+\.sql$/.test(file)),
        'Private or generated path in Git',
      )
      const content = execFileSync('git', ['show', ':' + file], { maxBuffer: 8000000 }).toString('utf8')
      assert(!secret.test(content), 'Possible credential in ' + file)
    }
  },
)
