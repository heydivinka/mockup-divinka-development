if (!customElements.get('exp-announcement')) {
  class ExpAnnouncement extends HTMLElement {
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
      this.barEl = this.querySelector('[data-cac-bar]');
      this.editorNotice = this.querySelector('[data-cac-editor-notice]');
      this.panels = {
        active: this.querySelector('[data-cac-panel="active"]'),
        coming_soon: this.querySelector('[data-cac-panel="coming_soon"]'),
        ended: this.querySelector('[data-cac-panel="ended"]'),
      };

      this.stateMode = this.dataset.stateMode || 'auto';
      this.hideWhenEnded = this.dataset.hideWhenEnded === 'true';
      this.showDays = this.dataset.showDays === 'true';
      this.isDesignMode = this.dataset.designMode === 'true' || Boolean(window.Shopify && window.Shopify.designMode);

      this.startMs = this.parseDateTime(this.dataset.startTime, this.dataset.timezone);
      this.endMs = this.parseDateTime(this.dataset.endTime, this.dataset.timezone);
      this.fallbackEndMs = Date.now() + (4 * 3600 + 23 * 60 + 45) * 1000;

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

    resolveState(now) {
      if (this.stateMode !== 'auto') {
        return this.stateMode;
      }
      if (this.startMs !== null && now < this.startMs) {
        return 'coming_soon';
      }
      if (this.endMs !== null && now >= this.endMs) {
        return 'ended';
      }
      return 'active';
    }

    pad(num) {
      return String(Math.max(0, Math.floor(num))).padStart(2, '0');
    }

    updateTimer(panelKey, targetMs, now) {
      const container = this.querySelector(`[data-cac-timer="${panelKey}"]`);
      if (!container) return;

      let diffSeconds = 0;
      if (targetMs !== null && targetMs > now) {
        diffSeconds = Math.floor((targetMs - now) / 1000);
      } else if (this.stateMode !== 'auto' && this.fallbackEndMs > now) {
        diffSeconds = Math.floor((this.fallbackEndMs - now) / 1000);
      }

      const days = Math.floor(diffSeconds / 86400);
      const hours = this.showDays
        ? Math.floor((diffSeconds % 86400) / 3600)
        : Math.floor(diffSeconds / 3600);
      const minutes = Math.floor((diffSeconds % 3600) / 60);
      const seconds = diffSeconds % 60;

      const daysEl = container.querySelector('[data-cac-days]');
      const hoursEl = container.querySelector('[data-cac-hours]');
      const minutesEl = container.querySelector('[data-cac-minutes]');
      const secondsEl = container.querySelector('[data-cac-seconds]');
      const daysUnit = container.querySelector('[data-cac-unit="days"]');

      if (daysUnit) {
        daysUnit.hidden = !this.showDays;
      }
      if (daysEl) daysEl.textContent = this.pad(days);
      if (hoursEl) hoursEl.textContent = this.pad(hours);
      if (minutesEl) minutesEl.textContent = this.pad(minutes);
      if (secondsEl) secondsEl.textContent = this.pad(seconds);
    }

    tick() {
      const now = Date.now();
      const currentState = this.resolveState(now);
      this.setAttribute('data-active-state', currentState);

      if (currentState === 'ended' && this.hideWhenEnded) {
        if (this.isDesignMode) {
          if (this.barEl) this.barEl.hidden = true;
          if (this.editorNotice) this.editorNotice.hidden = false;
        } else if (this.sectionWrapper) {
          this.sectionWrapper.classList.add('cac-section--hidden');
        } else {
          this.hidden = true;
        }
        return;
      }

      if (this.sectionWrapper) {
        this.sectionWrapper.classList.remove('cac-section--hidden');
      }
      this.hidden = false;
      if (this.barEl) this.barEl.hidden = false;
      if (this.editorNotice) this.editorNotice.hidden = true;

      Object.entries(this.panels).forEach(([key, panel]) => {
        if (panel) panel.hidden = key !== currentState;
      });

      if (currentState === 'active') {
        this.updateTimer('active', this.endMs, now);
      } else if (currentState === 'coming_soon') {
        this.updateTimer('coming_soon', this.startMs, now);
      }
    }
  }

  customElements.define('exp-announcement', ExpAnnouncement);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-announcement');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-announcement');
    if (el && typeof el.destroy === 'function') el.destroy();
  });
}
