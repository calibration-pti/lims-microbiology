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
// Cek
function _saPersist() {
if (typeof savePersistedState === 'function') savePersistedState();
}

function _saMap() {
  if (!APP_STATE._saUnits || typeof APP_STATE._saUnits !== 'object') {
    APP_STATE._saUnits = {
      AC001: { draft: [], active: [], isRunning: false, lastBatch: null },
      AC002: { draft: [], active: [], isRunning: false, lastBatch: null },
      AC003: { draft: [], active: [], isRunning: false, lastBatch: null }
    };
  }
  return APP_STATE._saUnits;
}

function _ovMap() {
  if (!APP_STATE._ovUnits || typeof APP_STATE._ovUnits !== 'object') {
    APP_STATE._ovUnits = {
      OV001: { draft: [], active: [], isRunning: false, lastBatch: null },
      OV002: { draft: [], active: [], isRunning: false, lastBatch: null }
    };
  }
  return APP_STATE._ovUnits;
}

function _saSess(code) {
  const k = String(code || 'AC001').trim().toUpperCase();
  const map = _saMap();
  if (!map[k]) map[k] = { draft: [], active: [], isRunning: false, lastBatch: null };
  return map[k];
}

function _ovSess(code) {
  const k = String(code || 'OV001').trim().toUpperCase();
  const map = _ovMap();
  if (!map[k]) map[k] = { draft: [], active: [], isRunning: false, lastBatch: null };
  return map[k];
}

function _syncActiveSterilLists() {
  const acMap = _saMap();
  APP_STATE.listSterilisasiAlat = Object.entries(acMap).flatMap(([code, s]) => {
    if (!s || !s.isRunning || !Array.isArray(s.active)) return [];
    const unit = String(code || 'AC001').trim().toUpperCase();
    return s.active.map(it => ({ ...it, autoclave: it.autoclave || unit }));
  });

  const ovMap = _ovMap();
  APP_STATE.listSterilisasiOven = Object.entries(ovMap).flatMap(([code, s]) => {
    if (!s || !s.isRunning || !Array.isArray(s.active)) return [];
    const unit = String(code || 'OV001').trim().toUpperCase();
    return s.active.map(it => ({ ...it, oven: it.oven || unit }));
  });
}

function _restoreSterilUnitsFromState() {
  const state = typeof APP_STATE !== 'undefined' ? APP_STATE : window.APP_STATE;
  if (!state) return;

  if (!state._saUnits || typeof state._saUnits !== 'object') {
    state._saUnits = {
      AC001: { draft: [], active: [], isRunning: false, lastBatch: null },
      AC002: { draft: [], active: [], isRunning: false, lastBatch: null },
      AC003: { draft: [], active: [], isRunning: false, lastBatch: null }
    };
  }
  if (!state._ovUnits || typeof state._ovUnits !== 'object') {
    state._ovUnits = {
      OV001: { draft: [], active: [], isRunning: false, lastBatch: null },
      OV002: { draft: [], active: [], isRunning: false, lastBatch: null }
    };
  }

  const listSA = Array.isArray(state.listSterilisasiAlat) ? state.listSterilisasiAlat : [];
  if (listSA.length > 0) {
    const groupedSA = {};
    listSA.forEach(it => {
      if (!it) return;
      const code = String(it.autoclave || 'AC001').trim().toUpperCase();
      if (!groupedSA[code]) groupedSA[code] = [];
      groupedSA[code].push({ ...it, autoclave: code });
    });
    Object.entries(groupedSA).forEach(([code, items]) => {
      const s = _saSess(code);
      if (!s.isRunning || !Array.isArray(s.active) || s.active.length === 0) {
        s.active = items;
        s.isRunning = true;
      }
    });
  }

  const listOV = Array.isArray(state.listSterilisasiOven) ? state.listSterilisasiOven : [];
  if (listOV.length > 0) {
    const groupedOV = {};
    listOV.forEach(it => {
      if (!it) return;
      const code = String(it.oven || 'OV001').trim().toUpperCase();
      if (!groupedOV[code]) groupedOV[code] = [];
      groupedOV[code].push({ ...it, oven: code });
    });
    Object.entries(groupedOV).forEach(([code, items]) => {
      const s = _ovSess(code);
      if (!s.isRunning || !Array.isArray(s.active) || s.active.length === 0) {
        s.active = items;
        s.isRunning = true;
      }
    });
  }

  _syncActiveSterilLists();
}

function removeDraftSterilItem(mode, code, idx) {
const sess = mode === 'oven' ? _ovSess(code) : _saSess(code);
if (sess.isRunning) return;
sess.draft.splice(idx, 1);
_saPersist();
renderAllTimers();
}

//Fungsi 10 karakter
function bindCompositeScannerInput(inputId = 'scan_komposit', maxLen = 10) {
  const el = document.getElementById(inputId);
  if (!el || el.dataset.hidBound === '1') return;
  el.dataset.hidBound = '1';

  let scanTimer = null;

  el.addEventListener('input', () => {
    // Bersihkan spasi/newline bawaan scanner HID
    let val = el.value.replace(/[\r\n]/g, '').trim();

    if (val.length > maxLen) {
      val = val.slice(0, maxLen); // potong ke 10 karakter
      el.value = val;
    }

    // Opsional: tunggu jeda singkat (misal 80ms) setelah burst ketikan HID selesai
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      if (val.length === maxLen && typeof handleCompositeScan === 'function') {
        handleCompositeScan(val);
      }
    }, 80);
  });
}

//Helper toleransi pH media
const MEDIA_PH_SPECS = {
  TSA:        { min: 7.1, max: 7.5, label: '7,1 - 7,5' },
  SDA:        { min: 5.4, max: 5.8, label: '5,4 - 5,8' },
  CA:         { min: 7.0, max: 7.4, label: '7,0 - 7,4' },
  MSA:        { min: 7.2, max: 7.6, label: '7,2 - 7,6' },
  MCA:        { min: 6.9, max: 7.3, label: '6,9 - 7,3' },
  SCDLP20:    { min: 7.1, max: 7.5, label: '7,1 - 7,5' },
  'EUGON LT': { min: 6.8, max: 7.2, label: '6,8 - 7,2' }
};

