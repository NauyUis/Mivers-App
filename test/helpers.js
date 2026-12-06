// A pretend browser and a pretend GitHub, so the app's logic can be tested on the PC
// with no real key and no network. Install it before importing anything from src/lib.

export function installFakeBrowser() {
  const store = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  })

  const nav = { onLine: true }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: nav })

  const fake = { store, nav, files: new Map(), authFail: false, beforePut: null, calls: [] }
  let shaCounter = 0

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const pathname = decodeURIComponent(new URL(url).pathname)
    fake.calls.push(`${method} ${pathname}`)
    if (options.cache !== 'no-store') throw new Error('every call must skip the browser cache')
    if (fake.authFail) return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })

    const match = pathname.match(/^\/repos\/NauyUis\/Mivers\/contents\/(.*)$/)
    if (!match) return new Response('{}', { status: 404 })
    const path = match[1]

    if (method === 'GET') {
      if (path === '00-inbox') return new Response('[]', { status: 200 })
      const file = fake.files.get(path)
      if (!file) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 })
      // GitHub wraps base64 at 60 characters.
      const content = Buffer.from(file.text, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n')
      return new Response(JSON.stringify({ content, sha: file.sha, encoding: 'base64' }), { status: 200 })
    }

    if (method === 'PUT') {
      if (fake.beforePut) {
        const hook = fake.beforePut
        fake.beforePut = null
        hook(path)
      }
      const body = JSON.parse(options.body)
      const file = fake.files.get(path)
      if (file && body.sha !== file.sha) return new Response(JSON.stringify({ message: 'does not match' }), { status: 409 })
      if (!file && body.sha) return new Response('{}', { status: 422 })
      fake.files.set(path, { text: Buffer.from(body.content, 'base64').toString('utf8'), sha: `sha${++shaCounter}` })
      return new Response('{}', { status: file ? 200 : 201 })
    }
    return new Response('{}', { status: 405 })
  }

  fake.setFile = (path, text) => fake.files.set(path, { text, sha: `sha${++shaCounter}` })
  return fake
}
