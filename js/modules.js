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
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`; const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.floor(100 + Math.random() * 900) + (indexOffset % 10);
  const alatTag = sanitizeCodePart(alatName, 'ALAT');
  const unitTag = sanitizeCodePart(unitCode, prefix);
  return `${prefix}-${ymd}-${hms}-${rand}-${alatTag}-${unitTag}`;
}

function buildRowsGroupedByTool(listItems, mode, nowMs, timestampStr, picName) {
  const batchMap = new Map();
  const generatedCodes = [];

  listItems.forEach((item, idx) => {
    const toolKey = String(item.alat || '').trim().toLowerCase() || `alat_${idx}`; if (!batchMap.has(toolKey)) { const unitVal = mode === 'oven' ? item.oven : item.autoclave; const code = buildUniqueToolBatchCode( mode === 'oven' ? 'OV' : 'AC', item.alat, unitVal, batchMap.size ); batchMap.set(toolKey, { alat: item.alat \vert{}\vert{} '-', kodeUnik: code }); generatedCodes.push(`${item.alat || '-'}: ${code}`); } });  const rows = listItems.map((item, idx) => { const toolKey = String(item.alat \vert{}\vert{} '').trim().toLowerCase() \vert{}\vert{} `alat_${idx}`;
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

function persistSterilStateSafe() {
  if (typeof savePersistedState === 'function') {
    try {
      savePersistedState();
    } catch (err) {
      console.warn('Gagal menyimpan state:', err);
    }
  }
}

// Helper Sesi Sterilisasi Alat per Unit (AC001/AC002/AC003 & OV001/OV002)
function getSelectedAutoclaveCode() {
  const el = document.getElementById('sa_autoclave');
  return (el && el.value ? String(el.value).trim() : '') || 'AC001';
}

function getSelectedOvenCode() {
  const el = document.getElementById('ov_kode');
  return (el && el.value ? String(el.value).trim() : '') || 'OV001';
}

function ensureSterilAlatState() {
  if (!APP_STATE.autoclaveSessions || typeof APP_STATE.autoclaveSessions !== 'object') {
    APP_STATE.autoclaveSessions = {};
  }
  if (!APP_STATE.ovenSessions || typeof APP_STATE.ovenSessions !== 'object') {
    APP_STATE.ovenSessions = {};
  }

  ['AC001', 'AC002', 'AC003'].forEach(code => {
    if (!APP_STATE.autoclaveSessions[code]) {
      APP_STATE.autoclaveSessions[code] = { draft: [], active: [], isRunning: false, lastBatch: null };
    }
  });

  ['OV001', 'OV002'].forEach(code => {
    if (!APP_STATE.ovenSessions[code]) {
      APP_STATE.ovenSessions[code] = { draft: [], active: [], isRunning: false, lastBatch: null };
    }
  });

  // Migrasi ringan jika masih ada data lama di array global
  if (Array.isArray(APP_STATE.listSterilisasiAlat) && APP_STATE.listSterilisasiAlat.length > 0) {
    APP_STATE.listSterilisasiAlat.forEach(item => {
      const code = String(item.autoclave || 'AC001').trim();
      const sess = getAutoclaveSession(code);
      sess.active.push({ ...item, autoclave: code });
      sess.isRunning = true;
    });
    APP_STATE.listSterilisasiAlat = [];
  }

  if (Array.isArray(APP_STATE.listSterilisasiOven) && APP_STATE.listSterilisasiOven.length > 0) {
    APP_STATE.listSterilisasiOven.forEach(item => {
      const code = String(item.oven || 'OV001').trim();
      const sess = getOvenSession(code);
      sess.active.push({ ...item, oven: code });
      sess.isRunning = true;
    });
    APP_STATE.listSterilisasiOven = [];
  }
}

function getAutoclaveSession(code) {
  ensureSterilAlatState();
  const key = String(code || 'AC001').trim();
  if (!APP_STATE.autoclaveSessions[key]) {
    APP_STATE.autoclaveSessions[key] = { draft: [], active: [], isRunning: false, lastBatch: null };
  }
  return APP_STATE.autoclaveSessions[key];
}

function getOvenSession(code) {
  ensureSterilAlatState();
  const key = String(code || 'OV001').trim();
  if (!APP_STATE.ovenSessions[key]) {
    APP_STATE.ovenSessions[key] = { draft: [], active: [], isRunning: false, lastBatch: null };
  }
  return APP_STATE.ovenSessions[key];
}

function getAllActiveAutoclaveItems() {
  ensureSterilAlatState();
  const items = [];
  Object.entries(APP_STATE.autoclaveSessions).forEach(([code, sess]) => {
    (sess.active || []).forEach(item => items.push({ ...item, autoclave: item.autoclave || code }));
  });
  return items;
}

function getAllActiveOvenItems() {
  ensureSterilAlatState();
  const items = [];
  Object.entries(APP_STATE.ovenSessions).forEach(([code, sess]) => {
    (sess.active || []).forEach(item => items.push({ ...item, oven: item.oven || code }));
  });
  return items;
}

function selectSterilUnit(mode, code) {
  if (mode === 'oven') {
    const sel = document.getElementById('ov_kode');
    if (sel) sel.value = code;
  } else {
    const sel = document.getElementById('sa_autoclave');
    if (sel) sel.value = code;
  }
  syncSterilAlatButtons();
  renderAllTimers();
  renderSterilAlatBatchInfo();
}

function renderSterilUnitChips() {
  ensureSterilAlatState();

  const acBar = document.getElementById('sa_unitStatusBar');
  if (acBar) {
    const activeCode = getSelectedAutoclaveCode();
    acBar.innerHTML = Object.keys(APP_STATE.autoclaveSessions).map(code => {
      const sess = APP_STATE.autoclaveSessions[code];
      const isSelected = code === activeCode;
      const statusText = sess.isRunning
        ? `Running (${sess.active.length})` : (sess.draft.length > 0 ? `Draft (${sess.draft.length})` : 'Idle');
      const badgeClass = sess.isRunning
        ? 'bg-red-100 text-red-700 border-red-300'
        : (sess.draft.length > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200');
      const ringClass = isSelected ? 'ring-2 ring-[#2d275c]' : '';
      return `
        <button type="button" onclick="selectSterilUnit('autoclave', '${code}')" class="px-3 py-1 rounded-full border text-xs font-bold transition ${badgeClass}${ringClass}">
          ${code}:${statusText}
        </button>`;
    }).join('');
  }

  const ovBar = document.getElementById('ov_unitStatusBar');
  if (ovBar) {
    const activeCode = getSelectedOvenCode();
    ovBar.innerHTML = Object.keys(APP_STATE.ovenSessions).map(code => {
      const sess = APP_STATE.ovenSessions[code];
      const isSelected = code === activeCode;
      const statusText = sess.isRunning
        ? `Running (${sess.active.length})` : (sess.draft.length > 0 ? `Draft (${sess.draft.length})` : 'Idle');
      const badgeClass = sess.isRunning
        ? 'bg-red-100 text-red-700 border-red-300'
        : (sess.draft.length > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200');
      const ringClass = isSelected ? 'ring-2 ring-[#2d275c]' : '';
      return `
        <button type="button" onclick="selectSterilUnit('oven', '${code}')" class="px-3 py-1 rounded-full border text-xs font-bold transition ${badgeClass}${ringClass}">
          ${code}:${statusText}
        </button>`;
    }).join('');
  }
}

function syncSterilAlatButtons() {
  ensureSterilAlatState();

  const acCode = getSelectedAutoclaveCode();
  const acSess = getAutoclaveSession(acCode);
  const saBtn = document.getElementById('sa_toggleTimerBtn');
  const saAdd = document.getElementById('sa_addBtn');
  if (saBtn) {
    if (acSess.isRunning) {
      saBtn.textContent = `Stop Timer (${acCode})`;
      saBtn.className = 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition';
    } else {
      saBtn.textContent = `Mulai Timer (${acCode})`;
      saBtn.className = 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
    }
  }
  if (saAdd) saAdd.disabled = acSess.isRunning;

  const ovCode = getSelectedOvenCode();
  const ovSess = getOvenSession(ovCode);
  const ovBtn = document.getElementById('ov_toggleTimerBtn');
  const ovAdd = document.getElementById('ov_addBtn');
  if (ovBtn) {
    if (ovSess.isRunning) {
      ovBtn.textContent = `Stop Timer (${ovCode})`;
      ovBtn.className = 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition';
    } else {
      ovBtn.textContent = `Mulai Timer (${ovCode})`;
      ovBtn.className = 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
    }
  }
  if (ovAdd) ovAdd.disabled = ovSess.isRunning;

  renderSterilUnitChips();
}

function renderSterilAlatBatchInfo() {
  const acCode = getSelectedAutoclaveCode();
  const acSess = getAutoclaveSession(acCode);
  const acEl = document.getElementById('sa_lastBatchCode');
  if (acEl) {
    acEl.innerText = (acSess.lastBatch && acSess.lastBatch.kodeBatch)
      || (APP_STATE.lastAutoclaveBatch && APP_STATE.lastAutoclaveBatch.kodeBatch)
      || '-';
  }

  const ovCode = getSelectedOvenCode();
  const ovSess = getOvenSession(ovCode);
  const ovEl = document.getElementById('ov_lastBatchCode');
  if (ovEl) {
    ovEl.innerText = (ovSess.lastBatch && ovSess.lastBatch.kodeBatch)
      || (APP_STATE.lastOvenBatch && APP_STATE.lastOvenBatch.kodeBatch)
      || '-';
  }
}

function removeDraftSterilItem(mode, code, index) {
  if (mode === 'oven') {
    const sess = getOvenSession(code);
    if (sess.isRunning) return;
    sess.draft.splice(index, 1);
  } else {
    const sess = getAutoclaveSession(code);
    if (sess.isRunning) return;
    sess.draft.splice(index, 1);
  }
  persistSterilStateSafe();
  renderAllTimers();
  syncSterilAlatButtons();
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
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`; const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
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
    opt.textContent = `${b.kodeUnik} (${count} sampel)`; selectEl.appendChild(opt); });  if (currentVal && batches.some(b => b.kodeUnik === currentVal)) { selectEl.value = currentVal; } }  async function loadInokulasiBatches(showAlertOnEmpty = false) { if (!Array.isArray(APP_STATE.inokulasiBatches)) { APP_STATE.inokulasiBatches = []; } if (!Array.isArray(APP_STATE.completedInkubasiBatches)) { APP_STATE.completedInkubasiBatches = []; }  const completedSet = getCompletedInkubasiBatchSet(); const mergedMap = new Map();  APP_STATE.inokulasiBatches.forEach(b => { if (b && b.kodeUnik && !completedSet.has(String(b.kodeUnik).trim())) { mergedMap.set(String(b.kodeUnik).trim(), { kodeUnik: String(b.kodeUnik).trim(), timestamp: b.timestamp \vert{}\vert{} '', pic: b.pic \vert{}\vert{} '', komposits: Array.isArray(b.komposits) ? [...new Set(b.komposits.map(k => String(k).trim()).filter(Boolean))] : [] }); } });  if (CONFIG && CONFIG.GAS_URL) { try { const res = await fetch(`${CONFIG.GAS_URL}?action=getInokulasiBatches`);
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
  persistSterilStateSafe();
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

  persistSterilStateSafe();
  renderAllTimers();

  if (addedCount > 0) {
    alert(`${addedCount} kode komposit dari${kodeUnik} berhasil dimasukkan ke tabel Inkubasi.`);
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
            <input type="text" id="ks_mat_${i}" name="x_ks_mat_${i}_310" placeholder="Scan atau ketik no material..." class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white" />
          </div>
          <div>
            <label class="text-xs font-semibold
