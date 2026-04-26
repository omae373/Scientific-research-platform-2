/* =========================================================================
 * API Key Management (client-side, localStorage)
 * ---------------------------------------------------------------------------
 * Supports multiple providers:
 *   - OpenAI            (https://api.openai.com/v1)  — keys: sk-…
 *   - Groq              (https://api.groq.com/openai/v1) — keys: gsk_…  (FREE!)
 *   - OpenRouter        (https://openrouter.ai/api/v1)   — keys: sk-or-…
 *   - DeepSeek          (https://api.deepseek.com/v1)    — keys: sk-…
 *   - Custom            any OpenAI-compatible endpoint
 * =======================================================================*/
(function () {
  const KEY_NAME      = 'gau_eco_openai_key_v1';
  const BASE_NAME     = 'gau_eco_openai_base_v1';
  const MODEL_NAME    = 'gau_eco_openai_model_v1';
  const PROVIDER_NAME = 'gau_eco_provider_v1';

  const PROVIDERS = {
    groq: {
      id: 'groq',
      label: 'Groq (مجاني)',
      icon: 'fa-bolt',
      base: 'https://api.groq.com/openai/v1',
      model: 'llama-3.3-70b-versatile',
      keyPrefix: 'gsk_',
      signupUrl: 'https://console.groq.com/keys',
      color: '#f97316',
      description: 'سريع جداً ومجاني تماماً — الأفضل للطلاب',
    },
    openai: {
      id: 'openai',
      label: 'OpenAI',
      icon: 'fa-robot',
      base: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      keyPrefix: 'sk-',
      signupUrl: 'https://platform.openai.com/api-keys',
      color: '#10b981',
      description: 'الأكثر شهرة — جودة عالية (مدفوع بعد رصيد مجاني)',
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      icon: 'fa-route',
      base: 'https://openrouter.ai/api/v1',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      keyPrefix: 'sk-or-',
      signupUrl: 'https://openrouter.ai/keys',
      color: '#8b5cf6',
      description: 'بوابة لعشرات النماذج (نماذج مجانية متاحة)',
    },
    deepseek: {
      id: 'deepseek',
      label: 'DeepSeek',
      icon: 'fa-brain',
      base: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      keyPrefix: 'sk-',
      signupUrl: 'https://platform.deepseek.com/api_keys',
      color: '#3b82f6',
      description: 'رخيص جداً وجودة ممتازة للبحث العربي',
    },
    custom: {
      id: 'custom',
      label: 'مخصص',
      icon: 'fa-gears',
      base: '',
      model: '',
      keyPrefix: '',
      signupUrl: '',
      color: '#6b7280',
      description: 'أي خدمة متوافقة مع OpenAI API',
    },
  };

  /* ---------------- localStorage helpers ---------------- */
  function getKey()      { try { return localStorage.getItem(KEY_NAME)      || ''; } catch { return ''; } }
  function getBase()     { try { return localStorage.getItem(BASE_NAME)     || ''; } catch { return ''; } }
  function getModel()    { try { return localStorage.getItem(MODEL_NAME)    || ''; } catch { return ''; } }
  function getProvider() { try { return localStorage.getItem(PROVIDER_NAME) || 'groq'; } catch { return 'groq'; } }
  function setKey(k)      { k ? localStorage.setItem(KEY_NAME, k)      : localStorage.removeItem(KEY_NAME); }
  function setBase(b)     { b ? localStorage.setItem(BASE_NAME, b)     : localStorage.removeItem(BASE_NAME); }
  function setModel(m)    { m ? localStorage.setItem(MODEL_NAME, m)    : localStorage.removeItem(MODEL_NAME); }
  function setProvider(p) { p ? localStorage.setItem(PROVIDER_NAME, p) : localStorage.removeItem(PROVIDER_NAME); }

  window.ApiKeyManager = {
    getKey,
    getBase,
    getModel,
    getProvider,
    hasKey: () => !!getKey(),
    getProviderInfo: (id) => PROVIDERS[id] || PROVIDERS.custom,
    PROVIDERS,

    getHeaders() {
      const h = {};
      const k = getKey();
      const b = getBase();
      const m = getModel();
      if (k) h['X-User-Api-Key']   = k;
      if (b) h['X-User-Api-Base']  = b;
      if (m) h['X-User-Api-Model'] = m;
      return h;
    },

    refreshUI() {
      const dot    = document.getElementById('apikey-status-dot');
      const keyBtn = document.getElementById('btn-open-apikey');
      const status = document.getElementById('apikey-current-status');
      const hasKey = !!getKey();

      if (dot) {
        dot.classList.toggle('bg-red-500',   !hasKey);
        dot.classList.toggle('bg-green-500',  hasKey);
      }
      if (keyBtn) {
        keyBtn.classList.toggle('key-btn-pulse', !hasKey);
      }
      if (status) {
        const provider = PROVIDERS[getProvider()] || PROVIDERS.custom;
        if (hasKey) {
          const k = getKey();
          const masked = k.slice(0, 6) + '••••' + k.slice(-4);
          status.className = 'apikey-banner ok';
          status.innerHTML = `
            <div class="icon-bubble"><i class="fas fa-check"></i></div>
            <div class="flex-1">
              <div class="font-black text-emerald-900 text-sm">مفتاحك مُفعَّل ✓</div>
              <div class="text-xs text-emerald-700 mt-0.5">
                <strong>${provider.label}</strong>
                &nbsp;•&nbsp; <code class="bg-white px-2 py-0.5 rounded text-[11px]">${masked}</code>
              </div>
            </div>`;
        } else {
          status.className = 'apikey-banner';
          status.innerHTML = `
            <div class="icon-bubble"><i class="fas fa-exclamation"></i></div>
            <div class="flex-1">
              <div class="font-black text-amber-900 text-sm">لا يوجد مفتاح محفوظ</div>
              <div class="text-xs text-amber-800 mt-0.5 leading-relaxed">
                اختر موفّراً بالأسفل وأدخل مفتاحك لتفعيل الذكاء الاصطناعي.
                <strong>ننصح بـ Groq لأنه مجاني تماماً.</strong>
              </div>
            </div>`;
        }
      }
    },
  };

  /* ---------------- Modal UI ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    const openBtn  = document.getElementById('btn-open-apikey');
    const closeBtn = document.getElementById('close-apikey-modal');
    const modal    = document.getElementById('apikey-modal');
    const saveBtn  = document.getElementById('btn-save-apikey');
    const clearBtn = document.getElementById('btn-clear-apikey');
    const testBtn  = document.getElementById('btn-test-apikey');
    const input    = document.getElementById('apikey-input');
    const baseInput  = document.getElementById('apikey-base-input');
    const modelInput = document.getElementById('apikey-model-input');
    const providerList = document.getElementById('apikey-provider-list');
    const signupLink   = document.getElementById('apikey-signup-link');
    const testResult   = document.getElementById('apikey-test-result');

    // Render provider pills
    function renderProviders() {
      if (!providerList) return;
      const current = ApiKeyManager.getProvider();
      providerList.innerHTML = Object.values(PROVIDERS).map((p) => `
        <button type="button" data-provider="${p.id}"
                class="provider-pill ${current === p.id ? 'active' : ''}">
          <i class="fas ${p.icon}"></i> ${p.label}
        </button>
      `).join('');

      providerList.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.provider;
          selectProvider(id);
        });
      });
    }

    function selectProvider(id) {
      const p = PROVIDERS[id] || PROVIDERS.custom;
      setProvider(id);
      // Prefill base + model if user left them empty or was using another preset
      if (p.base) baseInput.value = p.base;
      if (p.model) modelInput.value = p.model;
      if (id === 'custom') {
        baseInput.value = getBase() || '';
        modelInput.value = getModel() || '';
      }
      // Update pills
      providerList.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.provider === id);
      });
      // Update signup link
      if (signupLink) {
        if (p.signupUrl) {
          signupLink.href = p.signupUrl;
          signupLink.classList.remove('hidden');
          signupLink.innerHTML = `<i class="fas fa-external-link-alt ml-1"></i> احصل على مفتاح ${p.label}`;
        } else {
          signupLink.classList.add('hidden');
        }
      }
      // Description
      const descEl = document.getElementById('apikey-provider-desc');
      if (descEl) descEl.textContent = p.description || '';
      // Placeholder for key
      if (input) input.placeholder = p.keyPrefix ? `${p.keyPrefix}…` : 'مفتاح API';
    }

    function showModal() {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      input.value = ApiKeyManager.getKey();
      // init base/model from current storage, or from provider preset
      const savedBase  = ApiKeyManager.getBase();
      const savedModel = ApiKeyManager.getModel();
      const provider   = PROVIDERS[ApiKeyManager.getProvider()] || PROVIDERS.custom;
      baseInput.value  = savedBase || provider.base || '';
      modelInput.value = savedModel || provider.model || '';
      renderProviders();
      selectProvider(ApiKeyManager.getProvider());
      ApiKeyManager.refreshUI();
      if (testResult) testResult.innerHTML = '';
    }
    function hideModal() {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    if (openBtn)  openBtn.addEventListener('click', showModal);
    if (closeBtn) closeBtn.addEventListener('click', hideModal);
    if (modal) {
      modal.addEventListener('click', (e) => { if (e.target === modal) hideModal(); });
    }

    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const k = input.value.trim();
        const b = baseInput.value.trim();
        const m = modelInput.value.trim();
        if (!k) {
          window.showToast && window.showToast('يرجى إدخال مفتاح صالح', 'warning');
          return;
        }
        setKey(k);
        setBase(b);
        setModel(m);
        ApiKeyManager.refreshUI();
        window.showToast && window.showToast('تم حفظ المفتاح ✓ الذكاء الاصطناعي جاهز', 'success');
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (!confirm('سيتم حذف مفتاحك من هذا المتصفح. هل تريد المتابعة؟')) return;
        setKey('');
        setBase('');
        setModel('');
        input.value = '';
        baseInput.value = '';
        modelInput.value = '';
        ApiKeyManager.refreshUI();
        window.showToast && window.showToast('تم حذف المفتاح', 'info');
      });
    }

    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        const k = input.value.trim();
        const b = baseInput.value.trim();
        const m = modelInput.value.trim();
        if (!k) {
          window.showToast && window.showToast('أدخل المفتاح أولاً', 'warning');
          return;
        }
        testResult.innerHTML = `<div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">
          <i class="fas fa-spinner fa-spin ml-1"></i> جاري اختبار المفتاح...
        </div>`;
        try {
          const res = await axios.post('/api/test-key', {}, {
            headers: {
              'X-User-Api-Key': k,
              'X-User-Api-Base': b,
              'X-User-Api-Model': m,
            },
            timeout: 30000,
          });
          if (res.data.success) {
            testResult.innerHTML = `<div class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              <i class="fas fa-check-circle ml-1"></i> <strong>المفتاح يعمل!</strong>
              النموذج: <code class="bg-white px-2 py-0.5 rounded text-xs">${res.data.model || m || 'افتراضي'}</code>
            </div>`;
          } else {
            testResult.innerHTML = `<div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-900">
              <i class="fas fa-times-circle ml-1"></i> <strong>فشل الاختبار:</strong> ${res.data.error || 'خطأ غير معروف'}
            </div>`;
          }
        } catch (err) {
          const msg = err.response?.data?.error || err.message || 'خطأ في الاتصال';
          const isRateLimit = /rate[\s_-]?limit|Rate limit reached|TPD|RPM|RPD|429|too many|Tokens per day/i.test(msg);
          const isDecommissioned = /decommissioned|no longer supported|does not exist|model_not_found|not a supported model|invalid model|deprecated/i.test(msg);
          let hint = '';
          if (isRateLimit) {
            hint = '<br/><small class="block mt-1 text-rose-800">النموذج الحالي وصل حدّه اليومي على Groq — جرّب تغيير اسم النموذج أعلاه (مثل: <code>llama-3.1-8b-instant</code> أو <code>openai/gpt-oss-20b</code>) ثم أعد الاختبار.</small>';
          } else if (isDecommissioned) {
            hint = '<br/><small class="block mt-1 text-rose-800">هذا النموذج لم يعد مدعوماً من Groq. استخدم أحد النماذج الحديثة: <code>llama-3.3-70b-versatile</code> أو <code>llama-3.1-8b-instant</code> أو <code>openai/gpt-oss-20b</code>.</small>';
          }
          testResult.innerHTML = `<div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-900">
            <i class="fas fa-times-circle ml-1"></i> <strong>فشل الاختبار:</strong> ${msg}${hint}
          </div>`;
        }
      });
    }

    // Initial UI
    ApiKeyManager.refreshUI();

    // First-time hint
    setTimeout(() => {
      const seen = sessionStorage.getItem('apikey_hint_seen');
      if (!ApiKeyManager.hasKey() && !seen) {
        sessionStorage.setItem('apikey_hint_seen', '1');
        if (window.showToast) {
          window.showToast(
            'لتشغيل الذكاء الاصطناعي: اضغط أيقونة المفتاح 🔑 في الأعلى — Groq مجاني تماماً',
            'info',
            8000
          );
        }
      }
    }, 1500);
  });
})();
