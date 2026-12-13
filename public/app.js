import { maxRefurbishedPhotoBytes, refurbishedCategories, refurbishedConditions } from './refurbished-options.js'

const main = document.querySelector('#main')
const cartCount = document.querySelector('#cart-count')
const notice = document.querySelector('#notice')
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const price = value => money.format(value / 100)
const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
const productUrl = slug => '/product/' + encodeURIComponent(slug)
const imageUrl = slug => '/images/' + encodeURIComponent(slug) + '.jpg'
const categoryUrl = category => '/?category=' + encodeURIComponent(category)
const catalogParams = new URLSearchParams(location.search)
const searchQuery = (catalogParams.get('q') || '').trim().slice(0, 100)
const departments = [
  { name: 'Grocery', slug: 'basmati-rice' },
  { name: 'Fashion', slug: 'cotton-tee' },
  { name: 'Home & Kitchen', slug: 'glass-storage-set', categories: ['Decor', 'Lighting', 'Textiles', 'Dining', 'Household'] },
  { name: 'Electronics', slug: 'wireless-headphones' },
  { name: 'Beauty', slug: 'face-cleanser' },
  { name: 'Sports', slug: 'yoga-mat' },
  { name: 'Books & Toys', slug: 'wooden-blocks' },
  { name: 'Jewelry', slug: 'wooden-rosary' }
]
const sortOptions = {
  featured: 'Featured',
  'price-low': 'Price: low to high',
  'price-high': 'Price: high to low'
}

let products = []
let user
let noticeTimer
let cart = new Map()
try {
  const entries = JSON.parse(localStorage.getItem('still-form-cart') || '[]')
  cart = new Map(entries.filter(item => Array.isArray(item) && typeof item[0] === 'string' &&
    Number.isInteger(item[1]) && item[1] > 0 && item[1] <= 99))
} catch {
  // A missing or unreadable saved bag starts empty.
}

async function api(path, body) {
  const options = body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }
  const response = await fetch('/api' + path, options)
  const raw = await response.text()
  let data = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    data = null
  }
  if (!response.ok || data === null) {
    const fallback = response.status === 404
      ? 'API endpoint not found. Make sure the backend server is deployed.'
      : 'Something went wrong. Please try again.'
    const error = new Error(data?.error || fallback)
    error.status = response.status
    throw error
  }
  return data
}

function displayNotice(message) {
  clearTimeout(noticeTimer)
  notice.textContent = message
  notice.classList.add('visible')
  noticeTimer = setTimeout(() => notice.classList.remove('visible'), 3000)
}

function updateCount() {
  cartCount.textContent = [...cart.values()].reduce((sum, quantity) => sum + quantity, 0)
}

function saveCart() {
  try {
    localStorage.setItem('still-form-cart', JSON.stringify([...cart]))
  } catch {
    displayNotice('Your browser could not save the shopping cart.')
  }
  updateCount()
}

function addProduct(product, quantity = 1) {
  const { slug } = product
  const total = (cart.get(slug) || 0) + quantity
  if (total > Math.min(product.stock, 99)) return displayNotice('You have reached the available quantity.')
  cart.set(slug, total)
  saveCart()
  displayNotice(product.name + ' added to your cart.')
}

function card(product, index) {
  const slug = escape(product.slug)
  const name = escape(product.name)
  return `<article class="product-card">
    <a class="product-view" href="${productUrl(product.slug)}" aria-label="View details for ${name}">
      <div class="product-image">
        <img src="${imageUrl(product.slug)}" alt="" ${index > 3 ? 'loading="lazy"' : ''} width="512" height="512">
        ${product.stock ? '' : '<span class="sold-out">Sold out</span>'}
      </div>
      <div class="product-meta">
        <p class="category">${escape(product.category)}</p>
        <h3>${name}</h3>
        <p class="price">${price(product.price)}</p>
        <span class="product-details-label" aria-hidden="true">View details</span>
      </div>
    </a>
    <button class="button product-add" type="button" data-add="${slug}" aria-label="Add ${name} to cart" ${product.stock ? '' : 'disabled'}>${product.stock ? 'Add to cart' : 'Sold out'}</button>
  </article>`
}

