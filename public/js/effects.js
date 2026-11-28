/* Small, dependency-free versions of ReactBits-style effects. All skip when reduced motion is on. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // SplitText: wrap each word so CSS can stagger it in. Keeps inline elements (<em>) intact.
  function splitText(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part.trim()) { frag.append(part); return; }
            const w = document.createElement('span'); w.className = 'split-word';
            const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
            w.append(inner); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  }
  document.querySelectorAll('[data-split]').forEach(splitText);

  // Scroll reveal (call again after injecting new .reveal nodes)
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  const observeReveals = (root = document) => root.querySelectorAll('.reveal:not(.in)').forEach((el) => io.observe(el));

  // CountUp
  const countIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    countIO.unobserve(e.target);
    const el = e.target, end = +el.dataset.count, suf = el.dataset.suffix || '';
    if (reduce) { el.textContent = end + suf; return; }
    const t0 = performance.now(), dur = 1600;
    const tick = (t) => {
      const p = Math.min((t - t0) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(end * eased) + suf;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  document.querySelectorAll('[data-count]').forEach((el) => countIO.observe(el));

  // Marquee: duplicate the track once so the loop is seamless
  function marquee(el, words) {
    const track = () => {
      const d = document.createElement('div'); d.className = 'marquee-track'; d.setAttribute('aria-hidden', 'true');
      d.innerHTML = words.map((w) => `<span class="font-display text-2xl italic">${w}</span><span class="text-haldi">✦</span>`).join('');
      return d;
    };
    el.append(track(), track());
    el.firstChild.removeAttribute('aria-hidden');
  }

  // Spotlight + Tilt: delegated, so they work for cards rendered later.
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine && !reduce) {
    document.addEventListener('pointermove', (e) => {
      const spot = e.target.closest?.('.spot');
      if (spot) {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty('--mx', `${e.clientX - r.left}px`);
        spot.style.setProperty('--my', `${e.clientY - r.top}px`);
      }
      const tilt = e.target.closest?.('[data-tilt]');
      if (tilt) {
        const r = tilt.getBoundingClientRect(), max = +tilt.dataset.tilt || 6;
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        tilt.style.transform = `perspective(800px) rotateY(${x * max * 2}deg) rotateX(${-y * max * 2}deg)`;
      }
      const mag = e.target.closest?.('[data-magnet]');
      if (mag) {
        const r = mag.getBoundingClientRect();
        mag.style.transform = `translate(${(e.clientX - (r.left + r.width / 2)) * .18}px, ${(e.clientY - (r.top + r.height / 2)) * .3}px)`;
      }
    });
    document.addEventListener('pointerout', (e) => {
      const t = e.target.closest?.('[data-tilt],[data-magnet]');
      if (t && !t.contains(e.relatedTarget)) t.style.transform = '';
    });
  }

  window.FX = { observeReveals, marquee };
})();
