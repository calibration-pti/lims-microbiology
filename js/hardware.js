let lastScannedText = '';
let lastScannedAt = 0;
const SCAN_COOLDOWN_MS = 1000;

// Pemetaan otomatis pindah ke kolom berikutnya setelah scan
const NEXT_FOCUS_MAP = {
  ks_kodeKomposit: 'ks_mat_1',
  ks_mat_1: 'ks_berat_1',
  ks_mat_2: 'ks_berat_2',
  ks_mat_3: 'ks_berat_3',
  ks_mat_4: 'ks_berat_4',
  ks_mat_5: 'ks_berat_5',
  pm_lot: 'pm_kode',
  pl_aquades: 'pl_lot',
  pl_lot: 'pl_kode',
  ph_noUnik: 'ph_hasil',
  inok_noUnik: 'inok_agar',
  inok_agar: 'inok_komposit'
};

// Pemetaan otomatis pindah ke kolom berikutnya saat mengetik manual lalu tekan Enter
const MANUAL_ENTER_NEXT_MAP = {
  pm_kode: 'pm_berat',
  pl_kode: 'pl_volume'
};

// Pemetaan otomatis aksi tambah ke tabel / cari data setelah scan
const AUTO_ACTION_MAP = {
  sm_noUnik: () => {
    if (typeof addSterilisasiMedia === 'function') addSterilisasiMedia();
  },
  inok_komposit: () => {
    if (typeof addInokulasi === 'function') addInokulasi();
  },
  ink_komposit: () => {
    if (typeof addInkubasi === 'function') addInkubasi();
  },
  search_noMaterial: () => {
    if (typeof searchMaterialData === 'function') searchMaterialData();
  },
  menuQuickSearchInput: () => {
    if (typeof runQuickSearchMaterial === 'function') runQuickSearchMaterial();
  }
};

function focusNextOrEnter(currentInputId, explicitNextId = null) {
  const nextId = explicitNextId || NEXT_FOCUS_MAP[currentInputId] || null;
  if (nextId) {
    setTimeout(() => {
      const nextEl = document.getElementById(nextId);
      if (nextEl) {
        nextEl.removeAttribute('readonly');
        nextEl.focus();
      }
    }, 120);
    return;
  }

  const curEl = document.getElementById(currentInputId);
  if (curEl) {
    curEl.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true
    }));
  }
}

function openScanner(targetInputId, callbackAfterScan = null, keepOpen = false, nextFocusId = null) {
  const modal = document.getElementById('scannerModal');
  if (modal) modal.classList.remove('hidden');

  lastScannedText = '';
  lastScannedAt = 0;

  if (!keepOpen) {
    try {
      history.pushState({ scanner: true }, '', window.location.hash || '#scanner');
    } catch (err) {}
  }

  if (APP_STATE.html5QrCode) {
    APP_STATE.html5QrCode.stop().catch(() => {}).finally(() => {
      startQrStream(targetInputId, callbackAfterScan, keepOpen, nextFocusId);
    });
  } else {
    startQrStream(targetInputId, callbackAfterScan, keepOpen, nextFocusId);
  }
}

function startQrStream(targetInputId, callbackAfterScan, keepOpen, nextFocusId) {
  APP_STATE.html5QrCode = new Html5Qrcode("reader");
  APP_STATE.html5QrCode.start(
    { facingMode: "user" },
    { fps: 10, qrbox: { width: 250, height: 150 } },
    (decodedText) => {
      const cleanText = String(decodedText || '').trim();
      if (!cleanText) return;

      const now = Date.now();
      if (keepOpen && cleanText === lastScannedText && (now - lastScannedAt) < SCAN_COOLDOWN_MS) {
        return;
      }

      lastScannedText = cleanText;
      lastScannedAt = now;

      const targetEl = document.getElementById(targetInputId);
      if (targetEl) {
        targetEl.value = cleanText;
        targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        targetEl.dispatchEvent(new Event('change', { bubbles: true }));
      }

      if (!keepOpen) {
        closeScanner();
      }

      if (typeof callbackAfterScan === 'function') {
        callbackAfterScan(cleanText);
      } else if (AUTO_ACTION_MAP[targetInputId]) {
        AUTO_ACTION_MAP[targetInputId](cleanText);
      }

      if (!keepOpen) {
        focusNextOrEnter(targetInputId, nextFocusId);
      }
    },
    () => {}
  ).catch(err => {
    alert("Kamera gagal diakses: " + err);
    closeScanner();
  });
}

function closeScanner() {
  const modal = document.getElementById('scannerModal');
  if (modal) modal.classList.add('hidden');
  lastScannedText = '';
  lastScannedAt = 0;

  if (APP_STATE.html5QrCode) {
    APP_STATE.html5QrCode
      .stop()
      .then(() => APP_STATE.html5QrCode.clear())
      .catch(() => {});
  }
}

async function fetchESP32(targetInputId) {
  const input = document.getElementById(targetInputId);
  if (!input) return;
  input.placeholder = "Mengambil...";
  try {
    const res = await fetch(`${CONFIG.GAS_URL}?action=getScale`);
    const data = await res.json();
    input.value = data.weight;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (err) {
    alert("Gagal membaca ESP32: " + err);
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const active = document.activeElement;
  if (!active || !active.id) return;
  if (active.id === 'loginRfid') return;

  const nextId = MANUAL_ENTER_NEXT_MAP[active.id];
  if (nextId) {
    event.preventDefault();
    const nextEl = document.getElementById(nextId);
    if (nextEl) {
      nextEl.removeAttribute('readonly');
      nextEl.focus();
    }
  }
});
