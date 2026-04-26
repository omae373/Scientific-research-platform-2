/* =========================================================================
 * Main Application Script v3
 *   - Research / Data / Analysis
 *   - Interactive ApexCharts (replacing Chart.js where possible)
 *   - Word export, PDF export, CSV export
 * =======================================================================*/
(function () {
  'use strict';

  /* -----------------------------------------------------------
   * Toast System
   * ---------------------------------------------------------*/
  window.showToast = function (message, type = 'info', duration = 3800) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const icons = {
      success: 'fa-check-circle', error: 'fa-exclamation-circle',
      warning: 'fa-exclamation-triangle', info: 'fa-info-circle',
    };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    // Detect trusted HTML (message already contains tags produced by our code).
    // If the input looks like plain text, we escape it; if it contains HTML tags
    // starting with a known safe pattern (our own rich messages), we allow it.
    const looksLikeHtml = typeof message === 'string' &&
      /<(strong|div|span|ul|li|ol|br|a|code|em|b)\b/i.test(message);
    const body = looksLikeHtml ? message : escapeHtml(message);
    el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><div class="text-sm text-slate-800 font-semibold">${body}</div>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'all 0.3s';
      el.style.transform = 'translateX(-120%)';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, duration);
  };

  window.escapeHtml = escapeHtml;
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  window.formatNumber = formatNumber;
  function formatNumber(v) {
    if (v === null || v === undefined || v === '') return '—';
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    if (Number.isInteger(n)) return n.toLocaleString('en-US');
    return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
  }

  /* Loading overlay */
  window.showLoading = function (title, subtitle) {
    const ol = document.getElementById('loading-overlay');
    document.getElementById('loading-title').textContent = title || 'جاري المعالجة...';
    document.getElementById('loading-subtitle').textContent = subtitle || 'الذكاء الاصطناعي يعمل على طلبك';
    ol.classList.remove('hidden'); ol.classList.add('flex');
  };
  window.hideLoading = function () {
    const ol = document.getElementById('loading-overlay');
    ol.classList.add('hidden'); ol.classList.remove('flex');
  };
  const showLoading = window.showLoading;
  const hideLoading = window.hideLoading;

  /* Markdown: auto-link bare URLs + refs */
  function renderMarkdownWithLinks(src) {
    let html = marked.parse(src || '');
    // If any bare https://... still remains outside tags, wrap as <a>
    html = html.replace(/(^|[^"'>])(https?:\/\/[^\s<>()"']+)/g, (m, pre, url) => {
      if (pre === '>' || pre === '"') return m; // already inside tag
      return `${pre}<a href="${url}" target="_blank" rel="noopener" class="ref-link">${url}</a>`;
    });
    return html;
  }
  window.renderMarkdownWithLinks = renderMarkdownWithLinks;

  /* Main Tabs */
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector(`.tab-panel[data-tab="${tab}"]`).classList.add('active');
      document.querySelector('main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Sub-tabs for analysis
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.sub-tab-btn');
    if (!btn) return;
    const sub = btn.dataset.sub;
    document.querySelectorAll('.sub-tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.sub-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.querySelector(`.sub-panel[data-sub="${sub}"]`)?.classList.add('active');
  });

  // Anchor to tabs
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const href = a.getAttribute('href');
      if (['#research', '#data', '#analysis', '#advanced', '#survey'].includes(href)) {
        e.preventDefault();
        const tabName = href.slice(1);
        const btn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
        if (btn) btn.click();
      }
    });
  });

  /* Account guard */
  window.requireAccountOrFail = function () {
    const acc = AccountSystem.getAccount();
    if (!acc) {
      window.showToast('يرجى إنشاء حساب أولاً للاستفادة من التجربة المجانية', 'warning');
      document.getElementById('btn-open-account').click();
      return false;
    }
    if (acc.remaining <= 0) {
      window.showToast('انتهت تجربتك المجانية. يمكنك إنشاء حساب جديد من نافذة الحساب.', 'warning');
      document.getElementById('btn-open-account').click();
      return false;
    }
    return true;
  };
  const requireAccountOrFail = window.requireAccountOrFail;

  /* =====================================================================
   * Smart LLM error handler with Groq Rate-Limit auto-fallback
   *   - If the error is a Groq rate-limit (TPD / RPM / RPD) on the currently
   *     selected model, automatically switch to the next free Groq model
   *     in a rotation list and notify the user. The user can immediately
   *     retry their action.
   *   - If the error is an auth error, prompt the user to add a key.
   * ===================================================================*/
  // Groq actively-supported models (Production + Preview), ordered so we
  // gracefully fall back to smaller / cheaper ones when the bigger models
  // hit their daily quota. These IDs are kept in sync with:
  //   https://console.groq.com/docs/models   (updated 2026)
  // NOTE: the legacy ids "mixtral-8x7b-32768", "gemma2-9b-it",
  //       "llama-3.1-70b-versatile", "moonshotai/kimi-k2-instruct" have all
  //       been DECOMMISSIONED by Groq and MUST NOT be used.
  const GROQ_FALLBACK_MODELS = [
    'llama-3.3-70b-versatile',              // Production — strong default
    'openai/gpt-oss-120b',                  // Production — very capable 120B
    'openai/gpt-oss-20b',                   // Production — fast 20B
    'meta-llama/llama-4-scout-17b-16e-instruct', // Preview — MoE, fast
    'qwen/qwen3-32b',                       // Preview — multilingual
    'llama-3.1-8b-instant',                 // Production — ultra-fast fallback
  ];

  function isRateLimitError(msg) {
    return /rate[\s_-]?limit|Rate limit reached|TPD|RPM|RPD|429|too many|Tokens per day|tokens per minute/i.test(msg || '');
  }
  // Detect "model decommissioned / no longer supported / not found" errors so
  // we can auto-switch to a still-supported Groq model without bothering the
  // user. Example: "The model `mixtral-8x7b-32768` has been decommissioned…"
  function isModelDecommissionedError(msg) {
    return /decommissioned|no longer supported|does not exist|model_not_found|not a supported model|invalid model|deprecated/i.test(
      msg || '',
    );
  }
  function isGroqProvider() {
    try {
      const base = (window.ApiKeyManager && ApiKeyManager.getBase && ApiKeyManager.getBase()) || '';
      const provider = (window.ApiKeyManager && ApiKeyManager.getProvider && ApiKeyManager.getProvider()) || '';
      return provider === 'groq' || /api\.groq\.com/i.test(base);
    } catch { return false; }
  }
  function rotateGroqModel() {
    if (!window.ApiKeyManager) return null;
    const cur = (ApiKeyManager.getModel && ApiKeyManager.getModel()) || 'llama-3.3-70b-versatile';
    // Track already-tried models in this session to avoid infinite loops
    try {
      const triedRaw = sessionStorage.getItem('groq_tried_models') || '[]';
      const tried = new Set(JSON.parse(triedRaw));
      tried.add(cur);
      // Pick the first model that hasn't been tried
      const next = GROQ_FALLBACK_MODELS.find((m) => !tried.has(m));
      if (next) {
        tried.add(next);
        sessionStorage.setItem('groq_tried_models', JSON.stringify(Array.from(tried)));
        try { localStorage.setItem('gau_eco_openai_model_v1', next); } catch {}
        return next;
      }
      return null;
    } catch {
      return null;
    }
  }
  function resetGroqRotation() {
    try { sessionStorage.removeItem('groq_tried_models'); } catch {}
  }
  // Expose globally
  window.resetGroqRotation = resetGroqRotation;

  // Deprecated Groq model IDs that Groq no longer serves — if the user has
  // any of these saved in localStorage, silently migrate them to a supported
  // default so the very first request succeeds.
  const GROQ_DECOMMISSIONED = [
    'mixtral-8x7b-32768',
    'gemma-7b-it',
    'gemma2-9b-it',
    'llama3-70b-8192',
    'llama3-8b-8192',
    'llama-3.1-70b-versatile',
    'moonshotai/kimi-k2-instruct',
    'llama-guard-3-8b',
  ];
  try {
    const savedModel = localStorage.getItem('gau_eco_openai_model_v1') || '';
    if (savedModel && GROQ_DECOMMISSIONED.includes(savedModel)) {
      localStorage.setItem('gau_eco_openai_model_v1', GROQ_FALLBACK_MODELS[0]);
      console.info(
        '[groq] migrated decommissioned model "' + savedModel +
          '" → ' + GROQ_FALLBACK_MODELS[0],
      );
    }
  } catch {}

  // Extract human-readable wait time from Groq error string (e.g. "3h27m43.19s")
  function extractRateLimitWait(msg) {
    const m = /try again in\s+([0-9a-z.\s]+?s)/i.exec(msg || '');
    return m ? m[1].trim() : '';
  }

  window.handleLLMError = function (errMsg, ctx = {}) {
    const isAuthErr = /Invalid API Key|مفتاح|401|غير مهيّأ|غير مُعدّ|expired|token/i.test(errMsg);
    if (isAuthErr && window.ApiKeyManager && !ApiKeyManager.hasKey()) {
      window.showToast('يرجى إضافة مفتاح الذكاء الاصطناعي الخاص بك', 'warning', 6000);
      setTimeout(() => {
        const b = document.getElementById('btn-open-apikey');
        if (b) b.click();
      }, 800);
      return true;
    }

    // Decommissioned model → switch to a still-supported one immediately
    if (isModelDecommissionedError(errMsg) && isGroqProvider()) {
      // If the currently-stored model is NOT in the supported list, reset it
      // to the top of the list (llama-3.3-70b-versatile) before rotating.
      try {
        const cur = (ApiKeyManager.getModel && ApiKeyManager.getModel()) || '';
        if (!GROQ_FALLBACK_MODELS.includes(cur)) {
          localStorage.setItem('gau_eco_openai_model_v1', GROQ_FALLBACK_MODELS[0]);
          resetGroqRotation();
        }
      } catch {}
      const nextModel = rotateGroqModel() || GROQ_FALLBACK_MODELS[0];
      if (nextModel) { try { localStorage.setItem('gau_eco_openai_model_v1', nextModel); } catch {} }
      window.showToast(
        `النموذج المختار لم يعد مدعوماً من Groq. تم التبديل تلقائياً إلى <strong>${nextModel}</strong> — اضغط الزر مجدداً.`,
        'warning', 9000,
      );
      return true;
    }

    // Rate-limit auto-fallback (Groq free tier)
    if (isRateLimitError(errMsg) && isGroqProvider()) {
      const wait = extractRateLimitWait(errMsg);
      const nextModel = rotateGroqModel();
      if (nextModel) {
        window.showToast(
          `وصلنا للحد اليومي لهذا النموذج على Groq. جرّبنا الآن <strong>${nextModel}</strong> تلقائياً — اضغط الزر مجدداً.`,
          'warning', 9000,
        );
      } else {
        // Exhausted all Groq models — show a helpful modal-like toast
        const suggestion = `
          <div class="text-right">
            <div class="font-black mb-1">⚠️ استُنفدت جميع موديلات Groq المجانية اليوم</div>
            <div class="text-xs leading-relaxed">
              ${wait ? `الحصّة تتجدّد خلال: <strong>${wait}</strong>.<br/>` : ''}
              الحلول المقترحة:
              <ul class="list-disc pr-5 mt-1 space-y-0.5">
                <li>استخدم مفتاح Groq آخر (مجاني أيضاً) من <a class="underline" href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>.</li>
                <li>بدّل المزوّد إلى <strong>OpenRouter</strong> أو <strong>DeepSeek</strong> من نافذة المفتاح 🔑 بالأعلى.</li>
                <li>انتظر تجديد الحصة اليومية.</li>
              </ul>
            </div>
          </div>`;
        window.showToast(suggestion, 'error', 15000);
        setTimeout(() => {
          const b = document.getElementById('btn-open-apikey');
          if (b) b.click();
        }, 1200);
      }
      return true;
    }
    return false;
  };
  const handleLLMError = window.handleLLMError;

  /* ==========================================================
   *                      RESEARCH TAB
   * ========================================================*/
  let currentResearch = null;

  const btnResearch = document.getElementById('btn-generate-research');
  if (btnResearch) {
    btnResearch.addEventListener('click', async () => {
      if (!requireAccountOrFail()) return;

      const topic = document.getElementById('r-topic').value.trim();
      if (!topic) { window.showToast('يرجى إدخال موضوع البحث', 'warning'); return; }

      const depth = document.getElementById('r-depth').value;
      const payload = {
        topic,
        objectives: document.getElementById('r-objectives').value.trim(),
        methodology: document.getElementById('r-methodology').value.trim(),
        questions: document.getElementById('r-questions').value.trim(),
        hypothesesText: document.getElementById('r-hypotheses-text').value.trim(),
        studentName: document.getElementById('s-name').value.trim(),
        studentId: document.getElementById('s-id').value.trim(),
        college: document.getElementById('s-college').value.trim(),
        academicYear: document.getElementById('s-year').value.trim(),
        depth, language: document.getElementById('r-lang').value,
        writingStyle: document.getElementById('r-style').value,
        timePeriod: document.getElementById('r-period').value.trim(),
        geoScope: document.getElementById('r-geo').value.trim(),
        referencesCount: parseInt(document.getElementById('r-refs').value) || 15,
        citeStyle: document.getElementById('r-cite-style').value,
        includeAbstract: document.getElementById('r-abstract').checked,
        includeEquations: document.getElementById('r-equations').checked,
        includeTables: document.getElementById('r-tables').checked,
        includeExamples: document.getElementById('r-examples').checked,
        includeHypotheses: document.getElementById('r-hypotheses').checked,
        includePrevious: document.getElementById('r-previous').checked,
        includeFindings: document.getElementById('r-findings').checked,
        includeConclusions: document.getElementById('r-conclusions').checked,
        includeAnswers: document.getElementById('r-answers').checked,
        includeLimitations: document.getElementById('r-limitations').checked,
        includeFuture: document.getElementById('r-future').checked,
        includeGlossary: document.getElementById('r-glossary').checked,
      };

      const estMap = {
        brief: '45-75 ثانية',
        standard: '80-120 ثانية',
        detailed: '2-3 دقائق',
        comprehensive: '3-5 دقائق',
      };
      showLoading('جاري إعداد البحث الأكاديمي...', `قد تستغرق العملية ${estMap[depth] || '90 ثانية'}`);
      btnResearch.disabled = true;

      try {
        const res = await axios.post('/api/research', payload, {
          timeout: 420000,
          headers: window.ApiKeyManager ? ApiKeyManager.getHeaders() : {},
        });
        if (!res.data.success) throw new Error(res.data.error || 'فشل العملية');

        AccountSystem.consumeOne('research');
        AccountSystem.refreshUI();

        currentResearch = res.data;
        renderResearch(res.data);
        window.showToast('تم توليد البحث بنجاح ✓', 'success');
      } catch (err) {
        const msg = err.response?.data?.error || err.message || 'فشل توليد البحث';
        if (!handleLLMError(msg)) window.showToast(msg, 'error', 6000);
      } finally {
        hideLoading();
        btnResearch.disabled = false;
      }
    });
  }

  function renderResearch(data) {
    const wrap = document.getElementById('research-result');
    const content = document.getElementById('research-content');
    const h = data.header || {};
    const cover = `
      <div class="mb-6 p-5 bg-gradient-to-bl from-[#002060]/5 to-[#c00020]/5 border-2 border-[#002060]/10 rounded-xl">
        <div class="flex items-center justify-center mb-3">
          <img src="/static/images/gaziantep-logo.png" class="h-20" alt="شعار جامعة غازي عنتاب" />
        </div>
        <h2 class="text-center text-xl font-black text-[#002060] mb-1">جامعة غازي عنتاب</h2>
        <h3 class="text-center text-base font-bold text-[#c00020] mb-4">${escapeHtml(h.college || 'كلية الاقتصاد')}</h3>
        <div class="grid grid-cols-2 gap-3 text-sm bg-white/70 rounded-lg p-4 border border-slate-200">
          <div><strong class="text-[#002060]">اسم الطالب:</strong> ${escapeHtml(h.studentName || '—')}</div>
          <div><strong class="text-[#002060]">الرقم الجامعي:</strong> ${escapeHtml(h.studentId || '—')}</div>
          <div><strong class="text-[#002060]">السنة الدراسية:</strong> ${escapeHtml(h.academicYear || '—')}</div>
          <div><strong class="text-[#002060]">تاريخ الإعداد:</strong> ${escapeHtml(h.date || '')}</div>
        </div>
      </div>`;

    content.innerHTML = cover + renderMarkdownWithLinks(data.content || '');
    // make all external links open in new tab
    content.querySelectorAll('a[href^="http"]').forEach(a => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      a.classList.add('ref-link');
    });
    wrap.classList.remove('hidden');
    wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.getElementById('btn-copy-research')?.addEventListener('click', () => {
    if (!currentResearch) return;
    navigator.clipboard.writeText(currentResearch.content).then(() => {
      window.showToast('تم نسخ نص البحث', 'success');
    });
  });
  document.getElementById('btn-print-research')?.addEventListener('click', () => { window.print(); });
  document.getElementById('btn-pdf-research')?.addEventListener('click', async () => {
    if (!currentResearch) return;
    await exportElementToPdf(document.getElementById('research-content'), (currentResearch.topic || 'بحث').slice(0, 40));
  });
  document.getElementById('btn-word-research')?.addEventListener('click', () => {
    if (!currentResearch) return;
    exportResearchToWord(currentResearch);
  });

  window.exportElementToPdf = exportElementToPdf;
  async function exportElementToPdf(el, filenameBase) {
    if (!el) return;
    showLoading('تصدير PDF', 'جاري تحويل المحتوى إلى PDF...');
    try {
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgW = pdfW - 20;
      const imgH = (canvas.height * imgW) / canvas.width;
      let heightLeft = imgH;
      let position = 10;
      pdf.addImage(imgData, 'JPEG', 10, position, imgW, imgH);
      heightLeft -= pdfH - 20;
      while (heightLeft > 0) {
        pdf.addPage();
        position = 10 - (imgH - heightLeft);
        pdf.addImage(imgData, 'JPEG', 10, position, imgW, imgH);
        heightLeft -= pdfH - 20;
      }
      const safe = (filenameBase || 'document').replace(/[^\w\u0600-\u06FF]/g, '_');
      pdf.save(`${safe}.pdf`);
      window.showToast('تم تصدير PDF', 'success');
    } catch (e) {
      window.showToast('فشل التصدير: ' + e.message, 'error');
    } finally { hideLoading(); }
  }

  window.buildWordDocument = buildWordDocument;
  function buildWordDocument(htmlBody, title) {
    const safeTitle = escapeHtml(title || 'بحث علمي');
    return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'
      xmlns='http://www.w3.org/TR/REC-html40' lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <!--[if gte mso 9]>
  <xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml>
  <![endif]-->
  <style>
    @page Section1 { size: A4; margin: 2cm 2cm 2cm 2cm; mso-page-orientation: portrait; }
    div.Section1 { page: Section1; }
    body { font-family: 'Tajawal','Cairo','Arial',sans-serif; font-size: 12pt; line-height: 1.8; direction: rtl; color: #0b1220; }
    h1 { color: #002060; font-size: 22pt; text-align: center; border-bottom: 3px solid #c00020; padding-bottom: 8px; margin-bottom: 16px; }
    h2 { color: #002060; font-size: 16pt; border-right: 4px solid #c00020; padding-right: 8px; margin-top: 18px; }
    h3 { color: #c00020; font-size: 14pt; margin-top: 14px; }
    h4 { color: #002060; font-size: 12pt; margin-top: 10px; }
    p { text-align: justify; text-indent: 0; margin: 6px 0; }
    table { border-collapse: collapse; width: 100%; margin: 10px 0; direction: rtl; }
    th { background: #002060; color: #fff; padding: 6px 10px; border: 1px solid #001340; font-weight: 700; }
    td { border: 1px solid #cbd5e1; padding: 6px 10px; }
    tr:nth-child(even) td { background: #f8fafc; }
    blockquote { border-right: 4px solid #c00020; background: #fef2f2; padding: 8px 14px; margin: 10px 0; color: #991b1b; }
    code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-family: 'Consolas', monospace; color: #c00020; font-size: 11pt; }
    a { color: #1d4ed8; text-decoration: underline; }
    ul,ol { margin: 6px 24px; }
    li { margin: 3px 0; }
    strong { color: #002060; }
    em { color: #7f1d1d; }
    hr { border: none; border-top: 2px solid #c00020; margin: 14px 0; }
    .cover { text-align: center; page-break-after: always; padding-top: 60pt; }
    .cover h1 { font-size: 28pt; border: none; }
    .cover .uni { font-size: 20pt; color: #002060; font-weight: 900; margin-top: 24px; }
    .cover .college { font-size: 16pt; color: #c00020; margin-top: 6px; }
    .cover .student-box { margin-top: 80pt; border: 2px solid #002060; padding: 18pt; display: inline-block; min-width: 60%; }
  </style>
</head>
<body>
  <div class="Section1">${htmlBody}</div>
</body>
</html>`;
  }

  function exportResearchToWord(data) {
    try {
      const h = data.header || {};
      const topic = data.topic || 'بحث علمي';
      const coverHtml = `
        <div class="cover">
          <div class="uni">جامعة غازي عنتاب</div>
          <div class="college">${escapeHtml(h.college || 'كلية الاقتصاد')}</div>
          <h1 style="margin-top:60pt;">${escapeHtml(topic)}</h1>
          <div class="student-box">
            <p><strong>إعداد الطالب:</strong> ${escapeHtml(h.studentName || '—')}</p>
            <p><strong>الرقم الجامعي:</strong> ${escapeHtml(h.studentId || '—')}</p>
            <p><strong>السنة الدراسية:</strong> ${escapeHtml(h.academicYear || '—')}</p>
            <p><strong>تاريخ الإعداد:</strong> ${escapeHtml(h.date || '')}</p>
          </div>
        </div>`;
      const bodyHtml = renderMarkdownWithLinks(data.content || '');
      const fullHtml = buildWordDocument(coverHtml + bodyHtml, topic);

      if (!window.htmlDocx) { window.showToast('مكتبة Word لم تُحمَّل بعد', 'warning'); return; }
      const blob = window.htmlDocx.asBlob(fullHtml);
      const safe = topic.slice(0, 50).replace(/[^\w\u0600-\u06FF]/g, '_');
      if (window.saveAs) window.saveAs(blob, `${safe}.docx`);
      else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${safe}.docx`;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
      }
      window.showToast('تم تصدير البحث بصيغة Word ✓', 'success');
    } catch (e) {
      window.showToast('فشل تصدير Word: ' + e.message, 'error');
    }
  }

  /* ==========================================================
   *                     DATA COLLECTION TAB
   * ========================================================*/
  let dataSeriesChart = null;
  let currentData = null;

  // Quick-select chips for data collection
  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const ctx = chip.dataset.ctx || '';
      const start = chip.dataset.start;
      const end = chip.dataset.end;
      const elCtx = document.getElementById('d-context');
      if (elCtx) elCtx.value = ctx;
      if (start) document.getElementById('d-start').value = start;
      if (end) document.getElementById('d-end').value = end;
      window.showToast && window.showToast('تم تعبئة الحقول — اضغط جمع البيانات', 'info', 2500);
    });
  });

  const btnCollect = document.getElementById('btn-collect-data');
  if (btnCollect) {
    btnCollect.addEventListener('click', async () => {
      if (!requireAccountOrFail()) return;
      const context = document.getElementById('d-context').value.trim();
      if (!context) { window.showToast('أدخل سياق البيانات', 'warning'); return; }
      const startYear = parseInt(document.getElementById('d-start').value) || 2011;
      const endYear = parseInt(document.getElementById('d-end').value) || new Date().getFullYear();
      const unit = document.getElementById('d-unit').value.trim();

      showLoading('جمع البيانات من المصادر...', 'الذكاء الاصطناعي يبحث ويجمع البيانات الزمنية');
      btnCollect.disabled = true;

      try {
        const res = await axios.post('/api/collect-data', { context, startYear, endYear, unit }, {
          timeout: 240000,
          headers: window.ApiKeyManager ? ApiKeyManager.getHeaders() : {},
        });
        if (!res.data.success) throw new Error(res.data.error || 'فشل جمع البيانات');

        AccountSystem.consumeOne('data-collection');
        AccountSystem.refreshUI();

        currentData = res.data;
        renderDataResult(res.data);
        window.showToast('تم جمع البيانات وتحليلها بنجاح ✓', 'success');
      } catch (err) {
        const msg = err.response?.data?.error || err.message || 'فشل جمع البيانات';
        if (!handleLLMError(msg)) window.showToast(msg, 'error', 6000);
      } finally {
        hideLoading();
        btnCollect.disabled = false;
      }
    });
  }

  function renderDataResult(payload) {
    const data = payload.data || {};
    const stats = payload.stats || {};
    const series = Array.isArray(data.series) ? data.series : [];
    const isCurated = !!payload.curated;

    // Title with curated badge
    const titleEl = document.getElementById('d-title');
    titleEl.innerHTML = `${escapeHtml(data.title || 'البيانات المجمّعة')}
      ${isCurated ? '<span class="ml-2 inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full border border-emerald-300 align-middle"><i class="fas fa-circle-check"></i> بيانات موثّقة من مصادر حقيقية</span>' : ''}`;

    const srcHtml = (data.source || '—').replace(/(https?:\/\/[^\s,،)]+)/g, '<a href="$1" target="_blank" rel="noopener" class="ref-link">$1</a>');
    document.getElementById('d-source').innerHTML =
      `<i class="fas fa-link text-[#c00020] ml-1"></i><strong>المصدر:</strong> ${srcHtml}${data.unit ? ` &nbsp;|&nbsp; <strong>الوحدة:</strong> ${escapeHtml(data.unit)}` : ''}`;

    const notesBox = document.getElementById('d-notes');
    if (data.notes) {
      notesBox.classList.remove('hidden');
      notesBox.innerHTML = `<i class="fas fa-sticky-note ml-1"></i><strong>ملاحظات منهجية:</strong> ${escapeHtml(data.notes)}`;
    } else notesBox.classList.add('hidden');

    // Row count badge
    const tbody = document.querySelector('#data-table tbody');
    const vals = series.map(p => Number(p.value)).filter(Number.isFinite);
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    tbody.innerHTML = series.map((p, idx) => {
      const v = Number(p.value);
      const prevV = idx > 0 ? Number(series[idx - 1].value) : null;
      const pct = prevV !== null && prevV !== 0 ? ((v - prevV) / Math.abs(prevV)) * 100 : null;
      const pctHtml = pct === null ? '—' : `<span class="${pct >= 0 ? 'text-emerald-700' : 'text-red-700'} font-bold">${pct > 0 ? '+' : ''}${pct.toFixed(1)}%</span>`;
      const bar = ((v - minV) / (maxV - minV || 1)) * 100;
      return `<tr class="hover:bg-amber-50 transition">
        <td class="px-3 py-2 font-black text-[#002060]">${escapeHtml(p.year)}</td>
        <td class="px-3 py-2 font-mono font-bold">${formatNumber(p.value)}</td>
        <td class="px-3 py-2 text-center" style="width:90px">${pctHtml}</td>
        <td class="px-3 py-2" style="min-width:120px">
          <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
            <div class="h-full bg-gradient-to-l from-[#002060] to-[#c00020]" style="width:${bar}%"></div>
          </div>
        </td>
        <td class="px-3 py-2 text-slate-500 text-[11px] leading-tight">${escapeHtml(p.note || '')}</td>
      </tr>`;
    }).join('');

    // Update table header to include new columns
    const thead = document.querySelector('#data-table thead tr');
    if (thead) thead.innerHTML = `
      <th class="px-3 py-2 text-right">السنة</th>
      <th class="px-3 py-2 text-right">القيمة</th>
      <th class="px-3 py-2 text-center">% التغيّر</th>
      <th class="px-3 py-2 text-right">Bar</th>
      <th class="px-3 py-2 text-right">ملاحظة</th>
    `;

    // Show count indicator above table
    const countBadge = document.getElementById('d-count-badge');
    if (countBadge) countBadge.textContent = `${series.length} سنة`;
    else {
      const tableBox = document.querySelector('#data-table')?.closest('.overflow-auto');
      if (tableBox && !document.getElementById('d-count-badge')) {
        const b = document.createElement('div');
        b.id = 'd-count-badge';
        b.className = 'absolute top-2 left-2 bg-[#002060] text-white text-xs font-bold px-2 py-0.5 rounded-full z-10 shadow';
        b.textContent = `${series.length} سنة`;
        tableBox.style.position = 'relative';
        tableBox.appendChild(b);
      }
    }

    // ApexCharts interactive line chart
    if (dataSeriesChart) dataSeriesChart.destroy();
    dataSeriesChart = new ApexCharts(document.getElementById('chart-series-apex'), {
      chart: { type: 'area', height: 280, toolbar: { show: true, tools: { download: true, zoom: true, zoomin: true, zoomout: true, reset: true } }, zoom: { enabled: true }, animations: { enabled: true, speed: 800 }, fontFamily: 'Tajawal, sans-serif' },
      series: [{ name: data.title || 'القيمة', data: series.map(p => ({ x: p.year, y: Number(p.value) })) }],
      stroke: { curve: 'smooth', width: 3, colors: ['#c00020'] },
      fill: { type: 'gradient', gradient: { shade: 'light', type: 'vertical', opacityFrom: 0.5, opacityTo: 0.05, colorStops: [{ offset: 0, color: '#c00020', opacity: 0.4 }, { offset: 100, color: '#002060', opacity: 0.05 }] } },
      markers: { size: 5, colors: ['#002060'], strokeColors: '#fff', strokeWidth: 2, hover: { size: 8 } },
      xaxis: { categories: series.map(p => p.year), labels: { style: { fontFamily: 'Tajawal' } } },
      yaxis: { labels: { style: { fontFamily: 'Tajawal' }, formatter: (v) => formatNumber(v) }, title: { text: data.unit || '', style: { fontFamily: 'Tajawal' } } },
      dataLabels: { enabled: false },
      tooltip: { theme: 'dark', style: { fontFamily: 'Tajawal' }, y: { formatter: (v) => formatNumber(v) + (data.unit ? ' ' + data.unit : '') } },
      grid: { borderColor: 'rgba(148,163,184,0.2)' },
      colors: ['#c00020'],
    });
    dataSeriesChart.render();

    document.getElementById('d-stats-cards').innerHTML = renderStatCards(stats);
    document.getElementById('data-result').classList.remove('hidden');
  }

  document.getElementById('btn-copy-data')?.addEventListener('click', () => {
    if (!currentData) return;
    const rows = ['السنة,القيمة,ملاحظة'];
    (currentData.data.series || []).forEach((p) => {
      rows.push(`${p.year},${p.value},"${(p.note || '').replace(/"/g, '""')}"`);
    });
    navigator.clipboard.writeText(rows.join('\n')).then(() => {
      window.showToast('تم نسخ البيانات بصيغة CSV', 'success');
    });
  });

  document.getElementById('btn-use-in-analysis')?.addEventListener('click', () => {
    if (!currentData) return;
    const series = currentData.data.series || [];
    document.getElementById('a-labels').value = series.map((p) => p.year).join('\n');
    document.getElementById('a-values').value = series.map((p) => p.value).join('\n');
    document.getElementById('a-context').value = currentData.data.title || '';
    document.querySelector('.tab-btn[data-tab="analysis"]').click();
    window.showToast('تم نقل البيانات إلى التحليل الإحصائي', 'success');
  });

  /* ==========================================================
   *                       ANALYSIS TAB
   * ========================================================*/
  let apexCharts = { line: null, hist: null, change: null, box: null, trend: null, zscore: null, pct: null };
  let currentAnalysis = null;

  function destroyChart(obj, key) {
    try { if (obj[key]) { obj[key].destroy(); obj[key] = null; } } catch {}
  }

  const btnAnalyze = document.getElementById('btn-analyze');
  if (btnAnalyze) {
    btnAnalyze.addEventListener('click', async () => {
      if (!requireAccountOrFail()) return;
      const rawValues = document.getElementById('a-values').value.trim();
      const rawLabels = document.getElementById('a-labels').value.trim();
      const context = document.getElementById('a-context').value.trim();

      if (!rawValues) { window.showToast('أدخل الأرقام للتحليل', 'warning'); return; }

      const values = rawValues.split(/[\s,،\n]+/).map((s) => Number(s)).filter((v) => Number.isFinite(v));
      const labels = rawLabels ? rawLabels.split(/[\s,،\n]+/).filter(Boolean) : [];

      if (values.length < 2) { window.showToast('يجب إدخال قيمتين رقميتين على الأقل', 'warning'); return; }

      showLoading('جاري التحليل الإحصائي...', 'يتم حساب المؤشرات وتوليد التفسير');
      btnAnalyze.disabled = true;

      try {
        const res = await axios.post('/api/analyze', { values, labels, contextDescription: context }, {
          timeout: 180000,
          headers: window.ApiKeyManager ? ApiKeyManager.getHeaders() : {},
        });
        if (!res.data.success) throw new Error(res.data.error || 'فشل التحليل');

        AccountSystem.consumeOne('analysis');
        AccountSystem.refreshUI();

        currentAnalysis = { ...res.data, values, labels, context };
        renderAnalysis(currentAnalysis);
        window.showToast('تم التحليل بنجاح ✓', 'success');
      } catch (err) {
        const msg = err.response?.data?.error || err.message || 'فشل التحليل';
        if (!handleLLMError(msg)) window.showToast(msg, 'error', 6000);
      } finally {
        hideLoading();
        btnAnalyze.disabled = false;
      }
    });
  }

  function renderAnalysis(payload) {
    const { stats, values, labels } = payload;
    document.getElementById('analysis-empty').classList.add('hidden');
    document.getElementById('analysis-result').classList.remove('hidden');

    renderExecutiveSummary(stats);
    document.getElementById('a-stats-cards').innerHTML = renderStatCards(stats);
    renderTrendSummary(stats);
    renderShapeSummary(stats);

    const sign = stats.intercept >= 0 ? '+' : '-';
    document.getElementById('a-regression-equation').innerHTML = `
      <div class="text-xs text-slate-600 mb-1">معادلة خط الانحدار:</div>
      <div class="text-lg font-black text-[#002060] font-mono">
        ŷ = ${formatNumber(stats.slope)} × x ${sign} ${formatNumber(Math.abs(stats.intercept))}
      </div>
      <div class="text-xs text-slate-600 mt-2">
        معامل التحديد (R²) = <strong class="text-[#c00020]">${(stats.rSquared * 100).toFixed(2)}%</strong>
        — كلما اقتربت من 100% كان الاتجاه أوضح
      </div>`;

    const xLabels = labels.length === values.length ? labels : values.map((_, i) => String(i + 1));

    drawApexLine(xLabels, values, stats);
    drawApexHistogram(values);
    drawApexChange(xLabels.slice(1), stats.ppChangesPct);
    drawApexBox(stats);
    drawApexTrend(xLabels, values, stats);
    drawApexZScore(xLabels, stats.zScores);
    drawApexPercentile(stats);

    renderDetailTable(values, xLabels, stats);

    const interp = payload.interpretation || 'لا يوجد تفسير.';
    document.getElementById('a-interpretation').innerHTML = renderMarkdownWithLinks(interp);
  }

  function renderExecutiveSummary(s) {
    const trendIcon = s.trendDir === 'up' ? '📈' : s.trendDir === 'down' ? '📉' : '➡️';
    const trendWord = s.trendDir === 'up' ? 'تصاعدي' : s.trendDir === 'down' ? 'تنازلي' : 'مستقر';
    const cvStatus = s.cv < 15 ? 'بيانات متجانسة' : s.cv < 30 ? 'تجانس متوسط' : 'بيانات مشتتة جداً';
    const normStatus = Math.abs(s.skewness) < 0.5 ? 'توزيع متماثل' : (s.skewness > 0 ? 'ملتوٍ يميناً' : 'ملتوٍ يساراً');
    const outlierTxt = (s.outliers || []).length ? `${s.outliers.length} قيمة شاذة` : 'لا توجد قيم شاذة';

    document.getElementById('a-summary-content').innerHTML = `
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-equals"></i> المتوسط</div><div class="k-value">${formatNumber(s.mean)}</div><div class="k-sub">فترة ثقة 95%: [${formatNumber(s.ci95Lower)} ، ${formatNumber(s.ci95Upper)}]</div></div>
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-chart-line"></i> الاتجاه العام ${trendIcon}</div><div class="k-value">${trendWord}</div><div class="k-sub">R² = ${(s.rSquared * 100).toFixed(1)}% — ميل ${formatNumber(s.slope)}</div></div>
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-chart-area"></i> تشتت البيانات</div><div class="k-value">${formatNumber(s.cv)}%</div><div class="k-sub">${cvStatus} (معامل الاختلاف)</div></div>
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-percent"></i> النمو الكلي / CAGR</div><div class="k-value">${formatNumber(s.growthRate)}% / ${formatNumber(s.cagr)}%</div><div class="k-sub">تقلّب السلسلة: ${formatNumber(s.volatility)}%</div></div>
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-bell"></i> شكل التوزيع</div><div class="k-value">${normStatus}</div><div class="k-sub">${escapeHtml(s.normalityScore)}</div></div>
      <div class="exec-kpi"><div class="k-label"><i class="fas fa-exclamation-triangle"></i> القيم الشاذة</div><div class="k-value">${outlierTxt}</div><div class="k-sub">توقّع للفترة التالية: ${formatNumber(s.trendForecast)}</div></div>
    `;
  }

  function renderTrendSummary(s) {
    const trendArabic = s.trendDir === 'up' ? 'اتجاه تصاعدي' : s.trendDir === 'down' ? 'اتجاه تنازلي' : 'استقرار';
    const r2Quality = s.rSquared > 0.8 ? 'قوي جداً' : s.rSquared > 0.5 ? 'متوسط' : s.rSquared > 0.25 ? 'ضعيف' : 'ضعيف جداً';

    document.getElementById('a-trend-summary').innerHTML = `
      <div class="bg-gradient-to-l from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4">
        <div class="text-xs text-slate-600 mb-1">📊 الاتجاه العام</div>
        <div class="text-lg font-black text-[#002060]">${trendArabic}</div>
        <div class="text-xs text-slate-500 mt-1">الميل = ${formatNumber(s.slope)} لكل فترة</div>
      </div>
      <div class="bg-gradient-to-l from-red-50 to-pink-50 border border-red-200 rounded-xl p-4">
        <div class="text-xs text-slate-600 mb-1">🎯 جودة النموذج (R²)</div>
        <div class="text-lg font-black text-[#c00020]">${(s.rSquared * 100).toFixed(2)}%</div>
        <div class="text-xs text-slate-500 mt-1">تناسب ${r2Quality}</div>
      </div>
      <div class="bg-gradient-to-l from-amber-50 to-yellow-50 border border-amber-200 rounded-xl p-4">
        <div class="text-xs text-slate-600 mb-1">🔮 التوقّع للفترة القادمة</div>
        <div class="text-lg font-black text-amber-800">${formatNumber(s.trendForecast)}</div>
        <div class="text-xs text-slate-500 mt-1">بناءً على الانحدار الخطي</div>
      </div>`;
  }

  function renderShapeSummary(s) {
    const skText = s.skewness > 0.5 ? 'ملتوٍ نحو اليمين (قيم كبيرة قليلة)' :
      s.skewness < -0.5 ? 'ملتوٍ نحو اليسار (قيم صغيرة قليلة)' : 'متناظر تقريباً';
    const kuText = s.kurtosis > 1 ? 'توزيع مدبّب (Leptokurtic)' :
      s.kurtosis < -1 ? 'توزيع منبسط (Platykurtic)' : 'قريب من الاعتدالي (Mesokurtic)';

    document.getElementById('a-shape-summary').innerHTML = `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4"><div class="text-xs text-slate-600 mb-1">⚖️ الالتواء (Skewness)</div><div class="text-xl font-black text-[#002060]">${formatNumber(s.skewness)}</div><div class="text-xs text-slate-600 mt-1">${skText}</div></div>
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4"><div class="text-xs text-slate-600 mb-1">⛰️ التفلطح (Kurtosis)</div><div class="text-xl font-black text-[#002060]">${formatNumber(s.kurtosis)}</div><div class="text-xs text-slate-600 mt-1">${kuText}</div></div>
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4"><div class="text-xs text-slate-600 mb-1">🔔 تقييم الاعتدالية</div><div class="text-xl font-black text-[#c00020]">${escapeHtml(s.normalityScore)}</div><div class="text-xs text-slate-600 mt-1">بناءً على sk و ku</div></div>`;
  }

  function renderDetailTable(values, xLabels, s) {
    const tbody = document.querySelector('#a-detail-table tbody');
    const outliersIdx = new Set((s.outliers || []).map((o) => o.index));
    const rows = values.map((v, i) => {
      const diff = v - s.mean;
      const z = s.zScores[i] ?? 0;
      const pct = i === 0 ? null : s.ppChangesPct[i - 1];
      let badge = '<span class="status-badge status-normal">عادية</span>';
      if (outliersIdx.has(i)) badge = '<span class="status-badge status-outlier">شاذة</span>';
      else if (Math.abs(z) > 1.5) badge = z > 0 ? '<span class="status-badge status-high">عالية</span>' : '<span class="status-badge status-low">منخفضة</span>';

      return `<tr class="hover:bg-slate-50">
        <td class="px-3 py-2 font-bold text-slate-500">${i + 1}</td>
        <td class="px-3 py-2 font-semibold text-[#002060]">${escapeHtml(xLabels[i])}</td>
        <td class="px-3 py-2 font-mono">${formatNumber(v)}</td>
        <td class="px-3 py-2 font-mono ${diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-red-700' : ''}">${diff > 0 ? '+' : ''}${formatNumber(diff)}</td>
        <td class="px-3 py-2 font-mono">${formatNumber(z)}</td>
        <td class="px-3 py-2 font-mono ${pct == null ? 'text-slate-400' : pct > 0 ? 'text-emerald-700' : 'text-red-700'}">${pct == null ? '—' : (pct > 0 ? '+' : '') + formatNumber(pct) + '%'}</td>
        <td class="px-3 py-2">${badge}</td>
      </tr>`;
    }).join('');
    tbody.innerHTML = rows;
  }

  /* ---------- ApexCharts renderers ---------- */
  const BRAND = { navy: '#002060', crimson: '#c00020', gold: '#f59e0b', green: '#10b981', sky: '#0ea5e9' };

  function baseOpts(height = 260) {
    return {
      chart: { height, fontFamily: 'Tajawal, sans-serif', toolbar: { show: true }, animations: { enabled: true, speed: 600 }, zoom: { enabled: true } },
      grid: { borderColor: 'rgba(148,163,184,0.18)' },
      tooltip: { theme: 'dark', style: { fontFamily: 'Tajawal' } },
      legend: { position: 'bottom', fontFamily: 'Tajawal', fontWeight: 600 },
      dataLabels: { enabled: false },
    };
  }

  function drawApexLine(xLabels, values, s) {
    destroyChart(apexCharts, 'line');
    const meanLine = values.map(() => s.mean);
    const q1Line = values.map(() => s.q1);
    const q3Line = values.map(() => s.q3);
    apexCharts.line = new ApexCharts(document.getElementById('apex-line'), Object.assign({}, baseOpts(280), {
      chart: Object.assign(baseOpts(280).chart, { type: 'line' }),
      series: [
        { name: 'القيم', type: 'line', data: values },
        { name: `المتوسط (${formatNumber(s.mean)})`, type: 'line', data: meanLine },
        { name: `Q1 (${formatNumber(s.q1)})`, type: 'line', data: q1Line },
        { name: `Q3 (${formatNumber(s.q3)})`, type: 'line', data: q3Line },
      ],
      stroke: { curve: ['smooth', 'straight', 'straight', 'straight'], width: [3, 2, 1, 1], dashArray: [0, 6, 4, 4] },
      colors: [BRAND.navy, BRAND.gold, '#94a3b8', '#94a3b8'],
      markers: { size: [4, 0, 0, 0] },
      xaxis: { categories: xLabels, labels: { style: { fontFamily: 'Tajawal' } } },
      yaxis: { labels: { formatter: (v) => formatNumber(v) } },
    }));
    apexCharts.line.render();
  }

  function drawApexHistogram(values) {
    destroyChart(apexCharts, 'hist');
    const bins = buildHistogram(values, 8);
    apexCharts.hist = new ApexCharts(document.getElementById('apex-hist'), Object.assign({}, baseOpts(280), {
      chart: Object.assign(baseOpts(280).chart, { type: 'bar' }),
      series: [{ name: 'التكرار', data: bins.map(b => b.count) }],
      xaxis: { categories: bins.map(b => b.label), labels: { style: { fontFamily: 'Tajawal', fontSize: '10px' }, rotate: -25 } },
      colors: [BRAND.crimson],
      plotOptions: { bar: { borderRadius: 4, columnWidth: '80%' } },
    }));
    apexCharts.hist.render();
  }

  function drawApexChange(xLabels, changes) {
    destroyChart(apexCharts, 'change');
    if (!Array.isArray(changes) || !changes.length) return;
    const colors = changes.map(v => v >= 0 ? BRAND.green : BRAND.crimson);
    apexCharts.change = new ApexCharts(document.getElementById('apex-change'), Object.assign({}, baseOpts(280), {
      chart: Object.assign(baseOpts(280).chart, { type: 'bar' }),
      series: [{ name: '% التغيّر', data: changes.map((v, i) => ({ x: xLabels[i], y: Number(v.toFixed(2)), fillColor: colors[i] })) }],
      plotOptions: { bar: { distributed: true, borderRadius: 4, columnWidth: '70%' } },
      legend: { show: false },
      yaxis: { labels: { formatter: (v) => v + '%' } },
    }));
    apexCharts.change.render();
  }

  function drawApexBox(s) {
    destroyChart(apexCharts, 'box');
    apexCharts.box = new ApexCharts(document.getElementById('apex-box'), Object.assign({}, baseOpts(280), {
      chart: Object.assign(baseOpts(280).chart, { type: 'boxPlot' }),
      series: [{ type: 'boxPlot', data: [{ x: 'السلسلة', y: [s.min, s.q1, s.median, s.q3, s.max] }] }],
      plotOptions: { boxPlot: { colors: { upper: BRAND.navy, lower: BRAND.crimson } } },
      stroke: { colors: ['#333'] },
      title: { text: `Min:${formatNumber(s.min)} | Q1:${formatNumber(s.q1)} | Med:${formatNumber(s.median)} | Q3:${formatNumber(s.q3)} | Max:${formatNumber(s.max)}`, style: { fontSize: '11px', fontFamily: 'Tajawal', color: '#475569' } },
    }));
    apexCharts.box.render();
  }

  function drawApexTrend(xLabels, values, s) {
    destroyChart(apexCharts, 'trend');
    const predicted = values.map((_, i) => s.slope * (i + 1) + s.intercept);
    const allLabels = [...xLabels, 'توقّع'];
    const actualData = [...values, null];
    const predData = [...predicted, s.trendForecast];
    const maData = [...(s.ma3 || values.map(() => null)), null];
    const forecastMarker = [...values.map(() => null), s.trendForecast];

    apexCharts.trend = new ApexCharts(document.getElementById('apex-trend'), Object.assign({}, baseOpts(340), {
      chart: Object.assign(baseOpts(340).chart, { type: 'line' }),
      series: [
        { name: 'القيم الفعلية', type: 'line', data: actualData },
        { name: 'خط الانحدار (OLS)', type: 'line', data: predData },
        { name: 'المتوسط المتحرك (3)', type: 'line', data: maData },
        { name: 'القيمة المتوقّعة', type: 'scatter', data: forecastMarker },
      ],
      stroke: { curve: ['smooth', 'straight', 'straight', 'straight'], width: [3, 2.5, 2, 0], dashArray: [0, 6, 3, 0] },
      colors: [BRAND.navy, BRAND.crimson, BRAND.gold, BRAND.green],
      markers: { size: [5, 0, 3, 10], strokeColors: '#fff', strokeWidth: 2 },
      xaxis: { categories: allLabels, labels: { style: { fontFamily: 'Tajawal' } } },
      yaxis: { labels: { formatter: (v) => formatNumber(v) } },
    }));
    apexCharts.trend.render();
  }

  function drawApexZScore(xLabels, zScores) {
    destroyChart(apexCharts, 'zscore');
    const colors = zScores.map(z => Math.abs(z) > 2 ? BRAND.crimson : Math.abs(z) > 1 ? BRAND.gold : BRAND.navy);
    apexCharts.zscore = new ApexCharts(document.getElementById('apex-zscore'), Object.assign({}, baseOpts(260), {
      chart: Object.assign(baseOpts(260).chart, { type: 'bar' }),
      series: [{ name: 'Z-Score', data: zScores.map((z, i) => ({ x: xLabels[i], y: Number(z.toFixed(3)), fillColor: colors[i] })) }],
      plotOptions: { bar: { distributed: true, borderRadius: 4 } },
      legend: { show: false },
      annotations: {
        yaxis: [
          { y: 2, borderColor: '#c00020', strokeDashArray: 4, label: { borderColor: '#c00020', style: { color: '#fff', background: '#c00020' }, text: '+2σ' } },
          { y: -2, borderColor: '#c00020', strokeDashArray: 4, label: { borderColor: '#c00020', style: { color: '#fff', background: '#c00020' }, text: '-2σ' } },
        ]
      },
    }));
    apexCharts.zscore.render();
  }

  function drawApexPercentile(s) {
    destroyChart(apexCharts, 'pct');
    apexCharts.pct = new ApexCharts(document.getElementById('apex-percentile'), Object.assign({}, baseOpts(260), {
      chart: Object.assign(baseOpts(260).chart, { type: 'bar' }),
      series: [{ name: 'قيمة', data: [
        { x: 'P10', y: s.p10 }, { x: 'Q1', y: s.q1 }, { x: 'الوسيط', y: s.median },
        { x: 'Q3', y: s.q3 }, { x: 'P90', y: s.p90 },
      ] }],
      plotOptions: { bar: { distributed: true, borderRadius: 4, columnWidth: '60%' } },
      colors: ['#1a3a8a', BRAND.navy, BRAND.crimson, BRAND.navy, '#1a3a8a'],
      legend: { show: false },
      yaxis: { labels: { formatter: (v) => formatNumber(v) } },
    }));
    apexCharts.pct.render();
  }

  function buildHistogram(values, binCount) {
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (min === max) return [{ label: formatNumber(min), count: values.length }];
    const width = (max - min) / binCount;
    const bins = Array.from({ length: binCount }, (_, i) => ({
      start: min + i * width, end: min + (i + 1) * width, count: 0,
    }));
    values.forEach((v) => {
      let idx = Math.floor((v - min) / width);
      if (idx === binCount) idx = binCount - 1;
      bins[idx].count += 1;
    });
    return bins.map((b) => ({ label: `${formatNumber(b.start)}-${formatNumber(b.end)}`, count: b.count }));
  }

  /* CSV export of detail table */
  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    if (!currentAnalysis) return;
    const { values, labels, stats } = currentAnalysis;
    const xLabels = labels.length === values.length ? labels : values.map((_, i) => i + 1);
    const rows = ['#,التسمية,القيمة,الانحراف_عن_المتوسط,Z_Score,نسبة_التغير'];
    values.forEach((v, i) => {
      rows.push([
        i + 1, xLabels[i], v,
        (v - stats.mean).toFixed(4),
        stats.zScores[i]?.toFixed(4) ?? 0,
        i === 0 ? '' : stats.ppChangesPct[i - 1]?.toFixed(4),
      ].join(','));
    });
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'analysis_detail.csv';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
    window.showToast('تم تصدير CSV', 'success');
  });

  /* Interpretation copy / word / pdf */
  document.getElementById('btn-copy-interp')?.addEventListener('click', () => {
    if (!currentAnalysis) return;
    navigator.clipboard.writeText(currentAnalysis.interpretation || '').then(() => {
      window.showToast('تم نسخ التفسير', 'success');
    });
  });
  document.getElementById('btn-pdf-interp')?.addEventListener('click', async () => {
    if (!currentAnalysis) return;
    await exportElementToPdf(document.getElementById('a-interpretation'), 'تفسير_التحليل');
  });
  document.getElementById('btn-word-interp')?.addEventListener('click', () => {
    if (!currentAnalysis) return;
    try {
      const title = 'التفسير الإحصائي — ' + (currentAnalysis.context || 'تحليل البيانات');
      const bodyHtml = `<h1>${escapeHtml(title)}</h1>` + renderMarkdownWithLinks(currentAnalysis.interpretation || '');
      const fullHtml = buildWordDocument(bodyHtml, title);
      if (!window.htmlDocx) { window.showToast('مكتبة Word لم تُحمَّل بعد', 'warning'); return; }
      const blob = window.htmlDocx.asBlob(fullHtml);
      const safe = (currentAnalysis.context || 'interpretation').slice(0, 40).replace(/[^\w\u0600-\u06FF]/g, '_');
      if (window.saveAs) window.saveAs(blob, `${safe}.docx`);
      else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${safe}.docx`;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
      }
      window.showToast('تم تصدير التفسير بصيغة Word ✓', 'success');
    } catch (e) {
      window.showToast('فشل تصدير Word: ' + e.message, 'error');
    }
  });

  /* ==========================================================
   *        Stat cards + hints
   * ========================================================*/
  window.renderStatCards = renderStatCards;
  function renderStatCards(s) {
    const items = [
      { label: 'عدد القيم', value: s.count, icon: 'fa-hashtag', hint: 'N', explain: 'إجمالي عدد القيم في عيّنتك. كلما زاد، زادت دقة التقديرات الإحصائية.' },
      { label: 'المجموع', value: formatNumber(s.sum), icon: 'fa-plus', hint: 'Σ', explain: 'المجموع الكلي للقيم. يُستخدم لحساب المتوسط (المجموع ÷ العدد).' },
      { label: 'الوسط الحسابي', value: formatNumber(s.mean), icon: 'fa-equals', hint: 'x̄', explain: 'مركز ثقل البيانات. حساس للقيم الشاذة.' },
      { label: 'الوسيط', value: formatNumber(s.median), icon: 'fa-sort-numeric-up', hint: 'Q2', explain: 'القيمة التي تقسم البيانات نصفين. مقاوم للقيم الشاذة.' },
      { label: 'المنوال', value: s.mode == null ? '—' : formatNumber(s.mode), icon: 'fa-star', hint: 'Mode', explain: 'القيمة الأكثر تكراراً.' },
      { label: 'التباين', value: formatNumber(s.variance), icon: 'fa-wave-square', hint: 's²', explain: 'متوسط مربعات الانحرافات عن الوسط.' },
      { label: 'الانحراف المعياري', value: formatNumber(s.stdDev), icon: 'fa-chart-area', hint: 'σ', explain: 'مقياس التشتت الأشهر. قاعدة 68-95-99.7.' },
      { label: 'الخطأ المعياري', value: formatNumber(s.standardError), icon: 'fa-bullseye', hint: 'SE', explain: 'دقة تقدير المتوسط.' },
      { label: 'معامل الاختلاف (CV)', value: formatNumber(s.cv) + '%', icon: 'fa-percentage', hint: 'CV', explain: 'تشتت نسبي. <15% = بيانات متجانسة، 15-30% متوسطة، >30% مشتتة.' },
      { label: 'المدى', value: formatNumber(s.range), icon: 'fa-arrows-alt-h', hint: 'Range', explain: 'الفرق بين الأكبر والأصغر.' },
      { label: 'أدنى قيمة', value: formatNumber(s.min), icon: 'fa-arrow-down', hint: 'Min', explain: 'أصغر قيمة.' },
      { label: 'أعلى قيمة', value: formatNumber(s.max), icon: 'fa-arrow-up', hint: 'Max', explain: 'أكبر قيمة.' },
      { label: 'الربيع الأول Q1', value: formatNumber(s.q1), icon: 'fa-layer-group', hint: 'Q1 (25%)', explain: '25% من القيم تحت هذه القيمة.' },
      { label: 'الربيع الثالث Q3', value: formatNumber(s.q3), icon: 'fa-layer-group', hint: 'Q3 (75%)', explain: '75% من القيم تحت هذه القيمة.' },
      { label: 'المدى الربيعي IQR', value: formatNumber(s.iqr), icon: 'fa-grip-lines', hint: 'Q3-Q1', explain: 'يغطي 50% من البيانات الوسطى.' },
      { label: 'الالتواء (Skewness)', value: formatNumber(s.skewness), icon: 'fa-balance-scale', hint: '>0 يمين | <0 يسار', explain: 'اتجاه التوزيع.' },
      { label: 'التفلطح (Kurtosis)', value: formatNumber(s.kurtosis), icon: 'fa-mountain', hint: '>0 مدبّب | <0 منبسط', explain: 'حدّة قمة التوزيع.' },
      { label: 'فترة ثقة 95% (أدنى)', value: formatNumber(s.ci95Lower), icon: 'fa-compress', hint: '95% CI Lower', explain: 'الحد الأدنى لفترة الثقة 95%.' },
      { label: 'فترة ثقة 95% (أعلى)', value: formatNumber(s.ci95Upper), icon: 'fa-expand', hint: '95% CI Upper', explain: 'الحد الأعلى لفترة الثقة 95%.' },
      { label: 'معدل النمو الكلي', value: formatNumber(s.growthRate) + '%', icon: 'fa-chart-line', hint: 'Total Growth', explain: 'النسبة المئوية للتغيّر بين القيمة الأولى والأخيرة.' },
      { label: 'النمو السنوي المركّب (CAGR)', value: formatNumber(s.cagr) + '%', icon: 'fa-seedling', hint: 'CAGR', explain: 'الأدق لقياس النمو في السلاسل الزمنية.' },
      { label: 'التقلّب (Volatility)', value: formatNumber(s.volatility) + '%', icon: 'fa-random', hint: 'σ of % changes', explain: 'تشتت نسب التغيّر السنوية.' },
      { label: 'ميل الانحدار (Slope)', value: formatNumber(s.slope), icon: 'fa-slash', hint: 'β', explain: 'مقدار تغيّر القيمة لكل وحدة زمنية.' },
      { label: 'معامل التحديد R²', value: (s.rSquared * 100).toFixed(2) + '%', icon: 'fa-bullseye', hint: 'R²', explain: 'نسبة التغيّر التي يفسّرها الزمن.' },
    ];
    return items.map((it) => `
      <div class="stat-card">
        <div class="label"><i class="fas ${it.icon}"></i> ${it.label}</div>
        <div class="value">${it.value}</div>
        <div class="hint">${it.hint}</div>
        <div class="explain">${escapeHtml(it.explain)}</div>
      </div>`).join('');
  }

  /* ==========================================================
   *   Student info panel — collapse / expand toggle
   *   Persists the state across page reloads via localStorage.
   * ========================================================*/
  const STUDENT_PANEL_KEY = 'student_panel_state_v1';
  const studentAside = document.getElementById('student-aside');
  const studentBody = document.getElementById('student-body');
  const studentHint = document.getElementById('student-collapsed-hint');
  const studentToggleBtn = document.getElementById('btn-toggle-student');
  const studentToggleIcon = document.getElementById('student-toggle-icon');
  const studentReopenBtn = document.getElementById('btn-reopen-student');

  function applyStudentState(collapsed) {
    if (!studentBody || !studentAside) return;
    if (collapsed) {
      studentBody.classList.add('hidden');
      studentHint?.classList.remove('hidden');
      studentAside.classList.add('student-aside-collapsed');
      studentToggleBtn?.setAttribute('aria-expanded', 'false');
      studentToggleBtn?.setAttribute('title', 'إظهار نافذة بيانات الطالب');
      if (studentToggleIcon) studentToggleIcon.className = 'fas fa-chevron-down';
      // On small screens, show the floating re-open button
      if (window.innerWidth < 1024) studentReopenBtn?.classList.remove('hidden');
    } else {
      studentBody.classList.remove('hidden');
      studentHint?.classList.add('hidden');
      studentAside.classList.remove('student-aside-collapsed');
      studentToggleBtn?.setAttribute('aria-expanded', 'true');
      studentToggleBtn?.setAttribute('title', 'إخفاء نافذة بيانات الطالب');
      if (studentToggleIcon) studentToggleIcon.className = 'fas fa-chevron-up';
      studentReopenBtn?.classList.add('hidden');
    }
  }

  function toggleStudentPanel() {
    const currentlyCollapsed = studentBody?.classList.contains('hidden');
    const nextCollapsed = !currentlyCollapsed;
    try { localStorage.setItem(STUDENT_PANEL_KEY, nextCollapsed ? '1' : '0'); } catch {}
    applyStudentState(nextCollapsed);
  }

  if (studentToggleBtn)  studentToggleBtn.addEventListener('click', toggleStudentPanel);
  if (studentReopenBtn)  studentReopenBtn.addEventListener('click', toggleStudentPanel);

  // Restore saved state (default: expanded)
  try {
    const saved = localStorage.getItem(STUDENT_PANEL_KEY);
    applyStudentState(saved === '1');
  } catch { applyStudentState(false); }

  // Keep the floating button in sync on resize
  window.addEventListener('resize', () => {
    const isCollapsed = studentBody?.classList.contains('hidden');
    if (isCollapsed && window.innerWidth < 1024) studentReopenBtn?.classList.remove('hidden');
    else studentReopenBtn?.classList.add('hidden');
  });
})();
