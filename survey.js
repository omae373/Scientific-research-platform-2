/* =========================================================================
 * Survey & Interviews Builder + Analyzer (Case Study)
 * =======================================================================*/
(function () {
  'use strict';

  const QUESTION_TYPES = [
    { id: 'likert', label: 'مقياس ليكرت (1-5)', icon: 'fa-ruler-horizontal' },
    { id: 'numeric', label: 'رقمي', icon: 'fa-hashtag' },
    { id: 'yesno', label: 'نعم / لا', icon: 'fa-check-double' },
    { id: 'single', label: 'اختيار فردي', icon: 'fa-dot-circle' },
    { id: 'multi', label: 'متعدد الخيارات', icon: 'fa-tasks' },
    { id: 'text', label: 'إجابة نصية (نوعية)', icon: 'fa-align-right' },
  ];

  const state = {
    questions: [],
    responses: [],   // each: { id, name, answers: { [qIdx]: value } }
    interviews: [],  // each: { id, name, role, text }
  };

  // ---------------- Rendering ----------------

  function renderQuestions() {
    const wrap = document.getElementById('sv-questions');
    if (!wrap) return;
    if (state.questions.length === 0) {
      wrap.innerHTML = `<div class="text-center py-6 text-slate-400 text-sm"><i class="fas fa-question-circle text-3xl mb-2 block"></i>لا توجد أسئلة بعد. اضغط "إضافة سؤال" لتبدأ.</div>`;
      return;
    }
    wrap.innerHTML = state.questions.map((q, i) => `
      <div class="bg-white border border-slate-200 rounded-lg p-3 survey-q" data-index="${i}">
        <div class="flex items-start gap-2">
          <div class="w-7 h-7 rounded-full bg-gradient-to-bl from-[#002060] to-[#c00020] text-white flex items-center justify-center text-xs font-black flex-shrink-0">${i + 1}</div>
          <div class="flex-1 space-y-2">
            <input type="text" class="form-input q-text" value="${escAttr(q.text)}" placeholder="نص السؤال..."/>
            <div class="flex gap-2">
              <select class="form-input q-type text-xs" style="flex:0 0 45%;">
                ${QUESTION_TYPES.map(t => `<option value="${t.id}" ${t.id === q.type ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
              ${(q.type === 'single' || q.type === 'multi')
                ? `<input type="text" class="form-input q-options text-xs" value="${escAttr((q.options || []).join(','))}" placeholder="الخيارات مفصولة بفاصلة (مثال: نعم,لا,أحياناً)"/>`
                : '<div class="flex-1 text-xs text-slate-400 p-2">لا خيارات مطلوبة</div>'}
              <button class="w-9 h-9 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg q-remove" title="حذف"><i class="fas fa-trash"></i></button>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    // wire events
    wrap.querySelectorAll('.survey-q').forEach(el => {
      const i = Number(el.dataset.index);
      el.querySelector('.q-text').addEventListener('input', e => state.questions[i].text = e.target.value);
      el.querySelector('.q-type').addEventListener('change', e => {
        state.questions[i].type = e.target.value;
        renderQuestions();
        renderResponses();
      });
      const optsEl = el.querySelector('.q-options');
      if (optsEl) optsEl.addEventListener('input', e => state.questions[i].options = e.target.value.split(',').map(s => s.trim()).filter(Boolean));
      el.querySelector('.q-remove').addEventListener('click', () => {
        state.questions.splice(i, 1);
        // remove this answer column from each response
        state.responses.forEach(r => delete r.answers[i]);
        // reindex remaining
        state.responses.forEach(r => {
          const na = {};
          Object.keys(r.answers).map(k => Number(k)).sort((a, b) => a - b).forEach(k => {
            na[k > i ? k - 1 : k] = r.answers[k];
          });
          r.answers = na;
        });
        renderQuestions();
        renderResponses();
      });
    });
  }

  function renderResponses() {
    const wrap = document.getElementById('sv-responses');
    const countEl = document.getElementById('sv-responses-count');
    if (!wrap) return;
    if (countEl) countEl.textContent = state.responses.length ? `${state.responses.length} مشارك` : '';
    if (state.questions.length === 0) {
      wrap.innerHTML = `<div class="text-xs text-slate-400 text-center py-5"><i class="fas fa-info-circle ml-1"></i>أنشئ أسئلة أولاً ثم أضف الردود.</div>`;
      return;
    }
    if (state.responses.length === 0) {
      wrap.innerHTML = `<div class="text-xs text-slate-400 text-center py-5">لا توجد ردود بعد. اضغط "رد جديد".</div>`;
      return;
    }

    wrap.innerHTML = state.responses.map((r, ri) => `
      <details class="bg-white border border-slate-200 rounded-lg">
        <summary class="cursor-pointer px-3 py-2 flex items-center justify-between hover:bg-slate-50 rounded-lg">
          <span class="font-bold text-[#002060] text-sm"><i class="fas fa-user ml-1 text-slate-400"></i>${escHtml(r.name || `مشارك ${ri + 1}`)}</span>
          <button class="text-red-700 hover:text-red-900 text-xs rm-resp" data-r="${ri}"><i class="fas fa-trash"></i></button>
        </summary>
        <div class="p-3 border-t border-slate-200 space-y-2" data-r="${ri}">
          <input type="text" class="form-input r-name text-sm" value="${escAttr(r.name || '')}" placeholder="اسم / رقم المشارك"/>
          ${state.questions.map((q, qi) => answerInput(q, qi, r.answers?.[qi])).join('')}
        </div>
      </details>
    `).join('');

    wrap.querySelectorAll('.rm-resp').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const idx = Number(b.dataset.r);
      state.responses.splice(idx, 1);
      renderResponses();
    }));

    wrap.querySelectorAll('[data-r]').forEach(container => {
      const ri = Number(container.dataset.r);
      if (!ri && ri !== 0) return;
      if (!state.responses[ri]) return;
      const nameEl = container.querySelector('.r-name');
      if (nameEl) nameEl.addEventListener('input', e => state.responses[ri].name = e.target.value);
      container.querySelectorAll('[data-qi]').forEach(ae => {
        const qi = Number(ae.dataset.qi);
        if (ae.matches('input[type="checkbox"]')) {
          ae.addEventListener('change', () => {
            const cbs = container.querySelectorAll(`[data-qi="${qi}"]`);
            const vals = Array.from(cbs).filter(c => c.checked).map(c => c.value);
            state.responses[ri].answers = state.responses[ri].answers || {};
            state.responses[ri].answers[qi] = vals.join('|');
          });
        } else {
          ae.addEventListener('input', () => {
            state.responses[ri].answers = state.responses[ri].answers || {};
            state.responses[ri].answers[qi] = ae.value;
          });
          ae.addEventListener('change', () => {
            state.responses[ri].answers = state.responses[ri].answers || {};
            state.responses[ri].answers[qi] = ae.value;
          });
        }
      });
    });
  }

  function answerInput(q, qi, val) {
    val = val == null ? '' : String(val);
    const label = `<label class="form-label text-xs"><strong class="text-[#c00020]">Q${qi + 1}:</strong> ${escHtml(q.text || '')}</label>`;
    if (q.type === 'likert') {
      return `<div>${label}
        <select class="form-input text-sm" data-qi="${qi}">
          <option value="">— اختر —</option>
          ${[1,2,3,4,5].map(n => `<option value="${n}" ${val===String(n)?'selected':''}>${n} — ${['لا أوافق إطلاقاً','لا أوافق','محايد','أوافق','أوافق بشدّة'][n-1]}</option>`).join('')}
        </select>
      </div>`;
    }
    if (q.type === 'numeric') {
      return `<div>${label}<input type="number" step="any" class="form-input text-sm" data-qi="${qi}" value="${escAttr(val)}"/></div>`;
    }
    if (q.type === 'yesno') {
      return `<div>${label}
        <select class="form-input text-sm" data-qi="${qi}">
          <option value="">— اختر —</option>
          <option value="نعم" ${val==='نعم'?'selected':''}>نعم</option>
          <option value="لا" ${val==='لا'?'selected':''}>لا</option>
        </select></div>`;
    }
    if (q.type === 'single') {
      const opts = (q.options || ['خيار 1','خيار 2']);
      return `<div>${label}
        <select class="form-input text-sm" data-qi="${qi}">
          <option value="">— اختر —</option>
          ${opts.map(o => `<option value="${escAttr(o)}" ${val===o?'selected':''}>${escHtml(o)}</option>`).join('')}
        </select></div>`;
    }
    if (q.type === 'multi') {
      const opts = (q.options || ['خيار 1','خيار 2']);
      const chosen = new Set((val || '').split('|').filter(Boolean));
      return `<div>${label}
        <div class="grid grid-cols-2 gap-1 text-sm">
          ${opts.map(o => `<label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" class="accent-[#c00020]" data-qi="${qi}" value="${escAttr(o)}" ${chosen.has(o)?'checked':''}/> ${escHtml(o)}</label>`).join('')}
        </div></div>`;
    }
    // text
    return `<div>${label}<textarea class="form-input text-sm" rows="2" data-qi="${qi}">${escHtml(val)}</textarea></div>`;
  }

  function renderInterviews() {
    const wrap = document.getElementById('sv-interviews');
    if (!wrap) return;
    if (state.interviews.length === 0) {
      wrap.innerHTML = `<div class="text-xs text-slate-400 text-center py-4">لا توجد مقابلات بعد. اضغط "مقابلة جديدة" لإضافة نص مقابلة.</div>`;
      return;
    }
    wrap.innerHTML = state.interviews.map((iv, i) => `
      <div class="bg-white border border-slate-200 rounded-lg p-3">
        <div class="grid md:grid-cols-3 gap-2 mb-2">
          <input type="text" class="form-input text-sm iv-name" data-i="${i}" value="${escAttr(iv.name || '')}" placeholder="اسم المشارك / الرمز"/>
          <input type="text" class="form-input text-sm iv-role" data-i="${i}" value="${escAttr(iv.role || '')}" placeholder="الدور / المسمى الوظيفي"/>
          <button class="py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm rm-iv" data-i="${i}"><i class="fas fa-trash ml-1"></i>حذف المقابلة</button>
        </div>
        <textarea class="form-input text-sm iv-text" data-i="${i}" rows="4" placeholder="نص المقابلة أو تفريغها هنا...">${escHtml(iv.text || '')}</textarea>
      </div>
    `).join('');

    wrap.querySelectorAll('.iv-name').forEach(el => el.addEventListener('input', e => state.interviews[Number(el.dataset.i)].name = e.target.value));
    wrap.querySelectorAll('.iv-role').forEach(el => el.addEventListener('input', e => state.interviews[Number(el.dataset.i)].role = e.target.value));
    wrap.querySelectorAll('.iv-text').forEach(el => el.addEventListener('input', e => state.interviews[Number(el.dataset.i)].text = e.target.value));
    wrap.querySelectorAll('.rm-iv').forEach(el => el.addEventListener('click', () => { state.interviews.splice(Number(el.dataset.i), 1); renderInterviews(); }));
  }

  function escHtml(s) { return (window.escapeHtml || (x => String(x))) (s); }
  function escAttr(s) { return escHtml(s).replace(/"/g, '&quot;'); }

  // ---------------- Events: Add / Load / Import / Export ----------------

  document.getElementById('btn-add-question')?.addEventListener('click', () => {
    state.questions.push({ text: '', type: 'likert', options: [] });
    renderQuestions();
    renderResponses();
  });

  document.getElementById('btn-add-response')?.addEventListener('click', () => {
    if (state.questions.length === 0) { window.showToast('أضف أسئلة أولاً', 'warning'); return; }
    state.responses.push({ id: 'R' + Date.now().toString(36), name: '', answers: {} });
    renderResponses();
  });

  document.getElementById('btn-add-interview')?.addEventListener('click', () => {
    state.interviews.push({ id: 'I' + Date.now().toString(36), name: '', role: '', text: '' });
    renderInterviews();
  });

  document.getElementById('btn-load-sample-survey')?.addEventListener('click', () => {
    state.questions = [
      { text: 'ما مدى رضاك عن الخدمة المقدَّمة؟', type: 'likert' },
      { text: 'هل تستخدم الخدمة بانتظام؟', type: 'yesno' },
      { text: 'كم مرة استفدت من الخدمة شهرياً؟', type: 'numeric' },
      { text: 'ما القناة المفضّلة للتواصل؟', type: 'single', options: ['الموقع', 'التطبيق', 'الهاتف', 'الفرع'] },
      { text: 'ما الخصائص التي تعدّها مهمّة؟', type: 'multi', options: ['السرعة', 'الأمان', 'السعر', 'الدعم', 'التصميم'] },
      { text: 'اذكر ملاحظاتك النوعية', type: 'text' },
    ];
    state.responses = [
      { id: 'R1', name: 'مشارك 1', answers: { 0: '4', 1: 'نعم', 2: '6', 3: 'التطبيق', 4: 'السرعة|الأمان', 5: 'تجربة جيدة لكن يحتاج تحسين' } },
      { id: 'R2', name: 'مشارك 2', answers: { 0: '5', 1: 'نعم', 2: '10', 3: 'التطبيق', 4: 'السرعة|الأمان|الدعم', 5: 'ممتاز' } },
      { id: 'R3', name: 'مشارك 3', answers: { 0: '3', 1: 'لا', 2: '2', 3: 'الفرع', 4: 'الأمان|السعر', 5: 'التطبيق بطيء أحياناً' } },
      { id: 'R4', name: 'مشارك 4', answers: { 0: '4', 1: 'نعم', 2: '8', 3: 'الموقع', 4: 'السرعة|السعر', 5: 'جيد' } },
      { id: 'R5', name: 'مشارك 5', answers: { 0: '2', 1: 'لا', 2: '1', 3: 'الهاتف', 4: 'الدعم', 5: 'غير راضٍ' } },
      { id: 'R6', name: 'مشارك 6', answers: { 0: '5', 1: 'نعم', 2: '12', 3: 'التطبيق', 4: 'السرعة|الأمان|التصميم', 5: 'خدمة متميزة' } },
    ];
    state.interviews = [
      { id: 'I1', name: 'المشارك 1', role: 'عميل قديم', text: 'أستخدم الخدمة منذ سنتين، وأراها تطوّرت كثيراً في السرعة والأمان، لكن أحياناً يحدث بطء في التطبيق مساءً. أقترح تحسين خوادم الجوال.' },
      { id: 'I2', name: 'المشارك 2', role: 'موظف داخلي', text: 'كمزوّد خدمة، ألاحظ أن معظم الشكاوى تتعلّق بواجهة الفرع وزمن الانتظار. التطبيق جيد إجمالاً، والموقع يستعمله العملاء الأكبر سناً أكثر.' },
    ];
    document.getElementById('sv-case-context').value = 'دراسة حالة: قياس رضا العملاء عن الخدمات المصرفية الإلكترونية في 2024';
    renderQuestions();
    renderResponses();
    renderInterviews();
    window.showToast('تم تحميل نموذج تجريبي', 'success');
  });

  document.getElementById('btn-export-survey')?.addEventListener('click', () => {
    const payload = { caseContext: document.getElementById('sv-case-context').value, ...state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'survey.json';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 300);
  });

  document.getElementById('file-import-survey')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const txt = await f.text();
      const j = JSON.parse(txt);
      if (j.questions) state.questions = j.questions;
      if (j.responses) state.responses = j.responses;
      if (j.interviews) state.interviews = j.interviews;
      if (j.caseContext) document.getElementById('sv-case-context').value = j.caseContext;
      renderQuestions(); renderResponses(); renderInterviews();
      window.showToast('تم استيراد الاستبيان', 'success');
    } catch (err) {
      window.showToast('ملف غير صالح: ' + err.message, 'error');
    }
  });

  // CSV: first row = headers (question texts), subsequent rows = answers; first col optional = name
  document.getElementById('file-import-responses')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const txt = await f.text();
      const rows = parseCSV(txt);
      if (!rows.length) throw new Error('ملف فارغ');
      // If no questions yet, create from headers
      if (state.questions.length === 0) {
        const headers = rows[0];
        // detect if first col is name
        const startCol = /اسم|name/i.test(headers[0] || '') ? 1 : 0;
        for (let i = startCol; i < headers.length; i++) {
          state.questions.push({ text: headers[i] || `سؤال ${i}`, type: 'text' });
        }
      }
      const startDataRow = 1;
      const headers = rows[0];
      const nameCol = /اسم|name/i.test(headers[0] || '') ? 0 : -1;
      const valueStart = nameCol === 0 ? 1 : 0;
      for (let ri = startDataRow; ri < rows.length; ri++) {
        const row = rows[ri];
        if (!row.length || row.every(c => !c.trim())) continue;
        const answers = {};
        for (let i = 0; i < state.questions.length; i++) {
          answers[i] = row[valueStart + i] ?? '';
        }
        state.responses.push({ id: 'R' + (Date.now() + ri), name: nameCol === 0 ? row[0] : `مشارك ${state.responses.length + 1}`, answers });
      }
      renderResponses();
      renderQuestions();
      window.showToast(`تم استيراد ${rows.length - 1} رد`, 'success');
    } catch (err) {
      window.showToast('فشل قراءة CSV: ' + err.message, 'error');
    }
  });

  function parseCSV(text) {
    const rows = [];
    const lines = text.replace(/\r/g, '').split(/\n/).filter(l => l.length > 0);
    for (const line of lines) {
      // simple CSV parser (handles quoted values)
      const cells = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQ) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (ch === '"') inQ = false;
          else cur += ch;
        } else {
          if (ch === '"') inQ = true;
          else if (ch === ',' || ch === ';' || ch === '\t') { cells.push(cur); cur = ''; }
          else cur += ch;
        }
      }
      cells.push(cur);
      rows.push(cells);
    }
    return rows;
  }

  // ---------------- Analyze ----------------
  let currentSurveyResult = null;

  document.getElementById('btn-survey-analyze')?.addEventListener('click', async () => {
    if (!window.requireAccountOrFail()) return;
    if (state.questions.length === 0 && state.interviews.length === 0) {
      window.showToast('أضف أسئلة استبيان أو مقابلات أولاً', 'warning'); return;
    }

    const caseContext = document.getElementById('sv-case-context').value.trim();
    window.showLoading('جاري تحليل دراسة الحالة...', 'تحليل كمي للاستبيان + تحليل نوعي للمقابلات');

    try {
      const res = await axios.post('/api/survey-analyze', {
        caseContext,
        questions: state.questions,
        responses: state.responses,
        interviews: state.interviews,
      }, {
        timeout: 300000,
        headers: window.ApiKeyManager ? ApiKeyManager.getHeaders() : {},
      });
      if (!res.data.success) throw new Error(res.data.error || 'فشل التحليل');

      AccountSystem.consumeOne('survey');
      AccountSystem.refreshUI();

      currentSurveyResult = res.data;
      renderSurveyResult(res.data);
      window.showToast('تم تحليل دراسة الحالة بنجاح', 'success');
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'فشل التحليل';
      if (!window.handleLLMError || !window.handleLLMError(msg)) window.showToast(msg, 'error', 6000);
    } finally {
      window.hideLoading();
    }
  });

  function renderSurveyResult(data) {
    const wrap = document.getElementById('sv-result');
    wrap.classList.remove('hidden');

    const cards = document.getElementById('sv-quant-cards');
    cards.innerHTML = '';
    (data.quantitative || []).forEach((q, i) => {
      const card = document.createElement('div');
      card.className = 'bg-slate-50 border border-slate-200 rounded-xl p-4';
      let body = '';
      if (q.type === 'likert' || q.type === 'numeric') {
        body = `
          <div class="grid grid-cols-3 gap-2 text-sm mb-3">
            <div class="bg-white rounded p-2"><div class="text-xs text-slate-500">المتوسط</div><div class="font-black text-[#002060]">${window.formatNumber(q.mean)}</div></div>
            <div class="bg-white rounded p-2"><div class="text-xs text-slate-500">الوسيط</div><div class="font-black text-[#002060]">${window.formatNumber(q.median)}</div></div>
            <div class="bg-white rounded p-2"><div class="text-xs text-slate-500">σ</div><div class="font-black text-[#c00020]">${window.formatNumber(q.stdDev)}</div></div>
          </div>
          <div id="sv-chart-${i}" style="min-height:220px"></div>`;
      } else {
        body = `<div id="sv-chart-${i}" style="min-height:220px"></div>`;
      }
      card.innerHTML = `
        <div class="flex items-start justify-between mb-2">
          <h5 class="font-bold text-[#002060] text-sm"><span class="text-[#c00020]">Q${q.index + 1}:</span> ${escHtml(q.question)}</h5>
          <span class="text-xs bg-white px-2 py-0.5 rounded text-slate-600">n=${q.n}</span>
        </div>
        ${body}`;
      cards.appendChild(card);

      // Draw chart
      setTimeout(() => {
        if (q.type === 'likert' || q.type === 'numeric') {
          const dist = q.distribution || {};
          const keys = Object.keys(dist).sort((a, b) => Number(a) - Number(b));
          const chart = new ApexCharts(document.getElementById(`sv-chart-${i}`), {
            chart: { type: 'bar', height: 220, fontFamily: 'Tajawal', toolbar: { show: false } },
            series: [{ name: 'التكرار', data: keys.map(k => ({ x: k, y: dist[k] })) }],
            colors: ['#002060'],
            plotOptions: { bar: { borderRadius: 4, columnWidth: '60%' } },
            dataLabels: { enabled: true },
            legend: { show: false },
            xaxis: { title: { text: 'القيمة' } },
            yaxis: { title: { text: 'عدد الردود' } },
          });
          chart.render();
        } else {
          const dist = q.distribution || {};
          const keys = Object.keys(dist);
          const chart = new ApexCharts(document.getElementById(`sv-chart-${i}`), {
            chart: { type: 'donut', height: 220, fontFamily: 'Tajawal' },
            series: keys.map(k => dist[k]),
            labels: keys,
            colors: ['#002060', '#c00020', '#f59e0b', '#10b981', '#8b5cf6', '#0ea5e9', '#ef4444', '#a855f7'],
            legend: { position: 'bottom', fontFamily: 'Tajawal' },
            dataLabels: { enabled: true },
          });
          chart.render();
        }
      }, 100);
    });

    document.getElementById('sv-report').innerHTML = window.renderMarkdownWithLinks(data.report || 'لا يوجد تقرير.');
    document.getElementById('sv-report').querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener'; a.classList.add('ref-link'); });

    wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Export/copy survey report
  document.getElementById('btn-copy-survey')?.addEventListener('click', () => {
    if (!currentSurveyResult) return;
    navigator.clipboard.writeText(currentSurveyResult.report || '').then(() => window.showToast('تم النسخ', 'success'));
  });
  document.getElementById('btn-pdf-survey')?.addEventListener('click', async () => {
    if (!currentSurveyResult) return;
    await window.exportElementToPdf(document.getElementById('sv-report'), 'survey_report');
  });
  document.getElementById('btn-word-survey')?.addEventListener('click', () => {
    if (!currentSurveyResult) return;
    try {
      const title = 'تقرير دراسة الحالة — ' + (document.getElementById('sv-case-context').value || 'استبيان ومقابلات');
      const bodyHtml = `<h1>${escHtml(title)}</h1>` + window.renderMarkdownWithLinks(currentSurveyResult.report || '');
      const fullHtml = window.buildWordDocument(bodyHtml, title);
      if (!window.htmlDocx) return;
      const blob = window.htmlDocx.asBlob(fullHtml);
      const safe = title.slice(0, 50).replace(/[^\w\u0600-\u06FF]/g, '_');
      if (window.saveAs) window.saveAs(blob, `${safe}.docx`);
      window.showToast('تم تصدير التقرير بصيغة Word', 'success');
    } catch (e) { window.showToast('فشل التصدير: ' + e.message, 'error'); }
  });

  // Public API for other modules (e.g. Kobo integration)
  window.SurveyManager = {
    loadFromKobo(payload) {
      if (!payload || !Array.isArray(payload.questions)) return;
      // Map Kobo question types to local survey types
      const typeMap = { numeric: 'numeric', likert: 'likert', yesno: 'yesno', single: 'single', multiple: 'multi', text: 'text' };
      state.questions = payload.questions.map((q) => {
        const tp = typeMap[q.type] || 'text';
        return {
          text: q.text || q.name || '',
          type: tp,
          options: (q.choices || []).map((c) => c.label || c.name).filter(Boolean),
        };
      });
      state.responses = (payload.responses || []).map((r, ri) => ({
        id: r.id || ri + 1,
        name: `مشارك ${ri + 1}`,
        answers: { ...(r.answers || {}) },
      }));
      // Fill case context
      const ctxEl = document.getElementById('sv-case-context');
      if (ctxEl && !ctxEl.value.trim()) {
        ctxEl.value = `دراسة حالة — نموذج KoboToolbox "${payload.form?.name || ''}" ، ${payload.questionCount} سؤالاً و ${payload.responseCount} رداً ميدانياً.`;
      }
      renderQuestions();
      renderResponses();
    },
    getState() { return state; },
  };

  // Initial
  renderQuestions();
  renderResponses();
  renderInterviews();
})();
