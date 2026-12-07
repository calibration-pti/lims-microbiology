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
  listInkubasi: []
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
      listInkubasi: Array.isArray(parsed.listInkubasi) ? parsed.listInkubasi : []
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
      listInkubasi: APP_STATE.listInkubasi
    };
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(toSave));
  } catch (err) {}
}

// State Global Aplikasi
const APP_STATE = {
  ...loadPersistedState(),
  html5QrCode: null
};
