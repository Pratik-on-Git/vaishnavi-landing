/**
 * Vaishnavi Estate — motion.
 * Headline reveals, image unmasking, parallax, background video,
 * carousel drag and page transitions. No dependencies.
 *
 * Content is only ever hidden while <html> has the `js-motion` class, which
 * the layout sets when scripts run and reduced motion is off.
 */
(() => {
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  /* ---------- Headlines: words rise out of a mask ---------- */
  function splitWords(el) {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = 'true';
    let index = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          if (!child.textContent.trim()) return;
          const fragment = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (!part.trim()) {
              fragment.append(' ');
              return;
            }
            const mask = document.createElement('span');
            mask.className = 'word';
            const inner = document.createElement('span');
            inner.className = 'word__inner';
            inner.style.setProperty('--i', index++);
            inner.textContent = part;
            mask.append(inner);
            fragment.append(mask);
          });
          child.replaceWith(fragment);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child);
        }
      });
    };
    walk(el);
  }

  // A fully masked element counts as off screen, so its parent is watched.
  const masked = new WeakMap();

  const revealer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add('is-in');
              masked.get(entry.target)?.forEach((el) => el.classList.add('is-in'));
              revealer.unobserve(entry.target);
            });
          },
          { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
        )
      : null;

  function setupReveals(scope) {
    if (!root.classList.contains('js-motion')) return;
    scope.querySelectorAll('[data-split], .t-display-xl, .t-display-lg, .t-display').forEach((el) => {
      if (el.closest('dialog, cart-items') || el.dataset.splitDone) return;
      if (!calm) splitWords(el);
      el.setAttribute('data-split', '');
      revealer ? revealer.observe(el) : el.classList.add('is-in');
    });
    scope.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => {
      if (!revealer || calm) {
        el.classList.add('is-in');
        return;
      }
      const parent = el.parentElement;
      masked.set(parent, [...(masked.get(parent) || []), el]);
      revealer.observe(parent);
    });
  }

  /* ---------- Fit the footer wordmark to the page width ---------- */
  function fitWordmarks() {
    document.querySelectorAll('[data-fit-text]').forEach((el) => {
      const line = el.firstElementChild;
      if (!line) return;
      line.style.fontSize = '100px';
      const natural = line.getBoundingClientRect().width;
      if (natural) line.style.fontSize = `${(100 * el.clientWidth) / natural}px`;
    });
  }

  /* ---------- Scroll frame: parallax ---------- */
  const visible = new Set();
  const parallaxWatcher = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target);
      });
      requestFrame();
    },
    { rootMargin: '15% 0px 15% 0px' }
  );

  function setupScroll(scope) {
    if (calm || !window.theme?.parallax) return;
    scope.querySelectorAll('[data-parallax]').forEach((el) => parallaxWatcher.observe(el));
  }

  function frame() {
    ticking = false;
    const vh = window.innerHeight;

    // Read every position first, then write, so the browser lays out once.
    const moves = [...visible].map((el) => {
      const frameEl = el.closest('[data-parallax-frame]') || el.parentElement;
      const r = frameEl.getBoundingClientRect();
      const progress = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
      return [el, progress, r.height];
    });
    moves.forEach(([el, progress, height]) => {
      const amount = Number(el.dataset.parallax) || 0;
      el.style.transform = `translate3d(0, ${(-progress * amount * height).toFixed(1)}px, 0)`;
    });
  }
  let ticking = false;
  function requestFrame() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(frame);
  }

  /* ---------- Background video ---------- */
  class BackgroundVideo extends HTMLElement {
    connectedCallback() {
      this.video = this.querySelector('video');
      this.toggle = this.querySelector('[data-video-toggle]');
      if (!this.video) return;
      this.stopped = calm || navigator.connection?.saveData === true;
      this.toggle?.addEventListener('click', (event) => {
        event.preventDefault();
        this.stopped = !this.video.paused;
        this.stopped ? this.video.pause() : this.play();
      });
      this.setupTrim();
      this.video.addEventListener('playing', () => this.classList.add('is-ready'));
      ['play', 'pause'].forEach((type) => this.video.addEventListener(type, () => this.sync()));
      this.sync();
      this.observer = new IntersectionObserver(
        ([entry]) => {
          this.inView = entry.isIntersecting;
          if (this.inView && !this.stopped) this.play();
          else this.video.pause();
          if (this.inView && this.stopped) this.showStill();
        },
        { rootMargin: '20% 0px 20% 0px' }
      );
      this.observer.observe(this);
    }
    disconnectedCallback() {
      this.observer?.disconnect();
    }
    /* A link ending in #t=8,17 plays only that part of the video. */
    setupTrim() {
      const [, start, end] = this.video.dataset.src.match(/#t=([\d.]+)(?:,([\d.]+))?/) || [];
      if (!start) return;
      const rewind = () => {
        this.video.currentTime = Number(start);
        if (this.inView && !this.stopped) this.play();
      };
      this.video.loop = false;
      this.video.addEventListener('ended', rewind);
      if (end) this.video.addEventListener('timeupdate', () => this.video.currentTime >= Number(end) && rewind());
    }
    /* With playback off and no photo behind it, show the first frame instead of an empty box. */
    showStill() {
      if (this.video.src || this.parentElement.querySelector('.media-layer__media')) return;
      this.video.addEventListener('loadeddata', () => this.classList.add('is-ready'), { once: true });
      this.video.preload = 'metadata';
      this.video.src = this.video.dataset.src;
    }
    play() {
      if (!this.video.src) this.video.src = this.video.dataset.src;
      this.video.muted = true;
      this.video.play().catch(() => {});
    }
    sync() {
      if (!this.toggle) return;
      const paused = this.video.paused;
      this.toggle.classList.toggle('is-paused', paused);
      this.toggle.setAttribute('aria-label', paused ? this.toggle.dataset.labelPlay : this.toggle.dataset.labelPause);
    }
  }
  customElements.define('background-video', BackgroundVideo);

  /* ---------- Carousels: drag with the mouse ---------- */
  function setupDrag(scope) {
    if (!finePointer) return;
    scope.querySelectorAll('[data-carousel-track]').forEach((track) => {
      if (track.dataset.dragReady) return;
      track.dataset.dragReady = 'true';
      let startX = 0;
      let startLeft = 0;
      let down = false;
      let moved = false;
      track.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        if (event.target.closest('button, input, select')) return;
        down = true;
        moved = false;
        startX = event.clientX;
        startLeft = track.scrollLeft;
      });
      window.addEventListener('pointermove', (event) => {
        if (!down) return;
        const dx = event.clientX - startX;
        if (!moved && Math.abs(dx) > 6) {
          moved = true;
          track.classList.add('is-dragging');
        }
        if (moved) track.scrollLeft = startLeft - dx;
      });
      window.addEventListener('pointerup', () => {
        if (!down) return;
        down = false;
        track.classList.remove('is-dragging');
      });
      track.addEventListener('dragstart', (event) => event.preventDefault());
      track.addEventListener(
        'click',
        (event) => {
          if (!moved) return;
          event.preventDefault();
          event.stopPropagation();
          moved = false;
        },
        true
      );
    });
  }

  /* ---------- Coffee finder ---------- */
  class CoffeeFinder extends HTMLElement {
    connectedCallback() {
      const json = this.querySelector('script[type="application/json"]');
      this.items = json ? JSON.parse(json.textContent) : [];
      this.brew = this.querySelector('[data-finder-brew]');
      this.roast = this.querySelector('[data-finder-roast]');
      this.link = this.querySelector('[data-finder-link]');
      this.result = this.querySelector('[data-finder-result]');
      if (!this.items.length || !this.brew || !this.roast) return;
      this.brew.addEventListener('change', () => this.update());
      this.roast.addEventListener('change', () => this.update());
      this.update();
    }
    update() {
      [...this.roast.options].forEach((option) => {
        option.disabled = !this.items.some((i) => i.brew === this.brew.value && i.roast === option.value);
      });
      if (this.roast.selectedOptions[0]?.disabled) {
        const first = [...this.roast.options].find((option) => !option.disabled);
        if (first) this.roast.value = first.value;
      }
      const match = this.items.find((i) => i.brew === this.brew.value && i.roast === this.roast.value);
      if (!match) return;
      this.link.href = match.url;
      this.result.textContent = `${match.brew}, ${match.roast.toLowerCase()} · ${match.price}`;
    }
  }
  customElements.define('coffee-finder', CoffeeFinder);

  /* ---------- Offer popup and tab ---------- */
  const OFFER_SEEN = 'vaishnavi-offer-seen';
  class OfferTab extends HTMLElement {
    connectedCallback() {
      const key = `offer:${this.dataset.key}`;
      const tab = this.querySelector('[data-offer-tab]');
      if (window.Shopify?.designMode !== true && sessionStorage.getItem(key)) tab.hidden = true;
      this.querySelector('[data-offer-dismiss]')?.addEventListener('click', () => {
        tab.hidden = true;
        sessionStorage.setItem(key, '1');
      });
      const copy = this.querySelector('[data-offer-copy]');
      copy?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(copy.dataset.code);
          copy.querySelector('[data-offer-copy-label]').textContent = copy.dataset.copied;
        } catch (e) {
          /* The code stays visible, so it can be typed by hand. */
        }
      });
      this.setupPopup();
    }

    disconnectedCallback() {
      clearTimeout(this.timer);
      this.events?.abort();
    }

    /* Opens once per browser. The offer's key is remembered, so a new offer shows again. */
    setupPopup() {
      this.dialog = this.querySelector('dialog');
      this.events = new AbortController();
      const { signal } = this.events;

      if (window.Shopify?.designMode) {
        // In the theme editor it opens only while its section is selected.
        const isOurs = (event) => event.target.contains(this);
        document.addEventListener('shopify:section:select', (e) => isOurs(e) && !this.dialog.open && this.dialog.showModal(), { signal });
        document.addEventListener('shopify:section:deselect', (e) => isOurs(e) && this.dialog.close(), { signal });
        return;
      }
      if (this.dataset.popupDelay === undefined || this.seen) return;
      // Opening the offer from the tab counts as having seen it.
      this.querySelector('[data-dialog-open]').addEventListener('click', () => this.remember(), { signal });
      this.timer = setTimeout(() => this.openPopup(), Number(this.dataset.popupDelay) * 1000);
    }

    get seen() {
      try {
        return localStorage.getItem(OFFER_SEEN) === this.dataset.key;
      } catch (e) {
        return true; // Without storage it would open on every page, so leave it to the tab.
      }
    }

    remember() {
      try {
        localStorage.setItem(OFFER_SEEN, this.dataset.key);
      } catch (e) {
        /* Not saved, so openPopup leaves it closed. */
      }
    }

    openPopup() {
      if (this.seen) return;
      // Wait while the page is in the background, or the visitor is typing or using a drawer or menu.
      const busy =
        document.hidden ||
        document.querySelector('dialog[open], details[data-dropdown][open]') ||
        document.activeElement?.matches('input, textarea, select');
      if (busy) {
        this.timer = setTimeout(() => this.openPopup(), 1000);
        return;
      }
      this.remember();
      if (!this.seen) return;
      this.dialog.showModal();
      // Start on the popup itself, so no button looks selected before the visitor acts.
      this.dialog.focus({ preventScroll: true });
    }
  }
  customElements.define('offer-tab', OfferTab);

  /* ---------- Page transitions: the product photo carries over ---------- */
  document.addEventListener('click', (event) => {
    const card = event.target.closest('.product-card');
    const link = event.target.closest('a[href]');
    if (!card || !link || event.defaultPrevented) return;
    const media = card.querySelector('.product-card__frame');
    if (!media) return;
    document.querySelectorAll('.gallery__item').forEach((el) => (el.style.viewTransitionName = 'none'));
    media.style.viewTransitionName = 'product-photo';
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    document
      .querySelectorAll('.product-card__frame, .gallery__item')
      .forEach((el) => el.style.removeProperty('view-transition-name'));
  });

  /* ---------- Start ---------- */
  function setup(scope = document) {
    setupReveals(scope);
    setupScroll(scope);
    setupDrag(scope);
    fitWordmarks();
    requestFrame();
  }
  setup();
  document.fonts?.ready.then(fitWordmarks);
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', () => {
    fitWordmarks();
    requestFrame();
  });
  document.addEventListener('shopify:section:load', (event) => setup(event.target));
  document.addEventListener('content:loaded', (event) => setup(event.detail.scope));
  document.addEventListener('shopify:section:unload', () => {
    visible.forEach((el) => !el.isConnected && visible.delete(el));
  });
  root.classList.add('motion-ready');
})();
