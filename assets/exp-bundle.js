if (!customElements.get('exp-bundle')) {
  class ExpBundle extends HTMLElement {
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
      if (this.feedbackTimer) {
        window.clearTimeout(this.feedbackTimer);
        this.feedbackTimer = null;
      }
    }

    init() {
      this.destroy();

      this.requiredCount = Math.max(2, parseInt(this.dataset.requiredCount, 10) || 3);
      this.enableDiscount = this.dataset.enableDiscount !== 'false';
      this.discountPercent = this.enableDiscount
        ? Math.max(0, Math.min(90, parseFloat(this.dataset.discountPercent) || 0))
        : 0;
      this.discountCode = this.enableDiscount ? (this.dataset.discountCode || '').trim() : '';
      this.moneyFormat = this.dataset.moneyFormat || 'Rp{{amount_no_decimals_with_comma_separator}}';
      this.moneySampleSpec = this.parseMoneySample(this.dataset.moneySample || '');
      this.bundleTitle = this.dataset.bundleTitle || 'Custom Hampers Bundle';

      this.selectLabel = this.dataset.selectLabel || '+ Pilih';
      this.selectedLabel = this.dataset.selectedLabel || 'Terpilih ✓';
      this.choicePrefix = this.dataset.choicePrefix || 'Your choice';
      this.slotPlaceholder = this.dataset.slotPlaceholder || 'Produk';
      this.ctaEmpty = this.dataset.ctaEmpty || `Pilih ${this.requiredCount} Produk Dulu untuk Checkout`;
      this.ctaPartial = this.dataset.ctaPartial || 'Pilih [remaining] Produk Lagi untuk Checkout';
      this.ctaComplete = this.dataset.ctaComplete || 'Add All to Cart';
      this.ctaLoading = this.dataset.ctaLoading || 'Menambahkan Bundle...';
      this.savingsPrefix = this.dataset.savingsPrefix || 'Hemat';

      this.counterEl = this.querySelector('[data-cbb-counter]');
      this.progressEl = this.querySelector('[data-cbb-progress]');
      this.slotsContainer = this.querySelector('[data-cbb-slots]');
      this.feedbackEl = this.querySelector('[data-cbb-feedback]');
      this.normalTotalEl = this.querySelector('[data-cbb-normal-total]');
      this.bundleTotalEl = this.querySelector('[data-cbb-bundle-total]');
      this.savingsEl = this.querySelector('[data-cbb-savings]');
      this.submitBtn = this.querySelector('[data-cbb-submit]');
      this.successPanel = this.querySelector('[data-cbb-success]');
      this.liveRegion = this.querySelector('[data-cbb-live]');

      this.selectedIds = [];
      this.isSuccess = false;
      this.isSubmitting = false;

      this.querySelectorAll('[data-cbb-item]').forEach((item) => {
        if (
          item.dataset.preselected === 'true' &&
          item.dataset.unavailable !== 'true' &&
          this.selectedIds.length < this.requiredCount
        ) {
          this.selectedIds.push(item.dataset.itemId);
        }
      });

      this.onClick = this.handleClick.bind(this);
      this.addEventListener('click', this.onClick);

      this.render();
    }

    parseMoneySample(sample) {
      if (!sample) return null;
      const withDecimals = sample.match(/^(.*?)1([^\d]?)000([^\d])25(.*)$/);
      if (withDecimals) {
        return {
          prefix: withDecimals[1],
          thousands: withDecimals[2],
          decimal: withDecimals[3],
          precision: 2,
          suffix: withDecimals[4],
        };
      }
      const noDecimals = sample.match(/^(.*?)1([^\d]?)000(.*)$/);
      if (noDecimals) {
        return {
          prefix: noDecimals[1],
          thousands: noDecimals[2],
          decimal: '',
          precision: 0,
          suffix: noDecimals[3],
        };
      }
      return null;
    }

    formatNumberWithDelimiters(number, precision, thousands, decimal) {
      const fixed = (Number(number) / 100).toFixed(precision);
      const parts = fixed.split('.');
      const whole = parts[0].replace(/(\d)(?=(\d{3})+(?!\d))/g, `$1${thousands}`);
      const cents = parts[1] ? `${decimal}${parts[1]}` : '';
      return `${whole}${cents}`;
    }

    formatMoney(cents) {
      if (this.moneySampleSpec) {
        const { prefix, thousands, decimal, precision, suffix } = this.moneySampleSpec;
        const formatted = this.formatNumberWithDelimiters(cents, precision, thousands, decimal);
        return `${prefix}${formatted}${suffix}`;
      }

      const format = this.moneyFormat || 'Rp{{amount_no_decimals_with_comma_separator}}';
      const tokenRegex = /\{\{\s*(\w+)\s*\}\}/;
      const match = format.match(tokenRegex);
      if (!match) {
        return this.formatNumberWithDelimiters(cents, 0, '.', ',');
      }

      let formatted = '';
      switch (match[1]) {
        case 'amount':
          formatted = this.formatNumberWithDelimiters(cents, 2, ',', '.');
          break;
        case 'amount_no_decimals':
          formatted = this.formatNumberWithDelimiters(cents, 0, ',', '.');
          break;
        case 'amount_with_comma_separator':
          formatted = this.formatNumberWithDelimiters(cents, 2, '.', ',');
          break;
        case 'amount_no_decimals_with_comma_separator':
          formatted = this.formatNumberWithDelimiters(cents, 0, '.', ',');
          break;
        case 'amount_with_space_separator':
          formatted = this.formatNumberWithDelimiters(cents, 2, ' ', ',');
          break;
        case 'amount_no_decimals_with_space_separator':
          formatted = this.formatNumberWithDelimiters(cents, 0, ' ', ',');
          break;
        default:
          formatted = this.formatNumberWithDelimiters(cents, 0, '.', ',');
      }

      return format.replace(tokenRegex, formatted);
    }

    getItemEl(itemId) {
      return this.querySelector(`[data-cbb-item][data-item-id="${CSS.escape(itemId)}"]`);
    }

    showFeedback(message) {
      if (!this.feedbackEl) return;
      this.feedbackEl.textContent = message;
      this.feedbackEl.hidden = false;
      if (this.feedbackTimer) window.clearTimeout(this.feedbackTimer);
      this.feedbackTimer = window.setTimeout(() => {
        this.feedbackEl.hidden = true;
      }, 2800);
    }

    toggleItem(itemEl) {
      if (!itemEl || itemEl.dataset.unavailable === 'true' || this.isSubmitting) return;
      const id = itemEl.dataset.itemId;
      const idx = this.selectedIds.indexOf(id);

      this.isSuccess = false;

      if (idx > -1) {
        this.selectedIds.splice(idx, 1);
      } else {
        if (this.selectedIds.length >= this.requiredCount) {
          this.showFeedback(
            `Maksimal ${this.requiredCount} produk sudah dipilih. Hapus salah satu slot untuk mengganti.`
          );
          return;
        }
        this.selectedIds.push(id);
      }

      this.render();
    }

    render() {
      const count = this.selectedIds.length;
      const remaining = Math.max(0, this.requiredCount - count);
      const isComplete = count === this.requiredCount;

      let builderState = 'empty';
      if (this.isSuccess) {
        builderState = 'success';
      } else if (isComplete) {
        builderState = 'complete';
      } else if (count > 0) {
        builderState = 'partial';
      }
      this.setAttribute('data-builder-state', builderState);

      this.querySelectorAll('[data-cbb-item]').forEach((item) => {
        const isSelected = this.selectedIds.includes(item.dataset.itemId);
        const isUnavailable = item.dataset.unavailable === 'true';
        item.classList.toggle('is-selected', isSelected);

        const trigger = item.querySelector('[data-cbb-toggle]');
        const pill = item.querySelector('[data-cbb-pill]');
        if (trigger && !isUnavailable) {
          trigger.setAttribute('aria-pressed', String(isSelected));
        }
        if (pill && !isUnavailable) {
          pill.textContent = isSelected ? this.selectedLabel : this.selectLabel;
        }
      });

      if (this.counterEl) {
        this.counterEl.textContent = isComplete
          ? `${this.choicePrefix} ${count}/${this.requiredCount} ✓`
          : `${this.choicePrefix} ${count}/${this.requiredCount}`;
      }
      if (this.progressEl) {
        const pct = Math.min(100, Math.round((count / this.requiredCount) * 100));
        this.progressEl.style.width = `${pct}%`;
      }

      if (this.slotsContainer) {
        this.slotsContainer.innerHTML = '';
        for (let i = 0; i < this.requiredCount; i += 1) {
          const itemId = this.selectedIds[i];
          const slotEl = document.createElement('div');

          if (itemId) {
            const itemEl = this.getItemEl(itemId);
            const imgUrl = itemEl?.dataset.imageUrl || '';
            const shortName = itemEl?.dataset.shortName || `${this.slotPlaceholder} ${i + 1}`;
            const emoji = itemEl?.dataset.iconEmoji || '🧴';

            slotEl.className = 'cbb-slot cbb-slot--filled';

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'cbb-slot-remove';
            removeBtn.dataset.cbbRemove = itemId;
            removeBtn.setAttribute('aria-label', `Hapus ${shortName}`);
            removeBtn.textContent = '×';
            slotEl.appendChild(removeBtn);

            const thumbWrap = document.createElement('span');
            thumbWrap.className = 'cbb-slot-thumb';
            if (imgUrl) {
              const img = document.createElement('img');
              img.src = imgUrl;
              img.alt = shortName;
              img.width = 40;
              img.height = 40;
              img.loading = 'lazy';
              thumbWrap.appendChild(img);
            } else {
              const emojiSpan = document.createElement('span');
              emojiSpan.className = 'cbb-slot-emoji';
              emojiSpan.setAttribute('aria-hidden', 'true');
              emojiSpan.textContent = emoji;
              thumbWrap.appendChild(emojiSpan);
            }
            slotEl.appendChild(thumbWrap);

            const label = document.createElement('span');
            label.className = 'cbb-slot-label';
            label.textContent = shortName;
            slotEl.appendChild(label);
          } else {
            slotEl.className = 'cbb-slot cbb-slot--empty';
            const plus = document.createElement('span');
            plus.className = 'cbb-slot-plus';
            plus.setAttribute('aria-hidden', 'true');
            plus.textContent = '+';
            const label = document.createElement('span');
            label.className = 'cbb-slot-label';
            label.textContent = `${this.slotPlaceholder} ${i + 1}`;
            slotEl.appendChild(plus);
            slotEl.appendChild(label);
          }

          this.slotsContainer.appendChild(slotEl);
        }
      }

      let normalTotalCents = 0;
      this.selectedIds.forEach((id) => {
        const el = this.getItemEl(id);
        normalTotalCents += parseInt(el?.dataset.priceCents, 10) || 0;
      });

      const discountCents = Math.round(normalTotalCents * (this.discountPercent / 100));
      const bundleTotalCents = Math.max(0, normalTotalCents - discountCents);

      if (this.normalTotalEl) {
        this.normalTotalEl.textContent = this.formatMoney(normalTotalCents);
        this.normalTotalEl.classList.toggle('is-struck', count > 0 && this.discountPercent > 0);
      }

      if (this.bundleTotalEl) {
        this.bundleTotalEl.textContent = this.formatMoney(bundleTotalCents);
      }

      if (this.savingsEl) {
        if (count > 0 && discountCents > 0) {
          this.savingsEl.textContent = `${this.savingsPrefix} ${this.formatMoney(discountCents)}`;
          this.savingsEl.hidden = false;
        } else {
          this.savingsEl.hidden = true;
        }
      }

      if (this.successPanel) {
        this.successPanel.hidden = !this.isSuccess;
      }

      if (this.submitBtn) {
        this.submitBtn.hidden = this.isSuccess;
        if (this.isSubmitting) {
          this.submitBtn.disabled = true;
          this.submitBtn.setAttribute('aria-disabled', 'true');
          this.submitBtn.textContent = this.ctaLoading;
        } else if (count === 0) {
          this.submitBtn.disabled = true;
          this.submitBtn.setAttribute('aria-disabled', 'true');
          this.submitBtn.textContent = this.ctaEmpty;
        } else if (!isComplete) {
          this.submitBtn.disabled = true;
          this.submitBtn.setAttribute('aria-disabled', 'true');
          this.submitBtn.textContent = this.ctaPartial.replace('[remaining]', String(remaining));
        } else {
          this.submitBtn.disabled = false;
          this.submitBtn.removeAttribute('aria-disabled');
          this.submitBtn.textContent = `${this.ctaComplete} — ${this.formatMoney(bundleTotalCents)}`;
        }
      }
    }

    async handleSubmit() {
      if (this.selectedIds.length !== this.requiredCount || this.isSubmitting) return;

      const selectedItems = this.selectedIds
        .map((id) => this.getItemEl(id))
        .filter(Boolean);

      const shopifyLineItems = selectedItems
        .filter((el) => el.dataset.variantId)
        .map((el) => ({
          id: Number(el.dataset.variantId),
          quantity: 1,
          properties: {
            Bundle: this.bundleTitle,
          },
        }));

      this.isSubmitting = true;
      this.render();

      if (shopifyLineItems.length === 0) {
        window.setTimeout(() => {
          this.isSubmitting = false;
          this.isSuccess = true;
          this.render();
          if (this.liveRegion) {
            this.liveRegion.textContent = 'Bundle berhasil ditambahkan (mode pratinjau).';
          }
        }, 450);
        return;
      }

      const cart = document.querySelector('cart-notification') || document.querySelector('cart-drawer');
      const hasDiscountCode = Boolean(this.enableDiscount && this.discountCode);
      const sectionIds =
        cart && typeof cart.getSectionsToRender === 'function'
          ? cart.getSectionsToRender().map((s) => s.id)
          : null;

      if (cart && typeof cart.setActiveElement === 'function') {
        cart.setActiveElement(this.submitBtn);
      }

      const addPayload = { items: shopifyLineItems };
      if (!hasDiscountCode && sectionIds) {
        addPayload.sections = sectionIds;
        addPayload.sections_url = window.location.pathname;
      }

      try {
        const addUrl = `${(window.routes && window.routes.cart_add_url) || '/cart/add'}.js`;
        const response = await fetch(addUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(addPayload),
        });
        const addData = await response.json();

        if (!response.ok || addData.status) {
          throw new Error(addData.description || addData.message || 'Gagal menambahkan bundle ke keranjang.');
        }

        let finalData = addData;
        let finalSections = addData.sections;

        if (hasDiscountCode) {
          const updateUrl = `${(window.routes && window.routes.cart_update_url) || '/cart/update'}.js`;
          const updatePayload = { discount: this.discountCode };
          if (sectionIds) {
            updatePayload.sections = sectionIds;
            updatePayload.sections_url = window.location.pathname;
          }

          try {
            const updateRes = await fetch(updateUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify(updatePayload),
            });
            const updateData = await updateRes.json();

            if (updateRes.ok && !updateData.status) {
              finalData = updateData;
              if (updateData.sections) {
                finalSections = updateData.sections;
              }
              if (Array.isArray(updateData.discount_codes)) {
                const matched = updateData.discount_codes.find(
                  (d) => d.code && d.code.toUpperCase() === this.discountCode.toUpperCase()
                );
                if (matched && matched.applicable === false) {
                  console.warn(
                    `[ExpBundle] Kode diskon "${this.discountCode}" belum memenuhi syarat di Shopify Admin (cek produk/koleksi atau min. kuantitas).`
                  );
                }
              }
            } else {
              const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
              await fetch(`${root}discount/${encodeURIComponent(this.discountCode)}`, {
                credentials: 'same-origin',
              });
            }
          } catch (discountErr) {
            console.warn('[ExpBundle] Gagal menerapkan kode diskon via /cart/update.js:', discountErr);
            try {
              const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
              await fetch(`${root}discount/${encodeURIComponent(this.discountCode)}`, {
                credentials: 'same-origin',
              });
            } catch (_fallbackErr) {
              // Abaikan jika fallback gagal; item tetap berhasil masuk keranjang
            }
          }
        }

        if (cart && typeof cart.renderContents === 'function') {
          if (!finalSections && sectionIds && sectionIds.length > 0) {
            try {
              const secRes = await fetch(
                `${window.location.pathname}?sections=${encodeURIComponent(sectionIds.join(','))}`
              );
              if (secRes.ok) finalSections = await secRes.json();
            } catch (_secErr) {
              // Tetap lanjutkan tanpa menghentikan state sukses
            }
          }
          if (finalSections) {
            if (cart.classList.contains('is-empty')) cart.classList.remove('is-empty');
            const firstAdded = addData.items ? addData.items[0] : addData;
            const renderPayload = {
              ...finalData,
              sections: finalSections,
              key: firstAdded?.key,
              id: firstAdded?.id,
            };
            cart.renderContents(renderPayload);
          }
        }

        if (typeof window.publish === 'function' && window.PUB_SUB_EVENTS && window.PUB_SUB_EVENTS.cartUpdate) {
          window.publish(window.PUB_SUB_EVENTS.cartUpdate, {
            source: 'exp-bundle',
            cartData: finalData,
          });
        }

        this.isSuccess = true;
        if (this.liveRegion) {
          this.liveRegion.textContent = hasDiscountCode
            ? `Semua produk bundle berhasil ditambahkan ke keranjang dengan kode diskon ${this.discountCode}.`
            : 'Semua produk bundle berhasil ditambahkan ke keranjang.';
        }
      } catch (error) {
        console.error('[ExpBundle]', error);
        this.showFeedback(error.message || 'Terjadi kesalahan saat menambahkan ke keranjang.');
      } finally {
        this.isSubmitting = false;
        this.render();
      }
    }

    handleReset() {
      this.selectedIds = [];
      this.isSuccess = false;
      this.render();
    }

    handleClick(evt) {
      const toggleBtn = evt.target.closest('[data-cbb-toggle]');
      if (toggleBtn) {
        this.toggleItem(toggleBtn.closest('[data-cbb-item]'));
        return;
      }

      const removeBtn = evt.target.closest('[data-cbb-remove]');
      if (removeBtn) {
        const itemEl = this.getItemEl(removeBtn.dataset.cbbRemove);
        if (itemEl) this.toggleItem(itemEl);
        return;
      }

      if (evt.target.closest('[data-cbb-submit]')) {
        this.handleSubmit();
        return;
      }

      if (evt.target.closest('[data-cbb-reset]')) {
        this.handleReset();
      }
    }
  }

  customElements.define('exp-bundle', ExpBundle);

  document.addEventListener('shopify:section:load', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-bundle');
    if (el && typeof el.init === 'function') el.init();
  });

  document.addEventListener('shopify:section:unload', (evt) => {
    const el = evt.target && evt.target.querySelector('exp-bundle');
    if (el && typeof el.destroy === 'function') el.destroy();
  });
}