function showCatalog() {
  const category = catalogParams.get('category') || ''
  const department = departments.find(item => item.name === category)
  const categoryFilter = department?.categories ?? [category]
  const isFiltered = Boolean(searchQuery || category)
  const title = searchQuery ? `Results for “${searchQuery}”` : category || 'Shop all products'
  if (isFiltered) document.title = title + ' | Still & Form'
  const activeDepartment = [...document.querySelectorAll('.department-inner nav a')].find(
    link => link.href === new URL(category ? categoryUrl(category) : '/#collection', location.origin).href
  )
  if (!searchQuery) activeDepartment?.setAttribute('aria-current', 'page')

  main.innerHTML = `${isFiltered ? '' : `<section class="shell hero">
    <div class="hero-copy">
      <h1>Shop everyday<br> essentials.</h1>
      <p>Find groceries, clothing, tech, and something new for every room.</p>
      <div class="hero-actions"><a class="button hero-button" href="#collection">Shop all products</a>
      <a class="text-link" href="/refurbished">Shop refurbished</a></div>
    </div>
    <img class="hero-image" src="/images/hero.jpg" width="1536" height="1024" alt="Terracotta vase and olive branches on a walnut console in afternoon light">
  </section>
  <section class="shell departments" aria-labelledby="department-title">
    <h2 id="department-title">Shop by department</h2>
    <div class="department-grid">${departments.map(({ name, slug }) => `
      <a class="department-card" href="${categoryUrl(name)}">
        <img src="${imageUrl(slug)}" width="84" height="84" alt="">
        <span>${escape(name)}</span>
      </a>`).join('')}</div>
  </section>`}
  <section class="shell collection" id="collection" aria-labelledby="collection-title">
    <div class="collection-heading">
      <div>
        <${isFiltered ? 'h1' : 'h2'} id="collection-title">${escape(title)}</${isFiltered ? 'h1' : 'h2'}>
        <p id="results-count" class="muted" role="status"></p>
      </div>
      <label class="sort">Sort by <select name="sort">${Object.entries(sortOptions).map(([value, label]) =>
        `<option value="${value}">${label}</option>`).join('')}</select></label>
    </div>
    <div id="products" class="product-grid"></div>
  </section>`

  const grid = main.querySelector('#products')
  const count = main.querySelector('#results-count')
  const sort = main.querySelector('select')
  const selectedSort = catalogParams.get('sort')
  sort.value = Object.hasOwn(sortOptions, selectedSort) ? selectedSort : 'featured'
  const terms = searchQuery.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = products.filter(product => {
    if (category && !categoryFilter.includes(product.category)) return false
    const searchable = `${product.name} ${product.category} ${product.description}`.toLowerCase()
    return terms.every(term => searchable.includes(term) || (term.length > 3 && term.endsWith('s') && searchable.includes(term.slice(0, -1))))
  })
  count.textContent = matches.length === 1 ? '1 product' : `${matches.length} products`
  sort.closest('label').hidden = matches.length < 2

  const featured = departments.map(({ slug }) => matches.find(product => product.slug === slug)).filter(Boolean)
  const defaultOrder = isFiltered ? matches : [...featured, ...matches.filter(product => !featured.includes(product))]
  function renderProducts() {
    const visible = [...defaultOrder]
    if (sort.value === 'price-low') visible.sort((a, b) => a.price - b.price)
    if (sort.value === 'price-high') visible.sort((a, b) => b.price - a.price)
    grid.innerHTML = visible.map(card).join('') || `<div class="panel no-results">
      <h2>No matching products</h2><p>Try a different search or browse all departments.</p>
      <a class="button" href="/#collection">Browse all products</a>
    </div>`
  }

  sort.addEventListener('change', () => {
    const url = new URL(location.href)
    if (sort.value === 'featured') url.searchParams.delete('sort')
    else url.searchParams.set('sort', sort.value)
    history.replaceState(null, '', url)
    renderProducts()
  })
  renderProducts()
  if (location.hash === '#collection') document.querySelector('#collection').scrollIntoView()
}

