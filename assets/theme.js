/**
 * Vaishnavi Estate — storefront behaviour.
 * Small, dependency-free custom elements. Every feature degrades to plain
 * HTML forms/links without JavaScript.
 */
(() => {
  const theme = window.theme || { routes: {}, strings: {} };

  /* ---------- Helpers ---------- */
  const debounce = (fn, wait = 250) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  };

  const parseHTML = (html) => new DOMParser().parseFromString(html, 'text/html');

  const jsonHeaders = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  function formatMoney(cents, format = theme.moneyFormat || '{{amount}}') {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const placeholder = /\{\{\s*(\w+)\s*\}\}/;
    const fmt = (number, precision, thousands = ',', decimal = '.') => {
      if (number == null || Number.isNaN(number)) return '0';
      const fixed = (number / 100).toFixed(precision);
      const [whole, frac] = fixed.split('.');
      const withSeparators = whole.replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
      return frac ? withSeparators + decimal + frac : withSeparators;
    };
    const match = format.match(placeholder);
    if (!match) return format;
    let value;
    switch (match[1]) {
      case 'amount_no_decimals':
        value = fmt(cents, 0);
        break;
      case 'amount_with_comma_separator':
        value = fmt(cents, 2, '.', ',');
        break;
      case 'amount_no_decimals_with_comma_separator':
        value = fmt(cents, 0, '.', ',');
        break;
      case 'amount_with_apostrophe_separator':
        value = fmt(cents, 2, "'", '.');
        break;
      default:
        value = fmt(cents, 2);
    }
    return format.replace(placeholder, value);
  }

  /**
   * Section HTML for a cart response. Shopify bundles it with cart calls;
   * when it is missing (e.g. local preview, or a failed render) it is
   * fetched on its own.
   */
  async function sectionHTML(sections, id) {
    if (sections && sections[id]) return sections[id];
    const response = await fetch(`${window.location.pathname}?section_id=${encodeURIComponent(id)}`, { cache: 'no-store' });
    return response.ok ? response.text() : '';
  }

  function updateCartCount(count) {
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = count;
      if ('hideEmpty' in el.dataset) el.hidden = Number(count) === 0;
    });
  }

  /* ---------- Generic dialogs (drawers, search, menus) ---------- */
  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-dialog-open]');
    if (opener) {
      const dialog = document.getElementById(opener.dataset.dialogOpen);
      if (dialog && typeof dialog.showModal === 'function') {
        event.preventDefault();
        dialog.showModal();
        opener.setAttribute('aria-expanded', 'true');
        dialog.addEventListener(
          'close',
          () => {
            opener.setAttribute('aria-expanded', 'false');
            opener.focus({ preventScroll: true });
          },
          { once: true }
        );
        dialog.dispatchEvent(new CustomEvent('dialog:open'));
      }
      return;
    }

    if (event.target.closest('[data-dialog-close]')) {
      event.target.closest('dialog')?.close();
      return;
    }

    // Click on the backdrop closes the dialog
    if (event.target instanceof HTMLDialogElement && event.target.open) {
      const rect = event.target.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) event.target.close();
    }
  });

  /* Close header dropdowns on outside click / Escape */
  document.addEventListener('click', (event) => {
    document.querySelectorAll('details[data-dropdown][open]').forEach((d) => {
      if (!d.contains(event.target)) d.removeAttribute('open');
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll('details[data-dropdown][open]').forEach((d) => {
      d.removeAttribute('open');
      d.querySelector('summary')?.focus();
    });
  });

  /* Header dropdowns open on hover. On touch screens the first tap opens the
     panel and the second follows the link. Escape hides the open panel. */
  document.addEventListener('click', (event) => {
    const link = event.target.closest('.nav-item__link');
    if (!link || !window.matchMedia('(hover: none)').matches) return;
    const item = link.parentElement;
    if (!item.querySelector('.nav-item__panel') || item.dataset.touched) return;
    event.preventDefault();
    document.querySelectorAll('.nav-item[data-touched]').forEach((el) => delete el.dataset.touched);
    item.dataset.touched = 'true';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const item = document.querySelector('.nav-item:is(:hover, :focus-within)');
    if (!item) return;
    item.classList.add('is-dismissed');
    ['mouseleave', 'focusout'].forEach((type) =>
      item.addEventListener(type, () => item.classList.remove('is-dismissed'), { once: true })
    );
  });

  /* Keep bar heights current for sticky offsets and the hero */
  if ('ResizeObserver' in window) {
    const setHeights = () => {
      const measure = (selector) => Math.round(document.querySelector(selector)?.getBoundingClientRect().height || 0);
      const announcement = document.querySelector('.announcement--sticky') ? measure('.announcement-section') : 0;
      const header = measure('[data-header]');
      const style = document.documentElement.style;
      style.setProperty('--announcement-height', `${announcement}px`);
      style.setProperty('--header-height', `${header}px`);
      style.setProperty('--bars-height', `${measure('.announcement-section') + header}px`);
      style.setProperty('--sticky-top', `${announcement + (document.querySelector('.header--sticky') ? header : 0)}px`);
    };
    const bars = new ResizeObserver(setHeights);
    document.querySelectorAll('.announcement-section, [data-header]').forEach((el) => bars.observe(el));
    setHeights();
  }

  /* ---------- Cart drawer ---------- */
  class CartDrawer extends HTMLElement {
    get dialog() {
      return this.querySelector('dialog');
    }
    open() {
      if (this.dialog && !this.dialog.open) this.dialog.showModal();
    }
    async renderFromSections(sections) {
      const html = await sectionHTML(sections, 'cart-drawer');
      if (!html) return;
      const next = parseHTML(html).querySelector('cart-items');
      const current = this.querySelector('cart-items');
      if (next && current) {
        current.innerHTML = next.innerHTML;
        current.dataset.itemCount = next.dataset.itemCount;
        updateCartCount(next.dataset.itemCount);
      }
    }
  }
  customElements.define('cart-drawer', CartDrawer);

  /* Header cart link opens the drawer when one exists */
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-cart-trigger]');
    const drawer = document.querySelector('cart-drawer');
    if (!trigger || !drawer) return;
    event.preventDefault();
    drawer.open();
  });

  /* ---------- Cart items (drawer + page) ---------- */
  class CartItems extends HTMLElement {
    connectedCallback() {
      this.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-qty-change]');
        if (!btn) return;
        event.preventDefault();
        this.change(btn.dataset.line, Number(btn.dataset.qtyChange));
      });
      this.addEventListener(
        'change',
        debounce((event) => {
          const input = event.target;
          if (input.matches('input[name="updates[]"]')) {
            this.change(input.dataset.line, Number(input.value));
          } else if (input.matches('[data-cart-note]')) {
            fetch(`${theme.routes.cartUpdate}.js`, {
              method: 'POST',
              headers: jsonHeaders,
              body: JSON.stringify({ note: input.value }),
            });
          }
        }, 300)
      );
    }

    async change(line, quantity) {
      const targets = [...document.querySelectorAll('cart-items')];
      const sectionIds = [...new Set(targets.map((el) => el.dataset.sectionId))];
      this.setAttribute('aria-busy', 'true');
      try {
        const response = await fetch(`${theme.routes.cartChange}.js`, {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({
            line: Number(line),
            quantity: Math.max(0, quantity),
            sections: sectionIds,
            sections_url: window.location.pathname,
          }),
        });
        const data = await response.json();
        if (!response.ok || data.status) {
          this.showError(data.description || data.message || theme.strings.cartError);
          return;
        }
        await Promise.all(targets.map(async (el) => {
          const html = await sectionHTML(data.sections, el.dataset.sectionId);
          if (!html) return;
          const next = parseHTML(html).querySelector('cart-items');
          if (next) {
            el.innerHTML = next.innerHTML;
            el.dataset.itemCount = next.dataset.itemCount;
          }
        }));
        updateCartCount(data.item_count);
        document.dispatchEvent(new CustomEvent('cart:updated', { detail: data }));
      } catch (e) {
        this.showError(theme.strings.cartError);
      } finally {
        this.removeAttribute('aria-busy');
      }
    }

    showError(message) {
      let el = this.querySelector('[data-cart-error]');
      if (!el) {
        el = document.createElement('p');
        el.className = 'form-message form-message--error';
        el.setAttribute('role', 'alert');
        el.dataset.cartError = '';
        this.prepend(el);
      }
      el.textContent = message;
      el.hidden = false;
    }
  }
  customElements.define('cart-items', CartItems);

  /* ---------- Add to cart ---------- */
  class ProductForm extends HTMLElement {
    connectedCallback() {
      this.form = this.querySelector('form');
      if (!this.form) return;
      this.form.addEventListener('submit', (event) => this.onSubmit(event));
    }

    async onSubmit(event) {
      const drawer = document.querySelector('cart-drawer');
      if (theme.cartType !== 'drawer' || !drawer) return; // native submit → /cart
      event.preventDefault();

      const button = event.submitter || this.form.querySelector('[type="submit"]');
      const errorEl = this.querySelector('[data-form-error]');
      if (button.getAttribute('aria-disabled') === 'true') return;
      const label = button.querySelector('.btn__label');
      const stay = this.hasAttribute('data-stay');
      if (stay && label) label.textContent = theme.strings.adding;
      button.setAttribute('aria-busy', 'true');
      if (errorEl) errorEl.hidden = true;

      const body = new FormData(this.form);
      // Product tiles have one button per variant; the pressed one says which
      if (button.name === 'id') body.set('id', button.value);
      body.append('sections', 'cart-drawer');
      body.append('sections_url', window.location.pathname);

      try {
        const response = await fetch(`${theme.routes.cartAdd}.js`, {
          method: 'POST',
          headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body,
        });
        const data = await response.json();
        if (!response.ok || data.status) {
          if (errorEl) {
            errorEl.textContent = data.description || data.message || theme.strings.cartError;
            errorEl.hidden = false;
          }
          return;
        }
        await drawer.renderFromSections(data.sections);
        if (this.hasAttribute('data-stay')) this.confirm(button);
        else {
          this.querySelector('details[data-dropdown]')?.removeAttribute('open');
          drawer.open();
        }
        document.dispatchEvent(new CustomEvent('cart:added', { detail: data }));
      } catch (e) {
        if (errorEl) {
          errorEl.textContent = theme.strings.cartError;
          errorEl.hidden = false;
        }
      } finally {
        button.removeAttribute('aria-busy');
        if (stay && label && !button.classList.contains('is-added')) label.textContent = theme.strings.add;
      }
    }

    /* Product cards confirm on the button itself and leave the visitor browsing. */
    confirm(button) {
      const label = button.querySelector('.btn__label');
      button.classList.add('is-added');
      label.textContent = theme.strings.added;
      const quantity = this.querySelector('input[name="quantity"]');
      if (quantity) quantity.value = 1;
      setTimeout(() => {
        button.classList.remove('is-added');
        label.textContent = theme.strings.add;
      }, 2000);
    }
  }
  customElements.define('product-form', ProductForm);

  /* ---------- Quantity stepper ---------- */
  class QuantityInput extends HTMLElement {
    connectedCallback() {
      this.input = this.querySelector('input');
      this.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-step]');
        if (!btn) return;
        const step = Number(btn.dataset.step);
        const min = Number(this.input.min || 1);
        const max = this.input.max ? Number(this.input.max) : Infinity;
        const next = Math.min(max, Math.max(min, Number(this.input.value || min) + step));
        this.input.value = next;
        this.input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
  }
  customElements.define('quantity-input', QuantityInput);

  /* ---------- Variant picker ---------- */
  class VariantPicker extends HTMLElement {
    connectedCallback() {
      const json = this.querySelector('script[type="application/json"]');
      this.variants = json ? JSON.parse(json.textContent) : [];
      this.root = this.closest('[data-product-root]') || document;
      this.addEventListener('change', () => this.onChange());
      this.markAvailability();
    }

    selectedOptions() {
      return [...this.querySelectorAll('fieldset, [data-option-select]')].map((group) => {
        if (group.tagName === 'SELECT') return group.value;
        return group.querySelector('input:checked')?.value;
      });
    }

    onChange() {
      const selected = this.selectedOptions();
      const variant = this.variants.find((v) => v.options.every((opt, i) => opt === selected[i]));

      this.querySelectorAll('[data-option-value]').forEach((el, i) => {
        el.textContent = selected[i] || '';
      });
      this.markAvailability();
      this.updateForm(variant);
      if (!variant) return;
      this.updatePrice(variant);
      this.updateMedia(variant);

      const sku = this.root.querySelector('[data-sku]');
      if (sku) sku.textContent = variant.sku || '';

      if (this.dataset.updateUrl === 'true') {
        const url = new URL(window.location.href);
        url.searchParams.set('variant', variant.id);
        window.history.replaceState({}, '', url.toString());
      }
      this.root.dispatchEvent(new CustomEvent('variant:change', { bubbles: true, detail: { variant } }));
    }

    markAvailability() {
      const selected = this.selectedOptions();
      this.querySelectorAll('fieldset').forEach((fieldset, position) => {
        fieldset.querySelectorAll('input').forEach((input) => {
          const available = this.variants.some(
            (v) =>
              v.available &&
              v.options[position] === input.value &&
              v.options.every((opt, i) => i === position || i > position || opt === selected[i])
          );
          input.closest('label')?.classList.toggle('is-unavailable', !available);
        });
      });
    }

    updateForm(variant) {
      this.root.querySelectorAll('form[action*="/cart/add"]').forEach((form) => {
        const idInput = form.querySelector('input[name="id"]');
        const button = form.querySelector('[type="submit"][name="add"]');
        const label = button?.querySelector('.btn__label');
        if (idInput && variant) idInput.value = variant.id;
        if (!button) return;
        let text = theme.strings.addToCart;
        let disabled = false;
        if (!variant) {
          text = theme.strings.unavailable;
          disabled = true;
        } else if (!variant.available) {
          text = theme.strings.soldOut;
          disabled = true;
        }
        button.setAttribute('aria-disabled', String(disabled));
        button.disabled = disabled;
        if (label) label.textContent = text;
      });
    }

    updatePrice(variant) {
      this.root.querySelectorAll('[data-price]').forEach((el) => {
        const onSale = variant.compare_at_price && variant.compare_at_price > variant.price;
        el.innerHTML = onSale
          ? `<span>${formatMoney(variant.price)}</span><s>${formatMoney(variant.compare_at_price)}</s>`
          : `<span>${formatMoney(variant.price)}</span>`;
      });
    }

    updateMedia(variant) {
      if (!variant.featured_media) return;
      const gallery = this.root.querySelector('product-gallery');
      gallery?.show(variant.featured_media.id);
    }
  }
  customElements.define('variant-picker', VariantPicker);

  /* ---------- Product page gallery ---------- */
  class ProductGallery extends HTMLElement {
    connectedCallback() {
      this.rail = this.querySelector('[data-gallery-rail]');
      this.items = [...this.querySelectorAll('.gallery__item')];
      this.thumbs = [...this.querySelectorAll('[data-gallery-thumb]')];
      this.current = this.querySelector('[data-gallery-current]');
      this.index = 0;
      this.querySelector('[data-gallery-prev]')?.addEventListener('click', () => this.go(this.index - 1));
      this.querySelector('[data-gallery-next]')?.addEventListener('click', () => this.go(this.index + 1));
      this.thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => this.go(i)));
      this.rail?.addEventListener('scroll', debounce(() => this.sync(), 60), { passive: true });
    }
    show(mediaId) {
      const index = this.items.findIndex((item) => item.dataset.mediaId === String(mediaId));
      if (index >= 0) this.go(index);
    }
    go(index) {
      const count = this.items.length;
      const next = (index + count) % count;
      this.rail.scrollTo({ left: this.rail.clientWidth * next, behavior: Math.abs(next - this.index) > 1 ? 'instant' : 'smooth' });
      this.mark(next);
    }
    sync() {
      this.mark(Math.round(this.rail.scrollLeft / Math.max(1, this.rail.clientWidth)));
    }
    mark(index) {
      if (index === this.index) return;
      this.index = index;
      this.thumbs.forEach((thumb, i) => {
        thumb.setAttribute('aria-current', String(i === index));
      });
      const row = this.thumbs[index]?.parentElement;
      if (row) row.scrollTo({ left: this.thumbs[index].offsetLeft - row.clientWidth / 2, behavior: 'smooth' });
      if (this.current) this.current.textContent = String(index + 1).padStart(2, '0');
      this.items.forEach((item, i) => {
        if (i !== index) item.querySelector('video')?.pause();
      });
    }
  }
  customElements.define('product-gallery', ProductGallery);

  /* ---------- Product card photos ---------- */
  class ProductCardGallery extends HTMLElement {
    connectedCallback() {
      this.photos = [...this.querySelectorAll('.product-card__img')];
      this.dots = [...this.querySelectorAll('[data-card-dot]')];
      this.index = 0;
      if (this.photos.length < 2) return;
      this.querySelector('[data-card-prev]').addEventListener('click', () => this.go(this.index - 1));
      this.querySelector('[data-card-next]').addEventListener('click', () => this.go(this.index + 1));
      this.dots.forEach((dot, i) => dot.addEventListener('click', () => this.go(i)));
      ['pointerenter', 'focusin'].forEach((type) => this.addEventListener(type, () => this.load(this.index + 1), { once: true }));
    }
    load(index) {
      const photo = this.photos[(index + this.photos.length) % this.photos.length];
      if (!photo.dataset.src) return photo;
      photo.src = photo.dataset.src;
      delete photo.dataset.src;
      return photo;
    }
    go(index) {
      this.index = (index + this.photos.length) % this.photos.length;
      this.load(this.index);
      this.load(this.index + 1);
      this.photos.forEach((photo, i) => photo.classList.toggle('is-active', i === this.index));
      this.dots.forEach((dot, i) => dot.classList.toggle('is-active', i === this.index));
    }
  }
  customElements.define('product-card-gallery', ProductCardGallery);

  /* ---------- Predictive search ---------- */
  class PredictiveSearch extends HTMLElement {
    connectedCallback() {
      this.input = this.querySelector('input[type="search"]');
      this.results = this.querySelector('[data-predictive-results]');
      this.sectionId = this.dataset.sectionId || 'predictive-search';
      if (!this.input || !this.results) return;
      this.input.addEventListener('input', debounce(() => this.search(), 220));
      this.closest('dialog')?.addEventListener('dialog:open', () => this.input.focus());
    }

    async search() {
      const q = this.input.value.trim();
      if (!q) {
        this.results.innerHTML = '';
        return;
      }
      this.controller?.abort();
      this.controller = new AbortController();
      const url = `${theme.routes.predictiveSearch}?q=${encodeURIComponent(q)}&resources[type]=product,collection,page,article&resources[limit]=4&section_id=${this.sectionId}`;
      try {
        const response = await fetch(url, { signal: this.controller.signal });
        if (!response.ok) return;
        const html = await response.text();
        const fragment = parseHTML(html).querySelector('[data-predictive-content]');
        this.results.innerHTML = fragment ? fragment.innerHTML : '';
      } catch (e) {
        /* aborted */
      }
    }
  }
  customElements.define('predictive-search', PredictiveSearch);

  /* ---------- Collection filters: submit on change ---------- */
  class FacetForm extends HTMLElement {
    connectedCallback() {
      // Prices wait for "Apply"; the mobile drawer waits for its own button.
      this.addEventListener('change', (event) => {
        const form = event.target.form;
        if (!form || form.matches('[data-manual]') || event.target.matches('input[type="number"]')) return;
        form.requestSubmit();
      });
      // Empty price fields stay out of the address.
      this.addEventListener('submit', (event) => {
        [...event.target.elements].forEach((field) => {
          if (field.type === 'number' && !field.value) field.disabled = true;
        });
        setTimeout(() => [...event.target.elements].forEach((field) => field.type === 'number' && (field.disabled = false)));
      });
      const current = this.querySelector('.shop__pills [aria-current]');
      if (current) current.parentElement.scrollLeft = current.offsetLeft - 16;
    }
  }
  customElements.define('facet-form', FacetForm);

  /* ---------- Product recommendations (lazy) ---------- */
  class ProductRecommendations extends HTMLElement {
    connectedCallback() {
      const load = async () => {
        try {
          const response = await fetch(this.dataset.url);
          const html = await response.text();
          const next = parseHTML(html).querySelector('product-recommendations');
          if (next && next.querySelector('.product-card')) {
            this.innerHTML = next.innerHTML;
            document.dispatchEvent(new CustomEvent('content:loaded', { detail: { scope: this } }));
          } else {
            this.hidden = true;
          }
        } catch (e) {
          /* ignore */
        }
      };
      if (!('IntersectionObserver' in window)) return load();
      const io = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting) {
            io.disconnect();
            load();
          }
        },
        { rootMargin: '0px 0px 400px 0px' }
      );
      io.observe(this);
    }
  }
  customElements.define('product-recommendations', ProductRecommendations);

  /* ---------- Carousel with dots and arrows ---------- */
  class ScrollCarousel extends HTMLElement {
    connectedCallback() {
      this.track = this.querySelector('[data-carousel-track]');
      this.controls = this.querySelector('[data-carousel-controls]');
      if (!this.track || !this.controls) return;
      this.dots = this.controls.querySelector('[data-carousel-dots]');
      this.prev = this.controls.querySelector('[data-carousel-prev]');
      this.next = this.controls.querySelector('[data-carousel-next]');
      this.prev.addEventListener('click', () => this.go(-1));
      this.next.addEventListener('click', () => this.go(1));
      this.track.addEventListener('scroll', debounce(() => this.update(), 60), { passive: true });
      this.observer = new ResizeObserver(() => this.update());
      this.observer.observe(this.track);
    }
    disconnectedCallback() {
      this.observer?.disconnect();
    }
    get max() {
      return this.track.scrollWidth - this.track.clientWidth;
    }
    go(direction) {
      this.track.scrollBy({ left: direction * this.track.clientWidth * 0.8, behavior: 'smooth' });
    }
    update() {
      const max = this.max;
      const pages = max > 2 ? Math.max(2, Math.ceil(this.track.scrollWidth / this.track.clientWidth - 0.02)) : 1;
      this.controls.hidden = pages < 2;
      if (this.dots.childElementCount !== pages) {
        this.dots.replaceChildren(
          ...Array.from({ length: pages }, (_, i) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.setAttribute('aria-label', this.dots.dataset.label.replace('[n]', i + 1));
            dot.addEventListener('click', () => this.track.scrollTo({ left: (this.max * i) / (pages - 1), behavior: 'smooth' }));
            return dot;
          })
        );
      }
      const left = this.track.scrollLeft;
      const page = max > 2 ? Math.round((left / max) * (pages - 1)) : 0;
      [...this.dots.children].forEach((dot, i) => dot.setAttribute('aria-current', String(i === page)));
      this.prev.disabled = left <= 2;
      this.next.disabled = left >= max - 2;
    }
  }
  customElements.define('scroll-carousel', ScrollCarousel);

  /* ---------- Smooth wheel scrolling ---------- */
  if (
    window.Lenis &&
    !window.Shopify?.designMode &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    const lenis = new window.Lenis({
      lerp: 0.09,
      autoRaf: true,
      prevent: (node) => Boolean(node.closest('dialog, [data-lenis-prevent]')),
      virtualScroll: ({ event }) => !event.shiftKey,
    });
    // Dialogs lock the page, so the wheel must not keep moving it behind them.
    new MutationObserver(() => {
      document.querySelector('dialog[open]') ? lenis.stop() : lenis.start();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  }

  /* ---------- Announcement bar dismiss ---------- */
  class AnnouncementBar extends HTMLElement {
    connectedCallback() {
      const key = `announcement:${this.dataset.key}`;
      if (window.Shopify?.designMode !== true && sessionStorage.getItem(key)) {
        this.hidden = true;
        return;
      }
      this.querySelector('[data-dismiss]')?.addEventListener('click', () => {
        this.hidden = true;
        sessionStorage.setItem(key, '1');
      });
    }
  }
  customElements.define('announcement-bar', AnnouncementBar);
})();
