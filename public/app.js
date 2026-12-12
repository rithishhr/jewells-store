// ---------- Small helpers (change things here once, they update everywhere) ----------
const $ = s => document.querySelector(s), app = $('#app');
const store = { get: k => JSON.parse(localStorage.getItem(k) || '[]'), set: (k, v) => { localStorage.setItem(k, JSON.stringify(v)); counts(); if (session()) api('/me/saved', { method: 'PUT', body: JSON.stringify({ cart: store.get('cart'), wish: store.get('wish') }) }).catch(() => {}); } };
const session = () => JSON.parse(localStorage.getItem('session') || 'null');
const inr = n => '₹' + n.toLocaleString('en-IN');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }
async function api(path, opts = {}) {
  const s = session(), res = await fetch('/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(s && { Authorization: 'Bearer ' + s.token }) } });
  const data = await res.json(); if (!res.ok) { const error = new Error(data.error); error.status = res.status; throw error; } return data;
}
function counts() { $('#cc').textContent = store.get('cart').reduce((s, i) => s + i.qty, 0); $('#wc').textContent = store.get('wish').length;
  const s = session(); $('#acct').textContent = s ? 'Account' : 'Log in'; $('#acct').href = s ? (s.user.role === 'admin' ? '/admin.html' : '#/account') : '#/login'; if (s?.user.role === 'admin') $('#acct').textContent = 'Admin'; }

// ---------- Reusable pieces ----------
const card = p => `<a class="card" href="#/p/${p.id}"><div class="pic"><img src="${p.images[0]}" alt="${esc(p.name)}" loading="lazy">
  <button class="heart ${store.get('wish').includes(p.id) ? 'on' : ''}" onclick="event.preventDefault();wish('${p.id}',this)" aria-label="Save">♥</button></div>
  <h3>${esc(p.name)}</h3><div class="price">${inr(p.price)}</div><small>${esc(p.purity)} · ${esc(p.weight)}</small></a>`;
window.wish = (id, el) => { let w = store.get('wish'); w = w.includes(id) ? w.filter(x => x !== id) : [...w, id]; store.set('wish', w); el?.classList.toggle('on'); };
window.addToCart = (id, name) => { const c = store.get('cart'), f = c.find(i => i.id === id); f ? f.qty++ : c.push({ id, qty: 1 }); store.set('cart', c); toast(name + ' added to bag'); };

const TYPES = { ring: 'Rings', necklace: 'Necklaces', earrings: 'Earrings', bracelet: 'Bracelets' };
// ---------- Pages ----------
const pages = {
  async home() {
    const all = await api('/products'), feat = all.slice(0, 4);
    const tile = (c, img) => `<a class="cat" href="#/c/${c}"><img src="https://images.unsplash.com/photo-${img}?w=900&q=80" alt=""><span>${c[0].toUpperCase() + c.slice(1)}</span></a>`;
    return `<div class="hero"><div><h1>Elegance in every detail</h1><p>Hallmarked gold, hand-finished silver and certified diamonds, delivered insured to your door.</p><a class="btn" href="#/c/gold">Shop the collection</a></div><div class="ring" aria-hidden="true"></div></div>
    <section><h2>Shop by metal</h2><div class="cats">${tile('gold', '1617038220319-276d3cfab638')}${tile('silver', '1611085583191-a3b181a88401')}${tile('diamond', '1603561591411-07134e71a2a9')}</div></section>
    <section><h2>Explore collections</h2><div class="collect">${Object.entries(TYPES).map(([t, n]) => { const p = all.filter(x => x.type === t).sort((a, b) => b.price - a.price)[0];
      return `<a href="#/t/${t}"><div class="t">${p ? `<img src="${p.images[0]}" alt="${n}" loading="lazy">` : ''}</div><span>${n}</span></a>`; }).join('')}</div></section>
    <section><h2>Most loved</h2><div class="grid">${feat.map(card).join('')}</div></section>`;
  },
  async c(arg) {
    const opt = (o, sel) => Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    const title = TYPES[arg] || arg[0].toUpperCase() + arg.slice(1);
    return `<section><h2>${title}</h2><div class="tools"><input id="q" placeholder="Search"><input id="max" type="number" placeholder="Max price">
      <select id="mt"><option value="">All metals</option><option value="gold">Gold</option><option value="silver">Silver</option><option value="diamond">Diamond</option></select>
      <select id="ty"><option value="">All types</option>${opt(TYPES)}</select>
      <select id="sort"><option value="">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="newest">Newest</option></select></div>
      <div class="grid" id="list"></div></section>`;
  },
  async p(id) {
    const p = await api('/products/' + id);
    return `<section class="detail"><div class="gallery">${p.images.map(i => `<img src="${i}" alt="${esc(p.name)}">`).join('')}</div>
    <div><small>${esc(p.category)} · ${esc(p.purity)}</small><h2>${esc(p.name)}</h2><p class="price" style="font-size:1.5rem">${inr(p.price)}</p>
    <p style="margin:1rem 0 2rem">${esc(p.description)}</p><p>Weight: ${esc(p.weight)} · ${p.stock > 0 ? 'In stock' : 'Out of stock'}</p><br>
    <button class="btn" onclick="addToCart('${p.id}','${esc(p.name)}')">Add to bag</button> <button class="btn ghost" onclick="wish('${p.id}');toast('Wishlist updated')">♡ Save</button></div></section>`;
  },
  async cart() {
    const c = store.get('cart'); if (!c.length) return `<section><h2>Your bag is empty</h2><a class="btn" href="#/">Browse jewellery</a></section>`;
    const items = await Promise.all(c.map(async i => {
      try { return { ...i, p: await api('/products/' + i.id) }; }
      catch (e) { if (e.status === 404) return { ...i, p: null }; throw e; }
    }));
    const available = items.filter(i => i.p);
    const unavailableCount = items.length - available.length;
    if (unavailableCount) {
      store.set('cart', available.map(({ id, qty }) => ({ id, qty })));
      toast(`${unavailableCount} unavailable item${unavailableCount === 1 ? '' : 's'} removed from your bag`);
      if (!available.length) return `<section><h2>Your bag is empty</h2><p>We removed items that are no longer available.</p><br><a class="btn" href="#/">Browse jewellery</a></section>`;
    }
    const total = available.reduce((s, i) => s + i.p.price * i.qty, 0);
    return `<section><h2>Your bag</h2>${available.map(i => `<div class="row"><span>${esc(i.p.name)} × ${i.qty}</span><span>${inr(i.p.price * i.qty)} <button class="btn ghost" onclick="removeItem('${i.id}')">Remove</button></span></div>`).join('')}
    <div class="row"><b>Subtotal</b><b>${inr(total)}</b></div><div class="row"><span><input id="vc" placeholder="Voucher code" style="width:170px"> <button class="btn ghost" onclick="applyVoucher(${total})">Apply</button></span><b id="vd">—</b></div><br><h2>Delivery address</h2>
    <div class="form"><input id="an" placeholder="Full name"><input id="ap" placeholder="10-digit phone"><input id="al" placeholder="Address"><input id="ac" placeholder="City"><input id="az" placeholder="6-digit pincode">
    <button class="btn" onclick="checkout()">Place order & pay</button></div></section>`;
  },
  async wishlist() {
    const w = store.get('wish'); if (!w.length) return `<section><h2>Nothing saved yet</h2><a class="btn" href="#/">Find something you love</a></section>`;
    const ps = (await Promise.all(w.map(id => api('/products/' + id).catch(() => null)))).filter(Boolean);
    return `<section><h2>Saved pieces</h2><div class="grid">${ps.map(card).join('')}</div></section>`;
  },
  async login() {
    return `<section><h2>Log in or create an account</h2><div class="form"><input id="n" placeholder="Name (new accounts only)"><input id="e" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password (6+ characters)">
    <button class="btn" onclick="authGo('login')">Log in</button><button class="btn ghost" onclick="authGo('register')">Create account</button></div></section>`;
  },
  async account() {
    if (!session()) { location.hash = '#/login'; return ''; }
    let data;
    try { data = await api('/me'); }
    catch (e) {
      if (e.status !== 401) throw e;
      localStorage.removeItem('session'); counts(); location.hash = '#/login'; toast('Your session expired. Please log in again.'); return '';
    }
    const { user, orders, vouchers } = data;
    if (!user) { localStorage.removeItem('session'); counts(); location.hash = '#/login'; toast('Your session expired. Please log in again.'); return ''; }
    const spent = orders.filter(o => !['cancelled', 'pending'].includes(o.status)).reduce((t, o) => t + o.total, 0);
    return `<section><div class="acct"><div class="avatar">${esc(user.name[0])}</div><div><h2 style="margin:0">${esc(user.name)}</h2><small>${esc(user.email)} · Member since ${new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</small></div>
    <button class="btn ghost" style="margin-left:auto" onclick="localStorage.removeItem('session');counts();location.hash='#/'">Log out</button></div>
    <div class="stats"><div class="stat">Orders<b>${orders.length}</b></div><div class="stat">Total spent<b>${inr(spent)}</b></div><div class="stat">Vouchers<b>${vouchers.filter(v => !v.used).length}</b></div></div>
    <h2>My vouchers</h2><div class="vouchers">${vouchers.map(v => `<div class="voucher ${v.used ? 'used' : ''}"><b>${v.percent}% OFF</b><code>${esc(v.code)}</code><small>${v.minTotal ? 'On orders above ' + inr(v.minTotal) : 'No minimum'} · ${v.used ? 'Used' : 'Enter at checkout'}</small></div>`).join('') || '<p>No vouchers right now.</p>'}</div>
    <br><h2>Order history</h2>${orders.map(o => `<div class="order"><div class="row" style="border:0"><span><b>#${o.id.slice(-6)}</b> · ${new Date(o.createdAt).toLocaleDateString('en-IN')}</span><span class="badge">${o.status}</span></div>
      ${o.items.map(i => `<div>${esc(i.name)} × ${i.qty}</div>`).join('')}<div class="row" style="border:0"><small>${o.discount ? 'Saved ' + inr(o.discount) + ' with ' + esc(o.voucherCode) : ''}</small><b>${inr(o.total)}</b></div></div>`).join('') || '<p>No orders yet. Your first piece is waiting.</p>'}</section>`;
  },
  done: id => `<section style="text-align:center"><div class="ring" style="width:140px;border-width:12px"></div><h2 style="margin-top:2rem">Order placed</h2><p>Order #${esc(id).slice(-6)} is confirmed. You'll find it in your orders.</p><br><a class="btn" href="#/orders">View orders</a></section>`
};

pages.t = pages.c; pages.orders = pages.account;
// ---------- Actions ----------
window.applyVoucher = async total => { try {
  const v = await api('/voucher/check', { method: 'POST', body: JSON.stringify({ code: $('#vc').value, total }) });
  window.vch = v; $('#vd').textContent = '− ' + inr(v.discount) + ' → pay ' + inr(total - v.discount); toast(v.percent + '% voucher applied');
} catch (e) { window.vch = null; $('#vd').textContent = '—'; toast(e.message); } };
window.removeItem = id => { store.set('cart', store.get('cart').filter(i => i.id !== id)); route(); };
window.authGo = async mode => { try {
  const s = await api('/auth/' + mode, { method: 'POST', body: JSON.stringify({ name: $('#n').value, email: $('#e').value, password: $('#pw').value }) });
  localStorage.setItem('session', JSON.stringify(s)); const sv = await api('/me/saved');
  if (sv.cart.length || sv.wish.length) { localStorage.setItem('cart', JSON.stringify(sv.cart)); localStorage.setItem('wish', JSON.stringify(sv.wish)); } else store.set('cart', store.get('cart')); counts(); toast('Welcome, ' + s.user.name); location.hash = '#/';
} catch (e) { toast(e.message); } };
window.checkout = async () => {
  if (!session()) { toast('Log in to place your order'); return location.hash = '#/login'; }
  try { const o = await api('/orders', { method: 'POST', body: JSON.stringify({ voucher: window.vch?.code, items: store.get('cart'),
    address: { name: $('#an').value, phone: $('#ap').value, line: $('#al').value, city: $('#ac').value, pincode: $('#az').value } }) });
    const done = () => { store.set('cart', []); location.hash = '#/done/' + o.order.id; };
    if (!o.rzp) return done();
    new Razorpay({ key: o.rzp.key, amount: o.rzp.amount, currency: 'INR', order_id: o.rzp.orderId, name: 'Jewells', theme: { color: '#0E2A25' },
      handler: async r => { try { await api('/orders/' + o.order.id + '/verify', { method: 'POST', body: JSON.stringify(r) }); done(); } catch (e) { toast(e.message); } } }).open();
  } catch (e) { toast(e.message); }
};

// ---------- Router: reads the URL hash and shows the matching page ----------
async function route() {
  window.vch = null;
  const [, page = 'home', arg] = location.hash.split('/');
  try { app.innerHTML = await (pages[page] || pages.home)(arg); } catch (e) { app.innerHTML = `<section><h2>Couldn't load this page</h2><p>${esc(e.message)}</p></section>`; }
  window.scrollTo(0, 0);
  if (page === 'c' || page === 't') {
    $(page === 'c' ? '#mt' : '#ty').value = arg;
    const load = async () => { const q = new URLSearchParams({ category: $('#mt').value, type: $('#ty').value, q: $('#q').value, max: $('#max').value, sort: $('#sort').value });
      const ps = await api('/products?' + q); $('#list').innerHTML = ps.length ? ps.map(card).join('') : '<p>No pieces match. Try changing the filters.</p>'; };
    ['q', 'max', 'sort', 'mt', 'ty'].forEach(i => $('#' + i).oninput = load); load();
  }
}
addEventListener('hashchange', route); counts(); route();
