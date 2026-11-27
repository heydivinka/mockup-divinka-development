if (!customElements.get('exp-hero')) {
  class ExpHero extends HTMLElement {
    connectedCallback() {
      this.init();
    }

    disconnectedCallback() {
      this.destroy();
    }

    destroy() {
      if (this.intervalId) {
        window.clearInterval(this.intervalId);
        this.intervalId = null;
      }
    }

    init() {
      this.destroy();

      this.sectionWrapper = this.closest('.shopify-section');
      this.wrapperEl = this.querySelector('[data-cch-wrapper]');
      this.editorNotice = this.querySelector('[data-cch-editor-notice]');
      this.countdownWrap = this.querySelector('[data-cch-countdown-wrap]');
      this.endedNotice = this.querySelector('[data-cch-ended-notice]');
      this.ctaLabelEl = this.querySelector('[data-cch-cta-label]');
      this.ctaSubEl = this.querySelector('[data-cch-cta-sub]');

      this.daysEl = this.querySelector('[data-cch-days]');
      this.hoursEl = this.querySelector('[data-cch-hours]');
      this.minutesEl = this.querySelector('[data-cch-minutes]');
      this.secondsEl = this.querySelector('[data-cch-seconds]');

      this.previewState = this.dataset.previewState || 'auto';
      this.expiredBehavior = this.dataset.expiredBehavior || 'show_ended_notice';
      this.activeCtaLabel = this.dataset.ctaActiveLabel || '';
      this.expiredCtaLabel = this.dataset.ctaExpiredLabel || '';
      this.isDesignMode = this.dataset.designMode === 'true' || Boolean(window.Shopify && window.Shopify.designMode);
      this.endMs = this.parseDateTime(this.dataset.endTime, this.dataset.timezone);

      this.tick = this.tick.bind(this);
      this.tick();
      if (this.countdownWrap) {
        this.intervalId = window.setInterval(this.tick, 1000);
      }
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

    applyExpiredState() {
      this.setAttribute('data-expired', 'true');

      if (this.expiredBehavior === 'hide_section') {
        if (this.isDesignMode) {
          if (this.wrapperEl) this.wrapperEl.hidden = true;
          if (this.editorNotice) this.editorNotice.hidden = false;
        } else if (this.sectionWrapper) {
          this.sectionWrapper.classList.add('cch-section--hidden');
        } else {
          this.hidden = true;
        }
        return;
      }

      this.resetVisibility();
      if (this.countdownWrap) this.countdownWrap.hidden = true;
      if (this.endedNotice) {
        this.endedNotice.hidden = this.expiredBehavior !== 'show_ended_notice';
      }
      if (this.ctaLabelEl && this.expiredCtaLabel) {
        this.ctaLabelEl.textContent = this.expiredCtaLabel;
      }
      if (this.ctaSubEl && this.expiredCtaLabel) {
        this.ctaSubEl.hidden = true;
      }
    }

    resetVisibility() {
      if (this.sectionWrapper) this.sectionWrapper.classList.remove('cch-section--hidden');
      this.hidden = false;
      if (this.wrapperEl) this.wrapperEl.hidden = false;
      if (this.editorNotice) this.editorNotice.hidden = true;
    }

    tick() {
      const now = Date.now();
      const isExpired =
        this.previewState === 'expired' ||
        (this.previewState === 'auto' && this.endMs !== null && now >= this.endMs);

      if (isExpired) {
        this.applyExpiredState();
        return;
      }

      this.setAttribute('data-expired', 'false');
      this.resetVisibility();
      if (this.countdownWrap) this.countdownWrap.hidden = false;
      if (this.endedNotice) this.endedNotice.hidden = true;
      if (this.ctaLabelEl && this.activeCtaLabel) {
        this.ctaLabelEl.textContent = this.activeCtaLabel;
      }
      if (this.ctaSubEl) {
        this.ctaSubEl.hidden = false;
      }

      let diffSeconds = 1 * 86400 + 4 * 3600 + 23 * 60 + 45;
      if (this.endMs !== null && this.endMs > now) {
        diffSeconds = Math.floor((this.endMs - now) / 1000);
      }

      const days = Math.floor(diffSeconds / 86400);
      const hours = Math.floor((diffSeconds % 86400) / 3600);
      const minutes = Math.floor((diffSeconds % 3600) / 60);
      const seconds = diffSeconds % 60;

      if (this.daysEl) this.daysEl.textContent = this.pad(days);
      if (this.hoursEl) this.hoursEl.textContent = this.pad(hours);
      if (this.minutesEl) this.minutesEl.textContent = this.pad(minutes);
      if (this.secondsEl) this.secondsEl.textContent = this.pad(seconds);
    }
  }

  customElements.define('exp-hero', ExpHero);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-hero');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-hero');
    if (el && typeof el.destroy === 'function') el.destroy();
  });
}
