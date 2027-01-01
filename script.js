const $ = (s) => document.querySelector(s);

// Menu
const burger = $('.burger'), nav = $('.bar nav'), services = $('.bar details');
const toggle = (open) => { if (open) services.open = false; nav.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); };
burger.addEventListener('click', () => toggle(!nav.classList.contains('open')));
document.addEventListener('click', (e) => { if (!services.contains(e.target) && !burger.contains(e.target)) services.open = false; });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (services.open) { services.open = false; services.firstElementChild.focus(); }
  else if (nav.classList.contains('open')) { toggle(false); burger.focus(); }
});

// `shown` resolves when the page loader goes; the script at the top of the page sets it

// Blocks fade up once as they scroll in. Whatever is already on screen stays put, so nothing flashes
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
    seen.unobserve(target);
    target.style.transitionDelay = `${Math.min(i, 5) * 0.08}s`;
    target.classList.add('seen');
  }), { rootMargin: '0px 0px -10%' });
  document.querySelectorAll(`.head, .railhead, .say p, :is(.split, .duo) > .stackv:not(.panel, :has(.photo)),
    :is(.points, .why, .steps, .offices, .rules) > li, .roles > *, .cols > *,
    .photo:not(.faces *), .map, .panel, .offer, .count, .rail, .faces, .belt, .cta .stackv`).forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add('reveal');
    seen.observe(el);
  });

  // "How it works": the cards play one at a time, each once it is on screen and the one before has finished.
  // Stacked on phones and tablets, each plays as soon as it appears.
  // After that, hovering a card highlights it and plays its step again
  const steps = $('.steps');
  if (steps) {
    const cards = [...steps.children];
    const parts = (li) => li.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);
    const stacked = matchMedia('(max-width: 960px)');
    let next = 0, reached = -1, busy = false;
    const run = () => {
      if (busy || next > reached) return;
      const li = cards[next++];
      li.classList.add('go');
      busy = !stacked.matches && li.getBoundingClientRect().bottom > 0; // no waiting for a card already scrolled past
      if (busy) Promise.allSettled(parts(li).map((a) => a.finished)).then(() => { busy = false; run(); });
      else run();
    };
    const cue = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) reached = Math.max(reached, cards.indexOf(e.target)); });
      run();
    }, { rootMargin: '0px 0px -25%' });
    steps.classList.add('cued');
    cards.forEach((li) => {
      shown.then(() => cue.observe(li));
      li.addEventListener('pointerenter', () => {
        if (busy || next < cards.length) return;
        li.classList.add('on');
        const start = Math.min(...parts(li).map((a) => a.effect.getTiming().delay));
        parts(li).forEach((a) => { a.play(); a.currentTime = start; });
      });
      li.addEventListener('pointerleave', () => li.classList.remove('on'));
    });
  }

  // Home banner: a new photo every 5 seconds, counted from when the loader goes
  const slides = [...document.querySelectorAll('.hero.tall > img')];
  let now = 0;
  if (slides.length) shown.then(() => setInterval(() => {
    const next = (now + 1) % slides.length;
    if (document.hidden || !slides[next].complete) return;
    slides[now].classList.remove('on');
    slides[now = next].classList.add('on');
  }, 5000));

  // A second set of cards follows the first, so a row can jump back unseen and never runs out
  const twice = (rail) => {
    const cards = [...rail.children];
    rail.append(...cards.map((c) => { const copy = c.cloneNode(true); copy.ariaHidden = true; copy.tabIndex = -1; return copy; }));
    const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
    return { step, lap: () => step() * cards.length };
  };

  // Reviews: slide on by one card, 5 seconds after they last moved. Pointing at them or tabbing into them holds them still
  const quotes = $('#quotes');
  if (quotes) {
    const { step, lap } = twice(quotes);
    let timer;
    const wait = () => { clearTimeout(timer); timer = setTimeout(slide, 5000); };
    const slide = () => {
      wait();
      if (document.hidden || $('dialog[open]') || quotes.closest('.sec').matches(':hover, :has(:focus-visible)')) return;
      if (quotes.scrollLeft > lap() - 2) quotes.scrollTo({ left: quotes.scrollLeft - lap(), behavior: 'instant' });
      quotes.scrollBy({ left: step(), behavior: 'smooth' });
    };
    quotes.addEventListener('scroll', wait);
    shown.then(wait);
  }

  // Gallery: drifts along all the time. Pointing at it, tabbing into it or opening a photo holds it still;
  // after a swipe or an arrow it carries on from there
  const shots = $('#shots');
  if (shots) {
    const SPEED = 40; // pixels a second
    const { lap } = twice(shots), sec = shots.closest('.sec'), mouse = matchMedia('(hover: hover)');
    let at = 0, last = 0, held = 0, frame;
    shots.style.scrollSnapType = 'none'; // snapping would fight the drift
    const drift = (now) => {
      frame = requestAnimationFrame(drift);
      const gone = Math.min(now - last, 100);
      last = now;
      if (now < held || $('dialog[open]') || sec.matches(':has(:focus-visible)') || (mouse.matches && sec.matches(':has(.rail:hover, .arrows:hover)'))) { at = shots.scrollLeft; return; }
      at = (at + SPEED * gone / 1000) % lap(); // kept here, as browsers round scrollLeft
      shots.scrollTo({ left: at, behavior: 'instant' });
    };
    const hold = (ms) => { held = Math.max(held, performance.now() + ms); };
    ['pointerdown', 'wheel'].forEach((e) => sec.addEventListener(e, () => hold(2000), { passive: true }));
    shots.addEventListener('scroll', () => { if (performance.now() < held) hold(1000); });
    shown.then(() => new IntersectionObserver((seen) => {
      cancelAnimationFrame(frame);
      if (seen.at(-1).isIntersecting) frame = requestAnimationFrame(drift);
    }).observe(shots));
  }

  // Openings count up from zero the first time they are seen, and always end on the exact text in the page
  const counts = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach(({ target }) => {
    counts.unobserve(target);
    const text = target.textContent, total = Number(text.replace(/,/g, '')), start = performance.now() + 350; // waits for the row to fade in
    const step = (now) => {
      const t = Math.min(Math.max((now - start) / 1800, 0), 1);
      target.textContent = t < 1 ? Math.round(total * (1 - (1 - t) ** 4)).toLocaleString('en-US') : text;
      if (t < 1) requestAnimationFrame(step);
    };
    step(start);
  }), { rootMargin: '0px 0px -10%' });
  document.querySelectorAll('.rules strong').forEach((el) => shown.then(() => counts.observe(el)));
}

