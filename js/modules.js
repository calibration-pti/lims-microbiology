// Sterilisasi alat kode batch
function sanitizeCodePart(val, fallback = 'ITEM') {
  const cleaned = String(val || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return cleaned || fallback;
}

function buildUniqueToolBatchCode(prefix, alatName, unitCode, indexOffset = 0) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.floor(100 + Math.random() * 900) + (indexOffset % 10);
  const alatTag = sanitizeCodePart(alatName, 'ALAT');
  const unitTag = sanitizeCodePart(unitCode, prefix);
  return `${prefix}-${ymd}-${hms}-${rand}-${alatTag}-${unitTag}`;
}

function buildRowsGroupedByTool(listItems, mode, nowMs, timestampStr, picName) {
  const batchMap = new Map();
  const generatedCodes = [];

  listItems.forEach((item, idx) => {
    const toolKey = String(item.alat || '').trim().toLowerCase() || `alat_${idx}`;
    if (!batchMap.has(toolKey)) {
      const unitVal = mode === 'oven' ? item.oven : item.autoclave;
      const code = buildUniqueToolBatchCode(
        mode === 'oven' ? 'OV' : 'AC',
        item.alat,
        unitVal,
        batchMap.size
      );
      batchMap.set(toolKey, {
        alat: item.alat || '-',
        kodeUnik: code
      });
      generatedCodes.push(`${item.alat || '-'}: ${code}`);
    }
  });

  const rows = listItems.map((item, idx) => {
    const toolKey = String(item.alat || '').trim().toLowerCase() || `alat_${idx}`;
    const kodeUnikAlat = batchMap.get(toolKey).kodeUnik;
    const durasi = formatDuration(nowMs - item.startTime);

    if (mode === 'oven') {
      return [
        timestampStr,
        picName,
        item.oven,
        item.suhu,
        "-",
        item.alat,
        item.qty,
        durasi,
        kodeUnikAlat
      ];
    }

    return [
      timestampStr,
      picName,
      item.autoclave,
      item.suhu,
      item.tekanan,
      item.alat,
      item.qty,
      durasi,
      kodeUnikAlat
    ];
  });

  return { rows, generatedCodes };
}

// Helper Sesi Sterilisasi Alat per Unit (AC001–AC003 & OV001–OV002)
function _saSafePersist() {
  if (typeof savePersistedState === 'function') savePersistedState();
}

function _saGetCode() {
  const el = document.getElementById('sa_autoclave');
  return (el && el.value ? String(el.value).trim() : '') || 'AC001';
}

function _ovGetCode() {
  const el = document.getElementById('ov_kode');
  return (el && el.value ? String(el.value).trim() : '') || 'OV001';
}

function _ensureSterilAlatSessions() {
  if (!APP_STATE._saSessions || typeof APP_STATE._saSessions !== 'object') {
    APP_STATE._saSessions = {};
  }
  if (!APP_STATE._ovSessions || typeof APP_STATE._ovSessions !== 'object') {
    APP_STATE._ovSessions = {};
  }
  ['AC001', 'AC002', 'AC003'].forEach(code => {
    if (!APP_STATE._saSessions[code]) {
      APP_STATE._saSessions[code] = { draft: [], active: [], isRunning: false, lastBatch: null };
    }
  });
  ['OV001', 'OV002'].forEach(code => {
    if (!APP_STATE._ovSessions[code]) {
      APP_STATE._ovSessions[code] = { draft: [], active: [], isRunning: false, lastBatch: null };
    }
  });
}

function _saSess(code) {
  _ensureSterilAlatSessions();
  const k = String(code || 'AC001').trim();
  if (!APP_STATE._saSessions[k]) {
    APP_STATE._saSessions[k] = { draft: [], active: [], isRunning: false, lastBatch: null };
  }
  return APP_STATE._saSessions[k];
}

function _ovSess(code) {
  _ensureSterilAlatSessions();
  const k = String(code || 'OV001').trim();
  if (!APP_STATE._ovSessions[k]) {
    APP_STATE._ovSessions[k] = { draft: [], active: [], isRunning: false, lastBatch: null };
  }
  return APP_STATE._ovSessions[k];
}

function selectSterilUnit(mode, code) {
  const el = document.getElementById(mode === 'oven' ? 'ov_kode' : 'sa_autoclave');
  if (el) el.value = code;
  syncSterilAlatButtons();
  renderAllTimers();
  renderSterilAlatBatchInfo();
}

