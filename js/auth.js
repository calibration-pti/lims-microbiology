let isHandlingPopState = false;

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

function showPage(pageId, fromPopState = false) {
  const targetSection = document.getElementById('page-' + pageId);
  if (!targetSection) return;

  document.querySelectorAll('main > section').forEach(sec => sec.classList.add('tab-hidden'));
  targetSection.classList.remove('tab-hidden');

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
    if (typeof renderAllTimers === 'function') {
      renderAllTimers();
    } else if (typeof updateMenuDashboard === 'function') {
      updateMenuDashboard();
    }
  } else if (typeof updateMenuDashboard === 'function') {
    updateMenuDashboard();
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
      savePersistedState();
      applyAuthenticatedUI(data.pic);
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
  savePersistedState();
  const header = document.getElementById('appHeader');
  if (header) header.classList.add('hidden');
  document.getElementById('loginRfid').value = '';
  document.getElementById('loginPassword').value = '';
  try {
    history.replaceState({ page: 'login' }, '', '#page-login');
  } catch (err) {}
  showPage('login', true);
}

window.addEventListener('DOMContentLoaded', () => {
  if (APP_STATE.currentPIC) {
    applyAuthenticatedUI(APP_STATE.currentPIC);
    try {
      history.replaceState({ page: 'menu' }, '', '#page-menu');
    } catch (err) {}
    showPage('menu', true);
  } else {
    try {
      history.replaceState({ page: 'login' }, '', '#page-login');
    } catch (err) {}
    showPage('login', true);
  }
});
