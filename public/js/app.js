(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const inr = (n) => '₹' + n.toLocaleString('en-IN');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = { category: 'all', sort: '', q: '', products: [], cart: [] };
  try { state.cart = JSON.parse(localStorage.getItem('rangreza-cart') || '[]'); } catch { /* ignore */ }

  FX.marquee($('#marquee'), ['Banarasi', 'Bandhani', 'Chikankari', 'Zardozi', 'Phulkari', 'Ikat', 'Block Print', 'Gota Patti', 'Kantha', 'Mirror Work']);

  /* ---------- Categories ---------- */
  async function loadCategories() {
    const cats = await (await fetch('/api/categories')).json();
    $('#catGrid').innerHTML = cats.map((c, i) => `
      <button data-cat="${c.id}" class="group text-center reveal" style="--d:${i * 70}ms">
        <div class="arch aspect-[3/4] bg-sandal shadow-soft spot">
          <img src="${c.image}" alt="" loading="lazy" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
        </div>
        <p class="font-display text-xl mt-3 text-sindoor-deep">${esc(c.name)}</p>
        <p class="font-deva text-sm text-zari">${esc(c.hi)}</p>
      </button>`).join('');
    $('#chips').innerHTML = [{ id: 'all', name: 'All' }, ...cats].map((c) =>
      `<button class="chip" data-chip="${c.id}" aria-pressed="${c.id === 'all'}">${esc(c.name)}</button>`).join('');
    FX.observeReveals();
  }

  /* ---------- Product grid ---------- */
  const card = (p, i) => {
    const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    return `
    <article class="group reveal" style="--d:${(i % 4) * 70}ms" data-id="${p.id}">
      <div class="spot arch bg-sandal shadow-soft relative aspect-[3/4] transition-shadow duration-500 group-hover:shadow-lift" data-tilt="5">
        <img src="${p.image}" alt="${esc(p.name)}" loading="lazy" class="w-full h-full object-cover ${p.inStock ? '' : 'grayscale opacity-70'}" />
        ${!p.inStock ? `<span class="tag absolute top-14 left-1/2 -translate-x-1/2 z-[3] bg-kajal text-malmal">Sold out</span>` : p.tag ? `<span class="tag tag-${p.tag} absolute top-14 left-1/2 -translate-x-1/2 z-[3]">${p.tag}</span>` : ''}
        <button class="wish absolute top-5 right-5 z-[3] h-9 w-9 rounded-full bg-malmal/90 grid place-items-center text-sindoor hover:scale-110 transition" aria-label="Save ${esc(p.name)}" aria-pressed="false">♡</button>
        <button class="add absolute inset-x-4 bottom-4 z-[3] btn btn-primary !h-11 translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 max-md:translate-y-0 max-md:opacity-100 disabled:!bg-kajal/70 disabled:cursor-not-allowed" data-add="${p.id}" ${p.inStock ? '' : 'disabled'}>${p.inStock ? 'Add to bag' : 'Sold out'}</button>
      </div>
      <div class="mt-4 px-1">
        <p class="caption text-kajal/55">${esc(p.fabric || '')}${p.lowStock ? ` · <span class="text-kesar">Only ${p.lowStock} left</span>` : ''}</p>
        <h3 class="font-display text-xl leading-snug text-sindoor-deep mt-1">${esc(p.name)}</h3>
        <p class="mt-1 flex items-baseline gap-2 flex-wrap">
          <span class="font-display text-2xl text-sindoor font-semibold">${inr(p.price)}</span>
          ${off ? `<s class="text-sm text-kajal/45">${inr(p.mrp)}</s><span class="text-xs font-semibold text-mor">${off}% off</span>` : ''}
          <span class="ml-auto text-sm text-kajal/70">★ ${p.rating}</span>
        </p>
      </div>
    </article>`;
  };

  async function loadProducts() {
    const grid = $('#grid');
    grid.setAttribute('aria-busy', 'true');
    const params = new URLSearchParams({ category: state.category, sort: state.sort, q: state.q });
    state.products = await (await fetch('/api/products?' + params)).json();
    grid.innerHTML = state.products.length
      ? state.products.map(card).join('')
      : `<p class="col-span-full text-center py-16 font-display text-2xl text-kajal/60">Nothing matches that — try another word.</p>`;
    $('#resultInfo').textContent = `${state.products.length} piece${state.products.length === 1 ? '' : 's'}`;
    grid.removeAttribute('aria-busy');
    FX.observeReveals(grid);
  }

  const skeleton = () => { $('#grid').innerHTML = Array(8).fill('<div><div class="skeleton arch aspect-[3/4]"></div><div class="skeleton h-4 w-2/3 rounded mt-4"></div></div>').join(''); };

  function setCategory(id) {
    state.category = id;
    document.querySelectorAll('[data-chip]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.chip === id));
    loadProducts();
  }

  document.addEventListener('click', (e) => {
    const cat = e.target.closest('[data-cat]');
    if (cat) { setCategory(cat.dataset.cat); $('#shop').scrollIntoView({ behavior: 'smooth' }); return; }
    const chip = e.target.closest('[data-chip]');
    if (chip) setCategory(chip.dataset.chip);
    const add = e.target.closest('[data-add]');
    if (add) { addToCart(+add.dataset.add); }
    const wish = e.target.closest('.wish');
    if (wish) { const on = wish.getAttribute('aria-pressed') !== 'true'; wish.setAttribute('aria-pressed', on); wish.textContent = on ? '♥' : '♡'; }
    const q = e.target.closest('[data-qty]');
    if (q) changeQty(+q.dataset.id, +q.dataset.qty);
  });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; loadProducts(); });
  let t; $('#search').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); loadProducts(); }, 250); });

  /* ---------- Cart ---------- */
  const save = () => { try { localStorage.setItem('rangreza-cart', JSON.stringify(state.cart)); } catch { /* ignore */ } };
  const productById = (id) => state.products.find((p) => p.id === id) || state.known?.[id];
  state.known = {};

  function addToCart(id) {
    const p = productById(id); if (!p) return;
    state.known[id] = p;
    const line = state.cart.find((l) => l.id === id);
    if (line) { if (line.qty >= (p.maxQty || 1)) return toast(`Only ${p.maxQty} available`); line.qty++; } else state.cart.push({ id, qty: 1, name: p.name, price: p.price, image: p.image, fabric: p.fabric, max: p.maxQty });
    save(); renderCart(); openCart();
  }
  function changeQty(id, d) {
    const line = state.cart.find((l) => l.id === id); if (!line) return;
    if (d > 0 && line.max && line.qty >= line.max) return toast(`Only ${line.max} available`);
    line.qty += d; if (line.qty <= 0) state.cart = state.cart.filter((l) => l.id !== id);
    save(); renderCart();
  }
  function renderCart() {
    const n = state.cart.reduce((s, l) => s + l.qty, 0);
    $('#cartCount').textContent = n;
    $('#cartTotal').textContent = inr(state.cart.reduce((s, l) => s + l.qty * l.price, 0));
    $('#cartItems').innerHTML = state.cart.length ? state.cart.map((l) => `
      <li class="py-4 flex gap-4">
        <img src="${l.image}" alt="" class="w-20 h-24 object-cover rounded-xl" />
        <div class="flex-1">
          <p class="font-display text-lg leading-tight text-sindoor-deep">${esc(l.name)}</p>
          <p class="caption text-kajal/50 mt-1">${esc(l.fabric)}</p>
          <div class="mt-2 flex items-center justify-between">
            <div class="flex items-center gap-3 border border-zari/40 rounded-full px-1">
              <button class="h-8 w-8" data-id="${l.id}" data-qty="-1" aria-label="Decrease quantity">−</button>
              <span aria-live="polite">${l.qty}</span>
              <button class="h-8 w-8" data-id="${l.id}" data-qty="1" aria-label="Increase quantity">+</button>
            </div>
            <span class="font-display text-xl text-sindoor">${inr(l.price * l.qty)}</span>
          </div>
        </div>
      </li>`).join('') : `<li class="py-16 text-center font-display text-2xl text-kajal/50">Your bag is empty.<br/><span class="text-base font-sans">Let's fix that ✦</span></li>`;
  }
  function toast(msg) {
    const t = document.createElement('div'); t.textContent = msg; t.setAttribute('role', 'status');
    t.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] bg-kajal text-malmal px-5 py-3 rounded-full text-sm shadow-lift';
    document.body.append(t); setTimeout(() => t.remove(), 2200);
  }
  const drawer = $('#drawer'), scrim = $('#scrim');
  const openCart = () => { drawer.classList.add('open'); scrim.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); };
  const closeCart = () => { drawer.classList.remove('open'); scrim.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); };
  $('#cartBtn').addEventListener('click', openCart);
  $('#closeCart').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });
  /* ---------- Checkout ---------- */
  const dlg = $('#checkoutDlg'), form = $('#checkoutForm');
  let coupon = null, cfg = { freeShippingOver: 2999, shippingFee: 99 };
  fetch('/api/config').then((r) => r.json()).then((c) => { cfg = c; });
  const subtotal = () => state.cart.reduce((s, l) => s + l.qty * l.price, 0);
  function summary() {
    const sub = subtotal(), disc = coupon ? coupon.discount : 0, ship = sub - disc >= cfg.freeShippingOver ? 0 : cfg.shippingFee;
    $('#coSummary').innerHTML = `<div class="flex justify-between"><dt>Subtotal</dt><dd>${inr(sub)}</dd></div>` +
      (disc ? `<div class="flex justify-between text-mor"><dt>Offer ${esc(coupon.code)}</dt><dd>− ${inr(disc)}</dd></div>` : '') +
      `<div class="flex justify-between"><dt>Shipping</dt><dd>${ship ? inr(ship) : 'Free'}</dd></div>
       <div class="flex justify-between font-display text-2xl text-sindoor pt-1"><dt>Total</dt><dd>${inr(sub - disc + ship)}</dd></div>`;
  }
  $('#checkout').addEventListener('click', () => {
    if (!state.cart.length) return toast('Your bag is empty');
    closeCart(); coupon = null; $('#couponMsg').textContent = ''; $('#coError').textContent = '';
    form.classList.remove('hidden'); $('#coDone').classList.add('hidden'); summary(); dlg.showModal();
  });
  $('#coClose').addEventListener('click', () => dlg.close());
  $('#coOk').addEventListener('click', () => dlg.close());
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Something went wrong'); return j;
  }
  $('#applyCoupon').addEventListener('click', async () => {
    const code = form.coupon.value.trim(), msg = $('#couponMsg'); coupon = null;
    if (!code) { msg.textContent = ''; return summary(); }
    try { coupon = await post('/api/coupons/validate', { code, subtotal: subtotal() }); msg.className = 'text-sm h-4 text-mor'; msg.textContent = `${coupon.code} applied — you save ${inr(coupon.discount)}`; }
    catch (e) { msg.className = 'text-sm h-4 text-kesar'; msg.textContent = e.message; }
    summary();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form)), err = $('#coError'), btn = $('#placeOrder'); err.textContent = '';
    btn.disabled = true; btn.textContent = 'Placing…';
    try {
      const r = await post('/api/orders', {
        customer: { name: f.name, email: f.email, phone: f.phone, address: f.address, city: f.city, pincode: f.pincode },
        items: state.cart.map((l) => ({ id: l.id, qty: l.qty })),
        couponCode: coupon ? coupon.code : ((f.coupon || '').trim() || undefined), paymentMethod: f.pay,
      });
      state.cart = []; save(); renderCart(); form.reset(); form.classList.add('hidden');
      $('#coNumber').textContent = r.number; $('#coDone').classList.remove('hidden'); loadProducts();
    } catch (ex) { err.textContent = ex.message; }
    finally { btn.disabled = false; btn.textContent = 'Place order'; }
  });

  /* ---------- Newsletter + credits ---------- */
  $('#newsForm').addEventListener('submit', (e) => { e.preventDefault(); $('#newsMsg').textContent = 'Dhanyavaad! You\'re on the list ✦'; e.target.reset(); });
  $('#creditsBtn').addEventListener('click', async (e) => {
    const box = $('#credits'); box.classList.toggle('hidden');
    if (box.dataset.loaded) return; box.dataset.loaded = 1;
    const c = await (await fetch('/api/credits')).json();
    box.querySelector('ul').innerHTML = Object.values(c).map((x) =>
      `<li><a class="hover:text-haldi underline" href="${esc(x.page)}" target="_blank" rel="noopener">${esc(x.title.replace('File:', ''))}</a> — ${esc(x.author || 'Unknown')} (${esc(x.license || '')})</li>`).join('');
  });

  /* ---------- Init ---------- */
  FX.observeReveals();
  skeleton();
  renderCart();
  Promise.all([loadCategories(), loadProducts()]).catch(() => {
    $('#grid').innerHTML = '<p class="col-span-full text-center py-16">Could not load products. Is the server running?</p>';
  });
})();
