import express from 'express'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { db, transaction } from './store.js'
import { refurbished } from './refurbished.js'

const app = express()
const publicDir = fileURLToPath(new URL('./public/', import.meta.url))
const deriveKey = promisify(scrypt)
const sessionAge = 7 * 24 * 60 * 60 * 1000
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' }
const digest = token => createHash('sha256').update(token).digest('hex')
const text = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : ''
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

app.disable('x-powered-by')
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method === 'POST' && !req.is('application/json')) {
    return res.status(415).json({ error: 'Send the request as JSON.' })
  }
  const token = req.headers.cookie?.match(/(?:^|;\s*)store_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  if (token) {
    req.session = digest(token)
    req.user = db.prepare(`
      SELECT users.id, users.name, users.email FROM users JOIN sessions ON users.id = sessions.user_id
      WHERE sessions.token = ? AND sessions.expires > ?
    `).get(req.session, Date.now())
  }
  next()
})
app.use('/api/refurbished', refurbished)
app.use('/api', express.json({ limit: '16kb' }))

function beginSession(req, res, userId) {
  const token = randomBytes(32).toString('hex')
  transaction(() => {
    db.prepare('DELETE FROM sessions WHERE expires <= ? OR token = ?').run(Date.now(), req.session ?? null)
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), userId, Date.now() + sessionAge)
  })
  res.cookie('store_session', token, { ...cookieOptions, maxAge: sessionAge })
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' })
  next()
}

app.get('/api/products', (_req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY rowid').all())
})

const findProduct = db.prepare('SELECT * FROM products WHERE slug = ?')
app.get('/api/products/:slug', (req, res) => {
  const product = findProduct.get(req.params.slug)
  if (!product) return res.status(404).json({ error: 'This product could not be found.' })
  res.json(product)
})

app.get('/api/me', (req, res) => res.json({ user: req.user ?? null }))

app.post('/api/register', async (req, res) => {
  const name = text(req.body?.name, 80)
  const email = text(req.body?.email, 254).toLowerCase()
  const { password } = req.body ?? {}
  if (!name || !validEmail.test(email) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Enter your name, a valid email, and a password of 8 to 128 characters.' })
  }
  const salt = randomBytes(16).toString('hex')
  const hash = await deriveKey(password, salt, 64)
  const result = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING')
    .run(name, email, salt + ':' + hash.toString('hex'))
  if (!result.changes) return res.status(409).json({ error: 'An account already uses this email.' })
  beginSession(req, res, result.lastInsertRowid)
  res.status(201).json({ user: { id: result.lastInsertRowid, name, email } })
})

app.post('/api/login', async (req, res) => {
  const email = text(req.body?.email, 254).toLowerCase()
  const { password } = req.body ?? {}
  if (!validEmail.test(email) || typeof password !== 'string' || password.length > 128) {
    return res.status(400).json({ error: 'Enter a valid email and password.' })
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  const [salt, hash] = user?.password.split(':') ?? ['0'.repeat(32), '0'.repeat(128)]
  const candidate = await deriveKey(password, salt, 64)
  if (!timingSafeEqual(candidate, Buffer.from(hash, 'hex')) || !user) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  beginSession(req, res, user.id)
  res.json({ user: { id: user.id, name: user.name, email: user.email } })
})

app.post('/api/logout', (req, res) => {
  if (req.session) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.session)
  res.clearCookie('store_session', cookieOptions).json({ user: null })
})

const orderDetails = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
const orderItems = db.prepare('SELECT slug, name, price, quantity FROM order_items WHERE order_id = ? ORDER BY rowid')

app.get('/api/orders', requireUser, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id)
  res.json(orders.map(order => ({ ...order, items: orderItems.all(order.id) })))
})

app.post('/api/orders', requireUser, (req, res) => {
  const { items, requestId } = req.body ?? {}
  const recipient = text(req.body?.recipient, 80)
  const address = text(req.body?.address, 240)
  const city = text(req.body?.city, 80)
  const postcode = text(req.body?.postcode, 6)
  const validItem = item => typeof item?.slug === 'string' && item.slug.length <= 80 &&
    Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99
  if (!recipient || !address || !city || !/^[1-9]\d{5}$/.test(postcode) ||
      typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId) ||
      !Array.isArray(items) || !items.length || items.length > 100 || !items.every(validItem) ||
      new Set(items.map(item => item.slug)).size !== items.length) {
    return res.status(400).json({ error: 'Check your delivery details and cart, then try again.' })
  }

  const result = transaction(() => {
    const previous = db.prepare('SELECT id FROM orders WHERE user_id = ? AND request_id = ?').get(req.user.id, requestId)
    if (previous) return { id: previous.id, status: 200 }

    const lines = items.map(item => ({ product: findProduct.get(item.slug), quantity: item.quantity }))
    const unavailable = lines.find(({ product, quantity }) => !product || product.stock < quantity)
    if (unavailable) {
      return { error: unavailable.product ? `Only ${unavailable.product.stock} of ${unavailable.product.name} available.` : 'A product is no longer available.' }
    }

    const subtotal = lines.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0)
    const shipping = subtotal >= 300000 ? 0 : 14900
    const { lastInsertRowid: id } = db.prepare(`
      INSERT INTO orders (user_id, request_id, recipient, address, city, postcode, subtotal, shipping)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.user.id, requestId, recipient, address, city, postcode, subtotal, shipping)
    const insertLine = db.prepare('INSERT INTO order_items VALUES (?, ?, ?, ?, ?)')
    const decrementStock = db.prepare('UPDATE products SET stock = stock - ? WHERE slug = ?')
    for (const { product, quantity } of lines) {
      insertLine.run(id, product.slug, product.name, product.price, quantity)
      decrementStock.run(quantity, product.slug)
    }
    return { id, status: 201 }
  })
  if (result.error) return res.status(409).json({ error: result.error })
  res.status(result.status).json({ ...orderDetails.get(result.id, req.user.id), items: orderItems.all(result.id) })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
app.use(express.static(publicDir))
app.get(['/product/:slug', '/cart', '/checkout', '/account', '/orders/:id', '/refurbished', '/refurbished/:id'], (_req, res) => {
  res.sendFile('index.html', { root: publicDir })
})
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error.status === 400 || error.status === 413) {
    return res.status(error.status).json({ error: 'Invalid or oversized request.' })
  }
  console.error(error)
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
})

export default app

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (!process.env.VERCEL && isDirectRun) {
  const port = Number(process.env.PORT || 3000)
  const host = process.env.HOST || '127.0.0.1'
  const server = app.listen(port, host, error => {
    if (error) {
      console.error(`Could not listen on ${host}:${port}: ${error.message}`)
      process.exitCode = 1
      return
    }
    console.log(`Still & Form is running at http://${host}:${server.address().port}`)
  })
}
