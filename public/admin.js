const $ = s => document.querySelector(s), app = $('#app'), inr = n => '₹' + n.toLocaleString('en-IN');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const session = JSON.parse(localStorage.getItem('session') || 'null');
if (session?.user.role !== 'admin') { alert('Please log in with an admin account'); location.href = '/#/login'; }
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token } });
  const d = await res.json(); if (!res.ok) throw new Error(d.error); return d;
}
const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
let images = [];

const tabs = {
  async Overview() {
    const r = await api('/admin/report'), max = Math.max(1, ...Object.values(r.byCategory));
    const stat = (l, v) => `<div class="stat">${l}<b>${v}</b></div>`;
    return `<div class="stats">${stat('Revenue', inr(r.revenue))}${stat('Orders', r.orders)}${stat('Customers', r.customers)}${stat('Products', r.products)}</div>
    <h2>Sales by category</h2>${Object.entries(r.byCategory).map(([c, v]) => `<p>${c} · ${inr(v)}</p><div class="bar" style="width:${v / max * 100}%"></div>`).join('') || '<p>No sales yet.</p>'}
    <br><h2>Sales by day</h2><div class="tbl"><table>${Object.entries(r.byDay).sort().reverse().map(([d, v]) => `<tr><td>${d}</td><td>${inr(v)}</td></tr>`).join('')}</table></div>`;
  },
  async Products() {
    const ps = await api('/products');
    return `<button class="btn" onclick="edit()">Add product</button><div id="form"></div><br><div class="tbl"><table><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr>
    ${ps.map(p => `<tr><td><img src="${p.images[0] || ''}" width="48" style="border-radius:6px"></td><td>${esc(p.name)}</td><td>${p.category}</td><td>${inr(p.price)}</td><td>${p.stock}</td>
    <td><button class="btn ghost" onclick='edit(${JSON.stringify(p).replace(/'/g, "&#39;")})'>Edit</button> <button class="btn ghost" onclick="del('${p.id}')">Delete</button></td></tr>`).join('')}</table></div>`;
  },
  async Orders() {
    const os = await api('/admin/orders');
    return `<div class="tbl"><table><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr>${os.map(o => `<tr><td>#${o.id.slice(-6)}<br><small>${new Date(o.createdAt).toLocaleDateString('en-IN')}</small></td>
    <td>${esc(o.user.name)}<br><small>${esc(o.shipCity)} ${esc(o.shipPincode)}</small></td><td>${o.items.map(i => esc(i.name) + ' × ' + i.qty).join('<br>')}</td><td>${inr(o.total)}</td>
    <td><select onchange="setStatus('${o.id}',this.value)">${STATUSES.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td>No orders yet.</td></tr>'}</table></div>`;
  },
  async Vouchers() {
    const vs = await api('/admin/vouchers');
    return `<div class="form" style="max-width:560px"><h2>New voucher</h2><input id="v-code" placeholder="Code, e.g. FESTIVE15"><input id="v-pct" type="number" placeholder="Discount %"><input id="v-min" type="number" placeholder="Minimum order (₹)"><button class="btn" onclick="addVoucher()">Create voucher</button></div>
    <br><div class="tbl"><table><tr><th>Code</th><th>Off</th><th>Minimum</th><th>For</th><th>Status</th><th></th></tr>${vs.map(v => `<tr><td>${esc(v.code)}</td><td>${v.percent}%</td><td>${inr(v.minTotal)}</td><td>${v.user ? esc(v.user.name) : 'Everyone'}</td><td>${v.used ? 'Used' : 'Active'}</td><td><button class="btn ghost" onclick="delVoucher(${v.id})">Delete</button></td></tr>`).join('')}</table></div>`;
  },
  async Customers() {
    const cs = await api('/admin/customers');
    return `<div class="tbl"><table><tr><th>Name</th><th>Email</th><th>Joined</th><th>Orders</th></tr>${cs.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${new Date(c.createdAt).toLocaleDateString('en-IN')}</td><td>${c._count.orders}</td></tr>`).join('')}</table></div>`;
  }
};

window.edit = (p = {}) => {
  images = [...(p.images || [])];
  $('#form').innerHTML = `<br><div class="form" style="max-width:560px"><h2>${p.id ? 'Edit product' : 'Add product'}</h2>
  <input id="f-name" placeholder="Name" value="${esc(p.name)}"><select id="f-category">${['gold', 'silver', 'diamond'].map(c => `<option ${c === p.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
  <select id="f-type">${['ring', 'necklace', 'earrings', 'bracelet'].map(c => `<option ${c === p.type ? 'selected' : ''}>${c}</option>`).join('')}</select>
  <input id="f-price" type="number" placeholder="Price (₹)" value="${p.price ?? ''}"><input id="f-purity" placeholder="Purity (22K, 925, VVS1)" value="${esc(p.purity)}">
  <input id="f-weight" placeholder="Weight" value="${esc(p.weight)}"><input id="f-stock" type="number" placeholder="Stock" value="${p.stock ?? 10}">
  <textarea id="f-description" rows="3" placeholder="Description" style="font:inherit;padding:.7rem;border:1px solid var(--mist);border-radius:10px">${esc(p.description)}</textarea>
  <label><input type="checkbox" id="f-featured" style="width:auto" ${p.featured ? 'checked' : ''}> Featured on homepage</label>
  <input type="file" accept="image/*" multiple onchange="upload(this.files)"><div class="thumbs" id="thumbs"></div>
  <button class="btn" onclick="save('${p.id || ''}')">${p.id ? 'Save changes' : 'Add product'}</button></div>`;
  thumbs(); $('#form').scrollIntoView({ behavior: 'smooth' });
};
const thumbs = () => $('#thumbs').innerHTML = images.map((u, i) => `<img src="${u}" title="Click to remove" onclick="images.splice(${i},1);thumbs()">`).join('');
window.upload = async files => { for (const f of files) {
  const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  try { images.push((await api('/admin/upload', { method: 'POST', body: JSON.stringify({ name: f.name, data }) })).url); thumbs(); toast('Image uploaded'); } catch (e) { toast(e.message); }
} };
window.save = async id => {
  const v = k => $('#f-' + k).value.trim(), body = { name: v('name'), category: v('category'), type: v('type'), price: v('price'), purity: v('purity'), weight: v('weight'), stock: v('stock'), description: v('description'), featured: $('#f-featured').checked, images };
  if (!body.name || !(+body.price > 0) || !images.length) return toast('Add a name, a price above 0 and at least one image');
  try { await api('/admin/products' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) }); toast(id ? 'Changes saved' : 'Product added'); show('Products'); } catch (e) { toast(e.message); }
};
window.del = async id => { if (!confirm('Delete this product?')) return; await api('/admin/products/' + id, { method: 'DELETE' }); toast('Product deleted'); show('Products'); };
window.addVoucher = async () => { try { await api('/admin/vouchers', { method: 'POST', body: JSON.stringify({ code: $('#v-code').value, percent: $('#v-pct').value, minTotal: $('#v-min').value }) }); toast('Voucher created'); show('Vouchers'); } catch (e) { toast(e.message); } };
window.delVoucher = async id => { await api('/admin/vouchers/' + id, { method: 'DELETE' }); toast('Voucher deleted'); show('Vouchers'); };
window.setStatus = async (id, status) => { await api(`/admin/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }); toast('Status updated to ' + status); };

async function show(name) {
  $('#tabs').innerHTML = Object.keys(tabs).map(t => `<button class="btn ghost ${t === name ? 'on' : ''}" onclick="show('${t}')">${t}</button>`).join('');
  try { app.innerHTML = `<section>${await tabs[name]()}</section>`; } catch (e) { app.innerHTML = `<section><h2>Couldn't load ${name}</h2><p>${esc(e.message)}</p></section>`; }
}
window.show = show; if (session?.user.role === 'admin') show('Overview');