function removeDraftSterilItem(mode, code, idx) {
  const sess = mode === 'oven' ? _ovSess(code) : _saSess(code);
  if (sess.isRunning) return;
  sess.draft.splice(idx, 1);
  _saSafePersist();
  syncSterilAlatButtons();
  renderAllTimers();
}

function renderSterilUnitChips() {
  _ensureSterilAlatSessions();
  const renderBar = (id, mode, sessions, activeCode) => {
    const bar = document.getElementById(id);
    if (!bar) return;
    bar.innerHTML = Object.keys(sessions).map(code => {
      const s = sessions[code];
      const label = s.isRunning ? `Running (${s.active.length})` : (s.draft.length ? `Draft (${s.draft.length})` : 'Idle');
      const cls = s.isRunning
        ? 'bg-red-100 text-red-700 border-red-300'
        : (s.draft.length ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200');
      const ring = code === activeCode ? 'ring-2 ring-[#2d275c]' : '';
      return `<button type="button" onclick="selectSterilUnit('${mode}', '${code}')" class="px-3 py-1 rounded-full border text-xs font-bold transition ${cls} ${ring}">${code}: ${label}</button>`;
    }).join('');
  };
  renderBar('sa_unitStatusBar', 'autoclave', APP_STATE._saSessions, _saGetCode());
  renderBar('ov_unitStatusBar', 'oven', APP_STATE._ovSessions, _ovGetCode());
}

function syncSterilAlatButtons() {
  _ensureSterilAlatSessions();

  const acCode = _saGetCode();
  const acSess = _saSess(acCode);
  const saBtn = document.getElementById('sa_toggleTimerBtn');
  const saAdd = document.getElementById('sa_addBtn');
  if (saBtn) {
    saBtn.textContent = acSess.isRunning ? `Stop Timer (${acCode})` : `Mulai Timer (${acCode})`;
    saBtn.className = acSess.isRunning
      ? 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition'
      : 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
  }
  if (saAdd) saAdd.disabled = acSess.isRunning;

  const ovCode = _ovGetCode();
  const ovSess = _ovSess(ovCode);
  const ovBtn = document.getElementById('ov_toggleTimerBtn');
  const ovAdd = document.getElementById('ov_addBtn');
  if (ovBtn) {
    ovBtn.textContent = ovSess.isRunning ? `Stop Timer (${ovCode})` : `Mulai Timer (${ovCode})`;
    ovBtn.className = ovSess.isRunning
      ? 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition'
      : 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
  }
  if (ovAdd) ovAdd.disabled = ovSess.isRunning;

  renderSterilUnitChips();
}

function renderSterilAlatBatchInfo() {
  const acSess = _saSess(_saGetCode());
  const acEl = document.getElementById('sa_lastBatchCode');
  if (acEl) acEl.innerText = acSess.lastBatch?.kodeBatch || APP_STATE.lastAutoclaveBatch?.kodeBatch || '-';

  const ovSess = _ovSess(_ovGetCode());
  const ovEl = document.getElementById('ov_lastBatchCode');
  if (ovEl) ovEl.innerText = ovSess.lastBatch?.kodeBatch || APP_STATE.lastOvenBatch?.kodeBatch || '-';
}

// Helper Kode Unik Batch Inokulasi & Inkubasi
function extractMediaTagForBatch(listInokulasi) {
  if (!Array.isArray(listInokulasi) || listInokulasi.length === 0) return 'MEDIA';

  const tags = [];
  const seen = new Set();

  listInokulasi.forEach(item => {
    if (!item) return;
    let rawCode = '';

    const noUnik = String(item.noUnik || '').trim();
    const parts = noUnik.split('-').filter(Boolean);
    if (parts.length >= 3) {
      rawCode = parts[1];
    } else if (item.agar) {
      rawCode = String(item.agar).trim();
    } else if (noUnik) {
      rawCode = noUnik;
    }

    const cleanCode = rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (cleanCode && !seen.has(cleanCode)) {
      seen.add(cleanCode);
      tags.push(cleanCode);
    }
  });

  return tags.length > 0 ? tags.join('+') : 'MEDIA';
}

function generateInokulasiBatchCode(mediaTag = 'MEDIA') {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.floor(100 + Math.random() * 900);
  const safeTag = String(mediaTag || 'MEDIA').replace(/[^a-zA-Z0-9+_-]/g, '').toUpperCase() || 'MEDIA';
  return `INOK-${ymd}-${hms}-${rand}-${safeTag}`;
}

function getCompletedInkubasiBatchSet() {
  const completed = new Set();
  if (Array.isArray(APP_STATE.completedInkubasiBatches)) {
    APP_STATE.completedInkubasiBatches.forEach(code => {
      if (code) completed.add(String(code).trim());
    });
  }
  if (Array.isArray(APP_STATE.listInkubasi)) {
    APP_STATE.listInkubasi.forEach(item => {
      if (item && item.batchCode) completed.add(String(item.batchCode).trim());
    });
  }
  return completed;
}

function renderInokulasiBatchDropdown() {
  const selectEl = document.getElementById('ink_kodeUnikInokulasi');
  if (!selectEl) return;

  const completedSet = getCompletedInkubasiBatchSet();
  const batches = Array.isArray(APP_STATE.inokulasiBatches)
    ? APP_STATE.inokulasiBatches.filter(b => b && b.kodeUnik && !completedSet.has(String(b.kodeUnik).trim()))
    : [];

  const currentVal = selectEl.value;
  selectEl.innerHTML = `<option value="">-- Pilih Kode Unik Inokulasi --</option>`;

  batches.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b.kodeUnik;
    const count = Array.isArray(b.komposits) ? b.komposits.length : 0;
    opt.textContent = `${b.kodeUnik} (${count} sampel)`;
    selectEl.appendChild(opt);
  });

  if (currentVal && batches.some(b => b.kodeUnik === currentVal)) {
    selectEl.value = currentVal;
  }
}

