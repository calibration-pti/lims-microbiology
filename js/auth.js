function applyAuthenticatedUI(picName) {
  document.getElementById('displayPIC').innerText = picName;
  document.getElementById('menuPicBadge').innerText = "PIC: " + picName;
  document.getElementById('appHeader').classList.remove('hidden');
}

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

function showPage(pageId) {
  document.querySelectorAll('main > section').forEach(sec => sec.classList.add('tab-hidden'));
  document.getElementById('page-' + pageId).classList.remove('tab-hidden');

  if (pageId === 'menu' && typeof resetDraftForms === 'function') {
    resetDraftForms();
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
      showPage('menu');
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
  document.getElementById('appHeader').classList.add('hidden');
  document.getElementById('loginRfid').value = '';
  document.getElementById('loginPassword').value = '';
  showPage('login');
}

window.addEventListener('DOMContentLoaded', () => {
  if (APP_STATE.currentPIC) {
    applyAuthenticatedUI(APP_STATE.currentPIC);
    showPage('menu');
  } else {
    showPage('login');
  }
});
