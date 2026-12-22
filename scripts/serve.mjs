import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
createServer(async (req, res) => {
  const file = req.url.slice(1).split('?')[0] || 'index.html'
  if (!/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file) || !types[extname(file)]) return res.writeHead(404).end()
  try {
    const data = await readFile('dist/' + file)
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
}).listen(4173, '127.0.0.1', () => console.log('Play at http://127.0.0.1:4173'))