async function showProduct(slug) {
  let product
  try {
    product = await api('/products/' + encodeURIComponent(slug))
  } catch (error) {
    if (error.status === 404) return showMessage('Product unavailable', 'This product could not be found.')
    throw error
  }
  const parentDepartment = departments.find(({ categories }) => categories?.includes(product.category))
  document.title = product.name + ' | Still & Form'
  main.innerHTML = `<div class="shell page">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="${categoryUrl(parentDepartment?.name ?? product.category)}">${escape(parentDepartment?.name ?? product.category)}</a></nav>
    <section class="detail">
      <img src="${imageUrl(product.slug)}" alt="${escape(product.name)}" width="512" height="512">
      <div class="detail-copy">
        <p class="eyebrow">${escape(product.category)}</p>
        <h1>${escape(product.name)}</h1>
        <p class="detail-price">${price(product.price)}</p>
        <p>${escape(product.description)}</p>
        <p class="${product.stock ? 'stock' : 'muted'}">${product.stock ? 'In stock' : 'Sold out'}</p>
        ${product.stock ? `<form id="add-product" class="add-form">
          <label>Quantity<input name="quantity" type="number" min="1" max="${Math.min(99, product.stock)}" value="1" required></label>
          <button class="button">Add to cart</button>
        </form>` : ''}
        <div class="delivery-info"><p><strong>${product.price >= 300000 ? 'Free delivery' : 'Free delivery on orders of ₹3,000 or more'}</strong></p><p>Cash on delivery within India</p></div>
      </div>
    </section>
  </div>`
  main.querySelector('#add-product')?.addEventListener('submit', event => {
    event.preventDefault()
    addProduct(product, Number(new FormData(event.target).get('quantity')))
  })
}

function bagLines() {
  return products.filter(product => cart.has(product.slug))
    .map(product => ({ ...product, quantity: cart.get(product.slug) }))
}

function summary(lines) {
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.price, 0)
  const shipping = subtotal >= 300000 ? 0 : 14900
  return `<dl class="totals"><div><dt>Subtotal</dt><dd>${price(subtotal)}</dd></div>
    <div><dt>Delivery</dt><dd>${shipping ? price(shipping) : 'Free'}</dd></div>
    <div class="total"><dt>Total</dt><dd>${price(subtotal + shipping)}</dd></div></dl>`
}

function showMessage(title, message, href = '/#collection', linkLabel = 'Shop the collection') {
  main.innerHTML = `<section class="shell page message"><h1>${escape(title)}</h1><p>${escape(message)}</p>
    <a class="button" href="${escape(href)}">${escape(linkLabel)}</a></section>`
}

const refurbishedUrl = id => '/refurbished/' + encodeURIComponent(id)
const refurbishedPhoto = (id, position) => '/api' + refurbishedUrl(id) + '/photos/' + position
const askingPrice = value => value === 0 ? 'Free' : price(value)

async function showRefurbished() {
  const requestedPage = Number(catalogParams.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const { listings, hasMore } = await api('/refurbished?page=' + page)
  document.title = 'Refurbished | Still & Form'
  main.innerHTML = `<section class="shell page">
    <div class="refurbished-heading">
      <div><h1>Refurbished</h1><p class="muted">Browse items posted by the community or list something of your own.</p></div>
      <a class="button" href="/refurbished/new">Post an item</a>
    </div>
    ${listings.length ? `<div class="product-grid">${listings.map(listing => `
      <article class="product-card">
        <a class="product-view" href="${refurbishedUrl(listing.id)}">
          <div class="product-image"><img src="${refurbishedPhoto(listing.id, 1)}" alt="" loading="lazy"></div>
          <div class="product-meta">
            <p class="category">${escape(listing.category)} · ${escape(listing.condition)}</p>
            <h2>${escape(listing.title)}</h2>
            <p class="price">${askingPrice(listing.price)}</p>
          </div>
        </a>
      </article>`).join('')}</div>` : `<div class="panel"><h2>${page === 1 ? 'No listings yet' : 'No more listings'}</h2>
      <p>${page === 1 ? 'The first listing will appear here after someone posts an item.' : 'Browse earlier pages to see more items.'}</p></div>`}
    ${(page > 1 || hasMore) ? `<nav class="listing-pagination" aria-label="Listing pages">
      ${page > 1 ? `<a class="button outline" href="/refurbished?page=${page - 1}">Previous page</a>` : ''}
      ${hasMore ? `<a class="button outline" href="/refurbished?page=${page + 1}">Next page</a>` : ''}
    </nav>` : ''}
  </section>`
}

async function prepareListingPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('Choose JPG, PNG, or WebP photos under 15 MB each.')
  }
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('A photo could not be opened. Choose another image.')
  }
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const photo = canvas.toDataURL('image/jpeg', 0.72).split(',')[1]
    if (!photo || photo.length > Math.ceil(maxRefurbishedPhotoBytes / 3) * 4) {
      throw new Error('A photo is too detailed to upload. Choose a smaller image.')
    }
    return photo
  } finally {
    bitmap.close()
  }
}