function _normalizeMediaKey(name) {
  return String(name || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function getMediaPhSpec(name) {
  const key = _normalizeMediaKey(name);
  if (!key || key === 'OTHER') return null;
  if (MEDIA_PH_SPECS[key]) return { key, ...MEDIA_PH_SPECS[key] };

  const foundKey = Object.keys(MEDIA_PH_SPECS).find(k => key.includes(k));
  return foundKey ? { key: foundKey, ...MEDIA_PH_SPECS[foundKey] } : null;
}

function evaluateMediaPh(mediaName, actualPhRaw) {
  const spec = getMediaPhSpec(mediaName);
  const normalized = String(actualPhRaw ?? '').replace(',', '.').trim();
  const actual = normalized === '' ? NaN : Number(normalized);

  if (!spec) {
    return {
      spec: null,
      specText: '-',
      actual: Number.isFinite(actual) ? actual : null,
      status: Number.isFinite(actual) ? 'NO_SPEC' : 'PENDING'
    };
  }

  if (!Number.isFinite(actual)) {
    return { spec, specText: spec.label, actual: null, status: 'PENDING' };
  }

  const ok = actual >= spec.min && actual <= spec.max;
  return { spec, specText: spec.label, actual, status: ok ? 'OK' : 'OOS' };
}

function _getSelectedPhMediaName() {
  const typeEl = document.getElementById('ph_media_type');
  const customWrap = document.getElementById('ph_media_custom_wrap');
  const customEl = document.getElementById('ph_media_custom');
  const legacyEl = document.getElementById('ph_media');

  if (typeEl) {
    const val = String(typeEl.value || '').trim();
    if (val === 'OTHER') {
      if (customWrap) customWrap.classList.remove('hidden');
      return String(customEl?.value || '').trim() || 'OTHER';
    }
    if (customWrap) customWrap.classList.add('hidden');
    return val;
  }

  return String(legacyEl?.value || '').trim();
}

function syncCekPhSpecUI() {
  const phEl = document.getElementById('ph_hasil');
  const specEl = document.getElementById('ph_spec_info');
  const badgeEl = document.getElementById('ph_status_badge');
  if (!phEl) return;

  const mediaName = _getSelectedPhMediaName();
  const res = evaluateMediaPh(mediaName, phEl.value);

  if (specEl) {
  const mediaLabel = res.spec?.key || mediaName || '-';
  specEl.textContent = res.spec
    ? `Toleransi (${mediaLabel}): ${res.specText}`
    : 'Toleransi: tidak terdaftar';
}

  if (!badgeEl) return;
  if (res.status === 'OK') {
    badgeEl.textContent = 'MEMENUHI (OK)';
    badgeEl.className = 'px-2 py-0.5 text-xs rounded bg-emerald-100 text-emerald-700 font-semibold';
  } else if (res.status === 'OOS') {
    badgeEl.textContent = 'TIDAK MEMENUHI (OOS)';
    badgeEl.className = 'px-2 py-0.5 text-xs rounded bg-rose-100 text-rose-700 font-semibold';
  } else if (res.status === 'NO_SPEC') {
    badgeEl.textContent = 'CEK MANUAL';
    badgeEl.className = 'px-2 py-0.5 text-xs rounded bg-amber-100 text-amber-700 font-semibold';
  } else {
    badgeEl.textContent = '-';
    badgeEl.className = 'px-2 py-0.5 text-xs rounded bg-slate-100 text-slate-500';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  ['ph_media_type', 'ph_media_custom', 'ph_media', 'ph_hasil'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', syncCekPhSpecUI);
    el.addEventListener('input', syncCekPhSpecUI);
  });
  syncCekPhSpecUI();
});


// Helper syncrone tombol
function syncSterilAlatButtons() {
  const acCode = (document.getElementById('sa_autoclave')?.value || 'AC001').trim();
  const acSess = _saSess(acCode);
  const saBtn = document.getElementById('sa_toggleTimerBtn');
  const saAdd = document.getElementById('sa_addBtn');
  if (saBtn) {
    saBtn.textContent = acSess.isRunning ? `Stop Timer (${acCode})` : `Mulai Timer (${acCode})`;
    saBtn.className = acSess.isRunning
      ? 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition'
      : 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
  }
  if (saAdd) saAdd.disabled = !!acSess.isRunning;

  const ovCode = (document.getElementById('ov_kode')?.value || 'OV001').trim();
  const ovSess = _ovSess(ovCode);
  const ovBtn = document.getElementById('ov_toggleTimerBtn');
  const ovAdd = document.getElementById('ov_addBtn');
  if (ovBtn) {
    ovBtn.textContent = ovSess.isRunning ? `Stop Timer (${ovCode})` : `Mulai Timer (${ovCode})`;
    ovBtn.className = ovSess.isRunning
      ? 'flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm sm:text-base font-bold transition'
      : 'flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-bold transition';
  }
  if (ovAdd) ovAdd.disabled = !!ovSess.isRunning;
}

function renderSterilAlatBatchInfo() {
  const acCode = String(document.getElementById('sa_autoclave')?.value || 'AC001').trim().toUpperCase();
  const ovCode = String(document.getElementById('ov_kode')?.value || 'OV001').trim().toUpperCase();

  const acSess = typeof _saSess === 'function' ? _saSess(acCode) : null;
  const ovSess = typeof _ovSess === 'function' ? _ovSess(ovCode) : null;

  const acInfoEl = document.getElementById('sa_lastBatchInfo');
  if (acInfoEl) {
    const info = acSess?.lastBatch || APP_STATE?.lastAutoclaveBatch;
    acInfoEl.textContent = info
      ? `Batch terakhir (${acCode}): ${info.kodeBatch} (${info.timestamp})`
      : '';
  }

  const ovInfoEl = document.getElementById('ov_lastBatchInfo');
  if (ovInfoEl) {
    const info = ovSess?.lastBatch || APP_STATE?.lastOvenBatch;
    ovInfoEl.textContent = info
      ? `Batch terakhir (${ovCode}): ${info.kodeBatch} (${info.timestamp})`
      : '';
  }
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
  ensureInkubasiBatchState();

  const selectEl = document.getElementById('ink_kodeUnikInokulasi');
  if (!kodeUnik) return;

  const inkBatch = APP_STATE.inkubasiBatch;
  const kodeInk = document.getElementById('ink_kode')
    ? document.getElementById('ink_kode').value
    : inkBatch.kode;
  const suhuInk = document.getElementById('ink_suhu')
    ? document.getElementById('ink_suhu').value
    : inkBatch.suhu;

  if (!suhuInk) {
    alert('Isi Suhu Inkubator terlebih dahulu sebelum memilih Kode Unik Inokulasi!');
    if (selectEl) selectEl.value = '';
    return;
  }

  const batch = (APP_STATE.inokulasiBatches || []).find(
    b => String(b.kodeUnik || '').trim() === String(kodeUnik).trim()
  );
  if (!batch || !Array.isArray(batch.komposits) || batch.komposits.length === 0) {
    alert('Data komposit untuk kode unik tersebut tidak ditemukan.');
    if (selectEl) selectEl.value = '';
    return;
  }

  if (!Array.isArray(APP_STATE.listInkubasi)) {
    APP_STATE.listInkubasi = [];
  }

  if (!inkBatch.running && APP_STATE.listInkubasi.length === 0) {
    inkBatch.kode = String(kodeInk || '').trim();
    inkBatch.suhu = String(suhuInk || '').trim();
  }

  const cleanBatchCode = String(kodeUnik).trim();
  let addedCount = 0;

  batch.komposits.forEach(komp => {
    const cleanKomp = normalizeInkubasiCode(komp) || String(komp || '').trim();
    if (!cleanKomp) return;

    const alreadyInTable = APP_STATE.listInkubasi.some(
      row =>
        String(row.komposit || '').trim().toUpperCase() === cleanKomp.toUpperCase() &&
        String(row.batchCode || '').trim() === cleanBatchCode
    );

    if (!alreadyInTable) {
      APP_STATE.listInkubasi.push({
        kode: inkBatch.kode || kodeInk,
        suhu: inkBatch.suhu || suhuInk,
        komposit: cleanKomp,
        batchCode: cleanBatchCode
      });
      addedCount++;
    }
  });

  if (typeof savePersistedState === 'function') {
    savePersistedState();
  }
  saveInkubasiBatchState();

  renderInkubasiBatchUI();
  if (typeof renderAllTimers === 'function') {
    renderAllTimers();
  }

  if (addedCount > 0) {
    alert(`${addedCount} kode komposit dari ${cleanBatchCode} berhasil dimasukkan ke tabel Inkubasi.`);
  } else {
    alert(`Kode komposit dari ${cleanBatchCode} sudah ada di tabel Inkubasi.`);
  }
}

// Inisialisasi 5 baris sampel komposit & sinkronisasi timer saat load/refresh
// Inisialisasi 5 baris sampel komposit & sinkronisasi timer saat load/refresh
window.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('ks_samplesContainer');
  if (container && container.children.length === 0) {
    for (let i = 1; i <= 5; i++) {
      container.innerHTML += `
        <div class="p-3 border rounded-lg bg-slate-50 grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label class="text-xs font-semibold" style="color: #0f172a !important;">Sampel ${i} (No Material)</label>
            <div class="flex gap-1 mt-1">
              <input type="text" id="ks_mat_${i}" name="x_ks_mat_${i}_310" maxlength="64" placeholder="Scan atau ketik no material..." class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white" />
            </div>
          </div>
          <div>
            <label class="text-xs font-semibold" style="color: #0f172a !important;">Hasil Timbang ${i} (ESP32)</label>
            <div class="flex gap-1 mt-1">
              <input type="number" step="0.01" id="ks_berat_${i}" name="x_ks_wt_${i}_320" placeholder="0.00" class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white font-semibold" />
            </div>
          </div>
        </div>`;
    }
  }

  for (let i = 1; i <= 5; i++) {
    const matEl = document.getElementById(`ks_mat_${i}`);
    if (!matEl) continue;

    matEl.setAttribute('maxlength', '64');

    let isNormalizing = false;
    let lockedToken = '';

    const clampOnCommit = () => {
      isNormalizing = true;
      try {
        const raw = String(matEl.value || '').replace(/[\r\n]+/g, ' ').trim();
        const finalVal = raw ? extractSampleCode10or12(raw) : '';
        matEl.value = finalVal;
        lockedToken = finalVal;
      } finally {
        isNormalizing = false;
      }
    };

    const syncHidInput = () => {
      if (isNormalizing) return;
      isNormalizing = true;
      try {
        const cleaned = String(matEl.value || '').replace(/[\r\n]+/g, ' ').replace(/^\s+/, '');
        if (!cleaned) {
          lockedToken = '';
          matEl.value = '';
          return;
        }
        if (/\s/.test(cleaned)) {
          const extracted = extractSampleCode10or12(cleaned.split(/\s+/)[0]);
          lockedToken = extracted;
          if (matEl.value !== extracted) matEl.value = extracted;
        }
      } finally {
        isNormalizing = false;
      }
    };

    if (matEl.dataset.hidClampBound !== '1') {
      matEl.dataset.hidClampBound = '1';

      matEl.addEventListener('beforeinput', (e) => {
        if (isNormalizing) return;
        if (lockedToken && (e.inputType === 'insertText' || e.inputType === 'insertCompositionText')) {
          if (String(matEl.value || '').trim().length > 0 && e.data && !/[\r\n]/.test(e.data)) {
            e.preventDefault();
          }
        }
      });

      matEl.addEventListener('input', () => {
        if (/[\r\n]/.test(matEl.value)) {
          clampOnCommit();
          return;
        }
        if (!String(matEl.value || '').trim()) {
          lockedToken = '';
        }
        syncHidInput();
      });

      matEl.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
        isNormalizing = true;
        try {
          const finalVal = extractSampleCode10or12(text);
          matEl.value = finalVal;
          lockedToken = finalVal;
        } finally {
          isNormalizing = false;
        }
      });

      matEl.addEventListener('blur', clampOnCommit);
      matEl.addEventListener('focus', () => {
        if (!String(matEl.value || '').trim()) lockedToken = '';
      });
    }

    const focusBerat = () => {
      const beratEl = document.getElementById(`ks_berat_${i}`);
      requestAnimationFrame(() => {
        beratEl?.focus();
        beratEl?.select?.();
      });
    };

    if (typeof bindHidCompositeEnter === 'function') {
      bindHidCompositeEnter(`ks_mat_${i}`, () => {
        clampOnCommit();
        focusBerat();
      });
    } else if (matEl.dataset.hidFallbackBound !== '1') {
      matEl.dataset.hidFallbackBound = '1';
      matEl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.keyCode !== 13) return;
        e.preventDefault();
        e.stopPropagation();
        clampOnCommit();
        focusBerat();
      }, true);
    }
  }

  if (typeof applyAntiAutofillAttributes === 'function') {
    applyAntiAutofillAttributes();
  }

  _restoreSterilUnitsFromState();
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

