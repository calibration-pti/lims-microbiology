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

function focusInputNow(inputId) {
  if (!inputId) return;
  const el = document.getElementById(inputId);
  if (!el) return;
  el.removeAttribute('readonly');
  el.disabled = false;
  el.focus();
  if (typeof el.select === 'function' && el.type !== 'number') {
    try {
      el.select();
    } catch (err) {}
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

  if (typeof AUTO_ACTION_MAP[active.id] === 'function') {
    event.preventDefault();
    AUTO_ACTION_MAP[active.id]();
  }
});