function showListingForm() {
  document.title = 'Post a refurbished item | Still & Form'
  main.innerHTML = `<section class="shell page listing-form-page">
    <a class="text-link" href="/refurbished">Back to refurbished listings</a>
    <h1>Post a refurbished item</h1>
    <form class="panel form" id="listing-form">
      <label>Item name<input name="title" maxlength="100" required></label>
      <div class="form-row">
        <label>Category<select name="category" required><option value="">Choose a category</option>
          ${refurbishedCategories.map(category => `<option>${escape(category)}</option>`).join('')}</select></label>
        <label>Condition<select name="condition" required><option value="">Choose a condition</option>
          ${refurbishedConditions.map(condition => `<option>${escape(condition)}</option>`).join('')}</select></label>
      </div>
      <label>Asking price (₹)<input type="number" name="price" inputmode="numeric" min="0" max="1000000" step="1" required></label>
      <label>Item description<textarea name="description" maxlength="1000" rows="4" placeholder="Include the model, what was repaired or tested, and any visible wear." required></textarea></label>
      <label>Item photos<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required aria-describedby="photo-help"></label>
      <p class="muted" id="photo-help">Add 1 to 3 photos in JPG, PNG, or WebP. Your photos and description will be visible to anyone who can access the store.</p>
      <p class="error" role="alert"></p><button class="button" type="submit">Publish listing</button>
    </form>
  </section>`
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
  bindForm('#listing-form', async ({ title, category, condition, price: amount, description }) => {
    const files = [...main.querySelector('[name=photos]').files]
    if (files.length < 1 || files.length > 3) throw new Error('Select between one and three item photos.')
    const photos = []
    for (const file of files) photos.push(await prepareListingPhoto(file))
    const listing = await api('/refurbished', { id, title, category, condition, price: Number(amount) * 100, description, photos })
    location.assign(refurbishedUrl(listing.id))
  })
}

async function showRefurbishedListing(id) {
  let listing
  try {
    listing = await api('/refurbished/' + encodeURIComponent(id))
  } catch (error) {
    if (error.status === 404) return showMessage('Listing unavailable', 'This refurbished listing could not be found.', '/refurbished', 'Browse refurbished')
    throw error
  }
  document.title = listing.title + ' | Still & Form'
  const shareUrl = new URL(refurbishedUrl(listing.id), location.origin).href
  const isLocalAddress = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const email = 'mailto:?subject=' + encodeURIComponent(listing.title + ' | Still & Form') + '&body=' + encodeURIComponent(shareUrl)
  main.innerHTML = `<section class="shell page">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/refurbished">Refurbished</a></nav>
    <div class="detail listing-detail">
      <div class="listing-photos">${listing.photos.map(position =>
        `<img src="${refurbishedPhoto(listing.id, position)}" alt="${escape(listing.title)} — photo ${position}" ${position > 1 ? 'loading="lazy"' : ''}>`).join('')}</div>
      <div class="detail-copy">
        <p class="eyebrow">${escape(listing.category)} · ${escape(listing.condition)}</p>
        <h1>${escape(listing.title)}</h1>
        <p class="detail-price">${askingPrice(listing.price)}</p>
        <p class="listing-description">${escape(listing.description)}</p>
        <section class="listing-share" aria-labelledby="share-title">
          <h2 id="share-title">Share this listing</h2>
          <label>Listing link<input id="listing-link" type="url" value="${escape(shareUrl)}" readonly></label>
          <div class="share-actions"><button class="button" type="button" id="copy-listing">Copy link</button>
          <a class="button outline" href="${escape(email)}">Email listing</a></div>
          ${isLocalAddress ? '<p class="muted local-share-note">This link opens on this computer. Use an address the recipient can reach when sharing with another device.</p>' : ''}
        </section>
      </div>
    </div>
  </section>`
  main.querySelector('#copy-listing').addEventListener('click', async () => {
    const field = main.querySelector('#listing-link')
    try {
      await navigator.clipboard.writeText(field.value)
      displayNotice('Listing link copied.')
    } catch {
      field.focus()
      field.select()
      displayNotice('The link is selected. Copy it to share.')
    }
  })
}

