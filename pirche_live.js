/*
 * pirche_live.js — Live PIRCHE-II score integration for RAMRT
 *
 * Calls the local pirche_proxy.py (http://localhost:8766/pirche) with the
 * current donor/recipient allele pair and fills in the PIRCHE-II field
 * automatically, replacing the manual "copy → paste" workflow.
 *
 * The proxy must be running:  py pirche_proxy.py
 * The proxy must be configured with PIRCHE_API_URL in pirche_proxy.py.
 */
(function () {
    'use strict';

    var PROXY_URL   = 'http://localhost:8766/pirche';
    var HEALTH_URL  = 'http://localhost:8766/health';
    var STATUS_ID   = 'pirche-live-status';
    var BUTTON_ID   = 'pirche-live-btn';
    var PROXY_PORT  = 8766;

    /* ── small helpers ─────────────────────────────────────────────── */
    function $(id) { return document.getElementById(id); }

    function flash(msg, kind) {
        if (window.HLAUI && HLAUI.flash) { HLAUI.flash(msg, kind); return; }
        console.log('[PIRCHE]', msg);
    }

    function setStatus(msg, kind) {
        var el = $(STATUS_ID);
        if (!el) return;
        el.textContent = msg;
        el.className   = 'pirche-live-status pirche-status-' + (kind || 'idle');
    }

    /* ── extract flat allele list from HLAUI.lastResult ────────────── */
    function getAlleles(role) {
        var lr = window.HLAUI && HLAUI.lastResult;
        if (!lr) return null;
        var side = lr[role] && lr[role].alleles;
        if (!side) return null;
        var out = [];
        Object.keys(side).forEach(function (loc) {
            (side[loc] || []).forEach(function (a) {
                out.push(typeof a === 'string' ? a : (a.name || ''));
            });
        });
        return out.filter(Boolean);
    }

    /* ── core: fetch score from proxy ──────────────────────────────── */
    function fetchPirche(callback) {
        var rec = getAlleles('recipient');
        var don = getAlleles('donor');

        if (!rec || !don || !rec.length || !don.length) {
            setStatus('Run an HLA analysis first.', 'warn');
            flash('Run an HLA analysis first.', 'warn');
            if (callback) callback(null, 'No alleles');
            return;
        }

        setStatus('Fetching from PIRCHE…', 'loading');
        var btn = $(BUTTON_ID);
        if (btn) { btn.disabled = true; btn.textContent = 'Fetching…'; }

        fetch(PROXY_URL, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ recipient: rec, donor: don }),
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (btn) { btn.disabled = false; btn.textContent = 'Fetch PIRCHE-II'; }

            if (data.error) {
                setStatus('Error: ' + data.error, 'err');
                flash('PIRCHE error: ' + data.error, 'warn');
                if (callback) callback(null, data.error);
                return;
            }

            var score = data.pirche_ii_score;
            var scoreStr = (score !== null && score !== undefined) ? String(score) : '';

            /* fill in the existing PIRCHE-II input field */
            var inp = $('hla-ext-pirche');
            if (inp && scoreStr !== '') {
                inp.value = scoreStr;
                /* trigger HLAUI's save + compare logic */
                if (window.HLAUI && HLAUI.saveExternal) HLAUI.saveExternal();
                var ev = new Event('input', { bubbles: true });
                inp.dispatchEvent(ev);
            }

            setStatus('Score: ' + (scoreStr || 'n/a') + ' (live)', 'ok');
            flash('PIRCHE-II score fetched: ' + (scoreStr || 'n/a'), 'ok');
            if (callback) callback(score, null);
        })
        .catch(function (err) {
            if (btn) { btn.disabled = false; btn.textContent = 'Fetch PIRCHE-II'; }
            var msg = 'Proxy not reachable. Is pirche_proxy.py running on port ' + PROXY_PORT + '?';
            setStatus(msg, 'err');
            flash(msg, 'warn');
            if (callback) callback(null, err.message);
        });
    }

    /* ── check proxy health on load ────────────────────────────────── */
    function checkHealth() {
        fetch(HEALTH_URL, { method: 'GET' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (!data.configured) {
                setStatus('Proxy running but PIRCHE_API_URL not set — edit pirche_proxy.py', 'warn');
            } else {
                setStatus('Proxy ready · endpoint configured', 'ok');
            }
        })
        .catch(function () {
            setStatus('Proxy offline — run: py clinical_risk_calculator/pirche_proxy.py', 'err');
        });
    }

    /* ── inject UI into the existing bridge section ─────────────────── */
    function injectUI() {
        /* Only inject once, only if the bridge section exists */
        if ($(BUTTON_ID)) return;
        var bridgeSection = document.getElementById('hla-bridge-section');
        if (!bridgeSection) return;

        var toolbar = bridgeSection.querySelector('.hla-toolbar');
        if (!toolbar) return;

        /* "Fetch PIRCHE-II" button */
        var btn = document.createElement('button');
        btn.type        = 'button';
        btn.id          = BUTTON_ID;
        btn.className   = 'btn-aurora btn-sm';
        btn.textContent = 'Fetch PIRCHE-II';
        btn.title       = 'Call the PIRCHE API and auto-fill the score (requires pirche_proxy.py)';
        btn.addEventListener('click', function () { fetchPirche(); });

        /* Status line */
        var statusEl = document.createElement('div');
        statusEl.id        = STATUS_ID;
        statusEl.className = 'pirche-live-status pirche-status-idle';
        statusEl.textContent = 'PIRCHE live — checking proxy…';

        /* Wrapper */
        var wrap = document.createElement('div');
        wrap.className = 'hla-toolbar';
        wrap.style.marginTop = '8px';
        wrap.appendChild(btn);
        wrap.appendChild(statusEl);

        /* Insert after the first toolbar */
        toolbar.parentNode.insertBefore(wrap, toolbar.nextSibling);

        /* Health check after a short delay */
        setTimeout(checkHealth, 800);
    }

    /* ── auto-fetch when a new HLA analysis completes ───────────────── */
    function hookAutoFetch() {
        /*
         * HLAUI.onResult is not an official hook — we patch the
         * saveExternal / restoreExternal cycle instead by watching for
         * the bridge-preview element to update (MutationObserver).
         */
        var pre = document.getElementById('hla-bridge-preview');
        if (!pre) return;
        var lastText = '';
        var observer = new MutationObserver(function () {
            var t = (pre.textContent || '').trim();
            if (t && t !== lastText && t !== 'Enter a donor and recipient typing first.') {
                lastText = t;
                /* small delay to let HLAUI finish rendering */
                setTimeout(function () { fetchPirche(); }, 400);
            }
        });
        observer.observe(pre, { childList: true, characterData: true, subtree: true });
    }

    /* ── inline styles ─────────────────────────────────────────────── */
    function injectStyles() {
        if (document.getElementById('pirche-live-styles')) return;
        var style = document.createElement('style');
        style.id = 'pirche-live-styles';
        style.textContent = [
            '.pirche-live-status{font-size:0.75rem;padding:3px 8px;border-radius:4px;',
            '  margin-left:10px;display:inline-block;vertical-align:middle;',
            '  font-family:var(--font-mono,monospace);letter-spacing:0.02em;}',
            '.pirche-status-idle   {color:var(--text-muted,#888);background:transparent;}',
            '.pirche-status-loading{color:var(--accent,#cbfffc);background:rgba(203,255,252,0.08);',
            '  animation:pirche-blink 1s ease-in-out infinite;}',
            '.pirche-status-ok     {color:#6fffb0;background:rgba(111,255,176,0.10);}',
            '.pirche-status-warn   {color:#ffd060;background:rgba(255,208,96,0.10);}',
            '.pirche-status-err    {color:#ff6b6b;background:rgba(255,107,107,0.10);}',
            '@keyframes pirche-blink{0%,100%{opacity:1}50%{opacity:0.5}}',
        ].join('');
        document.head.appendChild(style);
    }

    /* ── init ──────────────────────────────────────────────────────── */
    function init() {
        injectStyles();
        injectUI();
        hookAutoFetch();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        /* DOMContentLoaded already fired (script loaded late) */
        init();
    }

    /* expose for console use */
    window.PIRCHELive = { fetch: fetchPirche, checkHealth: checkHealth };
})();
