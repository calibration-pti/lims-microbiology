let isHandlingPopState = false;

function toggleLoginPassword() {
  const el = document.getElementById('loginPassword');
  if (!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
}

const POKAYOKE_ACTIVITY_PAGES = [
  'sterilisasi-alat',
  'komposit-sampel',
  'sub-sampling',
  'penimbangan-media',
  'pelarutan-media',
  'sterilisasi-media',
  'cek-ph',
  'inokulasi',
  'inkubasi'
];

function parseAllowedMenuSet(rawAccess) {
  if (!rawAccess || String(rawAccess).trim().toUpperCase() === 'ALL') {
    return new Set(POKAYOKE_ACTIVITY_PAGES);
  }
  return new Set(
    String(rawAccess)
      .split(',')
      .map(item => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isMenuAllowedForCurrentUser(pageId) {
  if (!POKAYOKE_ACTIVITY_PAGES.includes(pageId)) return true;
  const allowedSet = parseAllowedMenuSet(APP_STATE.allowedMenus);
  return allowedSet.has(pageId);
}

function applyMenuPermissions() {
  const allowedSet = parseAllowedMenuSet(APP_STATE.allowedMenus);
  const buttons = document.querySelectorAll('#page-menu button[onclick^="showPage("]');

  buttons.forEach(btn => {
    const onclickAttr = btn.getAttribute('onclick') || '';
    const match = onclickAttr.match(/showPage\('([^']+)'\)/);
    if (!match) return;

    const targetPage = match[1];
    if (!POKAYOKE_ACTIVITY_PAGES.includes(targetPage)) return;

    const permitted = allowedSet.has(targetPage);
    btn.disabled = !permitted;
    btn.title = permitted ? '' : 'Akses menu belum dibuka untuk PIC ini';

    if (permitted) {
      btn.classList.remove('opacity-40', 'cursor-not-allowed', 'grayscale');
    } else {
      btn.classList.add('opacity-40', 'cursor-not-allowed', 'grayscale');
    }
  });
}

function applyAuthenticatedUI(picName) {
  const displayPic = document.getElementById('displayPIC');
  const menuGreeting = document.getElementById('menuGreeting');
  const subGreeting = document.getElementById('subpageGreeting');

  if (displayPic) displayPic.innerText = picName;
  if (menuGreeting) menuGreeting.innerText = `Hallo, ${picName}`;
  if (subGreeting) subGreeting.innerText = `Hallo, ${picName}`;

  document.querySelectorAll('.subpage-pic-name').forEach(el => {
    el.innerText = picName || '-';
  });
}

function setLoginVisible(visible) {
  const loginEl = document.getElementById('page-login');
  if (!loginEl) return;

  loginEl.classList.toggle('tab-hidden', !visible);
  loginEl.classList.toggle('hidden', !visible);
  loginEl.style.display = visible ? '' : 'none';
}

function showPage(pageId, fromPopState = false) {
  if (APP_STATE.currentPIC && POKAYOKE_ACTIVITY_PAGES.includes(pageId) && !isMenuAllowedForCurrentUser(pageId)) {
    alert('Akses menu ini belum dibuka untuk PIC Anda.');
    return;
  }

  const targetSection = document.getElementById('page-' + pageId);
  if (!targetSection) return;

  document.querySelectorAll('main > section').forEach(sec => {
    sec.classList.add('tab-hidden');
    sec.style.display = 'none';
  });

  targetSection.classList.remove('tab-hidden');
  targetSection.style.display = '';

  setLoginVisible(pageId === 'login');

  const header = document.getElementById('appHeader');
  if (header) {
    if (pageId === 'login' || pageId === 'menu') {
      header.classList.add('hidden');
    } else {
      header.classList.remove('hidden');
    }
  }

  if (pageId === 'menu') {
    if (typeof resetDraftForms === 'function') resetDraftForms();
    applyMenuPermissions();
    if (typeof renderAllTimers === 'function') {
      renderAllTimers();
    } else if (typeof updateMenuDashboard === 'function') {
      updateMenuDashboard();
    }
  } else if (typeof updateMenuDashboard === 'function') {
    updateMenuDashboard();
  }

  if (pageId === 'inkubasi' && typeof loadInokulasiBatches === 'function') {
    loadInokulasiBatches();
  }

  if (!fromPopState && !isHandlingPopState) {
    try {
      history.pushState({ page: pageId }, '', '#page-' + pageId);
    } catch (err) {}
  }
}

window.addEventListener('popstate', (event) => {
  isHandlingPopState = true;
  try {
    const modal = document.getElementById('scannerModal');
    if (modal && !modal.classList.contains('hidden')) {
      closeScanner();
    }

    const statePage = event.state && event.state.page;
    const hashPage = window.location.hash ? window.location.hash.replace('#page-', '') : '';
    const targetPage = statePage || hashPage || (APP_STATE.currentPIC ? 'menu' : 'login');

    if (!APP_STATE.currentPIC && targetPage !== 'login') {
      showPage('login', true);
      return;
    }

    if (APP_STATE.currentPIC && targetPage === 'login') {
      showPage('menu', true);
      return;
    }

    if (APP_STATE.currentPIC && POKAYOKE_ACTIVITY_PAGES.includes(targetPage) && !isMenuAllowedForCurrentUser(targetPage)) {
      showPage('menu', true);
      return;
    }

    showPage(targetPage, true);
  } finally {
    isHandlingPopState = false;
  }
});

function handleRfidKeyDown(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    const passInput = document.getElementById('loginPassword');
    if (passInput) {
      passInput.removeAttribute('readonly');
      passInput.focus();
    }
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const rfid = document.getElementById('loginRfid').value.trim();
  const password = document.getElementById('loginPassword').value;
  const btn = document.getElementById('btnLogin');
  btn.innerText = "Memverifikasi...";

  try {
    const res = await fetch(CONFIG.GAS_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'login', rfid, password })
    });
    const data = await res.json();
    if (data.status === 'success') {
      APP_STATE.currentPIC = data.pic;
      APP_STATE.allowedMenus = data.allowedMenus || data.akses || 'ALL';
      savePersistedState();
      applyAuthenticatedUI(data.pic);
      setLoginVisible(false);
      try {
        history.replaceState({ page: 'menu' }, '', '#page-menu');
      } catch (err) {}
      showPage('menu', true);
    } else {
      alert(data.message);
    }
  } catch (err) {
    alert("Gagal terhubung ke server: " + err);
  } finally {
    btn.innerText = "Masuk Sistem";
  }
}

function logout() {
  APP_STATE.currentPIC = null;
  APP_STATE.allowedMenus = 'ALL';
  savePersistedState();
  const header = document.getElementById('appHeader');
  if (header) header.classList.add('hidden');
  document.getElementById('loginRfid').value = '';
  document.getElementById('loginPassword').value = '';
  try {
    history.replaceState({ page: 'login' }, '', '#page-login');
  } catch (err) {}
  setLoginVisible(true);
  showPage('login', true);
}

window.addEventListener('DOMContentLoaded', () => {
  if (APP_STATE.currentPIC) {
    if (!APP_STATE.allowedMenus) {
      APP_STATE.allowedMenus = 'ALL';
    }
    applyAuthenticatedUI(APP_STATE.currentPIC);
    setLoginVisible(false);
    try {
      history.replaceState({ page: 'menu' }, '', '#page-menu');
    } catch (err) {}
    showPage('menu', true);
  } else {
    setLoginVisible(true);
    try {
      history.replaceState({ page: 'login' }, '', '#page-login');
    } catch (err) {}
    showPage('login', true);
  }
});
