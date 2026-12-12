# JEWELLS — Fine Jewellery E-Commerce
Node.js + Express + PostgreSQL (Supabase) + Prisma. Responsive, animated luxury storefront with customer accounts, vouchers, Razorpay test payments and an admin dashboard.

## Run locally (VS Code terminal)
1. Install Node.js 18+. Copy `.env.example` to `.env` and fill in every value.
2. `npm install`
3. `npm run db`   (creates/updates tables in Supabase)
4. `npm run seed` (12 products, test users, vouchers)
5. `npm run dev`  → http://localhost:5000

## Test logins (password for both: Test@123)
- Admin: admin@jewells.com  → click **Admin** in the top bar, or open /admin.html
- Customer: customer@jewells.com (has voucher WELCOME-JEWELLS; public code FESTIVE5)
- Razorpay test card: 4111 1111 1111 1111, any future date, any CVV, OTP 1234

## Features
Customer: home with collections (Rings, Necklaces, Earrings, Bracelets) + 3 metals, search/filter/sort, product gallery, bag, wishlist, register/login, vouchers, checkout, account page (profile, spend, vouchers, order history).
Admin: overview + sales charts, product add/edit/delete with image upload and type, order status, customers, vouchers.

## Deploy (Render, free)
Push to GitHub → Render → New Web Service → build `npm install`, start `npm start` → add every variable from `.env`.

## Where to change things
Colours/fonts: `:root` in `public/style.css` · Pages: `pages` in `public/app.js` · Admin tabs: `tabs` in `public/admin.js` · Tables: `prisma/schema.prisma` (then `npm run db`) · APIs: `src/routes.js`
