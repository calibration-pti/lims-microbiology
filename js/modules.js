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
        ? `Running (${sess.active.length})`
        : (sess.draft.length > 0 ? `Draft (${sess.draft.length})` : 'Idle');
      const badgeClass = sess.isRunning
        ? 'bg-red-100 text-red-700 border-red-300'
        : (sess.draft.length > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200');
      const ringClass = isSelected ? 'ring-2 ring-[#2d275c]' : '';
      return `
        <button type="button" onclick="selectSterilUnit('autoclave', '${code}')" class="px-3 py-1 rounded-full border text-xs font-bold transition ${badgeClass} ${ringClass}">
          ${code}: ${statusText}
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
        ? `Running (${sess.active.length})`
        : (sess.draft.length > 0 ? `Draft (${sess.draft.length})` : 'Idle');
      const badgeClass = sess.isRunning
        ? 'bg-red-100 text-red-700 border-red-300'
        : (sess.draft.length > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200');
      const ringClass = isSelected ? 'ring-2 ring-[#2d275c]' : '';
      return `
        <button type="button" onclick="selectSterilUnit('oven', '${code}')" class="px-3 py-1 rounded-full border text-xs font-bold transition ${badgeClass} ${ringClass}">
          ${code}: ${statusText}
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
  savePersistedState();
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
           <input type="text" id="ks_mat_${i}" name="x_ks_mat_${i}_310" placeholder="Scan atau ketik no material..." class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white" />
         </div>
         <div>
           <label class="text-xs font-semibold text-slate-800">Hasil Timbang ${i}</label>
           <input type="number" step="0.01" id="ks_berat_${i}" name="x_ks_wt_${i}_320" placeholder="0.00" class="w-full mt-1 border rounded px-2 py-1.5 text-sm bg-white font-semibold" />
         </div>
       </div>`;
}
}

if (typeof applyAntiAutofillAttributes === 'function') {
applyAntiAutofillAttributes();
}

  ensureSterilAlatState();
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
  const autoclaveList = getAllActiveAutoclaveItems();
  const ovenList = getAllActiveOvenItems();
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
  ensureSterilAlatState();

  const acCode = getSelectedAutoclaveCode();
  const acSess = getAutoclaveSession(acCode);
const saBody = document.getElementById('sa_tableBody');
if (saBody) {
    saBody.innerHTML = (APP_STATE.listSterilisasiAlat || []).map(item => `
      <tr>
        <td class="p-2 border">${item.alat}</td>
        <td class="p-2 border text-center">${item.qty}</td>
        <td class="p-2 border text-center">${item.autoclave}</td>
        <td class="p-2 border text-center">${item.suhu}°C / ${item.tekanan}</td>
        <td class="p-2 border text-center font-mono text-xs">${formatJamMenit(item.startTime)}</td>
        <td class="p-2 border text-center font-mono font-bold text-blue-700">${formatDuration(now - item.startTime)}</td>
      </tr>`).join('');
    const rows = acSess.isRunning ? acSess.active : acSess.draft;
    if (!rows || rows.length === 0) {
      saBody.innerHTML = `<tr><td colspan="6" class="p-3 text-center text-slate-400 text-xs">Belum ada alat di unit ${acCode}</td></tr>`;
    } else {
      saBody.innerHTML = rows.map((item, idx) => {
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
}

  const ovCode = getSelectedOvenCode();
  const ovSess = getOvenSession(ovCode);
const ovBody = document.getElementById('ov_tableBody');
if (ovBody) {
    ovBody.innerHTML = (APP_STATE.listSterilisasiOven || []).map(item => `
      <tr>
        <td class="p-2 border">${item.alat}</td>
        <td class="p-2 border text-center">${item.qty}</td>
        <td class="p-2 border text-center">${item.oven}</td>
        <td class="p-2 border text-center">${item.suhu}°C</td>
        <td class="p-2 border text-center font-mono text-xs">${formatJamMenit(item.startTime)}</td>
        <td class="p-2 border text-center font-mono font-bold text-amber-700">${formatDuration(now - item.startTime)}</td>
      </tr>`).join('');
    const rows = ovSess.isRunning ? ovSess.active : ovSess.draft;
    if (!rows || rows.length === 0) {
      ovBody.innerHTML = `<tr><td colspan="6" class="p-3 text-center text-slate-400 text-xs">Belum ada alat di unit ${ovCode}</td></tr>`;
    } else {
      ovBody.innerHTML = rows.map((item, idx) => {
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
// Reset kolom input saat kembali ke Menu (tabel timer running & draft per unit tetap dipertahankan)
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

// 1a. Sterilisasi Alat — Autoclave
// 1a. Sterilisasi Alat — Autoclave (Per Unit)
function addSterilisasiAlat() {
  const autoclave = getSelectedAutoclaveCode();
  const sess = getAutoclaveSession(autoclave);
  if (sess.isRunning) {
    return alert(`Timer ${autoclave} sedang berjalan. Klik Stop Timer (${autoclave}) dulu.`);
  }

const alat = document.getElementById('sa_alat').value;
const qty = document.getElementById('sa_qty').value;
  const autoclave = document.getElementById('sa_autoclave').value;
const suhu = document.getElementById('sa_suhu').value;
const tekanan = document.getElementById('sa_tekanan').value;
  if (!qty || !suhu || !tekanan) return alert("Lengkapi suhu, tekanan, dan jumlah alat!");
  if (!Array.isArray(APP_STATE.listSterilisasiAlat)) APP_STATE.listSterilisasiAlat = [];
  APP_STATE.listSterilisasiAlat.push({ alat, qty, autoclave, suhu, tekanan, startTime: Date.now() });
  if (!qty || !suhu || !tekanan) return alert(`Lengkapi suhu, tekanan, dan jumlah alat untuk ${autoclave}!`);

  sess.draft.push({ alat, qty, autoclave, suhu, tekanan });
savePersistedState();
document.getElementById('sa_qty').value = '';
  syncSterilAlatButtons();
renderAllTimers();
}

async function stopAndSaveSterilisasiAlat() {
  if (!APP_STATE.listSterilisasiAlat || APP_STATE.listSterilisasiAlat.length === 0) {
    return alert("Belum ada alat di tabel Autoclave!");
async function toggleTimerSterilisasiAlat(targetCode = null) {
  const code = targetCode || getSelectedAutoclaveCode();
  const sess = getAutoclaveSession(code);

  if (!sess.isRunning) {
    if (!sess.draft || sess.draft.length === 0) {
      return alert(`Pilih dan tambahkan minimal 1 alat untuk ${code} dulu sebelum mulai timer!`);
    }
    const now = Date.now();
    sess.active = sess.draft.map(item => ({
      ...item,
      autoclave: code,
      startTime: now
    }));
    sess.draft = [];
    sess.isRunning = true;
    savePersistedState();
    syncSterilAlatButtons();
    renderAllTimers();
    return;
  }

  await stopAndSaveSterilisasiAlat(code);
}

async function stopAndSaveSterilisasiAlat(targetCode = null) {
  const code = targetCode || getSelectedAutoclaveCode();
  const sess = getAutoclaveSession(code);

  if (!sess.active || sess.active.length === 0) {
    alert(`Belum ada alat aktif di tabel ${code}!`);
    return false;
}
const now = Date.now();
const ts = new Date().toLocaleString('id-ID');
const { rows, generatedCodes } = buildRowsGroupedByTool(
    APP_STATE.listSterilisasiAlat,
    sess.active,
'autoclave',
now,
ts,
APP_STATE.currentPIC
);

if (await postToSheet('Sterilisasi_Alat', rows)) {
    APP_STATE.lastAutoclaveBatch = {
    sess.lastBatch = {
kodeBatch: generatedCodes.join(' | '),
timestamp: ts,
pic: APP_STATE.currentPIC || ''
};
    APP_STATE.listSterilisasiAlat = [];
    APP_STATE.lastAutoclaveBatch = sess.lastBatch;
    sess.active = [];
    sess.isRunning = false;
savePersistedState();
    syncSterilAlatButtons();
renderAllTimers();
renderSterilAlatBatchInfo();
    return true;
}
  return false;
}

// 1b. Sterilisasi Alat — Oven (Paralel)
// 1b. Sterilisasi Alat — Oven (Per Unit Paralel)
function addSterilisasiOven() {
  const oven = getSelectedOvenCode();
  const sess = getOvenSession(oven);
  if (sess.isRunning) {
    return alert(`Timer ${oven} sedang berjalan. Klik Stop Timer (${oven}) dulu.`);
  }

const alat = document.getElementById('ov_alat').value;
const qty = document.getElementById('ov_qty').value;
  const oven = document.getElementById('ov_kode').value;
const suhu = document.getElementById('ov_suhu').value;
  if (!qty || !suhu) return alert("Lengkapi suhu dan jumlah alat untuk Oven!");
  if (!Array.isArray(APP_STATE.listSterilisasiOven)) APP_STATE.listSterilisasiOven = [];
  APP_STATE.listSterilisasiOven.push({ alat, qty, oven, suhu, startTime: Date.now() });
  if (!qty || !suhu) return alert(`Lengkapi suhu dan jumlah alat untuk ${oven}!`);

  sess.draft.push({ alat, qty, oven, suhu });
savePersistedState();
document.getElementById('ov_qty').value = '';
  syncSterilAlatButtons();
renderAllTimers();
}

async function stopAndSaveSterilisasiOven() {
  if (!APP_STATE.listSterilisasiOven || APP_STATE.listSterilisasiOven.length === 0) {
    return alert("Belum ada alat di tabel Oven!");
async function toggleTimerSterilisasiOven(targetCode = null) {
  const code = targetCode || getSelectedOvenCode();
  const sess = getOvenSession(code);

  if (!sess.isRunning) {
    if (!sess.draft || sess.draft.length === 0) {
      return alert(`Pilih dan tambahkan minimal 1 alat untuk ${code} dulu sebelum mulai timer!`);
    }
    const now = Date.now();
    sess.active = sess.draft.map(item => ({
      ...item,
      oven: code,
      startTime: now
    }));
    sess.draft = [];
    sess.isRunning = true;
    savePersistedState();
    syncSterilAlatButtons();
    renderAllTimers();
    return;
  }

  await stopAndSaveSterilisasiOven(code);
}

async function stopAndSaveSterilisasiOven(targetCode = null) {
  const code = targetCode || getSelectedOvenCode();
  const sess = getOvenSession(code);

  if (!sess.active || sess.active.length === 0) {
    alert(`Belum ada alat aktif di tabel ${code}!`);
    return false;
}
const now = Date.now();
const ts = new Date().toLocaleString('id-ID');
const { rows, generatedCodes } = buildRowsGroupedByTool(
    APP_STATE.listSterilisasiOven,
    sess.active,
'oven',
now,
ts,
APP_STATE.currentPIC
);

if (await postToSheet('Sterilisasi_Alat', rows)) {
    APP_STATE.lastOvenBatch = {
    sess.lastBatch = {
kodeBatch: generatedCodes.join(' | '),
timestamp: ts,
pic: APP_STATE.currentPIC || ''
};
    APP_STATE.listSterilisasiOven = [];
    APP_STATE.lastOvenBatch = sess.lastBatch;
    sess.active = [];
    sess.isRunning = false;
savePersistedState();
    syncSterilAlatButtons();
renderAllTimers();
renderSterilAlatBatchInfo();
    return true;
}
  return false;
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
if (rows.length === 0) return alert("Isi minimal 1 sampel!");
if (await postToSheet('Komposit_Sampel', rows)) {
document.getElementById('ks_kodeKomposit').value = '';
for (let i = 1; i <= 5; i++) {
document.getElementById(`ks_mat_${i}`).value = '';
document.getElementById(`ks_berat_${i}`).value = '';
}
}
}

// Sub-sampling
async function saveSubSampling() {
const kode = document.getElementById('ss_kodeKomposit').value.trim();
const berat = document.getElementById('ss_berat').value;
if (!kode || !berat) return alert("Lengkapi Kode Komposit dan Hasil Timbang!");
const ts = new Date().toLocaleString('id-ID');
if (await postToSheet('Sub_Sampling', [[ts, APP_STATE.currentPIC, kode, berat]])) {
document.getElementById('ss_kodeKomposit').value = '';
document.getElementById('ss_berat').value = '';
}
}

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
function addSterilisasiMedia() {
const noUnik = document.getElementById('sm_noUnik').value.trim();
const autoclave = document.getElementById('sm_autoclave').value;
const suhu = document.getElementById('sm_suhu').value;
const tekanan = document.getElementById('sm_tekanan').value;
if (!noUnik || !suhu || !tekanan) return alert("Lengkapi No Unik Media, Suhu, dan Tekanan!");
if (!Array.isArray(APP_STATE.listSterilisasiMedia)) APP_STATE.listSterilisasiMedia = [];
APP_STATE.listSterilisasiMedia.push({ noUnik, autoclave, suhu, tekanan, startTime: Date.now() });
savePersistedState();
document.getElementById('sm_noUnik').value = '';
renderAllTimers();
}

async function stopAndSaveSterilisasiMedia() {
if (!APP_STATE.listSterilisasiMedia || APP_STATE.listSterilisasiMedia.length === 0) {
return alert("Belum ada media di tabel!");
}
const now = Date.now();
const ts = new Date().toLocaleString('id-ID');
const rows = APP_STATE.listSterilisasiMedia.map(i => [
ts, APP_STATE.currentPIC, i.autoclave, i.suhu, i.tekanan, i.noUnik, formatDuration(now - i.startTime)
]);
if (await postToSheet('Sterilisasi_Media', rows)) {
APP_STATE.listSterilisasiMedia = [];
savePersistedState();
renderAllTimers();
}
}

// 6. Cek pH Media
async function saveCekPH() {
const noUnik = document.getElementById('ph_noUnik').value.trim();
const ph = document.getElementById('ph_hasil').value;
if (!noUnik || !ph) return alert("Lengkapi No Unik Media dan Hasil pH!");
const ts = new Date().toLocaleString('id-ID');
await postToSheet('Cek_pH_Media', [[ts, APP_STATE.currentPIC, noUnik, ph]]);
}

// 7. Inokulasi
function addInokulasi() {
const noUnik = document.getElementById('inok_noUnik').value.trim();
const pengenceran = document.getElementById('inok_pengenceran').value;
const agar = document.getElementById('inok_agar').value.trim();
const komposit = document.getElementById('inok_komposit').value.trim();
if (!noUnik || !agar || !komposit) return alert("Lengkapi No Unik Media, Media Agar, dan Kode Komposit!");
if (!Array.isArray(APP_STATE.listInokulasi)) APP_STATE.listInokulasi = [];
APP_STATE.listInokulasi.push({ noUnik, pengenceran, agar, komposit, startTime: Date.now() });
savePersistedState();
document.getElementById('inok_komposit').value = '';
renderAllTimers();
}

async function stopAndSaveInokulasi() {
if (!APP_STATE.listInokulasi || APP_STATE.listInokulasi.length === 0) {
return alert("Belum ada komposit di tabel!");
}
const now = Date.now();
const ts = new Date().toLocaleString('id-ID');
const mediaTag = extractMediaTagForBatch(APP_STATE.listInokulasi);
const kodeUnikBatch = generateInokulasiBatchCode(mediaTag);

const rows = APP_STATE.listInokulasi.map(i => [
ts, APP_STATE.currentPIC, i.noUnik, i.pengenceran, i.agar, i.komposit, formatDuration(now - i.startTime), kodeUnikBatch
]);

const kompositList = [...new Set(APP_STATE.listInokulasi.map(i => String(i.komposit || '').trim()).filter(Boolean))];

if (await postToSheet('Inokulasi', rows)) {
if (!Array.isArray(APP_STATE.inokulasiBatches)) {
APP_STATE.inokulasiBatches = [];
}
APP_STATE.inokulasiBatches.unshift({
kodeUnik: kodeUnikBatch,
timestamp: ts,
pic: APP_STATE.currentPIC || '',
komposits: kompositList
});

APP_STATE.listInokulasi = [];
savePersistedState();
renderAllTimers();
renderInokulasiBatchDropdown();

const box = document.getElementById('inok_uniqueResultBox');
const codeText = document.getElementById('inok_uniqueCodeText');
if (codeText) codeText.innerText = kodeUnikBatch;
if (box) box.classList.remove('hidden');
}
}

// 8. Inkubasi
function addInkubasi() {
const kode = document.getElementById('ink_kode').value;
const suhu = document.getElementById('ink_suhu').value;
const komposit = document.getElementById('ink_komposit').value.trim();
if (!suhu || !komposit) return alert("Lengkapi Suhu Inkubator dan Kode Komposit!");
if (!Array.isArray(APP_STATE.listInkubasi)) APP_STATE.listInkubasi = [];
APP_STATE.listInkubasi.push({ kode, suhu, komposit, startTime: Date.now(), batchCode: '' });
savePersistedState();
document.getElementById('ink_komposit').value = '';
renderAllTimers();
}

async function stopAndSaveInkubasi() {
if (!APP_STATE.listInkubasi || APP_STATE.listInkubasi.length === 0) {
return alert("Belum ada komposit di tabel!");
}
const now = Date.now();
const ts = new Date().toLocaleString('id-ID');
const rows = APP_STATE.listInkubasi.map(i => [
ts, APP_STATE.currentPIC, i.kode, i.suhu, i.komposit, formatDuration(now - i.startTime), i.batchCode || ''
]);

const finishedBatches = new Set(
APP_STATE.listInkubasi.map(i => i && i.batchCode ? String(i.batchCode).trim() : '').filter(Boolean)
);

if (await postToSheet('Inkubasi', rows)) {
if (!Array.isArray(APP_STATE.completedInkubasiBatches)) {
APP_STATE.completedInkubasiBatches = [];
}
finishedBatches.forEach(code => {
if (!APP_STATE.completedInkubasiBatches.includes(code)) {
APP_STATE.completedInkubasiBatches.push(code);
}
});

if (Array.isArray(APP_STATE.inokulasiBatches) && finishedBatches.size > 0) {
APP_STATE.inokulasiBatches = APP_STATE.inokulasiBatches.filter(
b => !finishedBatches.has(String(b.kodeUnik || '').trim())
);
}

const inkBatchSelect = document.getElementById('ink_kodeUnikInokulasi');
if (inkBatchSelect) inkBatchSelect.value = '';

APP_STATE.listInkubasi = [];
savePersistedState();
renderAllTimers();
renderInokulasiBatchDropdown();
}
}