async function loadInokulasiBatches(showAlertOnEmpty = false) {
  if (!Array.isArray(APP_STATE.inokulasiBatches)) {
    APP_STATE.inokulasiBatches = [];
  }
  if (!Array.isArray(APP_STATE.completedInkubasiBatches)) {
    APP_STATE.completedInkubasiBatches = [];
  }

  const completedSet = getCompletedInkubasiBatchSet();
  const mergedMap = new Map();

  APP_STATE.inokulasiBatches.forEach(b => {
    if (b && b.kodeUnik && !completedSet.has(String(b.kodeUnik).trim())) {
      mergedMap.set(String(b.kodeUnik).trim(), {
        kodeUnik: String(b.kodeUnik).trim(),
        timestamp: b.timestamp || '',
        pic: b.pic || '',
        komposits: Array.isArray(b.komposits) ? [...new Set(b.komposits.map(k => String(k).trim()).filter(Boolean))] : []
      });
    }
  });

  if (CONFIG && CONFIG.GAS_URL) {
    try {
      const res = await fetch(`${CONFIG.GAS_URL}?action=getInokulasiBatches`);
      const data = await res.json();
      if (data && data.status === 'success' && Array.isArray(data.batches)) {
        data.batches.forEach(b => {
          const code = b && b.kodeUnik ? String(b.kodeUnik).trim() : '';
          if (!code || completedSet.has(code)) return;
          const komps = Array.isArray(b.komposits)
            ? [...new Set(b.komposits.map(k => String(k).trim()).filter(Boolean))]
            : [];
          if (komps.length > 0) {
            mergedMap.set(code, {
              kodeUnik: code,
              timestamp: b.timestamp || '',
              pic: b.pic || '',
              komposits: komps
            });
          }
        });
      }
    } catch (err) {
      console.warn('Gagal memuat batch inokulasi dari server:', err);
    }
  }

  APP_STATE.inokulasiBatches = Array.from(mergedMap.values());
  if (typeof savePersistedState === 'function') {
    savePersistedState();
  }
  renderInokulasiBatchDropdown();

  if (showAlertOnEmpty && APP_STATE.inokulasiBatches.length === 0) {
    alert('Belum ada kode unik inokulasi yang siap diinkubasi.');
  }
}

