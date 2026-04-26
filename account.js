/* =========================================================================
 * Account & Free-trial system (client-side, localStorage)
 * =======================================================================*/
(function () {
  const FREE_TRIAL_OPS = 10;
  const ACCOUNT_KEY = 'gau_eco_account_v2';

  function getAccount() {
    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setAccount(acc) {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
  }

  function clearAccount() {
    localStorage.removeItem(ACCOUNT_KEY);
  }

  function createAccount({ name, email, studentId }) {
    const acc = {
      id: 'ACC_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      name: name || 'طالب مجهول',
      email: email || '',
      studentId: studentId || '',
      remaining: FREE_TRIAL_OPS,
      createdAt: new Date().toISOString(),
    };
    setAccount(acc);
    return acc;
  }

  window.AccountSystem = {
    getAccount,
    setAccount,
    clearAccount,
    createAccount,
    FREE_TRIAL_OPS,

    consumeOne(reason = 'عملية') {
      const acc = getAccount();
      if (!acc) {
        return { ok: false, reason: 'NO_ACCOUNT' };
      }
      if (acc.remaining <= 0) {
        return { ok: false, reason: 'LIMIT_EXCEEDED' };
      }
      acc.remaining -= 1;
      setAccount(acc);
      return { ok: true, account: acc, usedFor: reason };
    },

    requireOrFail(reason = 'عملية') {
      const acc = getAccount();
      if (!acc) {
        window.showToast && window.showToast('الرجاء إنشاء حساب أولاً للاستفادة من التجربة المجانية', 'warning');
        document.getElementById('btn-open-account')?.click();
        return false;
      }
      if (acc.remaining <= 0) {
        window.showToast && window.showToast('انتهت عمليات التجربة المجانية (10 عمليات). أنشئ حساباً جديداً', 'warning');
        document.getElementById('btn-open-account')?.click();
        return false;
      }
      return true;
    },

    refreshUI() {
      const acc = getAccount();
      const badge = document.getElementById('trial-badge');
      const rem = document.getElementById('trial-remaining');
      const btnLabel = document.getElementById('account-btn-label');
      if (acc) {
        if (badge) badge.classList.remove('hidden');
        if (rem) rem.textContent = `${acc.remaining}/${FREE_TRIAL_OPS} عملية متبقية`;
        if (btnLabel) btnLabel.textContent = acc.name.split(' ')[0] || 'حسابي';
      } else {
        if (badge) badge.classList.add('hidden');
        if (btnLabel) btnLabel.textContent = 'إنشاء حساب';
      }
    },
  };

  // Modal handlers
  document.addEventListener('DOMContentLoaded', () => {
    const openBtn = document.getElementById('btn-open-account');
    const closeBtn = document.getElementById('close-account-modal');
    const modal = document.getElementById('account-modal');
    const createBtn = document.getElementById('btn-create-account');
    const newAccBtn = document.getElementById('btn-new-account');
    const logoutBtn = document.getElementById('btn-logout');
    const formWrap = document.getElementById('account-form-wrap');
    const infoWrap = document.getElementById('account-info-wrap');

    function showModal() {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      renderState();
    }
    function hideModal() {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function renderState() {
      const acc = AccountSystem.getAccount();
      if (acc) {
        formWrap.classList.add('hidden');
        infoWrap.classList.remove('hidden');
        document.getElementById('acc-display-name').textContent = acc.name;
        document.getElementById('acc-display-id').textContent = acc.studentId || '—';
        document.getElementById('acc-display-remaining').textContent =
          `${acc.remaining} / ${AccountSystem.FREE_TRIAL_OPS}`;
        document.getElementById('account-modal-subtitle').textContent =
          acc.remaining > 0 ? 'مرحباً بك، تجربتك فعّالة' : 'انتهت تجربتك — يمكنك إنشاء حساب جديد';
      } else {
        formWrap.classList.remove('hidden');
        infoWrap.classList.add('hidden');
        document.getElementById('account-modal-subtitle').textContent =
          'أنشئ حساباً واستفد من التجربة المجانية';
      }
    }

    if (openBtn) openBtn.addEventListener('click', showModal);
    if (closeBtn) closeBtn.addEventListener('click', hideModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) hideModal();
      });
    }

    if (createBtn) {
      createBtn.addEventListener('click', () => {
        const name = document.getElementById('acc-name').value.trim();
        const email = document.getElementById('acc-email').value.trim();
        const studentId = document.getElementById('acc-univ-id').value.trim();

        if (!name) {
          window.showToast && window.showToast('يرجى إدخال الاسم', 'warning');
          return;
        }

        const acc = AccountSystem.createAccount({ name, email, studentId });
        AccountSystem.refreshUI();
        window.showToast && window.showToast(`أهلاً ${acc.name}! تجربتك المجانية فعّالة (${AccountSystem.FREE_TRIAL_OPS} عمليات مجانية)`, 'success');

        // Auto-fill student data in research form
        const sName = document.getElementById('s-name');
        const sId = document.getElementById('s-id');
        if (sName && !sName.value) sName.value = name;
        if (sId && !sId.value) sId.value = studentId;

        renderState();
      });
    }

    if (newAccBtn) {
      newAccBtn.addEventListener('click', () => {
        if (!confirm('سيتم إنشاء حساب جديد وحذف الحساب الحالي. هل تريد المتابعة؟')) return;
        AccountSystem.clearAccount();
        AccountSystem.refreshUI();
        document.getElementById('acc-name').value = '';
        document.getElementById('acc-email').value = '';
        document.getElementById('acc-univ-id').value = '';
        renderState();
        window.showToast && window.showToast('يمكنك الآن إنشاء حساب جديد', 'info');
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        AccountSystem.clearAccount();
        AccountSystem.refreshUI();
        renderState();
        hideModal();
        window.showToast && window.showToast('تم تسجيل الخروج', 'info');
      });
    }

    // Initial UI refresh
    AccountSystem.refreshUI();
  });
})();
