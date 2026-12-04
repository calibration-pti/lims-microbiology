let lastScannedText = '';
let lastScannedAt = 0;
const SCAN_COOLDOWN_MS = 1000;

function openScanner(targetInputId, callbackAfterScan = null, keepOpen = false) {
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
      startQrStream(targetInputId, callbackAfterScan, keepOpen);
    });
  } else {
    startQrStream(targetInputId, callbackAfterScan, keepOpen);
  }
}

function startQrStream(targetInputId, callbackAfterScan, keepOpen) {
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
      if (targetEl) targetEl.value = cleanText;

      if (!keepOpen) {
        closeScanner();
      }

      if (typeof callbackAfterScan === 'function') {
        callbackAfterScan(cleanText);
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
  } catch (err) {
    alert("Gagal membaca ESP32: " + err);
  }
}
