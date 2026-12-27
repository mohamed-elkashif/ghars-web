/*
 * أسعار العبور — طبقة أمان على الصفحة.
 *
 * ليه: العامل (Cloudflare Worker) بيرجع /latest، ولما العامل يوقف بيرجع آخر نشرة ناجحة بتاريخ قديم.
 * الصفحة كانت بتعرض التاريخ القديم بصمت، والـservice worker بيخزّن data/obour للأبد فالمستخدم مش بيشوف تحديث.
 * الطبقة دي بتخلي الصفحة تعرض أحدث نشرة متاحة (من العامل أو من الملفات الثابتة)، وبتحط علامة صغيرة
 * لو اللي معروض مش أسعار النهاردة.
 */
(function () {
  'use strict';

  var WORKER_HOST = 'ghars-obour-prices.mhmmdelkashif.workers.dev';
  var BASE = '/ghars-web/data/obour/';
  var STALE_AFTER_DAYS = 3;

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function daysOld(dateStr) {
    if (!dateStr) return Infinity;
    var t = new Date(dateStr + 'T12:00:00');
    if (isNaN(t.getTime())) return Infinity;
    var n = new Date();
    var today = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0);
    return Math.round((today - t) / 86400000);
  }
  function bust(url) { return url + (url.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now(); }

  var shown = null;      // { date: 'YYYY-MM-DD', from: 'worker'|'static' }
  var origFetch = window.fetch ? window.fetch.bind(window) : null;

  function newestStatic() {
    return origFetch(bust(BASE + 'index.json'), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (idx) {
        var list = (idx && idx.bulletins) || [];
        if (!list.length) return null;
        var newest = list.slice().sort().pop();
        return origFetch(bust(BASE + 'obour_prices_' + newest + '.json'), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; });
      });
  }

  if (origFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var isWorker = url.indexOf(WORKER_HOST) !== -1;
      var p = origFetch(input, init);
      if (!isWorker) return p;

      return p.then(function (res) {
        if (!res || !res.ok) return res;
        return res.clone().json().then(function (workerData) {
          var wDate = workerData && workerData.meta && workerData.meta.market_date;
          var wStale = daysOld(wDate) > STALE_AFTER_DAYS;

          return newestStatic().then(function (staticData) {
            var sDate = staticData && staticData.meta && staticData.meta.market_date;
            var useStatic = sDate && (!wDate || sDate > wDate) && (wStale || !wDate || daysOld(sDate) < daysOld(wDate));
            if (useStatic) {
              shown = { date: sDate, from: 'static' };
              return new Response(JSON.stringify(staticData), {
                status: 200,
                headers: { 'content-type': 'application/json; charset=utf-8' }
              });
            }
            shown = wDate ? { date: wDate, from: 'worker' } : null;
            return res;
          }).catch(function () {
            shown = wDate ? { date: wDate, from: 'worker' } : null;
            return res;
          });
        }).catch(function () { return res; });
      });
    };
  }

  function fmt(dateStr) {
    try {
      return new Date(dateStr + 'T12:00:00').toLocaleDateString('ar-EG', {
        day: 'numeric', month: 'long', year: 'numeric'
      });
    } catch (e) { return dateStr; }
  }

  function showBadge() {
    if (!shown || shown.date === todayStr()) return;
    if (document.getElementById('obour-stale-chip')) return;
    var el = document.createElement('div');
    el.id = 'obour-stale-chip';
    el.setAttribute('role', 'status');
    el.style.cssText = [
      'position:fixed', 'inset-inline:12px', 'bottom:14px', 'z-index:9000',
      'max-width:460px', 'margin:auto', 'display:flex', 'align-items:center', 'gap:8px',
      'padding:9px 12px', 'border-radius:14px', 'direction:rtl',
      'background:#FBF7EC', 'color:#2E4A22', 'border:1px solid #C9BE9E',
      'box-shadow:0 10px 26px -16px rgba(0,0,0,.45)',
      "font:600 12.5px/1.5 'IBM Plex Sans Arabic', system-ui, sans-serif"
    ].join(';');
    var txt = document.createElement('span');
    txt.textContent = 'الأسعار المعروضة يوم ' + fmt(shown.date) + ' — مش أسعار النهاردة';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'إخفاء');
    btn.textContent = '×';
    btn.style.cssText = 'all:unset;cursor:pointer;font-size:17px;line-height:1;padding:0 4px;color:#6B6350';
    btn.addEventListener('click', function () { el.remove(); });
    el.appendChild(txt);
    el.appendChild(btn);
    document.body.appendChild(el);
  }

  function start() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (shown) { clearInterval(timer); showBadge(); }
      else if (tries > 40) { clearInterval(timer); }
    }, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