function showCart() {
  const lines = bagLines()
  if (!lines.length) return showMessage('Your cart is empty', 'Explore the collection to find something for your home.')
  const needsUpdate = lines.some(line => line.quantity > line.stock)
  main.innerHTML = `<section class="shell page"><h1>Shopping cart</h1>
    <div class="checkout-layout">
      <div>${lines.map(line => `<article class="bag-line">
        <a href="${productUrl(line.slug)}"><img src="${imageUrl(line.slug)}" alt="${escape(line.name)}" width="96" height="96"></a>
        <div><h2><a href="${productUrl(line.slug)}">${escape(line.name)}</a></h2><p>${price(line.price)} each</p>
          ${line.quantity > line.stock ? `<p class="error">${line.stock ? 'Only ' + line.stock + ' available' : 'Sold out'}</p>` : ''}
          <button type="button" class="text-link" data-remove="${escape(line.slug)}">Remove</button>
        </div>
        ${line.stock ? `<label class="bag-quantity">Qty<input aria-label="Quantity for ${escape(line.name)}" type="number" min="1" max="${Math.min(line.stock, 99)}" value="${line.quantity}" data-quantity="${escape(line.slug)}" required></label>` : ''}
      </article>`).join('')}</div>
      <aside class="panel"><h2>Order summary</h2>${summary(lines)}
        ${needsUpdate ? '<p class="error">Update the quantities before checking out.</p>' : '<a class="button wide" href="/checkout">Checkout</a>'}
      </aside>
    </div></section>`
  main.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => {
    cart.delete(button.dataset.remove)
    saveCart()
    showCart()
  }))
  main.querySelectorAll('[data-quantity]').forEach(input => input.addEventListener('change', () => {
    if (!input.reportValidity()) return
    cart.set(input.dataset.quantity, input.valueAsNumber)
    saveCart()
    showCart()
    const replacement = [...main.querySelectorAll('[data-quantity]')].find(field => field.dataset.quantity === input.dataset.quantity)
    replacement?.focus()
  }))
}

function bindForm(selector, submit) {
  const form = main.querySelector(selector)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const button = form.querySelector('button[type=submit]')
    const error = form.querySelector('[role=alert]')
    button.disabled = true
    error.textContent = ''
    try {
      await submit(Object.fromEntries(new FormData(form)))
    } catch (failure) {
      error.textContent = failure.message
    } finally {
      button.disabled = false
    }
  })
}

function showCheckout() {
  const lines = bagLines()
  if (!lines.length) return showCart()
  if (!user) return showAuth(false, '/checkout')
  if (lines.some(line => line.quantity > line.stock)) return showCart()
  main.innerHTML = `<section class="shell page"><a class="text-link" href="/cart">Back to your cart</a><h1>Checkout</h1>
    <div class="checkout-layout">
      <form class="form panel" id="checkout">
        <h2>Delivery details</h2>
        <label>Full name<input name="recipient" autocomplete="name" maxlength="80" value="${escape(user.name)}" required></label>
        <label>Street address<textarea name="address" autocomplete="street-address" maxlength="240" rows="3" required></textarea></label>
        <div class="form-row">
          <label>City<input name="city" autocomplete="address-level2" maxlength="80" required></label>
          <label>PIN code<input name="postcode" autocomplete="postal-code" inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" required></label>
        </div>
        <p class="muted">Delivery within India. Pay when your order arrives.</p>
        <p class="error" role="alert"></p><button class="button" type="submit">Place order</button>
      </form>
      <aside class="panel"><h2>Order summary</h2>
        <ul class="order-summary">${lines.map(line => `<li>${escape(line.name)} × ${line.quantity}</li>`).join('')}</ul>
        ${summary(lines)}
      </aside>
    </div></section>`
  let pending
  bindForm('#checkout', async fields => {
    const items = lines.map(({ slug, quantity }) => ({ slug, quantity }))
    const signature = JSON.stringify([user.id, fields, items])
    if (pending?.signature !== signature) pending = { signature, requestId: crypto.randomUUID() }
    const order = await api('/orders', { ...fields, items, requestId: pending.requestId })
    cart.clear()
    saveCart()
    location.assign('/orders/' + order.id)
  })
}

