function openScanner(targetInputId, callbackAfterScan = null) {
  const modal = document.getElementById('scannerModal');
  if (modal) modal.classList.remove('hidden');

  try {
    history.pushState({ scanner: true }, '', window.location.hash || '#scanner');
  } catch (err) {}

  APP_STATE.html5QrCode = new Html5Qrcode("reader");
  APP_STATE.html5QrCode.start(
    { facingMode: "user" },
    { fps: 10, qrbox: { width: 250, height: 150 } },
    (decodedText) => {
      const targetEl = document.getElementById(targetInputId);
      if (targetEl) targetEl.value = decodedText;
      closeScanner();
      if (typeof callbackAfterScan === 'function') callbackAfterScan();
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