function applyInokulasiBatchToTable(kodeUnik) {
  const selectEl = document.getElementById('ink_kodeUnikInokulasi');
  if (!kodeUnik) return;

  const kodeInk = document.getElementById('ink_kode') ? document.getElementById('ink_kode').value : '';
  const suhuInk = document.getElementById('ink_suhu') ? document.getElementById('ink_suhu').value : '';

  if (!suhuInk) {
    alert('Isi Suhu Inkubator terlebih dahulu sebelum memilih Kode Unik Inokulasi!');
    if (selectEl) selectEl.value = '';
    return;
  }

  const batch = (APP_STATE.inokulasiBatches || []).find(b => String(b.kodeUnik).trim() === String(kodeUnik).trim());
  if (!batch || !Array.isArray(batch.komposits) || batch.komposits.length === 0) {
    alert('Data komposit untuk kode unik tersebut tidak ditemukan.');
    if (selectEl) selectEl.value = '';
    return;
  }

  if (!Array.isArray(APP_STATE.listInkubasi)) {
    APP_STATE.listInkubasi = [];
  }

  const now = Date.now();
  let addedCount = 0;

  batch.komposits.forEach(komp => {
    const cleanKomp = String(komp || '').trim();
    if (!cleanKomp) return;
    const alreadyInTable = APP_STATE.listInkubasi.some(
      row => String(row.komposit).trim() === cleanKomp && String(row.batchCode || '').trim() === String(kodeUnik).trim()
    );
    if (!alreadyInTable) {
      APP_STATE.listInkubasi.push({
        kode: kodeInk,
        suhu: suhuInk,
        komposit: cleanKomp,
        startTime: now,
        batchCode: String(kodeUnik).trim()
      });
      addedCount++;
    }
  });

  if (typeof savePersistedState === 'function') {
    savePersistedState();
  }
  renderAllTimers();

  if (addedCount > 0) {
    alert(`${addedCount} kode komposit dari ${kodeUnik} berhasil dimasukkan ke tabel Inkubasi.`);
  } else {
    alert(`Kode komposit dari ${kodeUnik} sudah ada di tabel Inkubasi.`);
  }
}

// Inisialisasi 5 baris sampel komposit & sinkronisasi timer saat load/refresh
window.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('ks_samplesContainer');
  if (container && container.children.length === 0) {
    for (let i = 1; i <= 5; i++) {
      container.innerHTML += `
        <div class="p-3 border rounded-lg bg-slate-50 grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label class="text-xs font-semibold text-slate-800">Sampel ${i} (No Material)</label>
            <div class="flex gap-1 mt-1">
              <input type="text" id="ks_mat_${i}" name="x_ks_mat_${i}_310" placeholder="Scan no material..." class="flex-1 border rounded px-2 py-1.5 text-sm bg-white" />
              <button type="button" onclick="openScanner('ks_mat_${i}')" class="bg-slate-800 text-white px-2.5 rounded text-xs">📷</button>
            </div>
            <input type="text" id="ks_mat_${i}" name="x_ks_mat_${i}_310" placeholder="Scan atau ketik no material..." class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white" />
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-800">Hasil Timbang ${i} (ESP32)</label>
            <div class="flex gap-1 mt-1">
              <input type="number" step="0.01" id="ks_berat_${i}" name="x_ks_wt_${i}_320" placeholder="0.00" class="flex-1 border rounded px-2 py-1.5 text-sm bg-white font-semibold" />
              <button type="button" onclick="fetchESP32('ks_berat_${i}')" class="bg-blue-700 text-white px-2.5 rounded text-xs">⚖️ ESP32</button>
            </div>
            <label class="text-xs font-semibold text-slate-800">Hasil Timbang ${i}</label>
            <input type="number" step="0.01" id="ks_berat_${i}" name="x_ks_wt_${i}_320" placeholder="0.00" class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white font-semibold" />
          </div>
        </div>`;
    }
  }

  if (typeof applyAntiAutofillAttributes === 'function') {
    applyAntiAutofillAttributes();
  }

  _ensureSterilAlatSessions();
  syncSterilAlatButtons();
  renderSterilAlatBatchInfo();
  renderInokulasiBatchDropdown();
  renderAllTimers();
  setInterval(renderAllTimers, 1000);
});

// Helper Umum
function formatDuration(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}m ${s}s`;
}

function formatJamMenit(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function buildNoUnikMedia(lot, kode) {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${lot}-${kode}-${dd}${mm}${yy}`;
}

