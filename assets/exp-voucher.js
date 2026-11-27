if (!customElements.get('exp-voucher')) {
  class ExpVoucher extends HTMLElement {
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
    }

    init() {
      this.destroy();

      this.copyLabel = this.dataset.copyLabel || 'Salin';
      this.copiedLabel = this.dataset.copiedLabel || 'Copied ✓';
      this.expiredLabel = this.dataset.expiredLabel || 'Habis';
      this.timezone = this.dataset.timezone || '+07:00';
      this.liveRegion = this.querySelector('[data-cvc-live]');

      this.checkAutoExpiry();
      this.onClick = this.handleClick.bind(this);
      this.addEventListener('click', this.onClick);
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

    checkAutoExpiry() {
      const now = Date.now();
      this.querySelectorAll('[data-cvc-card]').forEach((card) => {
        if (card.dataset.expired === 'true') return;
        const expiryMs = this.parseDateTime(card.dataset.expiryDatetime, this.timezone);
        if (expiryMs !== null && now >= expiryMs) {
          card.dataset.expired = 'true';
          card.classList.add('cvc-card--expired');
          const btn = card.querySelector('[data-cvc-copy-btn]');
          if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-disabled', 'true');
            btn.classList.remove('is-copied');
            btn.textContent = this.expiredLabel;
          }
        }
      });
    }

    async copyToClipboard(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (err) {
          // Fallback below
        }
      }
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch (err) {
        copied = false;
      }
      document.body.removeChild(textarea);
      return copied;
    }

    async handleCopy(btn) {
      if (btn.disabled) return;
      const code = btn.dataset.code || '';
      if (!code) return;

      await this.copyToClipboard(code);

      this.querySelectorAll('[data-cvc-copy-btn]').forEach((otherBtn) => {
        if (otherBtn.disabled || otherBtn === btn) return;
        otherBtn.classList.remove('is-copied');
        otherBtn.textContent = this.copyLabel;
      });

      btn.classList.add('is-copied');
      btn.textContent = this.copiedLabel;

      if (this.liveRegion) {
        this.liveRegion.textContent = `Kode voucher ${code} berhasil disalin.`;
      }
    }

    handleAccordion(btn) {
      const targetId = btn.getAttribute('aria-controls');
      const panel = targetId ? this.querySelector(`#${CSS.escape(targetId)}`) : null;
      if (!panel) return;
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!isExpanded));
      panel.hidden = isExpanded;
    }

    handleClick(evt) {
      const copyBtn = evt.target.closest('[data-cvc-copy-btn]');
      if (copyBtn) {
        this.handleCopy(copyBtn);
        return;
      }
      const accBtn = evt.target.closest('[data-cvc-accordion-btn]');
      if (accBtn) {
        this.handleAccordion(accBtn);
      }
    }
  }

  customElements.define('exp-voucher', ExpVoucher);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-voucher');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-voucher');
    if (el && typeof el.destroy === 'function') el.destroy();
  });

  document.addEventListener('shopify:block:select', (evt) => {
    const card = evt.target && evt.target.closest && evt.target.closest('[data-cvc-card]');
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  });
}
