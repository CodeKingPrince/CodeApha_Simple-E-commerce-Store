import express from 'express'
import { db, transaction } from './store.js'
import { maxRefurbishedPhotoBytes, refurbishedCategories, refurbishedConditions } from './public/refurbished-options.js'

export const refurbished = express.Router()
const listingFields = 'id, title, category, condition, description, price'
const pageSize = 24
const validId = /^[a-f0-9]{32}$/
const maxBase64Length = Math.ceil(maxRefurbishedPhotoBytes / 3) * 4
const insertListing = db.prepare(`
  INSERT INTO refurbished_listings (id, title, category, condition, description, price)
  VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
`)
const insertPhoto = db.prepare('INSERT INTO refurbished_photos (listing_id, position, content) VALUES (?, ?, ?)')
const getPhoto = db.prepare('SELECT content FROM refurbished_photos WHERE listing_id = ? AND position = ?')

function decodePhoto(value) {
  if (typeof value !== 'string' || value.length > maxBase64Length || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length < 32 || bytes.length > maxRefurbishedPhotoBytes || bytes.toString('base64') !== value) return null
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return null
  return bytes
}

refurbished.get('/', (req, res) => {
  const page = Number(req.query.page ?? 1)
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize)) {
    return res.status(400).json({ error: 'Choose a valid page number.' })
  }
  const listings = db.prepare(`
    SELECT id, title, category, condition, price FROM refurbished_listings ORDER BY rowid DESC LIMIT ? OFFSET ?
  `).all(pageSize + 1, (page - 1) * pageSize)
  res.json({ listings: listings.slice(0, pageSize), hasMore: listings.length > pageSize })
})

refurbished.get('/:id', (req, res) => {
  const listing = db.prepare(`SELECT ${listingFields} FROM refurbished_listings WHERE id = ?`).get(req.params.id)
  if (!listing) return res.status(404).json({ error: 'This refurbished listing could not be found.' })
  const photos = db.prepare('SELECT position FROM refurbished_photos WHERE listing_id = ? ORDER BY position').all(listing.id)
  res.json({ ...listing, photos: photos.map(photo => photo.position) })
})

refurbished.get('/:id/photos/:position', (req, res) => {
  const photo = getPhoto.get(req.params.id, Number(req.params.position))
  if (!photo) return res.status(404).json({ error: 'This photo could not be found.' })
  res.set('X-Content-Type-Options', 'nosniff').type('jpeg').send(Buffer.from(photo.content))
})

refurbished.post('/', express.json({ limit: '1mb' }), (req, res) => {
  const { id, category, condition, price, photos } = req.body ?? {}
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : ''
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : ''
  if (typeof id !== 'string' || !validId.test(id) || !title || title.length > 100 ||
      !description || description.length > 1000 || !refurbishedCategories.includes(category) ||
      !refurbishedConditions.includes(condition) || !Number.isInteger(price) || price < 0 || price > 100000000) {
    return res.status(400).json({ error: 'Enter a title, category, condition, description, and a price from ₹0 to ₹10,00,000.' })
  }
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 3) {
    return res.status(400).json({ error: 'Add between one and three photos.' })
  }
  const images = photos.map(decodePhoto)
  if (images.some(image => image === null)) {
    return res.status(400).json({ error: 'One of the photos is invalid or too large. Select it again and retry.' })
  }
  const created = transaction(() => {
    const result = insertListing.run(id, title, category, condition, description, price)
    if (!result.changes) return false
    images.forEach((image, index) => insertPhoto.run(id, index + 1, image))
    return true
  })
  res.status(created ? 201 : 200).location('/refurbished/' + id).json({ id })
})
