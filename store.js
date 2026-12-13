import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { products } from './catalog.js'

const defaultFilename = process.env.VERCEL
  ? join(tmpdir(), 'still-and-form-store.sqlite')
  : fileURLToPath(new URL('./data/store.sqlite', import.meta.url))
const filename = process.env.STORE_DB || defaultFilename
if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })

export const db = new DatabaseSync(filename)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS products (
    slug TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0), stock INTEGER NOT NULL CHECK (stock >= 0),
    description TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    request_id TEXT NOT NULL, recipient TEXT NOT NULL, address TEXT NOT NULL, city TEXT NOT NULL,
    postcode TEXT NOT NULL, subtotal INTEGER NOT NULL, shipping INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Placed', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, request_id)
  );
  CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id), slug TEXT NOT NULL REFERENCES products(slug),
    name TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, slug)
  );
  CREATE TABLE IF NOT EXISTS refurbished_listings (
    id TEXT NOT NULL PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL,
    condition TEXT NOT NULL, description TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0)
  );
  CREATE TABLE IF NOT EXISTS refurbished_photos (
    listing_id TEXT NOT NULL REFERENCES refurbished_listings(id),
    position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 3), content BLOB NOT NULL,
    PRIMARY KEY (listing_id, position)
  );
`)

export function transaction(work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

transaction(() => {
  const seed = db.prepare('INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?, ?, ?)')
  for (const product of products) seed.run(...product)
})
