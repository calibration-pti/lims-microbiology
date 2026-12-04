function openScanner(targetInputId, callbackAfterScan = null) {
  document.getElementById('scannerModal').classList.remove('hidden');
  APP_STATE.html5QrCode = new Html5Qrcode("reader");
  APP_STATE.html5QrCode.start(
    { facingMode: "user" }, // Kamera depan
    { fps: 10, qrbox: { width: 250, height: 150 } },
    (decodedText) => {
      document.getElementById(targetInputId).value = decodedText;
      closeScanner();
      if (callbackAfterScan) callbackAfterScan();
    },
    () => {}
  ).catch(err => {
    alert("Kamera gagal diakses: " + err);
    closeScanner();
  });
}

function closeScanner() {
  document.getElementById('scannerModal').classList.add('hidden');
  if (APP_STATE.html5QrCode) {
    APP_STATE.html5QrCode.stop().then(() => APP_STATE.html5QrCode.clear()).catch(() => {});
  }
}

async function fetchESP32(targetInputId) {
  const input = document.getElementById(targetInputId);
  input.placeholder = "Mengambil...";
  try {
    const res = await fetch(`${CONFIG.GAS_URL}?action=getScale`);
    const data = await res.json();
    input.value = data.weight;
  } catch (err) {
    alert("Gagal membaca ESP32: " + err);
  }
}
