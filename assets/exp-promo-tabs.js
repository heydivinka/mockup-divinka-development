if (!customElements.get('exp-promo-tabs')) {
  class ExpPromoTabs extends HTMLElement {
    connectedCallback() {
      this.init();
    }

    disconnectedCallback() {
      this.destroy();
    }

    destroy() {
      if (this.onClick) {
        this.removeEventListener('click', this.onClick);
        this.onClick = null;
      }
      if (this.onKeyDown) {
        this.removeEventListener('keydown', this.onKeyDown);
        this.onKeyDown = null;
      }
    }

    init() {
      this.destroy();

      this.tabs = Array.from(this.querySelectorAll('[data-cpt-tab]'));
      this.panels = Array.from(this.querySelectorAll('[data-cpt-panel]'));
      this.liveRegion = this.querySelector('[data-cpt-live]');

      this.atcLabel = this.dataset.atcLabel || '+ Keranjang';
      this.addingLabel = this.dataset.addingLabel || 'Menambahkan...';
      this.addedLabel = this.dataset.addedLabel || '✓ Ditambahkan';
      this.soldoutLabel = this.dataset.soldoutLabel || 'Habis Terjual';

      this.onClick = this.handleClick.bind(this);
      this.onKeyDown = this.handleKeyDown.bind(this);
      this.addEventListener('click', this.onClick);
      this.addEventListener('keydown', this.onKeyDown);

      const activeTab = this.tabs.find((t) => t.classList.contains('is-active')) || this.tabs[0];
      if (activeTab) {
        this.activateTab(activeTab.dataset.cptTab);
      }
    }

    activateTab(tabId, focusTab = false) {
      this.tabs.forEach((tab) => {
        const isSelected = tab.dataset.cptTab === tabId;
        tab.classList.toggle('is-active', isSelected);
        tab.setAttribute('aria-selected', String(isSelected));
        tab.setAttribute('tabindex', isSelected ? '0' : '-1');
        if (isSelected && focusTab) {
          tab.focus();
        }
      });

      this.panels.forEach((panel) => {
        const isActive = panel.dataset.cptPanel === tabId;
        panel.classList.toggle('is-active', isActive);
        panel.hidden = !isActive;
      });
    }

    handleCarouselScroll(btn, direction) {
      const panel = btn.closest('[data-cpt-panel]');
      const track = panel ? panel.querySelector('[data-cpt-track]') : null;
      if (!track) return;
      const scrollAmount = Math.max(260, Math.floor(track.clientWidth * 0.75));
      track.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
    }

    async handleAddToCart(btn) {
      if (btn.disabled) return;
      const variantId = btn.dataset.variantId;

      btn.disabled = true;
      btn.textContent = this.addingLabel;

      if (!variantId) {
        window.setTimeout(() => {
          btn.disabled = false;
          btn.classList.add('is-added');
          btn.textContent = this.addedLabel;
          if (this.liveRegion) {
            this.liveRegion.textContent = `${btn.dataset.demoTitle || 'Produk'} ditambahkan (mode pratinjau).`;
          }
          window.setTimeout(() => {
            btn.classList.remove('is-added');
            btn.textContent = this.atcLabel;
          }, 1800);
        }, 350);
        return;
      }

      const cart = document.querySelector('cart-notification') || document.querySelector('cart-drawer');
      const payload = {
        items: [{ id: Number(variantId), quantity: 1 }],
      };

      if (cart && typeof cart.getSectionsToRender === 'function') {
        payload.sections = cart.getSectionsToRender().map((s) => s.id);
        payload.sections_url = window.location.pathname;
        if (typeof cart.setActiveElement === 'function') {
          cart.setActiveElement(btn);
        }
      }

      try {
        const addUrl = `${(window.routes && window.routes.cart_add_url) || '/cart/add'}.js`;
        const response = await fetch(addUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const data = await response.json();

        if (!response.ok || data.status) {
          throw new Error(data.description || data.message || 'Gagal menambahkan ke keranjang');
        }

        if (cart && typeof cart.renderContents === 'function') {
          if (cart.classList.contains('is-empty')) cart.classList.remove('is-empty');
          const renderPayload = data.items
            ? { ...data, key: data.items[0]?.key, id: data.items[0]?.id }
            : data;
          cart.renderContents(renderPayload);
        }

        if (typeof window.publish === 'function' && window.PUB_SUB_EVENTS && window.PUB_SUB_EVENTS.cartUpdate) {
          window.publish(window.PUB_SUB_EVENTS.cartUpdate, {
            source: 'exp-promo-tabs',
            productVariantId: variantId,
            cartData: data,
          });
        }

        btn.classList.add('is-added');
        btn.textContent = this.addedLabel;
        if (this.liveRegion) {
          this.liveRegion.textContent = 'Produk berhasil ditambahkan ke keranjang.';
        }

        window.setTimeout(() => {
          btn.classList.remove('is-added');
          btn.textContent = this.atcLabel;
        }, 1800);
      } catch (error) {
        console.error('[ExpPromoTabs]', error);
        btn.textContent = error.message.slice(0, 24);
        window.setTimeout(() => {
          btn.textContent = this.atcLabel;
        }, 2000);
      } finally {
        btn.disabled = false;
      }
    }

    handleClick(evt) {
      const tab = evt.target.closest('[data-cpt-tab]');
      if (tab) {
        this.activateTab(tab.dataset.cptTab);
        return;
      }

      const prevBtn = evt.target.closest('[data-cpt-prev]');
      if (prevBtn) {
        this.handleCarouselScroll(prevBtn, -1);
        return;
      }

      const nextBtn = evt.target.closest('[data-cpt-next]');
      if (nextBtn) {
        this.handleCarouselScroll(nextBtn, 1);
        return;
      }

      const atcBtn = evt.target.closest('[data-cpt-atc]');
      if (atcBtn) {
        this.handleAddToCart(atcBtn);
      }
    }

    handleKeyDown(evt) {
      const tab = evt.target.closest('[data-cpt-tab]');
      if (!tab || this.tabs.length < 2) return;

      const idx = this.tabs.indexOf(tab);
      if (evt.key === 'ArrowRight') {
        evt.preventDefault();
        const next = this.tabs[(idx + 1) % this.tabs.length];
        this.activateTab(next.dataset.cptTab, true);
      } else if (evt.key === 'ArrowLeft') {
        evt.preventDefault();
        const prev = this.tabs[(idx - 1 + this.tabs.length) % this.tabs.length];
        this.activateTab(prev.dataset.cptTab, true);
      } else if (evt.key === 'Home') {
        evt.preventDefault();
        this.activateTab(this.tabs[0].dataset.cptTab, true);
      } else if (evt.key === 'End') {
        evt.preventDefault();
        this.activateTab(this.tabs[this.tabs.length - 1].dataset.cptTab, true);
      }
    }
  }

  customElements.define('exp-promo-tabs', ExpPromoTabs);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-promo-tabs');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-promo-tabs');
    if (el && typeof el.destroy === 'function') el.destroy();
  });

  document.addEventListener('shopify:block:select', (evt) => {
    const blockId = evt.detail && evt.detail.blockId;
    const root = evt.target && evt.target.closest && evt.target.closest('exp-promo-tabs');
    if (root && blockId && typeof root.activateTab === 'function') {
      root.activateTab(blockId);
    }
  });
}