async function postToSheet(sheetName, rows) {
  try {
    const res = await fetch(CONFIG.GAS_URL, {
      method: 'POST',
      body: JSON.stringify({ action: 'saveRecords', sheetName, rows })
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.error('Respons bukan JSON:', text);
      alert(`Respons server tidak valid saat menyimpan ke ${sheetName}. Cek console.`);
      return false;
    }

    alert(data.message || (data.status === 'success' ? 'Berhasil disimpan' : 'Gagal menyimpan'));
    return data.status === 'success';
  } catch (err) {
    console.error('Error postToSheet:', err);
    alert(`Gagal mengirim data ke ${sheetName}: ${err}`);
    return false;
  }
}

function updateMenuDashboard() {
  const picName = APP_STATE.currentPIC || 'PIC';
  const greetingEl = document.getElementById('menuGreeting');
  if (greetingEl) {
    greetingEl.innerText = `Hallo, ${picName}`;
  }

  const subGreeting = document.getElementById('subpageGreeting');
  if (subGreeting) {
    subGreeting.innerText = `Hallo, ${picName}`;
  }

  document.querySelectorAll('.subpage-pic-name').forEach(el => {
    el.innerText = APP_STATE.currentPIC || '-';
  });

  const autoclaveList = Array.isArray(APP_STATE.listSterilisasiAlat) ? APP_STATE.listSterilisasiAlat : [];
  const ovenList = Array.isArray(APP_STATE.listSterilisasiOven) ? APP_STATE.listSterilisasiOven : [];
  const sterilMediaList = Array.isArray(APP_STATE.listSterilisasiMedia) ? APP_STATE.listSterilisasiMedia : [];
  const inokList = Array.isArray(APP_STATE.listInokulasi) ? APP_STATE.listInokulasi : [];
  const inkList = Array.isArray(APP_STATE.listInkubasi) ? APP_STATE.listInkubasi : [];

  const totalAutoclavePcs = autoclaveList.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const totalOvenPcs = ovenList.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const totalAlatPcs = totalAutoclavePcs + totalOvenPcs;

  const badgeAlat = document.getElementById('badgeSterilAlat');
  if (badgeAlat) {
    if (totalAlatPcs > 0) {
      badgeAlat.innerText = totalAlatPcs;
      badgeAlat.classList.remove('hidden');
    } else {
      badgeAlat.classList.add('hidden');
    }
  }

  const runningItems = [];
  if (autoclaveList.length > 0) {
    runningItems.push(`Sterilisasi alat (Autoclave) : ${totalAutoclavePcs} pcs`);
  }
  if (ovenList.length > 0) {
    runningItems.push(`Sterilisasi alat (Oven) : ${totalOvenPcs} pcs`);
  }
  if (sterilMediaList.length > 0) {
    runningItems.push(`Sterilisasi media : ${sterilMediaList.length} item`);
  }
  if (inokList.length > 0) {
    runningItems.push(`Inokulasi : ${inokList.length} sampel`);
  }
  if (inkList.length > 0) {
    runningItems.push(`Inkubasi : ${inkList.length} sampel`);
  }

  const bellBadge = document.getElementById('menuBellBadge');
  if (bellBadge) {
    if (runningItems.length > 0) {
      bellBadge.innerText = runningItems.length;
      bellBadge.classList.remove('hidden');
    } else {
      bellBadge.classList.add('hidden');
    }
  }

  const subBellBadge = document.getElementById('subpageBellBadge');
  if (subBellBadge) {
    if (runningItems.length > 0) {
      subBellBadge.innerText = runningItems.length;
      subBellBadge.classList.remove('hidden');
    } else {
      subBellBadge.classList.add('hidden');
    }
  }

  const runningListEl = document.getElementById('menuRunningList');
  if (runningListEl) {
    if (runningItems.length > 0) {
      runningListEl.innerHTML = runningItems.map(txt => `<li>${txt}</li>`).join('');
    } else {
      runningListEl.innerHTML = `<li class="text-slate-400 font-normal list-none -ml-6">Tidak ada proses yang sedang berjalan</li>`;
    }
  }
}

function focusRunningBox() {
  const box = document.getElementById('menuRunningBox');
  if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function runQuickSearchMaterial() {
  const quickInput = document.getElementById('menuQuickSearchInput');
  const val = quickInput ? quickInput.value.trim() : '';
  if (!val) return alert('Masukkan atau scan No. Material terlebih dahulu!');

  showPage('pencarian');
  const targetInput = document.getElementById('search_noMaterial');
  if (targetInput) targetInput.value = val;
  if (typeof searchMaterialData === 'function') {
    searchMaterialData();
  }
}

function renderAllTimers() {
  const now = Date.now();
  _ensureSterilAlatSessions();

  const acCode = _saGetCode();
  const acSess = _saSess(acCode);
  const saBody = document.getElementById('sa_tableBody');
  if (saBody) {
    const rows = acSess.isRunning ? acSess.active : acSess.draft;
    saBody.innerHTML = (rows || []).map((item, idx) => {
      const mulaiText = acSess.isRunning ? formatJamMenit(item.startTime) : 'Draft';
      const durasiCell = acSess.isRunning
        ? `<span class="font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</span>`
        : `<button type="button" onclick="removeDraftSterilItem('autoclave', '${acCode}', ${idx})" class="px-2 py-0.5 rounded bg-red-100 text-red-700 text-xs font-bold">Hapus</button>`;
      return `
        <tr>
          <td class="p-2 border">${item.alat}</td>
          <td class="p-2 border text-center">${item.qty}</td>
          <td class="p-2 border text-center">${item.autoclave || acCode}</td>
          <td class="p-2 border text-center">${item.suhu}°C / ${item.tekanan}</td>
          <td class="p-2 border text-center font-mono text-xs">${mulaiText}</td>
          <td class="p-2 border text-center">${durasiCell}</td>
        </tr>`;
    }).join('');
  }

  const ovCode = _ovGetCode();
  const ovSess = _ovSess(ovCode);
  const ovBody = document.getElementById('ov_tableBody');
  if (ovBody) {
    const rows = ovSess.isRunning ? ovSess.active : ovSess.draft;
    ovBody.innerHTML = (rows || []).map((item, idx) => {
      const mulaiText = ovSess.isRunning ? formatJamMenit(item.startTime) : 'Draft';
      const durasiCell = ovSess.isRunning
        ? `<span class="font-mono font-bold text-amber-700">${formatDuration(now - item.startTime)}</span>`
        : `<button type="button" onclick="removeDraftSterilItem('oven', '${ovCode}', ${idx})" class="px-2 py-0.5 rounded bg-red-100 text-red-700 text-xs font-bold">Hapus</button>`;
      return `
        <tr>
          <td class="p-2 border">${item.alat}</td>
          <td class="p-2 border text-center">${item.qty}</td>
          <td class="p-2 border text-center">${item.oven || ovCode}</td>
          <td class="p-2 border text-center">${item.suhu}°C</td>
          <td class="p-2 border text-center font-mono text-xs">${mulaiText}</td>
          <td class="p-2 border text-center">${durasiCell}</td>
        </tr>`;
    }).join('');
  }

  const smBody = document.getElementById('sm_tableBody');
  if (smBody) {
    smBody.innerHTML = (APP_STATE.listSterilisasiMedia || []).map(item => `
      <tr>
        <td class="p-2 border font-mono">${item.noUnik}</td>
        <td class="p-2 border text-center">${item.autoclave}</td>
        <td class="p-2 border text-center">${item.suhu}°C / ${item.tekanan}</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</td>
      </tr>`).join('');
  }

  const inokBody = document.getElementById('inok_tableBody');
  if (inokBody) {
    inokBody.innerHTML = (APP_STATE.listInokulasi || []).map(item => `
      <tr>
        <td class="p-2 border font-mono">${item.komposit}</td>
        <td class="p-2 border font-mono">${item.noUnik}</td>
        <td class="p-2 border text-center">${item.pengenceran}</td>
        <td class="p-2 border">${item.agar}</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</td>
      </tr>`).join('');
  }

  const inkBody = document.getElementById('ink_tableBody');
  if (inkBody) {
    inkBody.innerHTML = (APP_STATE.listInkubasi || []).map(item => `
      <tr>
        <td class="p-2 border font-mono">${item.komposit}</td>
        <td class="p-2 border text-center">${item.kode}</td>
        <td class="p-2 border text-center">${item.suhu}°C</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</td>
      </tr>`).join('');
  }

  renderSterilUnitChips();
  updateMenuDashboard();
}

// Reset kolom input saat kembali ke Menu (tabel timer running tetap dipertahankan)
function resetDraftForms() {
  const quickSearch = document.getElementById('menuQuickSearchInput');
  if (quickSearch) quickSearch.value = '';

  const saSuhu = document.getElementById('sa_suhu');
  const saTekanan = document.getElementById('sa_tekanan');
  const saQty = document.getElementById('sa_qty');
  const saAutoclave = document.getElementById('sa_autoclave');
  const saAlat = document.getElementById('sa_alat');
  if (saSuhu) saSuhu.value = '';
  if (saTekanan) saTekanan.value = '';
  if (saQty) saQty.value = '';
  if (saAutoclave) saAutoclave.selectedIndex = 0;
  if (saAlat) saAlat.selectedIndex = 0;

  const ovKode = document.getElementById('ov_kode');
  const ovSuhu = document.getElementById('ov_suhu');
  const ovAlat = document.getElementById('ov_alat');
  const ovQty = document.getElementById('ov_qty');
  if (ovKode) ovKode.selectedIndex = 0;
  if (ovSuhu) ovSuhu.value = '';
  if (ovAlat) ovAlat.selectedIndex = 0;
  if (ovQty) ovQty.value = '';

  const ksKode = document.getElementById('ks_kodeKomposit');
  if (ksKode) ksKode.value = '';
  for (let i = 1; i <= 5; i++) {
    const mat = document.getElementById(`ks_mat_${i}`);
    const berat = document.getElementById(`ks_berat_${i}`);
    if (mat) mat.value = '';
    if (berat) berat.value = '';
  }

  const ssKode = document.getElementById('ss_kodeKomposit');
  const ssBerat = document.getElementById('ss_berat');
  if (ssKode) ssKode.value = '';
  if (ssBerat) ssBerat.value = '';

  const pmLot = document.getElementById('pm_lot');
  const pmKode = document.getElementById('pm_kode');
  const pmBerat = document.getElementById('pm_berat');
  const qrBox = document.getElementById('qrResultBox');
  const qrCanvas = document.getElementById('qrcodeCanvas');
  if (pmLot) pmLot.value = '';
  if (pmKode) pmKode.value = '';
  if (pmBerat) pmBerat.value = '';
  if (qrBox) qrBox.classList.add('hidden');
  if (qrCanvas) qrCanvas.innerHTML = '';

  const plAq = document.getElementById('pl_aquades');
  const plLot = document.getElementById('pl_lot');
  const plKode = document.getElementById('pl_kode');
  const plVol = document.getElementById('pl_volume');
  if (plAq) plAq.value = '';
  if (plLot) plLot.value = '';
  if (plKode) plKode.value = '';
  if (plVol) plVol.value = '';

  const smSuhu = document.getElementById('sm_suhu');
  const smTekanan = document.getElementById('sm_tekanan');
  const smNoUnik = document.getElementById('sm_noUnik');
  const smAutoclave = document.getElementById('sm_autoclave');
  if (smSuhu) smSuhu.value = '';
  if (smTekanan) smTekanan.value = '';
  if (smNoUnik) smNoUnik.value = '';
  if (smAutoclave) smAutoclave.selectedIndex = 0;

  const phNoUnik = document.getElementById('ph_noUnik');
  const phHasil = document.getElementById('ph_hasil');
  if (phNoUnik) phNoUnik.value = '';
  if (phHasil) phHasil.value = '';

  const inokNoUnik = document.getElementById('inok_noUnik');
  const inokPengenceran = document.getElementById('inok_pengenceran');
  const inokAgar = document.getElementById('inok_agar');
  const inokKomposit = document.getElementById('inok_komposit');
  if (inokNoUnik) inokNoUnik.value = '';
  if (inokPengenceran) inokPengenceran.selectedIndex = 0;
  if (inokAgar) inokAgar.value = '';
  if (inokKomposit) inokKomposit.value = '';

  const inkBatchSelect = document.getElementById('ink_kodeUnikInokulasi');
  const inkKode = document.getElementById('ink_kode');
  const inkSuhu = document.getElementById('ink_suhu');
  const inkKomposit = document.getElementById('ink_komposit');
  if (inkBatchSelect) inkBatchSelect.value = '';
  if (inkKode) inkKode.selectedIndex = 0;
  if (inkSuhu) inkSuhu.value = '';
  if (inkKomposit) inkKomposit.value = '';

  const searchInput = document.getElementById('search_noMaterial');
  const searchResult = document.getElementById('searchResultContainer');
  if (searchInput) searchInput.value = '';
  if (searchResult) searchResult.innerHTML = '';

  syncSterilAlatButtons();
  renderSterilAlatBatchInfo();
  updateMenuDashboard();
}

// 1a. Sterilisasi Alat — Autoclave (Per Unit)
function addSterilisasiAlat() {
  const autoclave = _saGetCode();
  const sess = _saSess(autoclave);
  if (sess.isRunning) return alert(`Timer ${autoclave} sedang berjalan.`);

  const alat = document.getElementById('sa_alat').value;
  const qty = document.getElementById('sa_qty').value;
  const suhu = document.getElementById('sa_suhu').value;
  const tekanan = document.getElementById('sa_tekanan').value;
  if (!qty || !suhu || !tekanan) return alert("Lengkapi suhu, tekanan, dan jumlah alat!");

  sess.draft.push({ alat, qty, autoclave, suhu, tekanan });
  _saSafePersist();
  document.getElementById('sa_qty').value = '';
  syncSterilAlatButtons();
  renderAllTimers();
}

async function toggleTimerSterilisasiAlat(targetCode = null) {
  const code = targetCode || _saGetCode();
  const sess = _saSess(code);

  if (!sess.isRunning) {
    if (!sess.draft.length) return alert(`Tambahkan minimal 1 alat untuk ${code} dulu!`);
    const now = Date.now();
    sess.active = sess.draft.map(it => ({ ...it, autoclave: code, startTime: now }));
    sess.draft = [];
    sess.isRunning = true;
    APP_STATE.listSterilisasiAlat = sess.active;
    _saSafePersist();
    syncSterilAlatButtons();
    renderAllTimers();
    return;
  }
  await stopAndSaveSterilisasiAlat(code);
}

async function stopAndSaveSterilisasiAlat(targetCode = null) {
  const code = targetCode || _saGetCode();
  const sess = _saSess(code);
  const list = sess.active && sess.active.length ? sess.active : APP_STATE.listSterilisasiAlat;
  if (!list || list.length === 0) {
    return alert(`Belum ada alat di tabel ${code}!`);
  }
  const now = Date.now();
  const ts = new Date().toLocaleString('id-ID');
  const { rows, generatedCodes } = buildRowsGroupedByTool(
    list,
    'autoclave',
    now,
    ts,
    APP_STATE.currentPIC
  );

  if (await postToSheet('Sterilisasi_Alat', rows)) {
    const batchInfo = {
      kodeBatch: generatedCodes.join(' | '),
      timestamp: ts,
      pic: APP_STATE.currentPIC || ''
    };
    APP_STATE.lastAutoclaveBatch = batchInfo;
    sess.lastBatch = batchInfo;
    sess.active = [];
    sess.isRunning = false;
    APP_STATE.listSterilisasiAlat = [];
    _saSafePersist();
    syncSterilAlatButtons();
    renderAllTimers();
    if (typeof renderSterilAlatBatchInfo === 'function') renderSterilAlatBatchInfo();
  }
}

// 1b. Sterilisasi Alat — Oven (Per Unit Paralel)
function addSterilisasiOven() {
  const oven = _ovGetCode();
  const sess = _ovSess(oven);
  if (sess.isRunning) return alert(`Timer ${oven} sedang berjalan.`);

  const alat = document.getElementById('ov_alat').value;
  const qty = document.getElementById('ov_qty').value;
  const suhu = document.getElementById('ov_suhu').value;
  if (!qty || !suhu) return alert("Lengkapi suhu dan jumlah alat untuk Oven!");

  sess.draft.push({ alat, qty, oven, suhu });
  _saSafePersist();
  document.getElementById('ov_qty').value = '';
  syncSterilAlatButtons();
  renderAllTimers();
}

async function toggleTimerSterilisasiOven(targetCode = null) {
  const code = targetCode || _ovGetCode();
  const sess = _ovSess(code);

  if (!sess.isRunning) {
    if (!sess.draft.length) return alert(`Tambahkan minimal 1 alat untuk ${code} dulu!`);
    const now = Date.now();
    sess.active = sess.draft.map(it => ({ ...it, oven: code, startTime: now }));
    sess.draft = [];
    sess.isRunning = true;
    APP_STATE.listSterilisasiOven = sess.active;
    _saSafePersist();
    syncSterilAlatButtons();
    renderAllTimers();
    return;
  }
  await stopAndSaveSterilisasiOven(code);
}

async function stopAndSaveSterilisasiOven(targetCode = null) {
  const code = targetCode || _ovGetCode();
  const sess = _ovSess(code);
  const list = sess.active && sess.active.length ? sess.active : APP_STATE.listSterilisasiOven;
  if (!list || list.length === 0) {
    return alert(`Belum ada alat di tabel ${code}!`);
  }
  const now = Date.now();
  const ts = new Date().toLocaleString('id-ID');
  const { rows, generatedCodes } = buildRowsGroupedByTool(
    list,
    'oven',
    now,
    ts,
    APP_STATE.currentPIC
  );

  if (await postToSheet('Sterilisasi_Alat', rows)) {
    const batchInfo = {
      kodeBatch: generatedCodes.join(' | '),
      timestamp: ts,
      pic: APP_STATE.currentPIC || ''
    };
    APP_STATE.lastOvenBatch = batchInfo;
    sess.lastBatch = batchInfo;
    sess.active = [];
    sess.isRunning = false;
    APP_STATE.listSterilisasiOven = [];
    _saSafePersist();
    syncSterilAlatButtons();
    renderAllTimers();
    if (typeof renderSterilAlatBatchInfo === 'function') renderSterilAlatBatchInfo();
  }
}

// 2. Komposit Sampel
async function saveKompositSampel() {
  const kode = document.getElementById('ks_kodeKomposit').value.trim();
  if (!kode) return alert("Kode Komposit wajib diisi!");
  const ts = new Date().toLocaleString('id-ID');
  const rows = [];
  for (let i = 1; i <= 5; i++) {
    const mat = document.getElementById(`ks_mat_${i}`).value.trim();
    const berat = document.getElementById(`ks_berat_${i}`).value;
    if (mat) rows.push([ts, APP_STATE.currentPIC, kode, mat, berat || 0]);
  }
  if (rows.length ===
