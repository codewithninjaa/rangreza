(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const day = (s) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const badge = (s) => `<span class="badge b-${esc(s)}">${esc(String(s).replace(/_/g, ' '))}</span>`;

  /* ---------------- API ---------------- */
  async function api(path, { method = 'GET', body } = {}) {
    const r = await fetch('/api/admin' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== '/login') { showLogin(); throw new Error('Session expired'); }
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  }
  function toast(msg, bad) {
    const t = document.createElement('div'); t.setAttribute('role', 'status');
    t.className = `px-4 py-3 rounded-xl shadow-soft text-sm ${bad ? 'bg-kesar text-white' : 'bg-kajal text-malmal'}`; t.textContent = msg;
    $('#toasts').append(t); setTimeout(() => t.remove(), 3200);
  }
  const attempt = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, true); } };

  /* ---------------- Dialog ---------------- */
  const dlg = $('#dlg');
  function openDialog(html, width = '34rem') { $('#dlgBody').innerHTML = html; dlg.style.width = `min(${width}, 94vw)`; if (!dlg.open) dlg.showModal(); }
  const closeDialog = () => dlg.open && dlg.close();
  const head = (title) => `<div class="flex items-center justify-between px-6 py-4 border-b border-zari/30 bg-sandal/50 rounded-t-[1.25rem]"><h2 class="font-display text-2xl text-sindoor">${title}</h2><button data-close class="h-9 w-9 rounded-full hover:bg-sandal" aria-label="Close">✕</button></div>`;
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) closeDialog(); });

  /* ---------------- Auth ---------------- */
  function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); closeDialog(); }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#loginErr').textContent = '';
    try { const me = await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); boot(me); }
    catch (ex) { $('#loginErr').textContent = ex.message; }
  });
  $('#logout').addEventListener('click', async () => { await api('/logout', { method: 'POST' }).catch(() => {}); showLogin(); });

  /* ---------------- Router ---------------- */
  const views = { dashboard, orders, inventory, shipping, customers, offers };
  let categories = [];
  async function route() {
    const name = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
    const fn = views[name] || dashboard;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === name));
    $('#view').innerHTML = '<div class="skeleton h-40 rounded-2xl"></div>';
    try { await fn(); } catch (e) { if (e.message !== 'Session expired') $('#view').innerHTML = `<p class="text-kesar">${esc(e.message)}</p>`; }
  }
  window.addEventListener('hashchange', route);
  async function boot(me) {
    $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#who').textContent = me.email;
    fetch('/api/config').then((r) => r.json()).then((c) => $('#ephemeralNote').classList.toggle('hidden', !c.ephemeralStorage)).catch(() => {});
    categories = await api('/categories'); route();
  }

  const title = (t, sub, actions = '') => `<div class="flex flex-wrap items-end justify-between gap-4 mb-6"><div><p class="caption text-mor">${esc(sub)}</p><h1 class="font-display text-4xl text-sindoor-deep">${esc(t)}</h1></div><div class="flex gap-2 flex-wrap">${actions}</div></div>`;
  const empty = (msg) => `<p class="p-10 text-center text-kajal/50">${esc(msg)}</p>`;

  /* ================= DASHBOARD ================= */
  async function dashboard() {
    const d = await api('/dashboard'), k = d.kpis;
    const tile = (label, val, sub, tone = '') => `<div class="card p-5 ${tone}"><p class="caption text-kajal/55">${label}</p><p class="font-display text-4xl mt-1 text-sindoor">${val}</p><p class="text-xs text-kajal/55 mt-1">${sub}</p></div>`;
    const maxRev = Math.max(1, ...d.daily.map((x) => x.revenue));
    $('#view').innerHTML = title('Dashboard', 'Overview') + `
      <div class="grid grid-cols-2 xl:grid-cols-4 gap-4">
        ${tile('Revenue', inr(k.revenue), `${inr(k.revenueToday)} today`)}
        ${tile('Orders', k.orders, `${k.pending} to fulfil · ${k.inTransit} in transit`)}
        ${tile('Customers', k.customers, 'registered at checkout')}
        ${tile('Stock value', inr(k.stockValue), `${k.lowStock} low · ${k.outOfStock} sold out`)}
      </div>
      <div class="grid lg:grid-cols-3 gap-4 mt-4">
        <section class="card p-5 lg:col-span-2"><h2 class="font-display text-2xl text-sindoor-deep">Last 7 days</h2>
          ${d.daily.length ? `<div class="flex items-end gap-3 h-44 mt-4">${d.daily.map((x) => `<div class="flex-1 flex flex-col items-center justify-end h-full gap-1" title="${inr(x.revenue)} · ${x.orders} orders">
            <span class="text-[.7rem] text-kajal/60">${inr(x.revenue)}</span><div class="w-full rounded-t-lg bg-gradient-to-t from-sindoor to-kesar" style="height:${Math.max(4, (x.revenue / maxRev) * 78)}%"></div>
            <span class="text-[.7rem] text-kajal/60">${esc(x.d.slice(5))}</span></div>`).join('')}</div>` : empty('No sales yet.')}
        </section>
        <section class="card p-5"><h2 class="font-display text-2xl text-sindoor-deep">Orders by status</h2>
          <ul class="mt-3 space-y-2">${d.byStatus.map((s) => `<li class="flex justify-between items-center">${badge(s.status)}<a class="font-medium hover:text-sindoor" href="#/orders?status=${esc(s.status)}">${s.n}</a></li>`).join('') || empty('No orders.')}</ul>
        </section>
      </div>
      <div class="grid lg:grid-cols-3 gap-4 mt-4">
        <section class="card p-5"><div class="flex justify-between items-center"><h2 class="font-display text-2xl text-sindoor-deep">Needs restocking</h2><a class="text-sm text-sindoor underline" href="#/inventory">All stock</a></div>
          <ul class="mt-3 divide-y divide-zari/20">${d.lowStock.map((p) => `<li class="flex items-center gap-3 py-2"><img src="${esc(p.image)}" alt="" class="h-10 w-8 rounded object-cover" /><div class="flex-1 min-w-0"><p class="text-sm truncate">${esc(p.name)}</p><p class="text-xs text-kajal/50">${esc(p.sku)}</p></div>${stockBadge(p)}</li>`).join('') || empty('All stocked up ✦')}</ul></section>
        <section class="card p-5"><h2 class="font-display text-2xl text-sindoor-deep">Best sellers</h2>
          <ul class="mt-3 divide-y divide-zari/20">${d.top.map((p) => `<li class="flex justify-between gap-3 py-2 text-sm"><span class="truncate">${esc(p.name)}</span><span class="text-kajal/60 whitespace-nowrap">${p.qty} sold · ${inr(p.revenue)}</span></li>`).join('') || empty('No sales yet.')}</ul></section>
        <section class="card p-5"><div class="flex justify-between items-center"><h2 class="font-display text-2xl text-sindoor-deep">Recent orders</h2><a class="text-sm text-sindoor underline" href="#/orders">All orders</a></div>
          <ul class="mt-3 divide-y divide-zari/20">${d.recent.map((o) => `<li class="py-2 flex items-center justify-between gap-2 text-sm cursor-pointer hover:text-sindoor" data-order="${o.id}"><span class="min-w-0"><span class="font-medium">${esc(o.number)}</span><br><span class="text-xs text-kajal/55">${esc(o.customer)} · ${inr(o.total)}</span></span>${badge(o.status)}</li>`).join('') || empty('No orders.')}</ul></section>
      </div>`;
  }
  const stockBadge = (p) => p.stock === 0 ? '<span class="badge b-out">Sold out</span>' : p.stock <= p.low_stock_threshold ? `<span class="badge b-low">${p.stock} left</span>` : `<span class="badge b-ok">${p.stock} in stock</span>`;

  /* ================= ORDERS ================= */
  const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
  async function orders() {
    const qs = new URLSearchParams((location.hash.split('?')[1]) || '');
    const status = qs.get('status') || '', q = qs.get('q') || '';
    const list = await api('/orders?' + new URLSearchParams({ status, q }));
    $('#view').innerHTML = title('Orders', 'Fulfilment') + `
      <div class="flex flex-wrap gap-2 mb-4 items-center">
        <button class="chip" data-status="" aria-pressed="${!status}">All</button>
        ${STATUSES.map((s) => `<button class="chip capitalize" data-status="${s}" aria-pressed="${status === s}">${s}</button>`).join('')}
        <input id="oq" class="inp !w-64 ml-auto" type="search" placeholder="Order no, name or email" value="${esc(q)}" />
      </div>
      <div class="card overflow-x-auto"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Shipment</th><th>Placed</th></tr></thead><tbody>
        ${list.map((o) => `<tr class="row" data-order="${o.id}"><td class="font-medium">${esc(o.number)}</td><td>${esc(o.customer)}<br><span class="text-xs text-kajal/50">${esc(o.ship_city)}</span></td><td>${o.items}</td><td>${inr(o.total)}<br><span class="text-xs text-kajal/50 uppercase">${esc(o.payment_method)}</span></td><td>${badge(o.status)}</td><td>${o.carrier ? `${esc(o.carrier)}<br><span class="text-xs text-kajal/50">${esc(o.tracking_no || '')}</span>` : '—'}</td><td class="whitespace-nowrap">${when(o.created_at)}</td></tr>`).join('')}
      </tbody></table>${list.length ? '' : empty('No orders match.')}</div>`;
    const go = (patch) => { const p = new URLSearchParams({ status, q, ...patch }); [...p].forEach(([k, v]) => !v && p.delete(k)); location.hash = '#/orders' + (p.toString() ? '?' + p : ''); };
    document.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => go({ status: b.dataset.status })));
    $('#oq').addEventListener('keydown', (e) => e.key === 'Enter' && go({ q: e.target.value.trim() }));
  }

  async function orderDialog(id) {
    const o = await api('/orders/' + id), s = o.shipment;
    const canShip = ['confirmed', 'packed'].includes(o.status) && !s, canUpdateShip = !!s && o.status === 'shipped';
    const actions = o.next.map((n) => n === 'cancelled'
      ? `<button class="btn btn-ghost btn-sm !text-kesar" data-set="cancelled">Cancel order</button>`
      : n === 'shipped' ? '' : `<button class="btn btn-primary btn-sm" data-set="${n}">Mark ${n}</button>`).join('');
    openDialog(head(`Order ${esc(o.number)}`) + `<div class="p-6 space-y-5 max-h-[78vh] overflow-y-auto" data-oid="${o.id}">
      <div class="flex flex-wrap items-center gap-3">${badge(o.status)}<span class="text-sm text-kajal/60">${when(o.created_at)} · ${esc(o.payment_method.toUpperCase())}</span><span class="ml-auto flex gap-2">${actions}</span></div>
      <div class="grid sm:grid-cols-2 gap-4 text-sm">
        <div><p class="caption text-kajal/55">Ship to</p><p class="mt-1">${esc(o.ship_name)}<br>${esc(o.ship_address)}<br>${esc(o.ship_city)} ${esc(o.ship_pincode)}<br>${esc(o.ship_phone)}</p></div>
        <div><p class="caption text-kajal/55">Customer</p><p class="mt-1">${esc(o.customer)}<br>${esc(o.email)}</p></div>
      </div>
      <table class="t card"><tbody>${o.items.map((i) => `<tr><td class="!pl-3"><img src="${esc(i.image)}" alt="" class="h-12 w-9 rounded object-cover"></td><td>${esc(i.name)}<br><span class="text-xs text-kajal/50">${esc(i.sku)}</span></td><td>× ${i.qty}</td><td class="text-right">${inr(i.price * i.qty)}</td></tr>`).join('')}
        <tr><td colspan="3" class="text-right text-kajal/60">Subtotal</td><td class="text-right">${inr(o.subtotal)}</td></tr>
        ${o.discount ? `<tr><td colspan="3" class="text-right text-mor">Offer ${esc(o.offer_code)}</td><td class="text-right text-mor">− ${inr(o.discount)}</td></tr>` : ''}
        <tr><td colspan="3" class="text-right text-kajal/60">Shipping</td><td class="text-right">${o.shipping_fee ? inr(o.shipping_fee) : 'Free'}</td></tr>
        <tr><td colspan="3" class="text-right font-medium">Total</td><td class="text-right font-display text-xl text-sindoor">${inr(o.total)}</td></tr></tbody></table>
      ${canShip || canUpdateShip ? shipForm(s, canShip) : s ? `<p class="text-sm">Shipped via <b>${esc(s.carrier)}</b> · ${esc(s.tracking_no || 'no tracking')} · ${badge(s.status)}</p>` : ''}
      <div><p class="caption text-kajal/55 mb-2">Timeline</p><ol class="border-l border-zari/50 ml-1 space-y-2">${o.events.map((e) => `<li class="pl-4 relative text-sm"><i class="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-sindoor"></i>${badge(e.status)} <span class="text-kajal/60">${when(e.created_at)}</span>${e.note ? ` — ${esc(e.note)}` : ''}</li>`).join('')}</ol></div>
    </div>`, '40rem');
  }
  const SHIP_STATUS = ['label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'returned'];
  const shipForm = (s, isNew) => `<form data-shipform class="card p-4 grid sm:grid-cols-2 gap-3 bg-sandal/30">
    <p class="caption text-mor sm:col-span-2">${isNew ? 'Create shipment & dispatch' : 'Update shipment'}</p>
    <label class="lbl">Carrier<select class="inp" name="carrier">${['Delhivery', 'Blue Dart', 'DTDC', 'India Post', 'Ecom Express', 'Xpressbees'].map((c) => `<option ${s?.carrier === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="lbl">Tracking no.<input class="inp" name="tracking_no" value="${esc(s?.tracking_no || '')}" maxlength="40"></label>
    <label class="lbl">Status<select class="inp" name="status">${SHIP_STATUS.map((x) => `<option value="${x}" ${(s?.status || 'picked_up') === x ? 'selected' : ''}>${x.replace(/_/g, ' ')}</option>`).join('')}</select></label>
    <label class="lbl">Expected delivery<input class="inp" type="date" name="eta" value="${esc(s?.eta || '')}"></label>
    <button class="btn btn-primary btn-sm sm:col-span-2" type="submit">${isNew ? 'Dispatch order' : 'Save shipment'}</button></form>`;

  /* ================= INVENTORY ================= */
  async function inventory() {
    const qs = new URLSearchParams((location.hash.split('?')[1]) || '');
    const f = { q: qs.get('q') || '', category: qs.get('category') || '', stock: qs.get('stock') || '' };
    const list = await api('/products?' + new URLSearchParams(f));
    $('#view').innerHTML = title('Inventory', 'Stock & listings', '<button class="btn btn-primary btn-sm" data-product="new">+ Add product</button>') + `
      <div class="flex flex-wrap gap-3 mb-4">
        <input id="pq" class="inp !w-64" type="search" placeholder="Search name or SKU" value="${esc(f.q)}" />
        <select id="pc" class="inp !w-48"><option value="">All categories</option>${categories.map((c) => `<option value="${c.id}" ${f.category === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select id="ps" class="inp !w-44"><option value="">Any stock level</option><option value="low" ${f.stock === 'low' ? 'selected' : ''}>Low stock</option><option value="out" ${f.stock === 'out' ? 'selected' : ''}>Sold out</option></select>
      </div>
      <div class="card overflow-x-auto"><table class="t"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Listed</th><th></th></tr></thead><tbody>
      ${list.map((p) => `<tr class="${p.active ? '' : 'opacity-50'}"><td><div class="flex items-center gap-3"><img src="${esc(p.image)}" alt="" class="h-12 w-9 rounded object-cover"><div><p class="font-medium">${esc(p.name)}</p><p class="text-xs text-kajal/50">${esc(p.sku)}</p></div></div></td>
        <td>${esc(p.category_name)}</td><td>${inr(p.price)}${p.mrp > p.price ? `<br><s class="text-xs text-kajal/45">${inr(p.mrp)}</s>` : ''}</td>
        <td>${stockBadge(p)}</td>
        <td><label class="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" data-toggle="${p.id}" ${p.active ? 'checked' : ''}><span class="text-xs">${p.active ? 'Live' : 'Hidden'}</span></label></td>
        <td class="whitespace-nowrap text-right"><button class="btn btn-ghost btn-sm" data-stock="${p.id}" data-name="${esc(p.name)}">± Stock</button> <button class="btn btn-ghost btn-sm" data-product="${p.id}">Edit</button></td></tr>`).join('')}
      </tbody></table>${list.length ? '' : empty('No products match.')}</div>`;
    const go = () => { const p = new URLSearchParams({ q: $('#pq').value.trim(), category: $('#pc').value, stock: $('#ps').value }); [...p].forEach(([k, v]) => !v && p.delete(k)); location.hash = '#/inventory' + (p.toString() ? '?' + p : ''); };
    $('#pq').addEventListener('keydown', (e) => e.key === 'Enter' && go()); $('#pc').addEventListener('change', go); $('#ps').addEventListener('change', go);
    window.__products = Object.fromEntries(list.map((p) => [p.id, p]));
  }

  async function stockDialog(id, name) {
    const moves = await api(`/products/${id}/movements`);
    openDialog(head('Adjust stock') + `<div class="p-6 space-y-4"><p class="font-display text-xl">${esc(name)}</p>
      <form data-stockform="${id}" class="grid sm:grid-cols-3 gap-3 items-end">
        <label class="lbl">Change (+/−)<input class="inp" name="delta" type="number" step="1" required placeholder="+10 or -2"></label>
        <label class="lbl">Reason<select class="inp" name="reason"><option value="restock">Restock received</option><option value="return">Customer return</option><option value="damaged">Damaged / lost</option><option value="correction">Count correction</option></select></label>
        <label class="lbl">Note<input class="inp" name="note" maxlength="200"></label>
        <button class="btn btn-primary btn-sm sm:col-span-3" type="submit">Save adjustment</button></form>
      <div><p class="caption text-kajal/55 mb-2">Recent movements</p><ul class="text-sm divide-y divide-zari/20 max-h-52 overflow-y-auto">${moves.map((m) => `<li class="py-1.5 flex justify-between gap-3"><span><b class="${m.delta > 0 ? 'text-mor' : 'text-kesar'}">${m.delta > 0 ? '+' : ''}${m.delta}</b> <span class="capitalize">${esc(m.reason.replace(/_/g, ' '))}</span>${m.ref ? ` · ${esc(m.ref)}` : ''}${m.note ? ` — ${esc(m.note)}` : ''}</span><span class="text-kajal/50 whitespace-nowrap">${when(m.created_at)}</span></li>`).join('') || '<li class="py-2 text-kajal/50">No movements.</li>'}</ul></div></div>`);
  }

  function productDialog(id) {
    const p = id === 'new' ? { sku: '', name: '', category_id: categories[0]?.id, fabric: '', image: '', price: '', mrp: '', stock: 0, low_stock_threshold: 5, tag: '' } : window.__products[id];
    openDialog(head(id === 'new' ? 'Add product' : 'Edit product') + `<form data-productform="${id}" class="p-6 grid sm:grid-cols-2 gap-3 max-h-[78vh] overflow-y-auto">
      <label class="lbl sm:col-span-2">Name<input class="inp" name="name" required value="${esc(p.name)}"></label>
      <label class="lbl">SKU<input class="inp uppercase" name="sku" required pattern="[A-Za-z0-9_-]{3,32}" value="${esc(p.sku)}"></label>
      <label class="lbl">Category<select class="inp" name="category_id">${categories.map((c) => `<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="lbl">Selling price (₹)<input class="inp" name="price" type="number" min="0" required value="${esc(p.price)}"></label>
      <label class="lbl">MRP (₹)<input class="inp" name="mrp" type="number" min="0" required value="${esc(p.mrp)}"></label>
      ${id === 'new' ? `<label class="lbl">Opening stock<input class="inp" name="stock" type="number" min="0" value="0"></label>` : `<p class="lbl self-end pb-2">Current stock: <b>${p.stock}</b> <span class="text-xs">(use ± Stock to change)</span></p>`}
      <label class="lbl">Low-stock alert at<input class="inp" name="low_stock_threshold" type="number" min="0" value="${esc(p.low_stock_threshold)}"></label>
      <label class="lbl">Fabric<input class="inp" name="fabric" value="${esc(p.fabric)}"></label>
      <label class="lbl">Badge<select class="inp" name="tag">${['', 'new', 'sale', 'bestseller'].map((t) => `<option value="${t}" ${(p.tag || '') === t ? 'selected' : ''}>${t || 'None'}</option>`).join('')}</select></label>
      <label class="lbl sm:col-span-2">Image path or URL<input class="inp" name="image" value="${esc(p.image)}" placeholder="/images/saree-banarasi.jpg"></label>
      <button class="btn btn-primary sm:col-span-2" type="submit">${id === 'new' ? 'Create product' : 'Save changes'}</button></form>`);
  }

  /* ================= SHIPPING ================= */
  async function shipping() {
    const [ready, ships] = await Promise.all([api('/ready-to-ship'), api('/shipments')]);
    $('#view').innerHTML = title('Shipping', 'Dispatch & tracking') + `
      <section class="card mb-6"><div class="p-5 pb-2"><h2 class="font-display text-2xl text-sindoor-deep">Ready to ship <span class="text-base text-kajal/50">(${ready.length})</span></h2></div>
        <div class="overflow-x-auto"><table class="t"><thead><tr><th>Order</th><th>Ship to</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
        ${ready.map((o) => `<tr><td class="font-medium">${esc(o.number)}</td><td>${esc(o.ship_name)}<br><span class="text-xs text-kajal/50">${esc(o.ship_city)} ${esc(o.ship_pincode)}</span></td><td>${inr(o.total)}</td><td>${badge(o.status)}</td><td class="text-right"><button class="btn btn-primary btn-sm" data-order="${o.id}">Dispatch</button></td></tr>`).join('')}
        </tbody></table>${ready.length ? '' : empty('Nothing waiting. Confirm orders to see them here.')}</div></section>
      <section class="card"><div class="p-5 pb-2"><h2 class="font-display text-2xl text-sindoor-deep">Shipments</h2></div>
        <div class="overflow-x-auto"><table class="t"><thead><tr><th>Order</th><th>Carrier</th><th>Tracking</th><th>Destination</th><th>Status</th><th>ETA</th><th>Shipped</th></tr></thead><tbody>
        ${ships.map((s) => `<tr class="row" data-order="${s.order_id}"><td class="font-medium">${esc(s.number)}</td><td>${esc(s.carrier)}</td><td>${esc(s.tracking_no || '—')}</td><td>${esc(s.ship_city)} ${esc(s.ship_pincode)}</td><td>${badge(s.status)}</td><td>${day(s.eta)}</td><td>${when(s.shipped_at)}</td></tr>`).join('')}
        </tbody></table>${ships.length ? '' : empty('No shipments yet.')}</div></section>`;
  }

  /* ================= CUSTOMERS ================= */
  async function customers() {
    const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
    const list = await api('/customers?' + new URLSearchParams({ q }));
    $('#view').innerHTML = title('Customers', 'People') + `
      <input id="cq" class="inp !w-72 mb-4" type="search" placeholder="Search name, email, phone" value="${esc(q)}" />
      <div class="card overflow-x-auto"><table class="t"><thead><tr><th>Customer</th><th>Contact</th><th>City</th><th>Orders</th><th>Spent</th><th>Last order</th></tr></thead><tbody>
      ${list.map((c) => `<tr class="row ${c.blocked ? 'opacity-60' : ''}" data-customer="${c.id}"><td class="font-medium">${esc(c.name)} ${c.blocked ? '<span class="badge b-out">Blocked</span>' : ''}</td><td>${esc(c.email)}<br><span class="text-xs text-kajal/50">${esc(c.phone)}</span></td><td>${esc(c.city)}</td><td>${c.orders}</td><td>${inr(c.spent)}</td><td>${when(c.last_order)}</td></tr>`).join('')}
      </tbody></table>${list.length ? '' : empty('No customers yet.')}</div>`;
    $('#cq').addEventListener('keydown', (e) => e.key === 'Enter' && (location.hash = '#/customers' + (e.target.value.trim() ? '?q=' + encodeURIComponent(e.target.value.trim()) : '')));
  }
  async function customerDialog(id) {
    const c = await api('/customers/' + id);
    openDialog(head(esc(c.name)) + `<div class="p-6 space-y-4 text-sm">
      <p>${esc(c.email)} · ${esc(c.phone)}<br>${esc(c.address)}, ${esc(c.city)} ${esc(c.pincode)}<br><span class="text-kajal/50">Customer since ${when(c.created_at)}</span></p>
      <ul class="divide-y divide-zari/20 card">${c.orders.map((o) => `<li class="px-4 py-2 flex justify-between items-center cursor-pointer hover:bg-malmal" data-order="${o.id}"><span class="font-medium">${esc(o.number)}</span><span>${inr(o.total)}</span>${badge(o.status)}</li>`).join('') || '<li class="p-4 text-kajal/50">No orders.</li>'}</ul>
      <button class="btn ${c.blocked ? 'btn-primary' : 'btn-ghost !text-kesar'} btn-sm" data-block="${c.id}" data-blocked="${c.blocked ? 0 : 1}">${c.blocked ? 'Unblock customer' : 'Block from ordering'}</button></div>`);
  }

  /* ================= OFFERS ================= */
  async function offers() {
    const list = await api('/offers'), today = new Date().toISOString().slice(0, 10);
    window.__offers = Object.fromEntries(list.map((o) => [o.id, o]));
    const state = (o) => !o.active ? ['off', 'Inactive'] : o.ends_at && o.ends_at < today ? ['out', 'Expired'] : o.starts_at && o.starts_at > today ? ['low', 'Scheduled'] : o.usage_limit != null && o.used_count >= o.usage_limit ? ['out', 'Used up'] : ['ok', 'Live'];
    $('#view').innerHTML = title('Offers', 'Promotions', '<button class="btn btn-primary btn-sm" data-offer="new">+ New offer</button>') + `
      <div class="card overflow-x-auto"><table class="t"><thead><tr><th>Code</th><th>Discount</th><th>Min order</th><th>Valid</th><th>Used</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((o) => { const [cls, txt] = state(o); return `<tr><td><b>${esc(o.code)}</b><br><span class="text-xs text-kajal/50">${esc(o.description || '')}</span></td>
        <td>${o.type === 'percent' ? o.value + '%' : inr(o.value)}${o.max_discount ? `<br><span class="text-xs text-kajal/50">max ${inr(o.max_discount)}</span>` : ''}</td><td>${inr(o.min_order)}</td>
        <td class="text-xs">${o.starts_at ? day(o.starts_at) : 'Now'} → ${o.ends_at ? day(o.ends_at) : 'No end'}</td><td>${o.used_count}${o.usage_limit != null ? ' / ' + o.usage_limit : ''}</td>
        <td><span class="badge b-${cls}">${txt}</span></td><td class="text-right whitespace-nowrap"><button class="btn btn-ghost btn-sm" data-offer="${o.id}">Edit</button> <button class="btn btn-ghost btn-sm !text-kesar" data-deloffer="${o.id}">${o.used_count ? 'Deactivate' : 'Delete'}</button></td></tr>`; }).join('')}
      </tbody></table>${list.length ? '' : empty('No offers yet.')}</div>`;
  }
  function offerDialog(id) {
    const o = id === 'new' ? { code: '', description: '', type: 'percent', value: 10, min_order: 0, max_discount: '', starts_at: '', ends_at: '', usage_limit: '', active: 1 } : window.__offers[id];
    openDialog(head(id === 'new' ? 'New offer' : 'Edit offer') + `<form data-offerform="${id}" class="p-6 grid sm:grid-cols-2 gap-3">
      <label class="lbl">Code<input class="inp uppercase" name="code" required pattern="[A-Za-z0-9]{3,20}" value="${esc(o.code)}"></label>
      <label class="lbl">Description<input class="inp" name="description" maxlength="120" value="${esc(o.description)}"></label>
      <label class="lbl">Type<select class="inp" name="type"><option value="percent" ${o.type === 'percent' ? 'selected' : ''}>Percent off</option><option value="flat" ${o.type === 'flat' ? 'selected' : ''}>Flat ₹ off</option></select></label>
      <label class="lbl">Value<input class="inp" name="value" type="number" min="1" required value="${esc(o.value)}"></label>
      <label class="lbl">Minimum order (₹)<input class="inp" name="min_order" type="number" min="0" value="${esc(o.min_order)}"></label>
      <label class="lbl">Max discount (₹, optional)<input class="inp" name="max_discount" type="number" min="0" value="${esc(o.max_discount ?? '')}"></label>
      <label class="lbl">Starts<input class="inp" name="starts_at" type="date" value="${esc(o.starts_at || '')}"></label>
      <label class="lbl">Ends<input class="inp" name="ends_at" type="date" value="${esc(o.ends_at || '')}"></label>
      <label class="lbl">Usage limit (optional)<input class="inp" name="usage_limit" type="number" min="1" value="${esc(o.usage_limit ?? '')}"></label>
      <label class="lbl flex items-center gap-2 self-end pb-2"><input type="checkbox" name="active" ${o.active ? 'checked' : ''}> Active</label>
      <button class="btn btn-primary sm:col-span-2" type="submit">${id === 'new' ? 'Create offer' : 'Save offer'}</button></form>`);
  }

  /* ---------------- Delegated events ---------------- */
  const refresh = () => route();
  document.addEventListener('click', (e) => {
    const t = e.target;
    const order = t.closest('[data-order]'); if (order) return attempt(() => orderDialog(order.dataset.order));
    const cust = t.closest('[data-customer]'); if (cust) return attempt(() => customerDialog(cust.dataset.customer));
    const prod = t.closest('[data-product]'); if (prod) return productDialog(prod.dataset.product);
    const stk = t.closest('[data-stock]'); if (stk) return attempt(() => stockDialog(stk.dataset.stock, stk.dataset.name));
    const off = t.closest('[data-offer]'); if (off) return offerDialog(off.dataset.offer);
    const del = t.closest('[data-deloffer]'); if (del) return attempt(async () => {
      const o = window.__offers[del.dataset.deloffer];
      if (!confirm(o.used_count ? `Deactivate ${o.code}? It has been used, so it will be kept for records.` : `Delete ${o.code}?`)) return;
      await api('/offers/' + o.id, { method: 'DELETE' }); toast('Offer updated'); refresh();
    });
    const set = t.closest('[data-set]'); if (set) return attempt(async () => {
      const id = set.closest('[data-oid]').dataset.oid, st = set.dataset.set;
      if (st === 'cancelled' && !confirm('Cancel this order? Stock will be returned to inventory.')) return;
      await api(`/orders/${id}/status`, { method: 'POST', body: { status: st } }); toast(`Order marked ${st}`); await orderDialog(id); refresh();
    });
    const blk = t.closest('[data-block]'); if (blk) return attempt(async () => {
      await api(`/customers/${blk.dataset.block}/block`, { method: 'PUT', body: { blocked: blk.dataset.blocked === '1' } }); toast('Customer updated'); closeDialog(); refresh();
    });
  });
  document.addEventListener('change', (e) => {
    const tg = e.target.closest('[data-toggle]');
    if (tg) attempt(async () => { await api('/products/' + tg.dataset.toggle, { method: 'PUT', body: { active: tg.checked } }); toast(tg.checked ? 'Product is live' : 'Product hidden from store'); refresh(); });
  });
  document.addEventListener('submit', (e) => {
    const f = e.target, data = Object.fromEntries(new FormData(f));
    if (f.matches('[data-shipform]')) { e.preventDefault(); return attempt(async () => {
      const id = f.closest('[data-oid]').dataset.oid; await api(`/orders/${id}/shipment`, { method: 'PUT', body: data }); toast('Shipment saved'); await orderDialog(id); refresh(); }); }
    if (f.matches('[data-stockform]')) { e.preventDefault(); return attempt(async () => {
      await api(`/products/${f.dataset.stockform}/stock`, { method: 'POST', body: { ...data, delta: Number(data.delta) } }); toast('Stock updated'); closeDialog(); refresh(); }); }
    if (f.matches('[data-productform]')) { e.preventDefault(); return attempt(async () => {
      const id = f.dataset.productform, body = { ...data, price: Number(data.price), mrp: Number(data.mrp), low_stock_threshold: Number(data.low_stock_threshold), stock: Number(data.stock || 0) };
      await api(id === 'new' ? '/products' : '/products/' + id, { method: id === 'new' ? 'POST' : 'PUT', body }); toast('Product saved'); closeDialog(); refresh(); }); }
    if (f.matches('[data-offerform]')) { e.preventDefault(); return attempt(async () => {
      const id = f.dataset.offerform, body = { ...data, active: f.active.checked };
      await api(id === 'new' ? '/offers' : '/offers/' + id, { method: id === 'new' ? 'POST' : 'PUT', body }); toast('Offer saved'); closeDialog(); refresh(); }); }
  });

  /* ---------------- Start ---------------- */
  api('/me').then(boot).catch(() => showLogin());
})();
