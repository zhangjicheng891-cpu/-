const { app, BrowserWindow, protocol, net } = require('electron')
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.map': 'application/json',
}

function distRoot() {
  if (app.isPackaged) {
    const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', 'dist')
    if (fs.existsSync(unpacked)) return unpacked
    return path.join(process.resourcesPath, 'app.asar', 'dist')
  }
  return path.join(__dirname, '..', 'dist')
}

function safeJoin(root, requestPath) {
  const decoded = decodeURIComponent(requestPath.split('?')[0])
  const cleaned = decoded.replace(/^\/+/, '')
  const resolved = path.normalize(path.join(root, cleaned))
  if (!resolved.startsWith(path.normalize(root))) return null
  return resolved
}

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url)
    let pathname = url.pathname || '/'
    if (pathname === '/' || pathname === '') pathname = '/index.html'
    const root = distRoot()
    let filePath = safeJoin(root, pathname)
    if (!filePath) return new Response('Forbidden', { status: 403 })
    try {
      const stat = await fs.promises.stat(filePath)
      if (stat.isDirectory()) filePath = path.join(filePath, 'index.html')
      const data = await fs.promises.readFile(filePath)
      const ext = path.extname(filePath).toLowerCase()
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': MIME[ext] || 'application/octet-stream',
          'access-control-allow-origin': '*',
          'cache-control': 'no-cache',
        },
      })
    } catch (err) {
      try {
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response(`Not found: ${pathname}`, { status: 404 })
      }
    }
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#021018',
    autoHideMenuBar: true,
    title: '深蓝漂流',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.loadURL('app://-/index.html')
}

app.whenReady().then(() => {
  registerAppProtocol()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
