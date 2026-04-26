/* =========================================================================
 * Advanced statistical tests UI
 *   - Pearson/Spearman correlation
 *   - Welch's T-Test
 *   - One-way ANOVA
 *   - Chi-square
 * =======================================================================*/
(function () {
  'use strict';

  function parseNumbers(raw) {
    return String(raw || '').split(/[\s,،\n]+/).map(Number).filter(Number.isFinite);
  }

  // Sub-tabs inside advanced
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.adv-tab-btn');
    if (!b) return;
    const key = b.dataset.adv;
    document.querySelectorAll('.adv-tab-btn').forEach(x => x.classList.remove('active'));
    document.querySelectorAll('.adv-panel').forEach(x => { x.classList.remove('active'); x.classList.add('hidden'); });
    b.classList.add('active');
    const p = document.querySelector(`.adv-panel[data-adv="${key}"]`);
    if (p) { p.classList.add('active'); p.classList.remove('hidden'); }
  });

  async function callAdvanced(payload) {
    if (!window.requireAccountOrFail()) return null;
    window.showLoading('جاري تنفيذ الاختبار...', 'حساب الاختبار الإحصائي وتوليد التفسير');
    try {
      const res = await axios.post('/api/advanced-stats', payload, {
        timeout: 120000,
        headers: window.ApiKeyManager ? ApiKeyManager.getHeaders() : {},
      });
      if (!res.data.success) throw new Error(res.data.error || 'فشل الاختبار');
      AccountSystem.consumeOne('advanced');
      AccountSystem.refreshUI();
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'فشل الاختبار';
      if (!window.handleLLMError || !window.handleLLMError(msg)) window.showToast(msg, 'error', 6000);
      return null;
    } finally {
      window.hideLoading();
    }
  }

  function sigBadge(p) {
    const isSig = p < 0.05;
    return `<span class="status-badge ${isSig ? 'status-high' : 'status-normal'}">${isSig ? 'دال إحصائياً' : 'غير دال'} (α=0.05)</span>`;
  }

  /* =================== CORRELATION =================== */
  document.getElementById('btn-corr')?.addEventListener('click', async () => {
    const x = parseNumbers(document.getElementById('corr-x').value);
    const y = parseNumbers(document.getElementById('corr-y').value);
    const xname = document.getElementById('corr-xname').value.trim() || 'X';
    const yname = document.getElementById('corr-yname').value.trim() || 'Y';
    const context = document.getElementById('corr-context').value.trim();
    if (x.length < 3 || y.length < 3 || x.length !== y.length) {
      window.showToast('يلزم متجهين بنفس الطول (3+ لكل متجه)', 'warning'); return;
    }
    const out = await callAdvanced({ type: 'correlation', x, y, context: `${context} — ${xname} vs ${yname}` });
    if (!out) return;
    renderCorr(out, x, y, xname, yname);
  });

  function renderCorr(out, x, y, xname, yname) {
    const r = out.result;
    const box = document.getElementById('corr-result');
    box.innerHTML = `
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-white border border-slate-200 rounded-xl p-4">
          <h4 class="font-black text-[#002060] text-base mb-3"><i class="fas fa-link ml-1 text-[#c00020]"></i>نتائج الاختبار</h4>
          <div class="grid grid-cols-2 gap-2 text-sm">
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">عدد الأزواج (n)</div><div class="font-black text-[#002060]">${r.n}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">ارتباط Pearson (r)</div><div class="font-black text-[#c00020]">${window.formatNumber(r.pearson)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">ارتباط Spearman (ρ)</div><div class="font-black text-[#002060]">${window.formatNumber(r.spearman)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">R²</div><div class="font-black text-emerald-700">${(r.r2*100).toFixed(2)}%</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">t-stat (df=${r.df})</div><div class="font-black text-[#002060]">${window.formatNumber(r.tStat)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">قيمة p</div><div class="font-black text-[#c00020]">${r.pValue.toExponential(3)}</div></div>
          </div>
          <div class="mt-3 p-3 bg-gradient-to-l from-amber-50 to-yellow-50 border border-amber-200 rounded">
            <strong>التفسير السريع:</strong> ارتباط ${r.direction}، قوّته "${r.strength}"، و ${sigBadge(r.pValue)}
          </div>
          <div class="mt-2 text-xs text-slate-600">
            معادلة الانحدار المقدّرة: <code class="bg-slate-100 px-2 py-0.5 rounded">${yname} = ${window.formatNumber(r.slope)} × ${xname} + ${window.formatNumber(r.intercept)}</code>
          </div>
        </div>
        <div class="bg-slate-50 rounded-xl p-3 border border-slate-200">
          <h5 class="font-bold text-[#002060] mb-2 text-sm"><i class="fas fa-chart-scatter ml-1 text-[#c00020]"></i>مخطّط التشتّت (Scatter)</h5>
          <div id="apex-scatter" style="min-height:280px"></div>
        </div>
      </div>
      <div class="mt-4 bg-white border border-slate-200 rounded-xl p-5 prose prose-slate max-w-none">
        <h4 class="font-black text-[#002060]"><i class="fas fa-brain ml-1 text-[#c00020]"></i>التفسير العلمي</h4>
        ${window.renderMarkdownWithLinks(out.interpretation || '')}
      </div>`;

    // scatter with regression line
    const pts = x.map((v, i) => ({ x: v, y: y[i] }));
    const xmin = Math.min(...x), xmax = Math.max(...x);
    const linePts = [
      { x: xmin, y: r.slope * xmin + r.intercept },
      { x: xmax, y: r.slope * xmax + r.intercept },
    ];
    const chart = new ApexCharts(document.getElementById('apex-scatter'), {
      chart: { type: 'scatter', height: 280, fontFamily: 'Tajawal', toolbar: { show: true }, zoom: { enabled: true } },
      series: [
        { name: 'نقاط البيانات', type: 'scatter', data: pts },
        { name: 'خط الانحدار', type: 'line', data: linePts },
      ],
      stroke: { curve: 'straight', width: [0, 3], dashArray: [0, 4] },
      colors: ['#002060', '#c00020'],
      markers: { size: [6, 0] },
      xaxis: { type: 'numeric', title: { text: xname, style: { fontFamily: 'Tajawal' } } },
      yaxis: { title: { text: yname, style: { fontFamily: 'Tajawal' } } },
      tooltip: { theme: 'dark', x: { formatter: v => `${xname}: ${window.formatNumber(v)}` }, y: { formatter: v => window.formatNumber(v) } },
      grid: { borderColor: 'rgba(148,163,184,0.18)' },
      legend: { position: 'bottom' },
    });
    chart.render();
  }

  /* =================== T-TEST =================== */
  document.getElementById('btn-ttest')?.addEventListener('click', async () => {
    const a = parseNumbers(document.getElementById('tt-a').value);
    const b = parseNumbers(document.getElementById('tt-b').value);
    const context = document.getElementById('tt-context').value.trim();
    if (a.length < 2 || b.length < 2) { window.showToast('يلزم قيمتان فأكثر لكل مجموعة', 'warning'); return; }
    const out = await callAdvanced({ type: 'ttest', a, b, context });
    if (!out) return;
    renderTT(out);
  });

  function renderTT(out) {
    const r = out.result;
    const box = document.getElementById('tt-result');
    box.innerHTML = `
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-white border border-slate-200 rounded-xl p-4">
          <h4 class="font-black text-[#002060] text-base mb-3"><i class="fas fa-balance-scale ml-1 text-[#c00020]"></i>نتائج T-Test (Welch)</h4>
          <table class="w-full text-sm">
            <tr><td class="py-1">المجموعة</td><td class="text-left">n</td><td class="text-left">المتوسط</td><td class="text-left">SD</td></tr>
            <tr class="border-t"><td class="py-1 font-bold">A</td><td class="text-left font-mono">${r.groupA.n}</td><td class="text-left font-mono">${window.formatNumber(r.groupA.mean)}</td><td class="text-left font-mono">${window.formatNumber(r.groupA.sd)}</td></tr>
            <tr class="border-t"><td class="py-1 font-bold">B</td><td class="text-left font-mono">${r.groupB.n}</td><td class="text-left font-mono">${window.formatNumber(r.groupB.mean)}</td><td class="text-left font-mono">${window.formatNumber(r.groupB.sd)}</td></tr>
          </table>
          <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">فرق المتوسطين</div><div class="font-black text-[#002060]">${window.formatNumber(r.meanDiff)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">t-stat (df≈${r.df.toFixed(2)})</div><div class="font-black text-[#c00020]">${window.formatNumber(r.tStat)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">قيمة p</div><div class="font-black text-[#c00020]">${r.pValue.toExponential(3)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">Cohen's d</div><div class="font-black text-emerald-700">${window.formatNumber(r.cohenD)} (${r.effect})</div></div>
          </div>
          <div class="mt-3">${sigBadge(r.pValue)}</div>
        </div>
        <div class="bg-slate-50 rounded-xl p-3 border border-slate-200">
          <h5 class="font-bold text-[#002060] mb-2 text-sm">مقارنة المتوسطات (مع خطأ معياري)</h5>
          <div id="apex-tt" style="min-height:280px"></div>
        </div>
      </div>
      <div class="mt-4 bg-white border border-slate-200 rounded-xl p-5 prose prose-slate max-w-none">
        <h4 class="font-black text-[#002060]"><i class="fas fa-brain ml-1 text-[#c00020]"></i>التفسير العلمي</h4>
        ${window.renderMarkdownWithLinks(out.interpretation || '')}
      </div>`;

    const chart = new ApexCharts(document.getElementById('apex-tt'), {
      chart: { type: 'bar', height: 280, fontFamily: 'Tajawal', toolbar: { show: false } },
      series: [{ name: 'المتوسط', data: [
        { x: 'A', y: Number(r.groupA.mean.toFixed(3)), fillColor: '#002060' },
        { x: 'B', y: Number(r.groupB.mean.toFixed(3)), fillColor: '#c00020' },
      ] }],
      plotOptions: { bar: { distributed: true, borderRadius: 8, columnWidth: '55%' } },
      dataLabels: { enabled: true, formatter: v => window.formatNumber(v), style: { fontFamily: 'Tajawal' } },
      legend: { show: false },
      yaxis: { labels: { formatter: v => window.formatNumber(v) } },
    });
    chart.render();
  }

  /* =================== ANOVA =================== */
  document.getElementById('btn-add-anova')?.addEventListener('click', () => {
    const holder = document.getElementById('anova-groups');
    const count = holder.querySelectorAll('.anova-g').length + 1;
    const div = document.createElement('div');
    div.className = 'flex items-start gap-2';
    div.innerHTML = `<div class="flex-1"><label class="form-label">المجموعة ${count}</label><textarea class="form-input font-mono text-sm anova-g" rows="4" placeholder="قيم المجموعة ${count}"></textarea></div>
      <button class="mt-6 w-9 h-9 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg remove-anova-btn"><i class="fas fa-times"></i></button>`;
    holder.appendChild(div);
    div.querySelector('.remove-anova-btn').addEventListener('click', () => div.remove());
  });

  document.getElementById('btn-anova')?.addEventListener('click', async () => {
    const groups = Array.from(document.querySelectorAll('.anova-g')).map(el => parseNumbers(el.value)).filter(g => g.length >= 2);
    const context = document.getElementById('anova-context').value.trim();
    if (groups.length < 2) { window.showToast('يلزم على الأقل مجموعتين، كل مجموعة ≥ 2 قيمة', 'warning'); return; }
    const out = await callAdvanced({ type: 'anova', groups, context });
    if (!out) return;
    renderAnova(out);
  });

  function renderAnova(out) {
    const r = out.result;
    const box = document.getElementById('anova-result');
    const groupsRows = r.groups.map(g => `<tr class="border-t"><td class="py-1 font-bold">${g.index}</td><td class="text-left font-mono">${g.n}</td><td class="text-left font-mono">${window.formatNumber(g.mean)}</td></tr>`).join('');
    box.innerHTML = `
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-white border border-slate-200 rounded-xl p-4">
          <h4 class="font-black text-[#002060] text-base mb-3"><i class="fas fa-layer-group ml-1 text-[#c00020]"></i>نتائج ANOVA</h4>
          <table class="w-full text-sm mb-3">
            <thead class="bg-slate-100"><tr><th class="px-2 py-1 text-right">المجموعة</th><th class="px-2 py-1 text-right">n</th><th class="px-2 py-1 text-right">المتوسط</th></tr></thead>
            <tbody>${groupsRows}</tbody>
          </table>
          <div class="grid grid-cols-2 gap-2 text-sm">
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">SSB</div><div class="font-black text-[#002060]">${window.formatNumber(r.ssb)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">SSW</div><div class="font-black text-[#002060]">${window.formatNumber(r.ssw)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">df (بين، داخل)</div><div class="font-black text-[#002060]">${r.dfB}, ${r.dfW}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">F-stat</div><div class="font-black text-[#c00020]">${window.formatNumber(r.fStat)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">قيمة p</div><div class="font-black text-[#c00020]">${r.pValue.toExponential(3)}</div></div>
            <div class="bg-slate-50 rounded p-2"><div class="text-xs text-slate-500">η² (Eta squared)</div><div class="font-black text-emerald-700">${(r.etaSquared*100).toFixed(2)}% (${r.effect})</div></div>
          </div>
          <div class="mt-3">${sigBadge(r.pValue)}</div>
        </div>
        <div class="bg-slate-50 rounded-xl p-3 border border-slate-200">
          <h5 class="font-bold text-[#002060] mb-2 text-sm">متوسّطات المجموعات</h5>
          <div id="apex-anova" style="min-height:280px"></div>
        </div>
      </div>
      <div class="mt-4 bg-white border border-slate-200 rounded-xl p-5 prose prose-slate max-w-none">
        <h4 class="font-black text-[#002060]"><i class="fas fa-brain ml-1 text-[#c00020]"></i>التفسير العلمي</h4>
        ${window.renderMarkdownWithLinks(out.interpretation || '')}
      </div>`;

    const chart = new ApexCharts(document.getElementById('apex-anova'), {
      chart: { type: 'bar', height: 280, fontFamily: 'Tajawal', toolbar: { show: false } },
      series: [{ name: 'المتوسط', data: r.groups.map(g => ({ x: 'مجموعة ' + g.index, y: Number(g.mean.toFixed(3)) })) }],
      plotOptions: { bar: { distributed: true, borderRadius: 6 } },
      colors: ['#002060', '#c00020', '#f59e0b', '#10b981', '#8b5cf6', '#0ea5e9'],
      dataLabels: { enabled: true, style: { fontFamily: 'Tajawal' } },
      legend: { show: false },
      yaxis: { labels: { formatter: v => window.formatNumber(v) } },
    });
    chart.render();
  }

  /* =================== CHI-SQUARE =================== */
  document.getElementById('btn-chi2')?.addEventListener('click', async () => {
    const raw = document.getElementById('chi-matrix').value.trim();
    if (!raw) { window.showToast('أدخل جدول القيم', 'warning'); return; }
    const observed = raw.split(/\n+/).map(line => line.split(/[,\s]+/).filter(Boolean).map(Number)).filter(r => r.length > 0);
    // validate rectangular
    const cols = observed[0]?.length || 0;
    if (observed.length < 2 || cols < 2 || observed.some(r => r.length !== cols || r.some(x => !Number.isFinite(x)))) {
      window.showToast('الجدول غير صالح — يجب أن يكون مستطيلاً (2×2 فأكثر) بأرقام فقط', 'warning'); return;
    }
    const context = document.getElementById('chi-context').value.trim();
    const out = await callAdvanced({ type: 'chi2', observed, context });
    if (!out) return;
    renderChi(out);
  });

  function renderChi(out) {
    const r = out.result;
    const box = document.getElementById('chi-result');
    const tableHtml = (matrix, cls) => `<table class="w-full text-sm border-collapse"><tbody>${
      matrix.map(row => `<tr>${row.map(v => `<td class="${cls} border border-slate-300 px-2 py-1 font-mono text-center">${window.formatNumber(v)}</td>`).join('')}</tr>`).join('')
    }</tbody></table>`;

    box.innerHTML = `
      <div class="grid md:grid-cols-3 gap-3">
        <div class="bg-white border border-slate-200 rounded-xl p-3"><h5 class="font-bold text-sm text-[#002060] mb-1">القيم المرصودة</h5>${tableHtml(r.observed, 'bg-slate-50')}</div>
        <div class="bg-white border border-slate-200 rounded-xl p-3"><h5 class="font-bold text-sm text-[#002060] mb-1">القيم المتوقعة</h5>${tableHtml(r.expected.map(row => row.map(v => Number(v.toFixed(2)))), 'bg-amber-50')}</div>
        <div class="bg-white border border-slate-200 rounded-xl p-3">
          <h5 class="font-bold text-sm text-[#002060] mb-2">إحصائيات الاختبار</h5>
          <div class="space-y-1 text-sm">
            <div class="flex justify-between"><span class="text-slate-500">χ²</span><span class="font-black text-[#c00020]">${window.formatNumber(r.chi2)}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">df</span><span class="font-black">${r.df}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">p-value</span><span class="font-black text-[#c00020]">${r.pValue.toExponential(3)}</span></div>
            <div class="flex justify-between"><span class="text-slate-500">Cramér's V</span><span class="font-black text-emerald-700">${window.formatNumber(r.cramersV)} (${r.effect})</span></div>
          </div>
          <div class="mt-3">${sigBadge(r.pValue)}</div>
        </div>
      </div>
      <div class="mt-4 bg-white border border-slate-200 rounded-xl p-5 prose prose-slate max-w-none">
        <h4 class="font-black text-[#002060]"><i class="fas fa-brain ml-1 text-[#c00020]"></i>التفسير العلمي</h4>
        ${window.renderMarkdownWithLinks(out.interpretation || '')}
      </div>`;
  }
})();
