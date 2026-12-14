# Still & Form

Still & Form is a demo marketplace with 30 store products across eight departments and a community section for refurbished items. It uses Express, SQLite, and plain HTML, CSS, and JavaScript.

## Run locally

In VS Code, choose **File → Open Workspace from File** and select [Still and Form.code-workspace](./Still%20and%20Form.code-workspace) inside the cloned repository. This opens the folder containing `package.json` and gives you the **Start Still & Form** launch option.

With Node.js 24 or newer, run `npm.cmd ci` once in a new VS Code PowerShell terminal. Then choose **Run → Run Without Debugging** (**Ctrl+F5** on Windows). VS Code opens the store after Express reports that it is listening. Leave the run session active while browsing.

To run from PowerShell instead, open a terminal in the cloned repository and run:

```powershell
npm.cmd run dev
```

Keep the terminal running and open [the store](http://127.0.0.1:3000) when Express prints its local URL. Use this address for product pages, search, and checkout. After editing HTML, CSS, or browser JavaScript, save and refresh the browser. The dev command restarts Express when backend or catalog source changes.

If the browser times out, check the VS Code Debug Console or terminal for the startup message. An npm error mentioning a missing `package.json` means the terminal is in a different folder. If Express reports that port 3000 is already in use, stop the earlier store session before starting another one.

The store creates `data/store.sqlite` on first start. On later starts it inserts new products and keeps existing stock, accounts, and orders.

- `catalog.js` contains the demo product records, initial prices, and descriptions.
- `public/app.js` renders the catalog, product pages, cart, and forms.
- `public/styles.css` controls the storefront layout and styling.
- `public/images` contains product photos named after their catalog slugs.

The server listens on `127.0.0.1:3000` by default. Set `HOST` or `PORT` to override those values and `STORE_DB` to use a different database file. Production mode expects an HTTPS frontend so browsers can send secure session cookies.

## Shopping flow

- Browse by department, search from any page, and sort products by price. Open a product page for details and availability.
- Add products to the shopping cart, change quantities, or remove items. The cart is saved in the same browser.
- Register or sign in, enter an Indian delivery address, and place a cash-on-delivery order. Shipping costs ₹149 and is free for orders of ₹3,000 or more.
- View the order confirmation and order history under My account.

Express reads current product prices and stock from SQLite at checkout. Order creation and stock deduction run in one transaction. The database keeps products, accounts, sessions, orders, and order line items. Passwords are stored as salted scrypt hashes. Checkout records orders and updates stock for manual fulfillment.

## Refurbished listings

Open **Refurbished → Post an item**. Visitors can add a title, category, condition, asking price in rupees, and a description, then upload one to three JPG, PNG, or WebP photos. Use ₹0 for a giveaway. The store saves the listing and its photos in SQLite and gives it a dedicated page.

Use **Copy link** to share the page in a message or **Email listing** to open an email draft. Anyone who can reach the same store can open the listing. To share with someone on another device, open the store using a network address or hosted URL that both devices can reach before copying the link. The default `127.0.0.1` address is local to the computer running the store.


## 
Essential changes are:
1-Loading state of the website.
2-Changes in UX Design and CRM product listing.
3-UI Refinement also needed.
