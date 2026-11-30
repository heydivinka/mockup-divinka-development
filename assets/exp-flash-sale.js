if (!customElements.get('exp-flash-sale')) {
  class ExpFlashSale extends HTMLElement {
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
      if (this.intervalId) {
        window.clearInterval(this.intervalId);
        this.intervalId = null;
      }
    }

    init() {
      this.destroy();

      this.panelEl = this.querySelector('[data-cfs-panel]');
      this.daysUnitEl = this.querySelector('[data-cfs-unit="days"]');
      this.daysEl = this.querySelector('[data-cfs-days]');
      this.hoursEl = this.querySelector('[data-cfs-hours]');
      this.minutesEl = this.querySelector('[data-cfs-minutes]');
      this.secondsEl = this.querySelector('[data-cfs-seconds]');
      this.endedPill = this.querySelector('[data-cfs-ended-pill]');
      this.endedBanner = this.querySelector('[data-cfs-ended-banner]');
      this.liveRegion = this.querySelector('[data-cfs-live]');

      this.sessionState = this.dataset.sessionState || 'auto';
      this.showDays = this.dataset.showDays === 'true';
      this.endMs = this.parseDateTime(this.dataset.endTime, this.dataset.timezone);
      this.fallbackEndMs = Date.now() + (1 * 3600 + 23 * 60 + 45) * 1000;
      this.selectedTab = this.sessionState === 'ended' ? 'ended' : 'active';

      this.atcLabel = this.dataset.atcLabel || '+ Keranjang';
      this.addingLabel = this.dataset.addingLabel || 'Menambahkan...';
      this.addedLabel = this.dataset.addedLabel || '✓ Ditambahkan';
      this.soldoutLabel = this.dataset.soldoutLabel || 'Habis Terjual';
      this.endedLabel = this.dataset.endedLabel || 'Sesi Berakhir';

      this.onClick = this.handleClick.bind(this);
      this.addEventListener('click', this.onClick);

      this.syncTabButtons();
      this.tick = this.tick.bind(this);
      this.tick();
      this.intervalId = window.setInterval(this.tick, 1000);
    }

    parseDateTime(raw, tz) {
      if (!raw || !raw.trim()) return null;
      const trimmed = raw.trim();
      if (/Z$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
        const parsed = Date.parse(trimmed);
        return Number.isNaN(parsed) ? null : parsed;
      }
      const normalized = trimmed.replace(' ', 'T');
      const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)
        ? `${normalized}:00`
        : normalized;
      const iso = tz && tz !== 'local' ? `${withSeconds}${tz}` : withSeconds;
      const parsed = Date.parse(iso);
      return Number.isNaN(parsed) ? null : parsed;
    }

    pad(num) {
      return String(Math.max(0, Math.floor(num))).padStart(2, '0');
    }

    isSessionEnded(now) {
      if (this.selectedTab === 'ended') return true;
      if (this.sessionState === 'ended') return true;
      if (this.sessionState === 'active') return false;
      return this.endMs !== null && now >= this.endMs;
    }

    syncTabButtons() {
      this.querySelectorAll('[data-cfs-tab]').forEach((tab) => {
        const isSelected = tab.dataset.cfsTab === this.selectedTab;
        tab.classList.toggle('is-active', isSelected);
        tab.setAttribute('aria-selected', String(isSelected));
      });
    }

    updateButtonsForSession(ended) {
      this.querySelectorAll('[data-cfs-card]').forEach((card) => {
        const btn = card.querySelector('[data-cfs-atc]');
        if (!btn) return;
        const isSoldOut = card.dataset.soldOut === 'true';

        if (ended) {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
          btn.classList.remove('is-added');
          btn.textContent = isSoldOut ? this.soldoutLabel : this.endedLabel;
        } else if (isSoldOut) {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
          btn.textContent = this.soldoutLabel;
        } else if (!btn.dataset.loading && !btn.classList.contains('is-added')) {
          btn.disabled = false;
          btn.removeAttribute('aria-disabled');
          btn.textContent = this.atcLabel;
        }
      });
    }

    tick() {
      const now = Date.now();
      const ended = this.isSessionEnded(now);

      if (this.panelEl) {
        this.panelEl.classList.toggle('is-session-ended', ended);
      }
      if (this.endedPill) this.endedPill.hidden = !ended;
      if (this.endedBanner) this.endedBanner.hidden = !ended;

      let diffSeconds = 0;
      if (!ended) {
        if (this.endMs !== null && this.endMs > now) {
          diffSeconds = Math.floor((this.endMs - now) / 1000);
        } else if (this.fallbackEndMs > now) {
          diffSeconds = Math.floor((this.fallbackEndMs - now) / 1000);
        }
      }

      const days = Math.floor(diffSeconds / 86400);
      const hours = this.showDays
        ? Math.floor((diffSeconds % 86400) / 3600)
        : Math.floor(diffSeconds / 3600);
      const minutes = Math.floor((diffSeconds % 3600) / 60);
      const seconds = diffSeconds % 60;

      if (this.daysUnitEl) this.daysUnitEl.hidden = !this.showDays;
      if (this.daysEl) this.daysEl.textContent = this.pad(days);
      if (this.hoursEl) this.hoursEl.textContent = this.pad(hours);
      if (this.minutesEl) this.minutesEl.textContent = this.pad(minutes);
      if (this.secondsEl) this.secondsEl.textContent = this.pad(seconds);

      this.updateButtonsForSession(ended);
    }

    async handleAddToCart(btn) {
      if (btn.disabled) return;
      const variantId = btn.dataset.variantId;

      btn.dataset.loading = 'true';
      btn.disabled = true;
      btn.textContent = this.addingLabel;

      if (!variantId) {
        window.setTimeout(() => {
          delete btn.dataset.loading;
          btn.disabled = false;
          btn.classList.add('is-added');
          btn.textContent = this.addedLabel;
          if (this.liveRegion) {
            this.liveRegion.textContent = `${btn.dataset.demoTitle || 'Produk'} ditambahkan (mode pratinjau).`;
          }
          window.setTimeout(() => {
            btn.classList.remove('is-added');
            this.tick();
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
          const renderPayload = data.items ? { ...data, key: data.items[0]?.key, id: data.items[0]?.id } : data;
          cart.renderContents(renderPayload);
        }

        if (typeof window.publish === 'function' && window.PUB_SUB_EVENTS && window.PUB_SUB_EVENTS.cartUpdate) {
          window.publish(window.PUB_SUB_EVENTS.cartUpdate, {
            source: 'exp-flash-sale',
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
          this.tick();
        }, 1800);
      } catch (error) {
        console.error('[ExpFlashSale]', error);
        btn.textContent = error.message.slice(0, 24);
        window.setTimeout(() => {
          this.tick();
        }, 2000);
      } finally {
        delete btn.dataset.loading;
        if (!this.isSessionEnded(Date.now())) {
          btn.disabled = false;
        }
      }
    }

    handleClick(evt) {
      const tab = evt.target.closest('[data-cfs-tab]');
      if (tab) {
        this.selectedTab = tab.dataset.cfsTab;
        this.syncTabButtons();
        this.tick();
        return;
      }

      const atcBtn = evt.target.closest('[data-cfs-atc]');
      if (atcBtn) {
        this.handleAddToCart(atcBtn);
      }
    }
  }

  customElements.define('exp-flash-sale', ExpFlashSale);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-flash-sale');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-flash-sale');
    if (el && typeof el.destroy === 'function') el.destroy();
  });
}
