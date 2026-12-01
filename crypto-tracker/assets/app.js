document.addEventListener('DOMContentLoaded', () => {
    const refreshButton = document.getElementById('refreshPrices');
    const livePulse = document.getElementById('livePulse');
    const quantityInput = document.getElementById('quantity');
    const entryPriceInput = document.getElementById('entry_price');
    const totalCostInput = document.getElementById('total_cost');
    const closeModal = document.getElementById('closeModal');
    const closeModalForm = document.getElementById('closeModalForm');
    const closeOrderIdInput = document.getElementById('closeModalOrderId');
    const closePriceInput = document.getElementById('close_price_modal');
    const closeFeeInput = document.getElementById('close_fee_modal');
    const closeModalTitle = document.getElementById('closeModalTitle');
    const closeModalAsset = document.getElementById('closeModalAsset');
    const closeRemainingHelper = document.getElementById('closeRemainingHelper');
    const closeCurrencyBadge = document.getElementById('closeCurrencyBadge');
    const closeModalDismiss = document.getElementById('closeModalDismiss');
    const closeModalCancel = document.getElementById('closeModalCancel');
    const filterForm = document.getElementById('integratedFilters');
    const assetFilterSelect = document.getElementById('filter_asset');
    const statusFilterRadios = document.querySelectorAll('input[name="status"]');
    const topNavButtons = document.querySelectorAll('.nav-btn');
    const viewSections = document.querySelectorAll('.view-section');
    const ordersTable = document.getElementById('ordersTable');
    const orderSearch = document.getElementById('orderSearch');

    let livePrices = {};
    let symbolPrices = {};
    let fxRates = {};

    function formatNumber(value) {
        return Number.parseFloat(value).toFixed(8);
    }

    function formatNok(value) {
        if (!Number.isFinite(value)) return '-';
        return `${value.toLocaleString('nb-NO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} NOK`;
    }

    function formatPercent(value) {
        if (!Number.isFinite(value)) return '-';
        return `${value.toFixed(2)}%`;
    }

    function parsePositiveNumber(value) {
        const parsed = Number.parseFloat(value);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }

    function formatWithCurrency(amount, currency) {
        if (!Number.isFinite(amount)) return '-';
        return `${formatNumber(amount)} ${currency}`;
    }

    function computeRemainingCostBasis({ remaining, quantity, entryPrice, totalCost }) {
        if (!Number.isFinite(remaining) || remaining <= 0) return null;
        if (Number.isFinite(totalCost)) return totalCost;
        if (Number.isFinite(entryPrice)) {
            return remaining * entryPrice;
        }
        return null;
    }

    function resolveLivePrice(assetSymbol, preferredCurrency = 'USD', priceMap = livePrices, symbolMap = symbolPrices) {
        const available = priceMap?.[assetSymbol];

        if (available?.[preferredCurrency]) {
            return { price: available[preferredCurrency], currency: preferredCurrency, source: 'direkte match (pris-matrise)' };
        }

        const flatSymbol = `${assetSymbol}${preferredCurrency}`;
        if (symbolMap?.[flatSymbol]) {
            return { price: symbolMap[flatSymbol], currency: preferredCurrency, source: 'direkte match (symbolkart)' };
        }

        if (available) {
            const [firstQuote] = Object.keys(available);
            if (firstQuote) {
                return { price: available[firstQuote], currency: firstQuote, source: 'fallback (første notert valuta)' };
            }
        }

        const fallback = Object.entries(symbolMap || {}).find(([key]) => key.startsWith(assetSymbol));
        if (fallback) {
            const [symbol, price] = fallback;
            const quote = symbol.replace(assetSymbol, '') || null;
            return { price, currency: quote, source: 'fallback (symbolkart)' };
        }

        return { price: null, currency: null, source: 'ingen pris tilgjengelig' };
    }

    function convertToNok(amount, currency) {
        const rate = fxRates?.[currency];
        if (!Number.isFinite(amount) || !Number.isFinite(rate)) return null;
        return amount * rate;
    }

    function updatePortfolioSummary(priceMap = livePrices) {
        const totalInvestedEl = document.getElementById('totalInvestedNok');
        const realizedEl = document.getElementById('realizedNok');
        const unrealizedEl = document.getElementById('unrealizedNok');
        const roiEl = document.getElementById('lifetimeRoi');

        if (!totalInvestedEl || !realizedEl || !unrealizedEl || !roiEl) return;

        let totalInvestedNok = 0;
        let realizedNok = 0;
        let unrealizedNok = 0;
        const allocation = {};

        document.querySelectorAll('.order-card').forEach(card => {
            if (card.classList.contains('is-hidden')) return;

            const currency = (card.dataset.currency || 'USD').toUpperCase();
            const totalCost = Number.parseFloat(card.dataset.totalCost);
            const realizedProfit = Number.parseFloat(card.dataset.realizedProfit || '0');
            const entryPrice = Number.parseFloat(card.dataset.entryPrice);
            const remaining = Number.parseFloat(card.dataset.remaining);
            const assetSymbol = card.dataset.assetSymbol;

            const investedNok = convertToNok(totalCost, currency);
            if (Number.isFinite(investedNok)) {
                totalInvestedNok += investedNok;
            }

            const realizedNokValue = convertToNok(realizedProfit, currency);
            if (Number.isFinite(realizedNokValue)) {
                realizedNok += realizedNokValue;
            }

            if (remaining > 0 && Number.isFinite(entryPrice)) {
                const { price: livePrice, currency: liveCurrency } = resolveLivePrice(assetSymbol, currency, priceMap, symbolPrices);
                const priceCurrency = (liveCurrency || currency || '').toUpperCase();
                if (Number.isFinite(livePrice) && fxRates[priceCurrency]) {
                    const marketValueNok = convertToNok(remaining * livePrice, priceCurrency);
                    if (Number.isFinite(marketValueNok)) allocation[assetSymbol] = (allocation[assetSymbol] || 0) + marketValueNok;
                    const unrealizedNative = remaining * (livePrice - entryPrice);
                    const unrealizedNokValue = convertToNok(unrealizedNative, priceCurrency);
                    if (Number.isFinite(unrealizedNokValue)) {
                        unrealizedNok += unrealizedNokValue;
                    }
                }
            }
        });

        const lifetimeRoi = totalInvestedNok > 0 ? ((realizedNok + unrealizedNok) / totalInvestedNok) * 100 : null;

        totalInvestedEl.textContent = formatNok(totalInvestedNok);
        realizedEl.textContent = formatNok(realizedNok);
        unrealizedEl.textContent = formatNok(unrealizedNok);
        roiEl.textContent = formatPercent(lifetimeRoi);
        const allocationEl = document.getElementById('allocationBreakdown');
        if (allocationEl) {
            const entries = Object.entries(allocation).sort((a, b) => b[1] - a[1]);
            const totalMarketValue = entries.reduce((sum, entry) => sum + entry[1], 0);
            allocationEl.innerHTML = entries.length ? entries.map(([asset, value]) => {
                const share = totalMarketValue > 0 ? value / totalMarketValue * 100 : 0;
                return `<div class="allocation-row"><div><strong>${asset}</strong><span>${formatNok(value)} · ${formatPercent(share)}</span></div><span class="allocation-track"><i style="width:${share.toFixed(2)}%"></i></span></div>`;
            }).join('') : '<p class="muted">Ingen åpne posisjoner med tilgjengelig livepris.</p>';
        }
    }

    function updateAssetAverages() {
        const averagesContainer = document.getElementById('assetAverages');
        if (!averagesContainer) return;

        const assets = {};

        document.querySelectorAll('.order-card').forEach(card => {
            if (card.classList.contains('is-hidden')) return;

            const remaining = Number.parseFloat(card.dataset.remaining);
            const entryPrice = Number.parseFloat(card.dataset.entryPrice);
            const assetSymbol = (card.dataset.assetSymbol || card.dataset.asset || '').toUpperCase();
            const currency = (card.dataset.currency || 'USD').toUpperCase();

            if (!assetSymbol || !Number.isFinite(entryPrice) || !Number.isFinite(remaining) || remaining <= 0) {
                return;
            }

            const key = `${assetSymbol}-${currency}`;
            const { price: livePrice, currency: liveCurrency } = resolveLivePrice(assetSymbol, currency);
            if (!assets[key]) {
                assets[key] = { asset: assetSymbol, currency, totalQty: 0, totalCost: 0, livePrice, liveCurrency };
            }

            assets[key].totalQty += remaining;
            assets[key].totalCost += remaining * entryPrice;
            if (!Number.isFinite(assets[key].livePrice) && Number.isFinite(livePrice)) {
                assets[key].livePrice = livePrice;
                assets[key].liveCurrency = liveCurrency;
            }
        });

        const entries = Object.values(assets).sort((a, b) => a.asset.localeCompare(b.asset));
        averagesContainer.innerHTML = '';

        if (!entries.length) {
            averagesContainer.innerHTML = '<p class="muted">Ingen åpne posisjoner i filteret.</p>';
            return;
        }

        entries.forEach(entry => {
            const averagePrice = entry.totalQty > 0 ? entry.totalCost / entry.totalQty : null;
            const card = document.createElement('div');
            card.className = 'asset-average-card';
            card.innerHTML = `
                <div>
                    <p class="eyebrow">Valuta</p>
                    <p class="mono">${entry.asset}</p>
                </div>
                <div>
                    <p class="eyebrow">Snittpris</p>
                    <p class="mono">${formatWithCurrency(averagePrice, entry.currency)}</p>
                </div>
                <div>
                    <p class="eyebrow">Åpen mengde</p>
                    <p class="mono">${formatNumber(entry.totalQty)}</p>
                </div>
                <div class="preview-row">
                    <label>Forhåndsvis salg (snitt)</label>
                    <div class="input-with-addon">
                        <input type="number" step="0.00000001" min="0" class="asset-preview-price-input" placeholder="${Number.isFinite(entry.livePrice) ? formatNumber(entry.livePrice) : '0'}">
                        <span class="input-addon">${entry.currency}</span>
                    </div>
                    <p class="hint">Beregner fortjeneste for hele åpne mengden.</p>
                </div>
                <div class="preview-result">
                    <p class="eyebrow">Estimert fortjeneste</p>
                    <p class="mono profit asset-preview-profit">-</p>
                </div>
            `;
            const previewInput = card.querySelector('.asset-preview-price-input');
            const previewProfit = card.querySelector('.asset-preview-profit');
            const costBasis = averagePrice * entry.totalQty;

            const updateAssetPreview = () => {
                const sellPrice = parsePositiveNumber(previewInput?.value || '');
                if (!Number.isFinite(sellPrice) || !Number.isFinite(costBasis)) {
                    previewProfit.textContent = '-';
                    previewProfit.classList.remove('positive', 'negative');
                    return;
                }

                const profit = (sellPrice * entry.totalQty) - costBasis;
                previewProfit.textContent = formatWithCurrency(profit, entry.currency);
                previewProfit.classList.remove('positive', 'negative');
                if (profit > 0) previewProfit.classList.add('positive');
                if (profit < 0) previewProfit.classList.add('negative');
            };

            previewInput?.addEventListener('input', updateAssetPreview);

            if (Number.isFinite(entry.livePrice)) {
                previewInput.value = formatNumber(entry.livePrice);
                updateAssetPreview();
            }
            const chartButton = document.createElement('button');
            chartButton.type = 'button';
            chartButton.className = 'btn ghost';
            chartButton.dataset.pair = `${entry.asset}/${entry.currency}`;
            chartButton.textContent = `Vis graf · ${entry.asset}/${entry.currency}`;
            chartButton.addEventListener('click', () => globalThis.CryptoPairChart.open(entry.asset, entry.currency, averagePrice));
            card.appendChild(chartButton);
            averagesContainer.appendChild(card);
        });
    }

    let enteredOrderFields = [];
    function updateMissingOrderField(changedField) {
        const fields = {quantity:quantityInput, entry_price:entryPriceInput, total_cost:totalCostInput};
        if (Object.values(fields).some(field=>!field)) return;
        enteredOrderFields = enteredOrderFields.filter(key=>key!==changedField);
        if (parsePositiveNumber(fields[changedField].value)!==null) enteredOrderFields.push(changedField);
        const values = Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,parsePositiveNumber(field.value)]));
        const result = globalThis.CryptoOrderEntry.solve(values,enteredOrderFields);
        const pair = enteredOrderFields.filter(key=>values[key]!==null).slice(-2);
        if (pair.length<2) return;
        const computed = Object.keys(fields).find(key=>!pair.includes(key));
        fields[computed].value = Number.isFinite(result[computed]) ? String(Number(result[computed].toFixed(8))) : '';
        fields[computed].dataset.computed = 'true';
        pair.forEach(key=>delete fields[key].dataset.computed);
    }

    function applyFilters() {
        const assetValue = assetFilterSelect?.value.trim().toLowerCase() || '';
        const statusValue = Array.from(statusFilterRadios).find(radio => radio.checked)?.value || 'all';
        const searchValue = orderSearch?.value.trim().toLowerCase() || '';

        document.querySelectorAll('.order-card').forEach(card => {
            const matchesAsset = !assetValue || card.dataset.asset?.toLowerCase() === assetValue;
            const matchesStatus = statusValue === 'all' || card.dataset.status === statusValue;
            const matchesSearch = !searchValue || (card.dataset.search || '').includes(searchValue);
            card.classList.toggle('is-hidden', !(matchesAsset && matchesStatus && matchesSearch));
        });

        updateOrderCards(livePrices);
    }

    function updateOrderCards(priceMap = livePrices) {
        const cards = document.querySelectorAll('.order-card');

        cards.forEach(card => {
            if (card.classList.contains('is-hidden')) return;

            const entryPrice = Number.parseFloat(card.dataset.entryPrice);
            const remaining = Number.parseFloat(card.dataset.remaining);
            const assetSymbol = card.dataset.assetSymbol;
            const currency = (card.dataset.currency || 'USD').trim().toUpperCase();
            const profitEl = card.querySelector('.unrealized');
            const liveEl = card.querySelector('.order-live-price');
            const liveCurrencyChip = card.querySelector('.order-card__live .chip');

            const { price: feedPrice, currency: feedCurrency, source: resolutionSource } = resolveLivePrice(assetSymbol, currency, priceMap);
            const currentPrice = Number.isFinite(feedPrice) ? feedPrice : null;
            const displayCurrency = (feedCurrency || currency || '').toUpperCase();


            if (liveEl) {
                liveEl.textContent = Number.isFinite(currentPrice) ? formatWithCurrency(currentPrice, displayCurrency) : '-';
            }
            if (liveCurrencyChip && displayCurrency) {
                liveCurrencyChip.textContent = displayCurrency;
            }

            if (remaining <= 0 && profitEl) {
                profitEl.textContent = 'Lukket';
                profitEl.classList.remove('positive', 'negative');
                return;
            }

            if (Number.isFinite(currentPrice) && !Number.isNaN(entryPrice) && !Number.isNaN(remaining) && remaining > 0) {
                const profitNative = remaining * (currentPrice - entryPrice);
                const returnPercent = entryPrice > 0 ? ((currentPrice - entryPrice) / entryPrice) * 100 : Number.NEGATIVE_INFINITY;
                card.dataset.returnPercent = Number.isFinite(returnPercent) ? String(returnPercent) : String(Number.NEGATIVE_INFINITY);

                if (profitEl) {
                    profitEl.textContent = formatWithCurrency(profitNative, displayCurrency);
                    profitEl.classList.remove('positive', 'negative');
                    if (profitNative > 0) {
                        profitEl.classList.add('positive');
                    } else if (profitNative < 0) {
                        profitEl.classList.add('negative');
                    }
                }
            } else if (profitEl) {
                profitEl.textContent = '-';
                profitEl.classList.remove('positive', 'negative');
                card.dataset.returnPercent = String(Number.NEGATIVE_INFINITY);
            }
        });

        const sortableCards = Array.from(cards).filter(card => !card.classList.contains('is-hidden'));
        sortableCards
            .sort((a, b) => Number.parseFloat(b.dataset.returnPercent || '-Infinity') - Number.parseFloat(a.dataset.returnPercent || '-Infinity'))
            .forEach(card => ordersTable?.appendChild(card));


        updatePortfolioSummary(priceMap);
        updateAssetAverages();
        globalThis.CryptoPerformanceUI.update(livePrices, symbolPrices, fxRates);
    }

    function updatePreviewProfit(card) {
        const input = card.querySelector('.preview-price-input');
        const profitEl = card.querySelector('.preview-profit');
        if (!input || !profitEl) return;

        const price = parsePositiveNumber(input.value);
        const remaining = Number.parseFloat(card.dataset.remaining);
        const quantity = Number.parseFloat(card.dataset.quantity);
        const entryPrice = Number.parseFloat(card.dataset.entryPrice);
        const totalCost = Number.parseFloat(card.dataset.totalCost);
        const currency = (card.dataset.currency || 'USD').toUpperCase();

        if (!Number.isFinite(price) || !Number.isFinite(remaining) || remaining <= 0) {
            profitEl.textContent = '-';
            profitEl.classList.remove('positive', 'negative');
            return;
        }

        const costBasis = computeRemainingCostBasis({ remaining, quantity, entryPrice, totalCost });
        if (!Number.isFinite(costBasis)) {
            profitEl.textContent = '-';
            profitEl.classList.remove('positive', 'negative');
            return;
        }

        const profit = (remaining * price) - costBasis;
        profitEl.textContent = formatWithCurrency(profit, currency);
        profitEl.classList.remove('positive', 'negative');
        if (profit > 0) {
            profitEl.classList.add('positive');
        } else if (profit < 0) {
            profitEl.classList.add('negative');
        }
    }

    let priceController = null;
    async function fetchLivePrices() {
        priceController?.abort();
        const controller = new AbortController();
        priceController = controller;
        const timeout = setTimeout(()=>controller.abort(), 45000);
        const statusEl = document.getElementById('priceUpdated');
        if (statusEl) statusEl.textContent = 'Henter priser …';
        const params = new URLSearchParams();



        params.set('status', 'all');

        livePulse?.classList.add('active');
        refreshButton?.setAttribute('disabled', 'disabled');

        try {
            const queryString = params.toString();
            const path = queryString ? `prices.php?${queryString}` : 'prices.php';
            const response = await fetch(path, {signal:controller.signal, cache:'no-store'});
            if (!response.ok) {
                throw new Error(`Feed error (${response.status})`);
            }
            const data = await response.json();
            if (controller !== priceController) return;
            if (data.error) throw new Error(data.error);
            livePrices = data.prices || {};
            symbolPrices = data.symbol_prices || {};
            fxRates = data.fx_rates || {};
            const updated = document.getElementById('priceUpdated');
            if (updated) updated.textContent = `Oppdatert ${new Date().toLocaleTimeString('nb-NO', {hour:'2-digit', minute:'2-digit'})}`;
            updateOrderCards(livePrices);
        } catch (error) {
            if (controller !== priceController) return;
            const message = error.name === 'AbortError' ? 'Prishentingen tok for lang tid. Trykk Oppdater for å prøve igjen.' : 'Kunne ikke hente priser. Trykk Oppdater for å prøve igjen.';
            if (statusEl) statusEl.textContent = message;
            const performanceStatus = document.getElementById('performanceStatus');
            if (performanceStatus) performanceStatus.textContent = message;
        } finally {
            clearTimeout(timeout);
            if (controller !== priceController) return;
            refreshButton?.removeAttribute('disabled');
            setTimeout(() => livePulse?.classList.remove('active'), 800);
        }
    }

    [
        { element: quantityInput, name: 'quantity' },
        { element: entryPriceInput, name: 'entry_price' },
        { element: totalCostInput, name: 'total_cost' },
    ].forEach(({ element, name }) => {
        element?.addEventListener('input', () => updateMissingOrderField(name));
    });

    [assetFilterSelect, ...statusFilterRadios].forEach(element => {
        element?.addEventListener('change', () => {
            applyFilters();
        });
    });

    filterForm?.addEventListener('reset', () => {
        setTimeout(()=>{if(assetFilterSelect)assetFilterSelect.value='';statusFilterRadios.forEach(r=>r.checked=r.value==='all');if(orderSearch)orderSearch.value='';applyFilters();},0);
    });

    filterForm?.addEventListener('submit', (event) => {
        event.preventDefault();
        applyFilters();
    });

    refreshButton?.addEventListener('click', fetchLivePrices);
    orderSearch?.addEventListener('input', applyFilters);

    function activateView(targetId) {
        viewSections.forEach(section => {
            section.classList.toggle('is-hidden', section.id !== targetId);
        });
        topNavButtons.forEach(button => {
            button.classList.toggle('is-active', button.dataset.target === targetId);
        });
    }

    topNavButtons.forEach(button => {
        button.addEventListener('click', () => {
            const target = button.dataset.target;
            if (!target) return;
            activateView(target);
        });
    });

    function hideCloseModal() {
        closeModal?.classList.remove('open');
        document.body.classList.remove('modal-open');
        if (closeModalForm) {
            closeModalForm.reset();
        }
        closeModal?.setAttribute('aria-hidden', 'true');
    }

    function openCloseModal({ id, asset, remaining, currency }) {
        if (!closeModal || !closeModalForm) return;

        closeModal.classList.add('open');
        document.body.classList.add('modal-open');
        closeModal.setAttribute('aria-hidden', 'false');

        closeOrderIdInput.value = id;
        closePriceInput.value = '';
        if (closeFeeInput) {
            closeFeeInput.value = '';
        }
        closeModalTitle.textContent = `Ordre #${id}`;
        closeModalAsset.textContent = asset;
        closeRemainingHelper.textContent = `Hele ordren: ${remaining}`;
        closeCurrencyBadge.textContent = currency;
        closePriceInput.focus();
    }

    document.querySelectorAll('.open-close-modal').forEach(button => {
        button.addEventListener('click', () => {
            const { orderId, asset, remaining, currency } = button.dataset;
            openCloseModal({
                id: orderId,
                asset: asset || 'Ordre',
                remaining: remaining || '0',
                currency: currency || 'USD',
            });
        });
    });

    document.querySelectorAll('.order-card').forEach(card => {
        const toggle = card.querySelector('.preview-toggle');
        const panel = card.querySelector('.order-card__preview');
        const input = card.querySelector('.preview-price-input');

        input?.addEventListener('input', () => updatePreviewProfit(card));

        toggle?.addEventListener('click', () => {
            if (!panel) return;
            const isHidden = panel.hasAttribute('hidden');
            if (isHidden) {
                panel.removeAttribute('hidden');
                toggle.setAttribute('aria-expanded', 'true');
                input?.focus();
                updatePreviewProfit(card);
            } else {
                panel.setAttribute('hidden', '');
                toggle.setAttribute('aria-expanded', 'false');
            }
        });
    });

    closeModalDismiss?.addEventListener('click', hideCloseModal);
    closeModalCancel?.addEventListener('click', hideCloseModal);
    closeModal?.addEventListener('click', (event) => {
        if (event.target === closeModal) {
            hideCloseModal();
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && closeModal?.classList.contains('open')) {
            hideCloseModal();
        }
    });

    applyFilters();
    fetchLivePrices();
    activateView('portfolioSection');
    setInterval(fetchLivePrices, 60000);
});