const setBadge = (id, count) => {
  const el = document.getElementById(id);
  if (!el) return;
  if (count > 0) {
    el.innerText = count;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
};

setBadge('badgeSterilAlat', totalAlatPcs);
setBadge('badgeSterilMedia', sterilMediaList.length);
setBadge('badgeInokulasi', inokList.length);
setBadge('badgeInkubasi', inkList.length);

const runningItems = [];
if (autoclaveList.length > 0) {
  const acMap = new Map();
  autoclaveList.forEach(item => {
    const code = String(item.autoclave || 'AC').trim().toUpperCase() || 'AC';
    acMap.set(code, (acMap.get(code) || 0) + (Number(item.qty) || 0));
  });
  const acDetail = Array.from(acMap.entries()).map(([code, pcs]) => `${code}: ${pcs} pcs`).join(', ');
  runningItems.push(`Sterilisasi alat (Autoclave - ${acDetail}) : ${totalAutoclavePcs} pcs`);
}
if (ovenList.length > 0) {
  const ovMap = new Map();
  ovenList.forEach(item => {
    const code = String(item.oven || 'OV').trim().toUpperCase() || 'OV';
    ovMap.set(code, (ovMap.get(code) || 0) + (Number(item.qty) || 0));
  });
  const ovDetail = Array.from(ovMap.entries()).map(([code, pcs]) => `${code}: ${pcs} pcs`).join(', ');
  runningItems.push(`Sterilisasi alat (Oven - ${ovDetail}) : ${totalOvenPcs} pcs`);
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


//cek
function renderAllTimers() {
const now = Date.now();

const acCode = (document.getElementById('sa_autoclave')?.value || 'AC001').trim();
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

const ovCode = (document.getElementById('ov_kode')?.value || 'OV001').trim();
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

try {
  const batch = window.APP_STATE?.sterilisasiMediaBatch;
  const list = Array.isArray(window.APP_STATE?.listSterilisasiMedia)
    ? window.APP_STATE.listSterilisasiMedia
    : [];

  const ms = typeof getSterilMediaBatchDurationMs === 'function'
    ? getSterilMediaBatchDurationMs()
    : 0;

  const fmt = typeof formatMediaBatchDuration === 'function'
    ? formatMediaBatchDuration(ms)
    : `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;

  const timerEl = document.getElementById('sm_batchTimerDisplay');
  if (timerEl) timerEl.textContent = fmt;

  const smBody = document.getElementById('sm_tableBody');
  if (smBody) {
    smBody.innerHTML = list.map(item => `
      <tr>
        <td class="p-2 border font-mono">${escapeHtml(item.noUnik)}</td>
        <td class="p-2 border text-center">${escapeHtml(batch?.autoclave || item.autoclave || '-')}</td>
        <td class="p-2 border text-center">${escapeHtml(batch?.suhu || item.suhu || '-')}°C / ${escapeHtml(batch?.tekanan || item.tekanan || '-')}</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${escapeHtml(fmt)}</td>
      </tr>
    `).join('');
  }

  if (typeof syncSterilMediaBatchButton === 'function') {
    syncSterilMediaBatchButton();
  }
} catch (err) {
  console.error('SM render error:', err);
}

const inokBody = document.getElementById('inok_tableBody');
if (inokBody) {
  if (typeof renderInokulasiTable === 'function') {
    renderInokulasiTable();
  } else {
    inokBody.innerHTML = (APP_STATE.listInokulasi || []).map((item, idx) => `
      <tr>
        <td class="p-2 border font-mono">${item.komposit}</td>
        <td class="p-2 border font-mono">${item.noUnik}</td>
        <td class="p-2 border text-center">${item.pengenceran}</td>
        <td class="p-2 border">${item.agar}</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</td>
        <td class="p-2 border text-center">
          <button type="button" onclick="hapusBarisInokulasi(${idx})" class="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold">
            Hapus
          </button>
        </td>
      </tr>`).join('');
  }
}


syncSterilAlatButtons();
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

updateMenuDashboard();
}
//cek
function addSterilisasiAlat() {
  const autoclave = String(document.getElementById('sa_autoclave')?.value || 'AC001').trim().toUpperCase();
  const sess = _saSess(autoclave);
  if (sess.isRunning) return alert(`Timer ${autoclave} sedang berjalan!`);

  const alat = document.getElementById('sa_alat').value;
  const qty = document.getElementById('sa_qty').value;
  const suhu = document.getElementById('sa_suhu').value;
  const tekanan = document.getElementById('sa_tekanan').value;
  if (!qty || !suhu || !tekanan) return alert("Lengkapi suhu, tekanan, dan jumlah alat!");

  sess.draft.push({ alat, qty, autoclave, suhu, tekanan });
  _saPersist();
  document.getElementById('sa_qty').value = '';
  renderAllTimers();
}

async function toggleTimerSterilisasiAlat(targetCode = null) {
  const code = String(targetCode || document.getElementById('sa_autoclave')?.value || 'AC001').trim().toUpperCase();
  const sess = _saSess(code);

  if (!sess.isRunning) {
    if (!Array.isArray(sess.draft) || sess.draft.length === 0) {
      return alert(`Tambahkan minimal 1 alat untuk ${code} dulu!`);
    }
    const now = Date.now();
    sess.active = sess.draft.map(it => ({ ...it, autoclave: code, startTime: now }));
    sess.draft = [];
    sess.isRunning = true;
    _syncActiveSterilLists();
    _saPersist();
    renderAllTimers();
    return;
  }
  await stopAndSaveSterilisasiAlat(code);
}

async function stopAndSaveSterilisasiAlat(targetCode = null) {
  const code = String(targetCode || document.getElementById('sa_autoclave')?.value || 'AC001').trim().toUpperCase();
  const sess = _saSess(code);
  const list = Array.isArray(sess.active) ? sess.active : [];
  if (list.length === 0) {
    return alert(`Belum ada alat yang berjalan di tabel ${code}!`);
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
    _syncActiveSterilLists();
    _saPersist();
    renderAllTimers();
    if (typeof renderSterilAlatBatchInfo === 'function') renderSterilAlatBatchInfo();
  }
}

// 1b. Sterilisasi Alat — Oven (per unit paralel)
function addSterilisasiOven() {
  const oven = String(document.getElementById('ov_kode')?.value || 'OV001').trim().toUpperCase();
  const sess = _ovSess(oven);
  if (sess.isRunning) return alert(`Timer ${oven} sedang berjalan!`);

  const alat = document.getElementById('ov_alat').value;
  const qty = document.getElementById('ov_qty').value;
  const suhu = document.getElementById('ov_suhu').value;
  if (!qty || !suhu) return alert("Lengkapi suhu dan jumlah alat untuk Oven!");

  sess.draft.push({ alat, qty, oven, suhu });
  _saPersist();
  document.getElementById('ov_qty').value = '';
  renderAllTimers();
}

async function toggleTimerSterilisasiOven(targetCode = null) {
  const code = String(targetCode || document.getElementById('ov_kode')?.value || 'OV001').trim().toUpperCase();
  const sess = _ovSess(code);

  if (!sess.isRunning) {
    if (!Array.isArray(sess.draft) || sess.draft.length === 0) {
      return alert(`Tambahkan minimal 1 alat untuk ${code} dulu!`);
    }
    const now = Date.now();
    sess.active = sess.draft.map(it => ({ ...it, oven: code, startTime: now }));
    sess.draft = [];
    sess.isRunning = true;
    _syncActiveSterilLists();
    _saPersist();
    renderAllTimers();
    return;
  }
  await stopAndSaveSterilisasiOven(code);
}

async function stopAndSaveSterilisasiOven(targetCode = null) {
  const code = String(targetCode || document.getElementById('ov_kode')?.value || 'OV001').trim().toUpperCase();
  const sess = _ovSess(code);
  const list = Array.isArray(sess.active) ? sess.active : [];
  if (list.length === 0) {
    return alert(`Belum ada alat yang berjalan di tabel ${code}!`);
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
    _syncActiveSterilLists();
    _saPersist();
    renderAllTimers();
    if (typeof renderSterilAlatBatchInfo === 'function') renderSterilAlatBatchInfo();
  }
}
// 2. Komposit Sampel
function extractSampleCode10or12(rawValue) {
  const cleaned = String(rawValue || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  if (!cleaned) return '';

  const firstToken = cleaned.split(' ')[0].trim();
  const alphaNum = firstToken.replace(/[^A-Za-z0-9]/g, '');

  if (alphaNum.length === 12 || alphaNum.length === 10) {
    return alphaNum.toUpperCase();
  }

  const prefixMatch = alphaNum.match(/^[A-Za-z0-9]{12}|^[A-Za-z0-9]{10}/);
  if (prefixMatch) {
    return prefixMatch[0].toUpperCase();
  }

  return firstToken.toUpperCase();
}

async function saveKompositSampel() {
  const kodeEl = document.getElementById('ks_kodeKomposit');
  const kode = String(kodeEl?.value || '').trim();
  if (!kode) return alert('Kode Komposit wajib diisi!');

  const ts = new Date().toLocaleString('id-ID');
  const rows = [];

  for (let i = 1; i <= 5; i++) {
    const matEl = document.getElementById(`ks_mat_${i}`);
    const beratEl = document.getElementById(`ks_berat_${i}`);
    if (!matEl || !beratEl) continue;

    const mat = extractSampleCode10or12(matEl.value);
    matEl.value = mat; // sinkronkan tampilan input

    const berat = beratEl.value;
    if (mat) rows.push([ts, APP_STATE.currentPIC, kode, mat, berat || 0]);
  }

  if (rows.length === 0) return alert('Isi minimal 1 sampel!');

  if (await postToSheet('Komposit_Sampel', rows)) {
    if (kodeEl) kodeEl.value = '';
    for (let i = 1; i <= 5; i++) {
      const matEl = document.getElementById(`ks_mat_${i}`);
      const beratEl = document.getElementById(`ks_berat_${i}`);
      if (matEl) matEl.value = '';
      if (beratEl) beratEl.value = '';
    }
  }
}

//Sub sampling
async function saveSubSampling() {
  const kodeEl = document.getElementById('ss_kodeKomposit');
  const beratEl = document.getElementById('ss_berat');

  const rawKode = String(kodeEl?.value || '').trim();
  const kode = typeof extractSampleCode10or12 === 'function'
    ? extractSampleCode10or12(rawKode)
    : rawKode.split(/\s+/)[0].toUpperCase();

  if (kodeEl && kode) kodeEl.value = kode;
  if (!kode) return alert('Kode Komposit / No. Material Sub Sampling wajib diisi!');

  const ts = new Date().toLocaleString('id-ID');
  const pic = window.APP_STATE?.currentPIC || '-';
  const berat = beratEl ? (beratEl.value || 0) : 0;

  // Sesuaikan urutan kolom dengan header sheet Sub Sampling di GAS kamu
  const rows = [[ts, pic, kode, berat]];

  if (await postToSheet('Sub_Sampling', rows)) {
    if (kodeEl) kodeEl.value = '';
    if (beratEl) beratEl.value = '';
    alert('Data Sub Sampling berhasil disimpan!');
  }
}
window.saveSubSampling = saveSubSampling;

// 3. Penimbangan Media
async function savePenimbanganMedia() {
  const lot = document.getElementById('pm_lot').value.trim();
  const kode = document.getElementById('pm_kode').value.trim();
  const berat = document.getElementById('pm_berat').value;
  if (!lot || !kode || !berat) return alert("Lengkapi Lot, Kode Media, dan Hasil Timbang!");
  const noUnik = buildNoUnikMedia(lot, kode);
  const ts = new Date().toLocaleString('id-ID');
  await postToSheet('Penimbangan_Media', [[ts, APP_STATE.currentPIC, lot, kode, berat, noUnik]]);
}

function generateMediaQR() {
const lot = document.getElementById('pm_lot').value.trim();
const kode = document.getElementById('pm_kode').value.trim();
if (!lot || !kode) return alert("Isi Lot Media dan Kode Media terlebih dahulu!");
const noUnik = buildNoUnikMedia(lot, kode);
document.getElementById('qrResultBox').classList.remove('hidden');
document.getElementById('qrUniqueText').innerText = noUnik;
const canvas = document.getElementById('qrcodeCanvas');
canvas.innerHTML = '';
new QRCode(canvas, { text: noUnik, width: 160, height: 160 });
}

// 4. Pelarutan Media
async function savePelarutanMedia() {
const aq = document.getElementById('pl_aquades').value.trim();
const lot = document.getElementById('pl_lot').value.trim();
const kode = document.getElementById('pl_kode').value.trim();
const vol = document.getElementById('pl_volume').value;
if (!aq || !lot || !kode || !vol) return alert("Lengkapi semua field pelarutan!");
const noUnik = buildNoUnikMedia(lot, kode);
const ts = new Date().toLocaleString('id-ID');
await postToSheet('Pelarutan_Media', [[ts, APP_STATE.currentPIC, lot, kode, aq, vol, noUnik]]);
}

// 5. Sterilisasi Media
// 5. Sterilisasi Media
const SM_BATCH_STORAGE_KEY = 'rekaman_teknis_sm_batch_v1';

function normalizeMediaCode(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (typeof extractSampleCode10or12 === 'function') {
    return extractSampleCode10or12(val);
  }
  return val.split(/\s+/)[0].toUpperCase();
}

function formatMediaBatchDuration(ms) {
  const safeMs = Number.isFinite(Number(ms)) && Number(ms) >= 0 ? Number(ms) : 0;
  const totalSec = Math.floor(safeMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}j ${m}m ${s}d` : `${m}m ${s}s`;
}

function ensureSterilMediaBatchState() {
  if (!Array.isArray(APP_STATE.listSterilisasiMedia)) {
    APP_STATE.listSterilisasiMedia = [];
  }
  if (!APP_STATE.sterilisasiMediaBatch) {
    APP_STATE.sterilisasiMediaBatch = {
      running: false,
      startTime: null,
      elapsedBeforePause: 0,
      autoclave: '',
      suhu: '',
      tekanan: ''
    };
  }
}

function saveSterilMediaBatchState() {
  try {
    const payload = {
      listSterilisasiMedia: Array.isArray(window.APP_STATE?.listSterilisasiMedia)
        ? window.APP_STATE.listSterilisasiMedia
        : [],
      sterilisasiMediaBatch: window.APP_STATE?.sterilisasiMediaBatch || {
        running: false,
        startTime: null,
        elapsedBeforePause: 0,
        autoclave: '',
        suhu: '',
        tekanan: ''
      }
    };
    localStorage.setItem(SM_BATCH_STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('Gagal simpan batch Sterilisasi Media:', err);
  }
}

function loadSterilMediaBatchState() {
  try {
    const raw = localStorage.getItem(SM_BATCH_STORAGE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    window.APP_STATE = window.APP_STATE || {};

    if (Array.isArray(parsed.listSterilisasiMedia) && parsed.listSterilisasiMedia.length > 0) {
      APP_STATE.listSterilisasiMedia = parsed.listSterilisasiMedia;
    }

    const b = parsed.sterilisasiMediaBatch;
    if (b && typeof b === 'object') {
      const start = Number(b.startTime);
      const elapsed = Number(b.elapsedBeforePause);
      APP_STATE.sterilisasiMediaBatch = {
        running: Boolean(b.running) && Number.isFinite(start) && start > 0,
        startTime: Number.isFinite(start) && start > 0 ? start : null,
        elapsedBeforePause: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0,
        autoclave: String(b.autoclave || ''),
        suhu: String(b.suhu || ''),
        tekanan: String(b.tekanan || '')
      };
    }
  } catch (err) {
    console.error('Gagal load batch Sterilisasi Media:', err);
  }
}

function syncSterilMediaBatchButton() {
  const btn = document.querySelector('#page-sterilisasi-media button[onclick*="startSterilisasiMediaBatch"]');
  const batch = window.APP_STATE?.sterilisasiMediaBatch;
  if (!btn || !batch) return;

  if (batch.running) {
    btn.textContent = '⏳ Timer Siklus Berjalan';
    btn.classList.remove('bg-[#2d275c]', 'hover:bg-[#3c3570]');
    btn.classList.add('bg-emerald-700', 'cursor-default');
  } else {
    btn.textContent = '▶ Mulai Timer Barengan';
    btn.classList.remove('bg-emerald-700', 'cursor-default');
    btn.classList.add('bg-[#2d275c]', 'hover:bg-[#3c3570]');
  }
}

// Tambah No. Unik Media ke antrean siklus barengan (tanpa bikin kode baru)
function addSterilisasiMedia() {
  ensureSterilMediaBatchState();

  const noUnikEl = document.getElementById('sm_noUnik');
  const autoclaveEl = document.getElementById('sm_autoclave');
  const suhuEl = document.getElementById('sm_suhu');
  const tekananEl = document.getElementById('sm_tekanan');

  const noUnik = normalizeMediaCode(noUnikEl?.value);
  const autoclave = (autoclaveEl?.value || APP_STATE.sterilisasiMediaBatch.autoclave || '').trim();
  const suhu = (suhuEl?.value || APP_STATE.sterilisasiMediaBatch.suhu || '').trim();
  const tekanan = (tekananEl?.value || APP_STATE.sterilisasiMediaBatch.tekanan || '').trim();

  if (!noUnik || !suhu || !tekanan) {
    return alert('Lengkapi No Unik Media, Suhu, dan Tekanan!');
  }

  // Kunci parameter siklus kalau batch sudah berjalan agar konsisten 1 autoclave
  const batch = APP_STATE.sterilisasiMediaBatch;
  if (!batch.running && APP_STATE.listSterilisasiMedia.length === 0) {
    batch.autoclave = autoclave;
    batch.suhu = suhu;
    batch.tekanan = tekanan;
  }

  const isDuplicate = APP_STATE.listSterilisasiMedia.some(
    item => String(item.noUnik).toUpperCase() === noUnik
  );
  if (isDuplicate) {
    return alert(`No Unik Media "${noUnik}" sudah ada di daftar siklus ini.`);
  }

  APP_STATE.listSterilisasiMedia.push({
    noUnik,
    autoclave: batch.autoclave || autoclave,
    suhu: batch.suhu || suhu,
    tekanan: batch.tekanan || tekanan,
    addedAt: Date.now()
  });

  savePersistedState();
  saveSterilMediaBatchState();
  if (noUnikEl) noUnikEl.value = '';
  renderAllTimers();
}

// Mulai timer barengan (samakan dengan tombol Start di Sterilisasi Alat)
function startSterilisasiMediaBatch() {
  ensureSterilMediaBatchState();
  if (APP_STATE.listSterilisasiMedia.length === 0) {
    return alert('Tambahkan minimal 1 No Unik Media dulu sebelum mulai!');
  }

  const batch = APP_STATE.sterilisasiMediaBatch;
  if (batch.running) {
    syncSterilMediaBatchButton();
    return;
  }

  const autoclave = document.getElementById('sm_autoclave')?.value?.trim() || batch.autoclave;
  const suhu = document.getElementById('sm_suhu')?.value?.trim() || batch.suhu;
  const tekanan = document.getElementById('sm_tekanan')?.value?.trim() || batch.tekanan;
  if (!suhu || !tekanan) return alert('Lengkapi Suhu dan Tekanan autoclave!');

  batch.autoclave = autoclave;
  batch.suhu = suhu;
  batch.tekanan = tekanan;
  batch.startTime = Date.now();
  batch.running = true;

  savePersistedState();
  saveSterilMediaBatchState();
  syncSterilMediaBatchButton();
  renderAllTimers();
}

function getSterilMediaBatchDurationMs(now = Date.now()) {
  ensureSterilMediaBatchState();
  const batch = APP_STATE.sterilisasiMediaBatch;
  const base = Number.isFinite(Number(batch.elapsedBeforePause)) ? Number(batch.elapsedBeforePause) : 0;
  const start = Number(batch.startTime);

  if (!batch.running || !Number.isFinite(start) || start <= 0) {
    return Math.max(0, base);
  }

  const diff = now - start;
  return Math.max(0, base + (Number.isFinite(diff) ? diff : 0));
}

async function stopAndSaveSterilisasiMedia() {
  ensureSterilMediaBatchState();
  const list = APP_STATE.listSterilisasiMedia;
  if (list.length === 0) {
    return alert('Belum ada media di tabel!');
  }

  const now = Date.now();
  const ts = new Date().toLocaleString('id-ID');
  const pic = APP_STATE.currentPIC || '-';
  const batch = APP_STATE.sterilisasiMediaBatch;
  const totalDurationMs = getSterilMediaBatchDurationMs(now);
  const durasiText = formatMediaBatchDuration(totalDurationMs);

  // Format kolom tetap dipertahankan agar kompatibel dengan sheet Sterilisasi_Media
  const rows = list.map(i => [
    ts,
    pic,
    batch.autoclave || i.autoclave,
    batch.suhu || i.suhu,
    batch.tekanan || i.tekanan,
    i.noUnik,
    durasiText
  ]);

  if (await postToSheet('Sterilisasi_Media', rows)) {
    APP_STATE.listSterilisasiMedia = [];
    APP_STATE.sterilisasiMediaBatch = {
      running: false,
      startTime: null,
      elapsedBeforePause: 0,
      autoclave: '',
      suhu: '',
      tekanan: ''
    };
    savePersistedState();
    localStorage.removeItem(SM_BATCH_STORAGE_KEY);
    syncSterilMediaBatchButton();
    renderAllTimers();
  }
}

// Auto-restore saat halaman dibuka / di-refresh
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    loadSterilMediaBatchState();
    if (typeof renderAllTimers === 'function') renderAllTimers();
  });
} else {
  loadSterilMediaBatchState();
  if (typeof renderAllTimers === 'function') renderAllTimers();
}

// 6. Cek pH Media
async function saveCekPH() {
  const noUnik = document.getElementById('ph_noUnik').value.trim();
  const ph = document.getElementById('ph_hasil').value;
  if (!noUnik || !ph) return alert("Lengkapi No Unik Media dan Hasil pH!");

  const mediaType = _getSelectedPhMediaName();
  const evalRes = evaluateMediaPh(mediaType, ph);

  const ts = new Date().toLocaleString('id-ID');
  const record = {
    ts,
    pic: APP_STATE.currentPIC,
    noUnik,
    mediaType,
    ph,
    phSpec: evalRes.specText,
    phStatus: evalRes.status
  };

  await postToSheet('Cek_pH_Media', [[
    record.ts,
    record.pic,
    record.noUnik,
    record.mediaType,
    record.ph,
    record.phSpec,
    record.phStatus
  ]]);
}

// 7. Inokulasi (1 No Unik Pelarut, 1 Pengenceran, 5 Media Agar, Kode Komposit di-expand)
APP_STATE.listInokulasi = Array.isArray(APP_STATE.listInokulasi) ? APP_STATE.listInokulasi : [];
window.inokulasiRows = APP_STATE.listInokulasi;

function escapeHtmlInok(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInokulasiTable() {
  const tbody = document.getElementById('inok_tableBody');
  if (!tbody) return;

  const list = Array.isArray(APP_STATE.listInokulasi) ? APP_STATE.listInokulasi : [];
  const now = Date.now();

  tbody.innerHTML = list.map((row, idx) => {
    const durasiText = row.startTime && typeof formatDuration === 'function'
      ? formatDuration(now - row.startTime)
      : (row.durasi || '-');

    return `
      <tr>
        <td class="p-2 border font-semibold">${escapeHtmlInok(row.komposit)}</td>
        <td class="p-2 border">${escapeHtmlInok(row.noUnik)}</td>
        <td class="p-2 border">${escapeHtmlInok(row.pengenceran)}</td>
        <td class="p-2 border">${escapeHtmlInok(row.agar)}</td>
        <td class="p-2 border">${escapeHtmlInok(durasiText)}</td>
        <td class="p-2 border text-center">
          <button type="button" onclick="hapusBarisInokulasi(${idx})" class="text-red-600 text-xs font-bold">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');
}

function hapusBarisInokulasi(idx) {
  if (!Array.isArray(APP_STATE.listInokulasi)) return;
  APP_STATE.listInokulasi.splice(idx, 1);
  window.inokulasiRows = APP_STATE.listInokulasi;
  if (typeof savePersistedState === 'function') savePersistedState();
  renderInokulasiTable();
  if (typeof renderAllTimers === 'function') renderAllTimers();
}

function addInokulasi() {
  const noUnikEl = document.getElementById('inok_noUnik');
  const pengEl = document.getElementById('inok_pengenceran');
  const kompositEl = document.getElementById('inok_komposit');

  if (!kompositEl) return alert('Elemen Kode Komposit tidak ditemukan!');

  const noUnik = String(noUnikEl?.value || '').trim();
  const pengenceran = String(pengEl?.value || '10^5').trim() || '10^5';
  const komposit = String(kompositEl.value || '').trim();

  const agars = [];
  for (let i = 1; i <= 5; i++) {
    const val = String(document.getElementById(`inok_agar_${i}`)?.value || '').trim();
    if (val) agars.push(val);
  }

  if (!noUnik || agars.length === 0 || !komposit) {
    return alert('Lengkapi No Unik Media Pelarut, minimal 1 Media Agar (1-5), dan Kode Komposit!');
  }

  if (!Array.isArray(APP_STATE.listInokulasi)) APP_STATE.listInokulasi = [];
  const startTime = Date.now();

  agars.forEach((agar) => {
    APP_STATE.listInokulasi.push({ noUnik, pengenceran, agar, komposit, startTime });
  });

  window.inokulasiRows = APP_STATE.listInokulasi;
  if (typeof savePersistedState === 'function') savePersistedState();

  kompositEl.value = '';
  kompositEl.focus();

  renderInokulasiTable();
  if (typeof renderAllTimers === 'function') renderAllTimers();
}

async function stopAndSaveInokulasi() {
  if (!APP_STATE.listInokulasi || APP_STATE.listInokulasi.length === 0) {
    return alert('Belum ada komposit di tabel!');
  }

  const now = Date.now();
  const ts = new Date().toLocaleString('id-ID');
  const mediaTag = extractMediaTagForBatch(APP_STATE.listInokulasi);
  const rawBatchCode = String(generateInokulasiBatchCode(mediaTag) || '').trim();
  const withoutPlus = rawBatchCode.split('+')[0];

  const normalizeMediaCode = (agar) =>
    String(agar || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '');

  const batchMediaCodes = new Set(
    APP_STATE.listInokulasi
      .map(i => normalizeMediaCode(i.agar))
      .filter(Boolean)
  );

  // Pecah mediaTag gabungan (misal "SDA+TSA+MSA" atau "SDA,TSA") agar ikut terdeteksi
  String(mediaTag || '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .map(normalizeMediaCode)
    .filter(Boolean)
    .forEach(code => batchMediaCodes.add(code));

  // Buang suffix '-MEDIA' di paling akhir selama cocok dengan media di batch (maksimal 3x)
  let baseBatchCode = withoutPlus;
  for (let step = 0; step < 3; step++) {
    const match = baseBatchCode.match(/^(.*?)-([A-Z0-9]+)$/i);
    if (!match) break;

    const [, prefix, tail] = match;
    const tailNorm = normalizeMediaCode(tail);
    if (batchMediaCodes.has(tailNorm)) {
      baseBatchCode = prefix;
    } else {
      break;
    }
  }

  const rows = APP_STATE.listInokulasi.map(i => {
    const mediaCode = normalizeMediaCode(i.agar) || 'MEDIA';
    const kodeUnikRow = `${baseBatchCode}-${mediaCode}`;

    return [
      ts,
      APP_STATE.currentPIC,
      i.noUnik,
      i.pengenceran,
      i.agar,
      i.komposit,
      formatDuration(now - i.startTime),
      kodeUnikRow
    ];
  });

  const kodeUnikList = [...new Set(rows.map(r => r[7]))];
  const kompositList = [
    ...new Set(APP_STATE.listInokulasi.map(i => String(i.komposit || '').trim()).filter(Boolean))
  ];

  if (await postToSheet('Inokulasi', rows)) {
    if (!Array.isArray(APP_STATE.inokulasiBatches)) {
      APP_STATE.inokulasiBatches = [];
    }

    kodeUnikList.forEach((kodeUnik) => {
      APP_STATE.inokulasiBatches.unshift({
        kodeUnik,
        baseKodeUnik: baseBatchCode,
        timestamp: ts,
        pic: APP_STATE.currentPIC || '',
        komposits: kompositList
      });
    });

    APP_STATE.listInokulasi = [];
    window.inokulasiRows = APP_STATE.listInokulasi;
    renderInokulasiTable();

    if (typeof savePersistedState === 'function') savePersistedState();
    if (typeof renderAllTimers === 'function') renderAllTimers();
    if (typeof renderInokulasiBatchDropdown === 'function') renderInokulasiBatchDropdown();

    const box = document.getElementById('inok_uniqueResultBox');
    const codeText = document.getElementById('inok_uniqueCodeText');
    if (codeText) codeText.innerText = kodeUnikList.join(' | ');
    if (box) box.classList.remove('hidden');
  }
}
// 8. Inkubasi
// 6. Inkubasi (3 Inkubator Independen + Auto-fill Dropdown)
const INK_MULTI_STORAGE_KEY = 'rekaman_teknis_ink_multi_v1';
const INK_CODES = ['IN001', 'IN002', 'IN003'];

function normalizeInkubasiCode(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (typeof extractSampleCode10or12 === 'function') {
    return extractSampleCode10or12(val);
  }
  return val.split(/\s+/)[0].toUpperCase();
}

function formatInkubasiDuration(ms) {
  const safeMs = Number.isFinite(Number(ms)) && Number(ms) >= 0 ? Number(ms) : 0;
  const totalSec = Math.floor(safeMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}j ${m}m ${s}d` : `${m}m ${s}s`;
}

function ensureInkubasiMultiState() {
  window.APP_STATE = window.APP_STATE || {};
  if (!Array.isArray(APP_STATE.listInkubasi)) {
    APP_STATE.listInkubasi = [];
  }
  if (!APP_STATE.inkubatorTimers || typeof APP_STATE.inkubatorTimers !== 'object') {
    APP_STATE.inkubatorTimers = {};
  }

  INK_CODES.forEach(code => {
    const cur = APP_STATE.inkubatorTimers[code] || {};
    const start = Number(cur.startTime);
    const elapsed = Number(cur.elapsedBeforePause);
    APP_STATE.inkubatorTimers[code] = {
      running: Boolean(cur.running) && Number.isFinite(start) && start > 0,
      startTime: Number.isFinite(start) && start > 0 ? start : null,
      elapsedBeforePause: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0,
      suhu: String(cur.suhu || '')
    };
  });
}

function saveInkubasiMultiState() {
  try {
    ensureInkubasiMultiState();
    localStorage.setItem(INK_MULTI_STORAGE_KEY, JSON.stringify({
      listInkubasi: APP_STATE.listInkubasi,
      inkubatorTimers: APP_STATE.inkubatorTimers
    }));
  } catch (err) {
    console.error('Gagal simpan state inkubasi:', err);
  }
}

function loadInkubasiMultiState() {
  try {
    const raw = localStorage.getItem(INK_MULTI_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    ensureInkubasiMultiState();

    if (Array.isArray(parsed.listInkubasi)) {
      APP_STATE.listInkubasi = parsed.listInkubasi;
    }
    if (parsed.inkubatorTimers && typeof parsed.inkubatorTimers === 'object') {
      INK_CODES.forEach(code => {
        const b = parsed.inkubatorTimers[code];
        if (!b) return;
        const start = Number(b.startTime);
        const elapsed = Number(b.elapsedBeforePause);
        APP_STATE.inkubatorTimers[code] = {
          running: Boolean(b.running) && Number.isFinite(start) && start > 0,
          startTime: Number.isFinite(start) && start > 0 ? start : null,
          elapsedBeforePause: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0,
          suhu: String(b.suhu || '')
        };
      });
    }
  } catch (err) {
    console.error('Gagal load state inkubasi:', err);
  }
}

function getInkubatorDurationMs(code, now = Date.now()) {
  ensureInkubasiMultiState();
  const t = APP_STATE.inkubatorTimers[code];
  if (!t) return 0;
  const base = Number.isFinite(Number(t.elapsedBeforePause)) ? Number(t.elapsedBeforePause) : 0;
  const start = Number(t.startTime);
  if (!t.running || !Number.isFinite(start) || start <= 0) return Math.max(0, base);
  return Math.max(0, base + Math.max(0, now - start));
}

// Klik dropdown Kode Unik -> langsung masuk ke tabel
function applyInokulasiBatchToTable(kodeUnik) {
  ensureInkubasiMultiState();
  const selectEl = document.getElementById('ink_kodeUnikInokulasi');
  const cleanCode = String(kodeUnik || '').trim();
  if (!cleanCode) return;

  const kodeInk = INK_CODES.includes(document.getElementById('ink_kode')?.value)
    ? document.getElementById('ink_kode').value
    : 'IN001';
  const suhuInk = String(document.getElementById('ink_suhu')?.value || '').trim();

  const batch = (APP_STATE.inokulasiBatches || []).find(
    b => String(b.kodeUnik || '').trim() === cleanCode
  );
  if (!batch || !Array.isArray(batch.komposits) || batch.komposits.length === 0) {
    if (selectEl) selectEl.value = '';
    return;
  }

  const timerState = APP_STATE.inkubatorTimers[kodeInk];
  if (suhuInk && !timerState.running) {
    timerState.suhu = suhuInk;
  }

  batch.komposits.forEach(komp => {
    const cleanKomp = normalizeInkubasiCode(komp) || String(komp || '').trim();
    if (!cleanKomp) return;
    const exists = APP_STATE.listInkubasi.some(
      row =>
        String(row.komposit || '').toUpperCase() === cleanKomp.toUpperCase() &&
        String(row.kode || '') === kodeInk &&
        String(row.batchCode || '') === cleanCode
    );
    if (!exists) {
      APP_STATE.listInkubasi.push({
        kode: kodeInk,
        suhu: timerState.suhu || suhuInk || '-',
        komposit: cleanKomp,
        batchCode: cleanCode
      });
    }
  });

  if (typeof savePersistedState === 'function') savePersistedState();
  saveInkubasiMultiState();
  renderInkubasiUI();
}

function addInkubasi() {
  ensureInkubasiMultiState();
  const kode = INK_CODES.includes(document.getElementById('ink_kode')?.value)
    ? document.getElementById('ink_kode').value
    : 'IN001';
  const suhuInput = String(document.getElementById('ink_suhu')?.value || '').trim();
  const kompositEl = document.getElementById('ink_komposit');
  const komposit = normalizeInkubasiCode(kompositEl?.value);

  const timerState = APP_STATE.inkubatorTimers[kode];
  const suhu = suhuInput || timerState.suhu;
  if (!suhu || !komposit) {
    return alert('Lengkapi Suhu Inkubator dan Kode Komposit!');
  }
  if (!timerState.running) timerState.suhu = suhu;

  const batchCode = String(document.getElementById('ink_kodeUnikInokulasi')?.value || '').trim();
  const exists = APP_STATE.listInkubasi.some(
    row => String(row.komposit || '').toUpperCase() === komposit && String(row.kode || '') === kode
  );
  if (exists) {
    return alert(`Komposit "${komposit}" sudah ada di ${kode}.`);
  }

  APP_STATE.listInkubasi.push({ kode, suhu, komposit, batchCode });

  if (typeof savePersistedState === 'function') savePersistedState();
  saveInkubasiMultiState();
  if (kompositEl) kompositEl.value = '';
  renderInkubasiUI();
}

function startInkubator(code) {
  ensureInkubasiMultiState();
  const items = APP_STATE.listInkubasi.filter(i => i.kode === code);
  if (items.length === 0) {
    return alert(`Belum ada komposit di ${code}.`);
  }

  const t = APP_STATE.inkubatorTimers[code];
  const suhuInput = String(document.getElementById('ink_suhu')?.value || '').trim();
  const suhu = t.suhu || suhuInput;
  if (!suhu) return alert(`Isi suhu untuk ${code} terlebih dahulu.`);

  t.suhu = suhu;
  items.forEach(i => { i.suhu = suhu; });

  if (!t.running) {
    t.startTime = Date.now();
    t.running = true;
  }

  if (typeof savePersistedState === 'function') savePersistedState();
  saveInkubasiMultiState();
  renderInkubasiUI();
}

async function stopAndSaveInkubator(code) {
  ensureInkubasiMultiState();
  const rowsToSave = APP_STATE.listInkubasi.filter(i => i.kode === code);
  if (rowsToSave.length === 0) {
    return alert(`Tidak ada data aktif di ${code} untuk disimpan.`);
  }

  const now = Date.now();
  const ts = new Date().toLocaleString('id-ID');
  const t = APP_STATE.inkubatorTimers[code];
  const durasiText = formatInkubasiDuration(getInkubatorDurationMs(code, now));

  const rows = rowsToSave.map(i => [
    ts,
    APP_STATE.currentPIC || '-',
    code,
    t.suhu || i.suhu || '-',
    i.komposit,
    durasiText,
    i.batchCode || ''
  ]);

  if (await postToSheet('Inkubasi', rows)) {
    const finishedBatches = new Set(
      rowsToSave.map(i => String(i.batchCode || '').trim()).filter(Boolean)
    );

    APP_STATE.listInkubasi = APP_STATE.listInkubasi.filter(i => i.kode !== code);

    // Bersihkan batch inokulasi hanya jika semua item-nya sudah selesai diinkubasi
    if (finishedBatches.size > 0 && Array.isArray(APP_STATE.inokulasiBatches)) {
      const remainingBatches = new Set(
        APP_STATE.listInkubasi.map(i => String(i.batchCode || '').trim()).filter(Boolean)
      );
      const completedNow = [...finishedBatches].filter(b => !remainingBatches.has(b));

      APP_STATE.completedInkubasiBatches = Array.isArray(APP_STATE.completedInkubasiBatches)
        ? APP_STATE.completedInkubasiBatches
        : [];
      completedNow.forEach(b => {
        if (!APP_STATE.completedInkubasiBatches.includes(b)) {
          APP_STATE.completedInkubasiBatches.push(b);
        }
      });
      APP_STATE.inokulasiBatches = APP_STATE.inokulasiBatches.filter(
        b => !completedNow.includes(String(b.kodeUnik || '').trim())
      );
    }

    // Reset hanya timer inkubator yang distop; 2 inkubator lain tetap jalan
    APP_STATE.inkubatorTimers[code] = {
      running: false,
      startTime: null,
      elapsedBeforePause: 0,
      suhu: ''
    };

    if (typeof savePersistedState === 'function') savePersistedState();
    saveInkubasiMultiState();
    renderInkubasiUI();
    if (typeof renderInokulasiBatchDropdown === 'function') renderInokulasiBatchDropdown();
  }
}

function renderInkubasiUI() {
  ensureInkubasiMultiState();
  const now = Date.now();

  const controlsEl = document.getElementById('ink_incubatorControls');
  if (controlsEl) {
    controlsEl.innerHTML = INK_CODES.map(code => {
      const t = APP_STATE.inkubatorTimers[code];
      const count = APP_STATE.listInkubasi.filter(i => i.kode === code).length;
      const durasi = formatInkubasiDuration(getInkubatorDurationMs(code, now));
      return `
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-[#2d275c]">${code}</span>
            <span class="text-xs px-2 py-0.5 rounded-full ${t.running ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}">
              ${t.running ? 'Berjalan' : 'Siap'} (${count})
            </span>
          </div>
          <div class="text-xs text-slate-600">Suhu: <b>${t.suhu || '-'}°C</b> · Durasi: <b class="font-mono text-blue-700">${durasi}</b></div>
          <div class="flex gap-2">
            <button type="button" onclick="startInkubator('${code}')" class="flex-1 bg-[#2d275c] hover:bg-[#3c3570] text-white text-xs font-bold py-1.5 rounded-lg">
              ${t.running ? '⏳ Jalan' : '▶ Mulai'}
            </button>
            <button type="button" onclick="stopAndSaveInkubator('${code}')" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 rounded-lg">
              ■ Stop & Simpan
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  const tbody = document.getElementById('ink_tableBody');
  if (tbody) {
    tbody.innerHTML = APP_STATE.listInkubasi.map(item => {
      const durasi = formatInkubasiDuration(getInkubatorDurationMs(item.kode, now));
      const suhu = APP_STATE.inkubatorTimers[item.kode]?.suhu || item.suhu || '-';
      return `
        <tr>
          <td class="p-2 border font-mono">${item.komposit}</td>
          <td class="p-2 border text-center font-bold">${item.kode}</td>
          <td class="p-2 border text-center">${suhu}°C</td>
          <td class="p-2 border text-center font-mono font-bold text-blue-700">${durasi}</td>
        </tr>
      `;
    }).join('');
  }
}

loadInkubasiMultiState();
renderInkubasiUI();
setInterval(() => {
  if (Object.values(window.APP_STATE?.inkubatorTimers || {}).some(t => t.running)) {
    renderInkubasiUI();
  }
}, 1000);
