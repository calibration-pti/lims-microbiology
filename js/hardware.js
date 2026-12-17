let lastScannedText = '';
let lastScannedAt = 0;
const SCAN_COOLDOWN_MS = 1000;

const NEXT_FOCUS_MAP = {
  ks_kodeKomposit: 'ks_mat_1',
  ks_mat_1: 'ks_berat_1',
  ks_berat_1: 'ks_mat_2',
  ks_mat_2: 'ks_berat_2',
  ks_berat_2: 'ks_mat_3',
  ks_mat_3: 'ks_berat_3',
  ks_berat_3: 'ks_mat_4',
  ks_mat_4: 'ks_berat_4',
  ks_berat_4: 'ks_mat_5',
  ks_mat_5: 'ks_berat_5',
  ss_kodeKomposit: 'ss_berat',
  pm_lot: 'pm_kode',
  pl_aquades: 'pl_lot',
  pl_lot: 'pl_kode',
  ph_noUnik: 'ph_hasil',
  inok_noUnik: 'inok_agar',
  inok_agar: 'inok_komposit'
};

const MANUAL_ENTER_NEXT_MAP = {
  pm_kode: 'pm_berat',
  pl_kode: 'pl_volume'
};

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

const WEIGHT_AUTO_ACTION_MAP = {
  ss_berat: () => {
    if (typeof saveSubSampling === 'function') saveSubSampling();
  }
};

function focusInputNow(inputId) {
  if (!inputId) return;
  const el = document.getElementById(inputId);
  if (!el) return;
  el.removeAttribute('readonly');
  el.disabled = false;
  el.focus();
  if (typeof el.select === 'function' && el.type !== 'number') {
    el.select();
  }
}

function runAfterScanOrEnter(inputId, explicitNextId = null) {
  const nextId = explicitNextId || NEXT_FOCUS_MAP[inputId] || null;
  if (nextId) {
    focusInputNow(nextId);
    return true;
  }
  if (typeof AUTO_ACTION_MAP[inputId] === 'function') {
    AUTO_ACTION_MAP[inputId]();
    return true;
  }
  return false;
}

function runAfterWeightInput(targetInputId) {
  if (!targetInputId) return false;
  if (typeof WEIGHT_AUTO_ACTION_MAP[targetInputId] === 'function') {
    WEIGHT_AUTO_ACTION_MAP[targetInputId]();
    return true;
  }
  return runAfterScanOrEnter(targetInputId);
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
    { facingMode: "environment" },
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

      setTimeout(() => {
        if (typeof callbackAfterScan === 'function') {
          callbackAfterScan(cleanText);
        }
        if (!keepOpen) {
          runAfterScanOrEnter(targetInputId, nextFocusId);
        } else if (typeof AUTO_ACTION_MAP[targetInputId] === 'function') {
          AUTO_ACTION_MAP[targetInputId](cleanText);
        }
      }, keepOpen ? 50 : 180);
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
  const prevPlaceholder = input.placeholder;
  input.placeholder = "Mengambil...";
  try {
    const res = await fetch(`${CONFIG.GAS_URL}?action=getScale`);
    const data = await res.json();
    if (data && data.weight !== undefined && data.weight !== null) {
      input.value = data.weight;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      runAfterWeightInput(targetInputId);
    }
  } catch (err) {
    alert("Gagal membaca ESP32: " + err);
  } finally {
    input.placeholder = prevPlaceholder || "0.00";
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const active = document.activeElement;
  if (!active || !active.id) return;
  if (active.id === 'loginRfid') return;

  const manualNextId = MANUAL_ENTER_NEXT_MAP[active.id];
  if (manualNextId) {
    event.preventDefault();
    focusInputNow(manualNextId);
    return;
  }

  if (NEXT_FOCUS_MAP[active.id]) {
    event.preventDefault();
    focusInputNow(NEXT_FOCUS_MAP[active.id]);
    return;
  }

  if (typeof WEIGHT_AUTO_ACTION_MAP[active.id] === 'function') {
    event.preventDefault();
    WEIGHT_AUTO_ACTION_MAP[active.id]();
    return;
  }

  if (typeof AUTO_ACTION_MAP[active.id] === 'function') {
    event.preventDefault();
    AUTO_ACTION_MAP[active.id]();
  }
});
