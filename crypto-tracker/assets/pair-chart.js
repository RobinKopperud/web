(() => {
    function tradesForPair(orders, asset, currency, start, end) {
        const trades = [];
        for (const order of orders) {
            if (order.asset !== asset || order.currency !== currency) continue;
            for (const [type, time, price] of [['buy', order.purchasedAt, order.entryPrice], ['sell', order.soldAt, order.salePrice]]) {
                if (Number.isFinite(time) && time >= start && time <= end && Number.isFinite(price) && (price > 0 || (type === 'sell' && price === 0))) {
                    trades.push({id:order.id, time, price, quantity:order.quantity, type});
                }
            }
        }
        return trades.sort((a,b) => a.time - b.time);
    }

    function priceDomain(points, trades, average) {
        const prices = [...points, ...trades].map(point => point.price);
        if (Number.isFinite(average)) prices.push(average);
        const min = Math.min(...prices), max = Math.max(...prices);
        const padding = Math.max((max - min) * 0.12, max * 0.01, 0.00000001);
        return {min:Math.max(0, min - padding), max:max + padding};
    }

    globalThis.CryptoPairChart = {tradesForPair, priceDomain};
    if (typeof document === 'undefined') return;
    document.addEventListener('DOMContentLoaded', () => {
        const dialog = document.getElementById('pairChartDialog');
        if (!dialog) return;
        const el = id => document.getElementById(`pairChart${id}`);
        const cache = new Map();
        let active = null, controller = null, range = '1y', plottedData = null;
        const number = value => value.toLocaleString('nb-NO', {maximumFractionDigits: value < 1 ? 8 : 2});
        const date = time => new Date(time).toLocaleString('nb-NO', {day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'});
        const svgNode = (name, attrs = {}, text) => {
            const node = document.createElementNS('http://www.w3.org/2000/svg', name);
            Object.entries(attrs).forEach(([key,value]) => node.setAttribute(key, value));
            if (text !== undefined) node.textContent = text;
            return node;
        };

        function render(data) {
            plottedData = data;
            const {points} = data;
            if (!points.length) {
                el('Status').textContent = 'Ingen kurshistorikk tilgjengelig for denne perioden.';
                return;
            }
            const start = data.start, end = points[points.length - 1].time;
            const trades = tradesForPair(active.orders, active.asset, active.currency, start, end);
            const domain = priceDomain(points, trades, active.average);
            const width = Math.min(710, el('Plot').clientWidth);
            const left = 10, right = width - 80, top = 16, bottom = width < 500 ? 240 : 270;
            const x = time => left + (time - start) / Math.max(1, end - start) * (right - left);
            const y = price => bottom - (price - domain.min) / (domain.max - domain.min) * (bottom - top);
            const svg = svgNode('svg', {viewBox:`0 0 ${width} ${bottom + 40}`, role:'img', tabindex:'0', 'aria-label':`Markedskurs for ${active.asset}/${active.currency}. Bruk piltastene for å lese kursen.`});
            svg.append(svgNode('title', {}, `Kurshistorikk for ${active.asset}/${active.currency}`));
            const defs = svgNode('defs');
            const gradient = svgNode('linearGradient', {id:'pairChartFill', x1:0, y1:0, x2:0, y2:1});
            gradient.append(svgNode('stop', {offset:'0%', 'stop-color':'#22d3ee', 'stop-opacity':'.22'}), svgNode('stop', {offset:'100%', 'stop-color':'#22d3ee', 'stop-opacity':'0'}));
            defs.append(gradient); svg.append(defs);
            for (let i = 0; i <= 3; i++) {
                const price = domain.min + (domain.max - domain.min) * i / 3;
                svg.append(svgNode('line', {x1:left, x2:right, y1:y(price), y2:y(price), class:'pair-grid'}));
                svg.append(svgNode('text', {x:right + 8, y:y(price) + 4, class:'pair-axis'}, number(price)));
            }
            for (let i = 0; i < 3; i++) {
                const time = start + (end - start) * i / 2;
                const label = new Date(time).toLocaleDateString('nb-NO', range === '1d' ? {hour:'2-digit',minute:'2-digit'} : {day:'numeric',month:'short', ...(range === 'max' ? {year:'2-digit'} : {})});
                svg.append(svgNode('text', {x:x(time), y:bottom + 30, 'text-anchor':i === 0 ? 'start' : i === 2 ? 'end' : 'middle', class:'pair-axis'}, label));
            }
            const path = points.map((p,i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(2)},${y(p.price).toFixed(2)}`).join(' ');
            svg.append(svgNode('path', {d:`${path} L${x(end)},${bottom} L${left},${bottom} Z`, fill:'url(#pairChartFill)'}));
            svg.append(svgNode('path', {d:path, class:'pair-market', 'vector-effect':'non-scaling-stroke'}));
            if (Number.isFinite(active.average)) svg.append(svgNode('line', {x1:left, x2:right, y1:y(active.average), y2:y(active.average), class:'pair-average'}));
            trades.forEach(trade => {
                const label = `${trade.type === 'buy' ? 'Kjøp' : 'Salg'} · ordre #${trade.id} · ${date(trade.time)} · ${number(trade.price)} ${active.currency} · ${number(trade.quantity)} ${active.asset}`;
                const marker = svgNode('circle', {cx:x(trade.time), cy:y(trade.price), r:6, tabindex:0, class:`pair-trade ${trade.type}`, 'aria-label':label});
                marker.append(svgNode('title', {}, label));
                for (const event of ['pointerenter', 'focus', 'click']) marker.addEventListener(event, () => { el('Readout').textContent = label; });
                svg.append(marker);
            });
            const crosshair = svgNode('line', {y1:top, y2:bottom, class:'pair-crosshair', visibility:'hidden'});
            svg.append(crosshair);
            let index = points.length - 1;
            const read = i => {
                index = Math.max(0, Math.min(points.length - 1, i));
                const point = points[index];
                crosshair.setAttribute('x1', x(point.time)); crosshair.setAttribute('x2', x(point.time)); crosshair.setAttribute('visibility','visible');
                el('Readout').textContent = `${date(point.time)} · ${number(point.price)} ${active.currency}`;
            };
            svg.addEventListener('pointermove', event => {
                if (event.target.closest('.pair-trade')) return;
                const box = svg.getBoundingClientRect();
                const time = start + ((event.clientX - box.left) / box.width * width - left) / (right - left) * (end - start);
                let nearest = 0;
                points.forEach((p,i) => { if (Math.abs(p.time - time) < Math.abs(points[nearest].time - time)) nearest = i; });
                read(nearest);
            });
            svg.addEventListener('keydown', event => {
                if (event.target !== svg) return;
                if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
                    event.preventDefault();
                    read(event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : index + (event.key === 'ArrowLeft' ? -1 : 1));
                }
            });
            el('Plot').replaceChildren(svg);
            const last = points[points.length - 1].price, first = points[0].price;
            const change = (last / first - 1) * 100;
            el('Price').textContent = `${number(last)} ${active.currency}`;
            el('Change').textContent = `${change >= 0 ? '+' : ''}${number(change)} % i perioden`;
            el('Change').className = change >= 0 ? 'positive' : 'negative';
            el('Status').textContent = `${trades.length} handler vist · ${new Date(start).toLocaleDateString('nb-NO')}–${new Date(end).toLocaleDateString('nb-NO')}`;
            read(points.length - 1);
        }

        async function load() {
            controller?.abort();
            plottedData = null;
            const request = new AbortController();
            controller = request;
            el('Plot').replaceChildren();
            el('Readout').textContent = '';
            el('Price').textContent = '–'; el('Change').textContent = '';
            el('Status').textContent = 'Henter kurshistorikk …';
            el('Retry').hidden = true;
            el('Plot').setAttribute('aria-busy','true');
            el('Ranges').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.range === range)));
            const key = `${active.asset}/${active.currency}/${range}`;
            const timeout = setTimeout(() => request.abort(), 16000);
            try {
                let data = cache.get(key);
                if (!data || Date.now() - data.fetchedAt > 60000) {
                    const params = new URLSearchParams({asset:active.asset, currency:active.currency, range});
                    const response = await fetch(`history.php?${params}`, {signal:request.signal});
                    if (response.redirected) throw new Error('Økten er utløpt. Logg inn på nytt.');
                    try { data = await response.json(); } catch { throw new Error('Kunne ikke lese kurshistorikken. Prøv igjen.'); }
                    if (!response.ok) throw new Error(data.error || 'Kunne ikke hente kurshistorikken.');
                    if (!Array.isArray(data.points)) throw new Error('Ugyldig svar fra kurskilden.');
                    data.fetchedAt = Date.now();
                    cache.set(key, data);
                }
                if (controller === request && dialog.open) render(data);
            } catch (error) {
                if (controller !== request || !dialog.open) return;
                el('Status').textContent = error.name === 'AbortError' ? 'Prishentingen tok for lang tid. Prøv igjen.' : error instanceof TypeError ? 'Kunne ikke kontakte kurskilden. Prøv igjen.' : error.message;
                el('Retry').hidden = false;
            } finally {
                clearTimeout(timeout);
                if (controller === request) el('Plot').setAttribute('aria-busy','false');
            }
        }

        globalThis.CryptoPairChart.open = (asset, currency, average) => {
            const orders = Array.from(document.querySelectorAll('.order-card:not(.is-hidden)')).map(card => {
                const order = JSON.parse(card.dataset.performance);
                return {...order, entryPrice:Number(card.dataset.entryPrice), salePrice:card.dataset.salePrice ? Number(card.dataset.salePrice) : null};
            });
            active = {asset, currency, average, orders};
            el('Title').textContent = `${asset}/${currency}`;
            el('Average').textContent = `Snittpris: ${number(average)} ${currency}`;
            dialog.showModal();
            document.body.classList.add('modal-open');
            load();
        };
        let plotWidth = 0;
        new ResizeObserver(() => {
            const width = el('Plot').clientWidth;
            if (width !== plotWidth) {
                plotWidth = width;
                if (dialog.open && plottedData) render(plottedData);
            }
        }).observe(el('Plot'));
        el('Close').addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', event => { if (event.target === dialog && (event.clientX < dialog.getBoundingClientRect().left || event.clientX > dialog.getBoundingClientRect().right || event.clientY < dialog.getBoundingClientRect().top || event.clientY > dialog.getBoundingClientRect().bottom)) dialog.close(); });
        dialog.addEventListener('close', () => {
            controller?.abort(); controller = null;
            document.body.classList.remove('modal-open');
            // Price refreshes rebuild the cards, so the original trigger may no longer exist.
            const button = Array.from(document.querySelectorAll('#assetAverages button')).find(button => button.dataset.pair === `${active.asset}/${active.currency}`);
            button?.focus();
        });
        el('Ranges').addEventListener('click', event => {
            const button = event.target.closest('button[data-range]');
            if (button) { range = button.dataset.range; load(); }
        });
        el('Retry').addEventListener('click', load);
    });
})();
