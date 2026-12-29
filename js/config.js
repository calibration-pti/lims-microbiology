const CONFIG = {
  GAS_URL: "https://script.google.com/macros/s/AKfycbwG_Se7zeoyEBGNnh7BdeFjlI6YPG5H4Wuvyj6UdyLLO3xnEQjrPF2A_Ec1eCtRd4k/exec",
  STORAGE_KEY: "REKAMAN_TEKNIS_MIKRO_STATE_V1"
};

const DEFAULT_STATE = {
  currentPIC: null,
  listSterilisasiAlat: [],
  listSterilisasiOven: [],
  listSterilisasiMedia: [],
  listInokulasi: [],
  listInkubasi: [],
  _saUnits: null,
  _ovUnits: null,
  lastAutoclaveBatch: null,
  lastOvenBatch: null,
  inokulasiBatches: [],
  completedInkubasiBatches: []
};

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw);
    return {
      currentPIC: parsed.currentPIC || null,
      listSterilisasiAlat: Array.isArray(parsed.listSterilisasiAlat) ? parsed.listSterilisasiAlat : [],
      listSterilisasiOven: Array.isArray(parsed.listSterilisasiOven) ? parsed.listSterilisasiOven : [],
      listSterilisasiMedia: Array.isArray(parsed.listSterilisasiMedia) ? parsed.listSterilisasiMedia : [],
      listInokulasi: Array.isArray(parsed.listInokulasi) ? parsed.listInokulasi : [],
      listInkubasi: Array.isArray(parsed.listInkubasi) ? parsed.listInkubasi : [],
      _saUnits: parsed._saUnits && typeof parsed._saUnits === 'object' ? parsed._saUnits : null,
      _ovUnits: parsed._ovUnits && typeof parsed._ovUnits === 'object' ? parsed._ovUnits : null,
      lastAutoclaveBatch: parsed.lastAutoclaveBatch || null,
      lastOvenBatch: parsed.lastOvenBatch || null,
      inokulasiBatches: Array.isArray(parsed.inokulasiBatches) ? parsed.inokulasiBatches : [],
      completedInkubasiBatches: Array.isArray(parsed.completedInkubasiBatches) ? parsed.completedInkubasiBatches : []
    };
  } catch (err) {
    return { ...DEFAULT_STATE };
  }
}

function savePersistedState() {
  try {
    const toSave = {
      currentPIC: APP_STATE.currentPIC,
      listSterilisasiAlat: APP_STATE.listSterilisasiAlat,
      listSterilisasiOven: APP_STATE.listSterilisasiOven,
      listSterilisasiMedia: APP_STATE.listSterilisasiMedia,
      listInokulasi: APP_STATE.listInokulasi,
      listInkubasi: APP_STATE.listInkubasi,
      _saUnits: APP_STATE._saUnits || null,
      _ovUnits: APP_STATE._ovUnits || null,
      lastAutoclaveBatch: APP_STATE.lastAutoclaveBatch || null,
      lastOvenBatch: APP_STATE.lastOvenBatch || null,
      inokulasiBatches: Array.isArray(APP_STATE.inokulasiBatches) ? APP_STATE.inokulasiBatches : [],
      completedInkubasiBatches: Array.isArray(APP_STATE.completedInkubasiBatches) ? APP_STATE.completedInkubasiBatches : []
    };
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(toSave));
  } catch (err) {}
}

// State Global Aplikasi
const APP_STATE = {
  ...loadPersistedState(),
  html5QrCode: null
};
window.APP_STATE = APP_STATE;