// Rails scroll by one item
document.querySelectorAll('[data-rail]').forEach((b) => b.addEventListener('click', () => {
  const rail = document.getElementById(b.dataset.rail);
  rail.scrollBy({ left: b.dataset.dir * (rail.firstElementChild.offsetWidth + 20) });
}));

// Gallery opens full size
$('.shots')?.addEventListener('click', (e) => {
  const img = e.target.closest('button')?.querySelector('img');
  if (!img) return;
  const view = $('#photo img');
  view.src = img.src; view.alt = img.alt;
  $('#photo').showModal();
});

// Event cards open their details; so does a link from elsewhere, such as training.html#internship
document.querySelectorAll('.sheet').forEach((sheet) => {
  document.querySelectorAll(`a[href="#${sheet.id}"]`).forEach((a) => {
    a.ariaHasPopup = 'dialog';
    a.addEventListener('click', (e) => { e.preventDefault(); sheet.showModal(); });
  });
  if (location.hash === `#${sheet.id}`) shown.then(() => sheet.showModal());
});

// Clicking outside a dialog closes it
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// shortcut: enquiries open in the visitor's WhatsApp, switch to a form backend when the client has one
$('#enquiry')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = [...new FormData(e.target)].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
  window.open(`https://wa.me/919537466959?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});
