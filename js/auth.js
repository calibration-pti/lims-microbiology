function showPage(pageId) {
  document.querySelectorAll('main > section').forEach(sec => sec.classList.add('tab-hidden'));
  document.getElementById('page-' + pageId).classList.remove('tab-hidden');
}

async function handleLogin(e) {
  e.preventDefault();
  const rfid = document.getElementById('loginRfid').value;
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
      document.getElementById('displayPIC').innerText = data.pic;
      document.getElementById('menuPicBadge').innerText = "PIC: " + data.pic;
      document.getElementById('appHeader').classList.remove('hidden');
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

function showPage(pageId) {
  document.querySelectorAll('main > section').forEach(sec => sec.classList.add('tab-hidden'));
  document.getElementById('page-' + pageId).classList.remove('tab-hidden');

  if (pageId === 'menu' && typeof resetDraftForms === 'function') {
    resetDraftForms();
  }
}

function logout() {
  APP_STATE.currentPIC = null;
  document.getElementById('appHeader').classList.add('hidden');
  document.getElementById('loginRfid').value = '';
  document.getElementById('loginPassword').value = '';
  showPage('login');
}
