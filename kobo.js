/* =========================================================================
 * KoboToolbox Integration — client script
 * ---------------------------------------------------------------------------
 *  - Fetches form definition + responses via /api/kobo/fetch
 *  - Auto-detects question types and builds quantitative stat cards
 *  - Saves/loads credentials from localStorage
 *  - Integrates with the Survey tab so the user can run deep case-study
 *    analysis with the AI engine on data collected via Kobo
 * ======================================================================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const KEY_STORE = 'kobo_settings_v1';

  /* ----------- server URL toggle ----------- */
  const baseSel = $('kobo-base');
  const baseCustom = $('kobo-base-custom');
  if (baseSel) {
    baseSel.addEventListener('change', () => {
      if (!baseSel.value) baseCustom.classList.remove('hidden');
      else baseCustom.classList.add('hidden');
    });
  }

  /* ----------- persistence ----------- */
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY_STORE) || 'null');
      if (!s) return;
      if (s.base) {
        const opts = Array.from(baseSel?.options || []).map((o) => o.value);
        if (opts.includes(s.base)) baseSel.value = s.base;
        else { baseSel.value = ''; baseCustom.classList.remove('hidden'); baseCustom.value = s.base; }
      }
      if (s.token) $('kobo-token').value = s.token;
      if (s.asset) $('kobo-asset').value = s.asset;
      if (s.limit) $('kobo-limit').value = s.limit;
    } catch (e) {}
  }
  function saveSettings() {
    const base = baseSel?.value || baseCustom?.value || 'https://kf.kobotoolbox.org';
    const data = {
      base,
      token: $('kobo-token').value,
      asset: $('kobo-asset').value,
      limit: $('kobo-limit').value,
    };
    localStorage.setItem(KEY_STORE, JSON.stringify(data));
    window.showToast && window.showToast('تم حفظ إعدادات Kobo محلياً', 'success');
  }
  function clearForm() {
    if (!confirm('مسح إعدادات Kobo؟')) return;
    $('kobo-token').value = '';
    $('kobo-asset').value = '';
    localStorage.removeItem(KEY_STORE);
    window.showToast && window.showToast('تم المسح', 'info');
  }

  $('btn-kobo-save')?.addEventListener('click', saveSettings);
  $('btn-kobo-clear')?.addEventListener('click', clearForm);

  /* ----------- fetch ----------- */
  let lastKoboPayload = null;

  async function fetchKobo() {
    const base = baseSel?.value || baseCustom?.value || '';
    const token = $('kobo-token').value.trim();
    const asset = $('kobo-asset').value.trim();
    const limit = parseInt($('kobo-limit').value) || 2000;

    if (!token) { window.showToast('أدخل توكن Kobo', 'warning'); return; }
    if (!asset) { window.showToast('أدخل معرف النموذج (Asset UID)', 'warning'); return; }

    window.showLoading && window.showLoading('جاري الاتصال بـ KoboToolbox...', 'جلب بنية النموذج والردود');
    const btn = $('btn-kobo-fetch');
    btn.disabled = true;

    try {
      const res = await axios.post('/api/kobo/fetch', { koboBase: base, koboToken: token, assetUid: asset, limit }, { timeout: 120000 });
      if (!res.data.success) throw new Error(res.data.error || 'فشل جلب بيانات Kobo');

      lastKoboPayload = res.data;
      renderKoboResult(res.data);
      window.showToast(`تم جلب ${res.data.responseCount} رداً على ${res.data.questionCount} سؤالاً ✓`, 'success');
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'فشل الاتصال';
      window.showToast(msg, 'error', 7000);
    } finally {
      window.hideLoading && window.hideLoading();
      btn.disabled = false;
    }
  }

  $('btn-kobo-fetch')?.addEventListener('click', fetchKobo);

  /* ----------- render ----------- */
  function renderKoboResult(payload) {
    $('kobo-form-name').textContent = payload.form?.name || '—';
    $('kobo-form-meta').innerHTML = `
      <i class="fas fa-hashtag ml-1"></i>UID: <code>${window.escapeHtml(payload.form?.uid || '')}</code>
      <span class="mx-2">•</span>
      <i class="fas fa-server ml-1"></i>${payload.totalServerCount} رداً على الخادم
    `;

    $('kobo-summary-cards').innerHTML = [
      statCard('الأسئلة', payload.questionCount, 'fa-question-circle', 'from-blue-500 to-blue-700'),
      statCard('الردود', payload.responseCount, 'fa-users', 'from-emerald-500 to-emerald-700'),
      statCard('رقمية/ليكرت', payload.questions.filter(q => q.type === 'numeric' || q.type === 'likert').length, 'fa-hashtag', 'from-amber-500 to-amber-700'),
      statCard('اختيارات', payload.questions.filter(q => q.type === 'single' || q.type === 'multiple' || q.type === 'yesno').length, 'fa-check-square', 'from-purple-500 to-purple-700'),
    ].join('');

    // quantitative analysis (client side, mirrors the survey engine)
    const cards = payload.questions.map((q, qi) => renderQuestionCard(q, qi, payload.responses));
    $('kobo-quant-cards').innerHTML = cards.join('');

    // Render charts after DOM is ready
    setTimeout(() => {
      payload.questions.forEach((q, qi) => {
        const elId = 'kobo-chart-' + qi;
        const el = document.getElementById(elId);
        if (!el) return;
        renderQuestionChart(el, q, qi, payload.responses);
      });
    }, 50);

    $('kobo-result').classList.remove('hidden');
  }

  function statCard(label, value, icon, gradient) {
    return `
      <div class="bg-gradient-to-bl ${gradient} text-white rounded-xl p-4 shadow">
        <i class="fas ${icon} opacity-70 mb-1"></i>
        <div class="text-2xl font-black">${window.formatNumber(value)}</div>
        <div class="text-[11px] opacity-90">${window.escapeHtml(label)}</div>
      </div>
    `;
  }

  function renderQuestionCard(q, qi, responses) {
    const typeLabels = { numeric: 'رقمي', likert: 'ليكرت', yesno: 'نعم/لا', single: 'اختيار واحد', multiple: 'اختيار متعدد', text: 'نصي' };
    const typeColors = { numeric: 'bg-blue-100 text-blue-800', likert: 'bg-emerald-100 text-emerald-800', yesno: 'bg-amber-100 text-amber-800', single: 'bg-purple-100 text-purple-800', multiple: 'bg-pink-100 text-pink-800', text: 'bg-slate-100 text-slate-800' };

    // quick stats
    const vals = responses.map(r => r.answers?.[qi]).filter(v => v !== undefined && v !== null && v !== '');
    let statsHtml = '';
    if ((q.type === 'numeric' || q.type === 'likert') && vals.length > 0) {
      const nums = vals.map(Number).filter(Number.isFinite);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const sorted = [...nums].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const min = sorted[0]; const max = sorted[sorted.length - 1];
      const variance = nums.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / nums.length;
      const sd = Math.sqrt(variance);
      statsHtml = `
        <div class="grid grid-cols-5 gap-2 mt-3 text-center text-xs">
          <div class="bg-slate-50 p-2 rounded"><div class="font-bold text-[#002060]">${mean.toFixed(2)}</div><div class="text-slate-500">متوسط</div></div>
          <div class="bg-slate-50 p-2 rounded"><div class="font-bold text-[#002060]">${median}</div><div class="text-slate-500">وسيط</div></div>
          <div class="bg-slate-50 p-2 rounded"><div class="font-bold text-[#002060]">${sd.toFixed(2)}</div><div class="text-slate-500">انحراف</div></div>
          <div class="bg-slate-50 p-2 rounded"><div class="font-bold text-[#002060]">${min}</div><div class="text-slate-500">أدنى</div></div>
          <div class="bg-slate-50 p-2 rounded"><div class="font-bold text-[#002060]">${max}</div><div class="text-slate-500">أعلى</div></div>
        </div>
      `;
    } else if (vals.length > 0) {
      const tally = {};
      vals.forEach(v => {
        const s = String(v);
        if (q.type === 'multiple') s.split(/[, ]+/).filter(Boolean).forEach(x => tally[x] = (tally[x] || 0) + 1);
        else tally[s] = (tally[s] || 0) + 1;
      });
      const total = Object.values(tally).reduce((a, b) => a + b, 0);
      const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);
      statsHtml = `
        <div class="mt-3 space-y-1 text-xs">
          ${entries.map(([k, v]) => {
            const pct = (v / total * 100).toFixed(1);
            return `<div class="flex items-center gap-2">
              <span class="w-24 text-slate-600 truncate">${window.escapeHtml(k)}</span>
              <div class="flex-1 bg-slate-200 rounded-full h-2 overflow-hidden"><div class="h-full bg-gradient-to-l from-[#002060] to-[#c00020]" style="width:${pct}%"></div></div>
              <span class="font-bold text-[#002060] w-14 text-right">${v} (${pct}%)</span>
            </div>`;
          }).join('')}
        </div>
      `;
    } else {
      statsHtml = '<p class="mt-3 text-xs text-slate-400 italic">لا توجد ردود على هذا السؤال</p>';
    }

    return `
      <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition">
        <div class="flex items-start justify-between gap-2 mb-1">
          <div class="flex-1">
            <p class="text-xs text-slate-400">السؤال ${qi + 1}</p>
            <h5 class="font-bold text-[#002060] text-sm mt-0.5">${window.escapeHtml(q.text)}</h5>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${typeColors[q.type] || typeColors.text} shrink-0">${typeLabels[q.type] || q.type}</span>
        </div>
        <p class="text-[10px] text-slate-400 font-mono">n = ${vals.length}</p>
        ${statsHtml}
        ${(q.type === 'likert' || q.type === 'numeric' || q.type === 'single' || q.type === 'multiple' || q.type === 'yesno')
          ? `<div id="kobo-chart-${qi}" class="mt-3" style="min-height:180px"></div>`
          : ''}
      </div>
    `;
  }

  function renderQuestionChart(el, q, qi, responses) {
    if (typeof ApexCharts === 'undefined') return;
    const vals = responses.map(r => r.answers?.[qi]).filter(v => v !== undefined && v !== null && v !== '');
    if (vals.length === 0) return;

    if (q.type === 'numeric' || q.type === 'likert') {
      // histogram
      const nums = vals.map(Number).filter(Number.isFinite);
      const tally = {};
      nums.forEach(v => { tally[v] = (tally[v] || 0) + 1; });
      const keys = Object.keys(tally).sort((a, b) => Number(a) - Number(b));
      const chart = new ApexCharts(el, {
        chart: { type: 'bar', height: 180, toolbar: { show: false }, fontFamily: 'Tajawal, sans-serif' },
        series: [{ name: 'تكرار', data: keys.map(k => tally[k]) }],
        xaxis: { categories: keys, labels: { style: { fontSize: '10px' } } },
        colors: ['#002060'],
        plotOptions: { bar: { borderRadius: 4, columnWidth: '70%' } },
        dataLabels: { enabled: false },
        grid: { borderColor: 'rgba(148,163,184,0.2)' },
      });
      chart.render();
    } else {
      const tally = {};
      vals.forEach(v => {
        const s = String(v);
        if (q.type === 'multiple') s.split(/[, ]+/).filter(Boolean).forEach(x => tally[x] = (tally[x] || 0) + 1);
        else tally[s] = (tally[s] || 0) + 1;
      });
      const keys = Object.keys(tally);
      const values = keys.map(k => tally[k]);
      const chart = new ApexCharts(el, {
        chart: { type: 'donut', height: 180, fontFamily: 'Tajawal, sans-serif' },
        series: values,
        labels: keys.map(k => {
          // Try to resolve label via choices
          if (q.choices && q.choices.length) {
            const c = q.choices.find(c => c.name === k);
            if (c) return c.label;
          }
          return k;
        }),
        colors: ['#002060', '#c00020', '#d4af37', '#1a3a8a', '#8a0015', '#f5cf5a', '#4b5563', '#059669'],
        legend: { position: 'bottom', fontSize: '11px' },
        dataLabels: { enabled: true, style: { fontSize: '10px' } },
      });
      chart.render();
    }
  }

  /* ----------- export ----------- */
  $('btn-kobo-csv')?.addEventListener('click', () => {
    if (!lastKoboPayload) return;
    const rows = [];
    const qs = lastKoboPayload.questions;
    rows.push(['_id', '_submitted_at', ...qs.map(q => q.name)].map(csvEscape).join(','));
    lastKoboPayload.responses.forEach(r => {
      const line = [r.id || '', r.submittedAt || '', ...qs.map((_, qi) => r.answers?.[qi] ?? '')];
      rows.push(line.map(csvEscape).join(','));
    });
    const blob = new Blob(["\uFEFF" + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `kobo-${lastKoboPayload.form?.uid || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  $('btn-kobo-json')?.addEventListener('click', () => {
    if (!lastKoboPayload) return;
    const blob = new Blob([JSON.stringify(lastKoboPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `kobo-${lastKoboPayload.form?.uid || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  function csvEscape(v) {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /* ----------- send to Survey tab ----------- */
  $('btn-kobo-to-survey')?.addEventListener('click', () => {
    if (!lastKoboPayload) return;
    if (!window.SurveyManager || !window.SurveyManager.loadFromKobo) {
      window.showToast('الرجاء إعادة تحميل الصفحة', 'error'); return;
    }
    window.SurveyManager.loadFromKobo(lastKoboPayload);
    document.querySelector('.tab-btn[data-tab="survey"]')?.click();
    window.showToast('تم إرسال البيانات إلى تبويب الاستبيانات ✓', 'success');
  });

  /* ----------- deep analyze ----------- */
  $('btn-kobo-deep-analyze')?.addEventListener('click', async () => {
    if (!lastKoboPayload) return;
    if (!window.AccountSystem || !window.AccountSystem.requireOrFail) {
      window.showToast('الرجاء إنشاء حساب أولاً', 'warning');
      document.getElementById('btn-open-account')?.click();
      return;
    }
    if (!window.AccountSystem.requireOrFail('kobo-deep-analysis')) return;

    window.showLoading && window.showLoading('تحليل عميق لبيانات Kobo...', 'الذكاء الاصطناعي يُعدّ تقرير دراسة الحالة');
    try {
      const questions = lastKoboPayload.questions.map(q => ({ text: q.text, type: q.type }));
      const responses = lastKoboPayload.responses;
      const caseContext = `دراسة حالة مستندة إلى نموذج KoboToolbox باسم "${lastKoboPayload.form?.name}" يتضمّن ${lastKoboPayload.questionCount} سؤالاً و ${lastKoboPayload.responseCount} رداً من الميدان.`;

      const res = await axios.post('/api/survey-analyze', { questions, responses, interviews: [], caseContext }, {
        timeout: 240000,
        headers: window.ApiKeyManager ? window.ApiKeyManager.getHeaders() : {},
      });
      if (!res.data.success) throw new Error(res.data.error || 'فشل التحليل');

      window.AccountSystem.consumeOne('kobo-deep-analysis');
      window.AccountSystem.refreshUI();

      $('kobo-case-report-wrap').classList.remove('hidden');
      $('kobo-case-report').innerHTML = window.renderMarkdownWithLinks ? window.renderMarkdownWithLinks(res.data.report) : marked.parse(res.data.report || '');
      $('kobo-case-report-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.showToast('تم إنشاء تقرير دراسة الحالة ✓', 'success');
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'فشل';
      // Use the smart LLM error handler so Groq rate-limits trigger auto-fallback
      if (!(window.handleLLMError && window.handleLLMError(msg))) {
        window.showToast(msg, 'error', 7000);
      }
    } finally {
      window.hideLoading && window.hideLoading();
    }
  });

  /* ----------- developer avatar is LOCKED (no upload) -----------
   * The developer picture and name ("عمر طراد") are fixed by design.
   * Any previously-cached avatar in localStorage is cleared so the official
   * image always shows. No file input or change listener is attached.
   */
  try { localStorage.removeItem('dev_avatar_v1'); } catch {}
  // Force the official image (in case of any dynamic override attempts)
  const devImg = document.getElementById('dev-avatar');
  if (devImg) {
    devImg.src = '/static/images/omar-tarad.jpg';
    devImg.setAttribute('draggable', 'false');
    devImg.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ----------- init ----------- */
  loadSettings();
})();