function showAuth(register, destination) {
  const title = register ? 'Create an account' : 'Sign in'
  main.innerHTML = `<section class="shell page auth"><h1>${title}</h1>
    <form class="form panel" id="auth">
      ${register ? '<label>Full name<input name="name" autocomplete="name" maxlength="80" required></label>' : ''}
      <label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <label>Password<input type="password" name="password" autocomplete="${register ? 'new-password' : 'current-password'}" ${register ? 'minlength="8"' : ''} maxlength="128" required></label>
      <p role="alert" class="error"></p><button class="button" type="submit">${title}</button>
    </form>
    <p>${register ? 'Already have an account?' : 'New to Still & Form?'} <button type="button" class="text-link" id="switch-auth">${register ? 'Sign in' : 'Create an account'}</button></p>
  </section>`
  main.querySelector('#switch-auth').addEventListener('click', () => showAuth(!register, destination))
  bindForm('#auth', async fields => {
    await api(register ? '/register' : '/login', fields)
    location.assign(destination)
  })
}

function showOrder(order) {
  if (!order) return showMessage('Order unavailable', 'This order could not be found in your account.')
  main.innerHTML = `<section class="shell page"><a class="text-link" href="/account">My account</a>
    <h1>Order #${order.id}</h1><p class="order-status">${escape(order.status)}</p>
    <div class="checkout-layout">
      <div class="panel"><h2>Delivery</h2><p>${escape(order.recipient)}<br>${escape(order.address)}<br>${escape(order.city)} ${escape(order.postcode)}</p><p>Payment on delivery</p></div>
      <aside class="panel"><h2>Order summary</h2><ul class="order-summary">${order.items.map(item =>
        `<li>${escape(item.name)} × ${item.quantity} <span>${price(item.price * item.quantity)}</span></li>`).join('')}</ul>
        <dl class="totals"><div><dt>Subtotal</dt><dd>${price(order.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>${order.shipping ? price(order.shipping) : 'Free'}</dd></div>
        <div class="total"><dt>Total</dt><dd>${price(order.subtotal + order.shipping)}</dd></div></dl>
      </aside>
    </div></section>`
}

async function showAccount(orderId) {
  if (!user) return showAuth(false, orderId ? '/orders/' + encodeURIComponent(orderId) : '/account' + (location.hash === '#order-history' ? location.hash : ''))
  const orders = await api('/orders')
  if (orderId) return showOrder(orders.find(order => String(order.id) === orderId))
  main.innerHTML = `<section class="shell page"><div class="account-heading"><div>
    <h1>My account</h1><p>${escape(user.name)} · ${escape(user.email)}</p></div>
    <form id="logout"><button type="submit" class="button outline">Sign out</button><p role="alert" class="error"></p></form>
    </div><div class="panel" id="order-history"><h2>Order history</h2>
      ${orders.length ? `<ul class="order-history">${orders.map(order => `<li><a class="text-link" href="/orders/${order.id}">Order #${order.id}</a>
      <span>${escape(order.status)}</span><span>${price(order.subtotal + order.shipping)}</span></li>`).join('')}</ul>` : '<p>You haven’t placed any orders yet.</p>'}
    </div></section>`
  bindForm('#logout', async () => {
    await api('/logout', {})
    location.assign('/account')
  })
  if (location.hash === '#order-history') main.querySelector('#order-history').scrollIntoView()
}

main.addEventListener('click', event => {
  const add = event.target.closest('[data-add]')
  if (!add) return
  const product = products.find(item => item.slug === add.dataset.add)
  if (product) addProduct(product)
})

async function init() {
  updateCount()
  document.querySelector('.department-inner nav').insertAdjacentHTML('beforeend', departments.map(({ name }) =>
    `<a href="${categoryUrl(name)}">${escape(name)}</a>`).join(''))
  document.querySelector('#site-search').value = searchQuery
  const [section, identifier] = location.pathname.split('/').filter(Boolean)
  if (section === 'refurbished') {
    document.querySelector('.refurbished-nav').setAttribute('aria-current', 'page')
    if (!identifier) return showRefurbished()
    if (identifier === 'new') return showListingForm()
    return showRefurbishedListing(identifier)
  }
  if (['checkout', 'account', 'orders'].includes(section)) ({ user } = await api('/me'))
  if (section === 'account' || section === 'orders') return showAccount(identifier)

  if (section === 'product') return showProduct(decodeURIComponent(identifier || ''))
  products = await api('/products')
  if (section === 'cart') return showCart()
  if (section === 'checkout') return showCheckout()
  showCatalog()
}

init().catch(error => showMessage('The store could not load', error.message))
