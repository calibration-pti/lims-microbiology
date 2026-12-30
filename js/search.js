let currentSearchedMaterial = '';

async function searchMaterialData() {
  const noMatInput = document.getElementById('search_noMaterial');
  const noMat = noMatInput ? noMatInput.value.trim() : '';
  if (!noMat) return alert("Masukkan atau scan No. Material terlebih dahulu!");

  const container = document.getElementById('searchResultContainer');
  const btnPdf = document.getElementById('btnDownloadPdfA4');
  if (btnPdf) btnPdf.classList.add('hidden');

  container.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-sm font-semibold text-[#4b428a]">Mencari data traceability untuk <b>${escapeHtml(noMat)}</b>...</div>`;

  try {
    const res = await fetch(`${CONFIG.GAS_URL}?action=searchMaterial&noMaterial=${encodeURIComponent(noMat)}`);
    const data = await res.json();

    if (data.status !== 'success') {
      container.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-sm font-semibold text-red-600">${escapeHtml(data.message || 'Data tidak ditemukan.')}</div>`;
      return;
    }

    currentSearchedMaterial = noMat;
    renderA4Report(noMat, data);
    if (btnPdf) btnPdf.classList.remove('hidden');
  } catch (err) {
    container.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-sm font-semibold text-red-600">Gagal mengambil data: ${escapeHtml(String(err))}</div>`;
  }
}

function escapeHtml(val) {
  if (val === null || val === undefined || val === '') return '-';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickField(obj, keys, fallback = '-') {
  if (!obj) return fallback;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
      return obj[k];
    }
  }
  return fallback;
}

function renderA4Report(noMaterial, data) {
  const container = document.getElementById('searchResultContainer');

  const kompositList = Array.isArray(data.komposit) ? data.komposit : [];
  const subSamplingList = Array.isArray(data.sub_sampling)
    ? data.sub_sampling
    : (Array.isArray(data.subSampling) ? data.subSampling : []);
  const inokulasiList = Array.isArray(data.inokulasi) ? data.inokulasi : [];
  const inkubasiList = Array.isArray(data.inkubasi) ? data.inkubasi : [];

  // 1. Baris Komposit Sampel
  const kompositRows = kompositList.length > 0
    ? kompositList.map(r => `
        <tr>
          <td>${escapeHtml(pickField(r, ['kodeKomposit', 'kode_komposit', 'Kode_Komposit', 'kode']))}</td>
          <td>${escapeHtml(pickField(r, ['hasilTimbang', 'berat', 'Hasil_Timbang', 'hasil_timbang']))}</td>
          <td>${escapeHtml(pickField(r, ['pic', 'PIC']))}</td>
          <td>${escapeHtml(pickField(r, ['timestamp', 'tanggal', 'Timestamp', 'Tanggal']))}</td>
        </tr>`).join('')
    : `<tr><td colspan="4" style="color:#64748b;">Tidak ada data komposit sampel</td></tr>`;

  // 2. Baris Sub-sampling
  const subSamplingRows = subSamplingList.length > 0
    ? subSamplingList.map(r => `
        <tr>
          <td>${escapeHtml(pickField(r, ['kodeKomposit', 'kode_komposit', 'Kode_Komposit', 'kode']))}</td>
          <td>${escapeHtml(pickField(r, ['hasilTimbang', 'hasil_timbang', 'berat', 'Hasil_Timbang']))}</td>
          <td>${escapeHtml(pickField(r, ['pic', 'PIC']))}</td>
          <td>${escapeHtml(pickField(r, ['timestamp', 'tanggal', 'Timestamp', 'Tanggal']))}</td>
        </tr>`).join('')
    : `<tr><td colspan="4" style="color:#64748b;">Tidak ada data sub-sampling</td></tr>`;

  // 3. Baris Inokulasi + Tanggal & waktu
  const inokulasiRows = inokulasiList.length > 0
    ? inokulasiList.map(r => `
        <tr>
          <td>${escapeHtml(pickField(r, ['noUnikMedia', 'mediaPelarut', 'No_Unik_Media', 'noUnik']))}</td>
          <td>${escapeHtml(pickField(r, ['pengenceran', 'faktorPengenceran', 'Faktor_Pengenceran']))}</td>
          <td>${escapeHtml(pickField(r, ['mediaAgar', 'Media_Agar', 'agar']))}</td>
          <td>${escapeHtml(pickField(r, ['durasi', 'Durasi']))}</td>
          <td>${escapeHtml(pickField(r, ['pic', 'PIC']))}</td>
        </tr>`).join('')
    : `<tr><td colspan="5" style="color:#64748b;">Tidak ada data inokulasi</td></tr>`;

  const inokulasiDateText = inokulasiList.length > 0
    ? inokulasiList.map(r => escapeHtml(pickField(r, ['timestamp', 'tanggal', 'Timestamp', 'Tanggal']))).join('<br/>')
    : '-';

  // 4. Baris Inkubasi
  const inkubasiRows = inkubasiList.length > 0
    ? inkubasiList.map(r => {
        const suhuRaw = pickField(r, ['suhu', 'Suhu'], '-');
        const suhuTxt = suhuRaw !== '-' && !String(suhuRaw).includes('°') ? `${suhuRaw}°C` : suhuRaw;
        return `
          <tr>
            <td>${escapeHtml(pickField(r, ['kodeInkubator', 'inkubator', 'Kode_Inkubator', 'kode']))}</td>
            <td>${escapeHtml(suhuTxt)}</td>
            <td>${escapeHtml(pickField(r, ['durasi', 'Durasi']))}</td>
            <td>${escapeHtml(pickField(r, ['pic', 'PIC']))}</td>
            <td>${escapeHtml(pickField(r, ['timestamp', 'tanggal', 'Timestamp', 'Tanggal']))}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="5" style="color:#64748b;">Tidak ada data inkubasi</td></tr>`;

  // 5. Traceability Media (bisa berupa array data.mediaTrace atau objek map berdasarkan No Unik Media)
  const mediaBlocks = buildTraceabilityMediaBlocks(data, inokulasiList);

  const currentPic = window.APP_STATE?.currentPIC || window.currentUser?.name || '-';
const initialDownloadedAt = new Date().toLocaleString('id-ID', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
});

const buildSheetFooter = (pageNum, totalPages = 2) => `
  <div class="a4-footer" style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:0 24px 12px;">
    <span class="a4-footer-meta" style="position:relative;z-index:1;font-size:10px;font-weight:600;color:#ffffff;line-height:1.3;opacity:0.95;">
      Diunduh: ${escapeHtml(initialDownloadedAt)} &bull; PIC: ${escapeHtml(currentPic)}
    </span>
    <span style="position:relative;z-index:1;font-size:11px;font-weight:700;color:#ffffff;letter-spacing:0.3px;white-space:nowrap;">
      Hal ${pageNum} / ${totalPages}
    </span>
  </div>
`;

 const headerHtml = `
    <div class="a4-header">
      <div>
        <div style="font-size:22px;font-weight:900;letter-spacing:0.5px;line-height:1.15;">REKAMAN TEKNIS</div>
        <div style="font-size:21px;font-weight:900;color:#f5d033;line-height:1.15;">Lab Mikrobiologi</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:18px;font-weight:800;line-height:1.2;">No. Material</div>
        <div style="font-size:20px;font-weight:900;color:#f5d033;line-height:1.2;">${escapeHtml(noMaterial)}</div>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div id="a4ReportSheet" style="display:flex;flex-direction:column;gap:24px;">
      <!-- HALAMAN 1 -->
      <div class="a4-sheet">
        <div>
          ${headerHtml}
          <div class="a4-body">
            <!-- Komposit sampel -->
            <div class="a4-section-title">Komposit sampel</div>
            <table class="a4-table" style="margin-bottom:16px;">
              <thead>
                <tr>
                  <th>Kode komposit</th>
                  <th>Hasil timbang (g)</th>
                  <th>PIC</th>
                  <th>Tanggal &amp; waktu</th>
                </tr>
              </thead>
              <tbody>${kompositRows}</tbody>
            </table>

            <!-- Sub-sampling -->
            <div class="a4-section-title">Sub-sampling</div>
            <table class="a4-table" style="margin-bottom:16px;">
              <thead>
                <tr>
                  <th>Kode komposit</th>
                  <th>Hasil timbang (g)</th>
                  <th>PIC</th>
                  <th>Tanggal &amp; waktu</th>
                </tr>
              </thead>
              <tbody>${subSamplingRows}</tbody>
            </table>

            <!-- Inokulasi -->
            <div class="a4-section-title">Inokulasi</div>
            <table class="a4-table">
              <thead>
                <tr>
                  <th>Media pelarut</th>
                  <th>Pengenceran</th>
                  <th>Media agar</th>
                  <th>Durasi</th>
                  <th>PIC</th>
                </tr>
              </thead>
              <tbody>${inokulasiRows}</tbody>
            </table>

            <table class="a4-subdate-table">
              <thead>
                <tr><th>Tanggal &amp; waktu</th></tr>
              </thead>
              <tbody>
                <tr><td>${inokulasiDateText}</td></tr>
              </tbody>
            </table>

            <!-- Inkubasi -->
            <div class="a4-section-title">Inkubasi</div>
            <table class="a4-table" style="margin-bottom:22px;">
              <thead>
                <tr>
                  <th>Inkubator</th>
                  <th>Suhu</th>
                  <th>Durasi</th>
                  <th>PIC</th>
                  <th>Tanggal &amp; waktu</th>
                </tr>
              </thead>
              <tbody>${inkubasiRows}</tbody>
            </table>
          </div>
        </div>
        <div class="a4-footer"></div>
      </div>

      <!-- HALAMAN 2: TRACEABILITY MEDIA -->
      <div class="a4-sheet" style="page-break-before: always; break-before: page;">
        <div>
          ${headerHtml}
          <div class="a4-body">
            <div class="a4-section-title" style="font-size:16px;margin-bottom:10px;">Traceability Media</div>
            ${mediaBlocks}
          </div>
        </div>
        ${buildSheetFooter(2, 2)}
      </div>
    </div>
  `;
}

function buildTraceabilityMediaBlocks(data, inokulasiList) {
  // Kumpulkan daftar media unik dari response backend (data.mediaTrace) atau dari inokulasiList
  let traceItems = [];

  if (Array.isArray(data.mediaTrace) && data.mediaTrace.length > 0) {
    traceItems = data.mediaTrace;
  } else {
    const uniqueIds = new Set();
    inokulasiList.forEach(item => {
      const pelarut = pickField(item, ['noUnikMedia', 'mediaPelarut', 'No_Unik_Media', 'noUnik'], '');
      const agar = pickField(item, ['mediaAgar', 'Media_Agar', 'agar'], '');
      if (pelarut && pelarut !== '-') uniqueIds.add(pelarut);
      if (agar && agar !== '-') uniqueIds.add(agar);
    });

    const timbangList = Array.isArray(data.penimbangan) ? data.penimbangan : [];
    const larutList = Array.isArray(data.pelarutan) ? data.pelarutan : [];
    const sterilList = Array.isArray(data.sterilisasiMedia) ? data.sterilisasiMedia : [];
    const phList = Array.isArray(data.cekPH) ? data.cekPH : [];

    uniqueIds.forEach(id => {
      const t = timbangList.find(x => pickField(x, ['noUnik', 'noUnikMedia', 'No_Unik_Media'], '') === id) || timbangList[0] || {};
      const l = larutList.find(x => pickField(x, ['noUnik', 'noUnikMedia', 'No_Unik_Media'], '') === id) || larutList[0] || {};
      const s = sterilList.find(x => pickField(x, ['noUnik', 'noUnikMedia', 'No_Unik_Media'], '') === id) || sterilList[0] || {};
      const p = phList.find(x => pickField(x, ['noUnik', 'noUnikMedia', 'No_Unik_Media'], '') === id) || phList[0] || {};

      traceItems.push({
        label: 'Media pelarut',
        noUnikMedia: id,
        pembuatan: {
          tanggal: pickField(l, ['timestamp', 'tanggal', 'Timestamp'], pickField(t, ['timestamp', 'tanggal', 'Timestamp'], '-')),
          kadar: pickField(t, ['hasilTimbang', 'berat', 'Hasil_Timbang'], '-'),
          aquades: pickField(l, ['kodeAquades', 'aquades', 'Kode_Aquades'], '-'),
          volume: pickField(l, ['volume', 'Volume'], '-'),
          pic: pickField(l, ['pic', 'PIC'], pickField(t, ['pic', 'PIC'], '-'))
        },
        sterilisasi: {
          tanggal: pickField(s, ['timestamp', 'tanggal', 'Timestamp'], '-'),
          autoclave: pickField(s, ['kodeAutoclave', 'autoclave', 'Kode_Autoclave'], '-'),
          suhu: pickField(s, ['suhu', 'Suhu'], '-'),
          tekanan: pickField(s, ['tekanan', 'Tekanan'], '-'),
          durasi: pickField(s, ['durasi', 'Durasi'], '-'),
          pic: pickField(s, ['pic', 'PIC'], '-')
        },
        cekPH: {
          tanggal: pickField(p, ['timestamp', 'tanggal', 'Timestamp'], '-'),
          nilaiPH: pickField(p, ['hasilPH', 'nilaiPH', 'Hasil_pH', 'ph'], '-'),
          pic: pickField(p, ['pic', 'PIC'], '-')
        }
      });
    });
  }

  if (traceItems.length === 0) {
    return `<div style="font-size:12px;color:#64748b;">Tidak ada data traceability media terkait.</div>`;
  }

  return traceItems.map((m, idx) => {
    const label = m.label || (idx === 0 ? 'Media pelarut' : 'Media agar');
    const kodeMedia = pickField(m, ['noUnikMedia', 'noUnik', 'kode'], '-');
    const pm = m.pembuatan || {};
    const sm = m.sterilisasi || {};
    const ph = m.cekPH || {};

    const kadarTxt = pm.kadar && pm.kadar !== '-' && !String(pm.kadar).includes('g') ? `${pm.kadar} g` : (pm.kadar || '-');
    const volTxt = pm.volume && pm.volume !== '-' && !String(pm.volume).includes('mL') ? `${pm.volume}mL` : (pm.volume || '-');
    const suhuTxt = sm.suhu && sm.suhu !== '-' && !String(sm.suhu).includes('°') ? `${sm.suhu} °C` : (sm.suhu || '-');
    const tekTxt = sm.tekanan && sm.tekanan !== '-' && !String(sm.tekanan).includes('atm') ? `${sm.tekanan} atm` : (sm.tekanan || '-');

    return `
      <div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:800;color:#0f172a;">${escapeHtml(label)}</div>
        <div style="font-size:14px;font-weight:800;color:#4b428a;margin-bottom:8px;">${escapeHtml(kodeMedia)}</div>

        <table class="a4-trace-table">
          <thead>
            <tr>
              <th>Pembuatan Media</th>
              <th>Sterilisasi Media</th>
              <th>Cek pH Media</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                Tanggal : ${escapeHtml(pm.tanggal || '-')}<br/>
                Kadar : ${escapeHtml(kadarTxt)}<br/>
                Aquades pelarut : ${escapeHtml(pm.aquades || '-')}<br/>
                Volume total : ${escapeHtml(volTxt)}<br/>
                PIC : ${escapeHtml(pm.pic || '-')}
              </td>
              <td>
                Tanggal : ${escapeHtml(sm.tanggal || '-')}<br/>
                Autoclave : ${escapeHtml(sm.autoclave || '-')}<br/>
                Suhu : ${escapeHtml(suhuTxt)}<br/>
                Tekanan : ${escapeHtml(tekTxt)}<br/>
                Durasi : ${escapeHtml(sm.durasi || '-')}<br/>
                PIC : ${escapeHtml(sm.pic || '-')}
              </td>
              <td>
                Tanggal : ${escapeHtml(ph.tanggal || '-')}<br/>
                Nilai pH : ${escapeHtml(ph.nilaiPH || '-')}<br/>
                PIC : ${escapeHtml(ph.pic || '-')}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }).join('');
}

async function downloadSearchReportPDF() {
  const wrapper = document.getElementById('a4ReportSheet');
  if (!wrapper) return alert('Cari data terlebih dahulu sebelum mengunduh PDF!');

  const sheets = Array.from(wrapper.querySelectorAll('.a4-sheet'));
  if (sheets.length === 0) return alert('Sheet laporan tidak ditemukan!');

  const btnPdf = document.getElementById('btnDownloadPdfA4');
  const prevText = btnPdf ? btnPdf.innerText : '';
  if (btnPdf) btnPdf.innerText = 'Membuat PDF...';

  const prevGap = wrapper.style.gap;
  const prevBreakStyles = sheets.map(s => ({
    pageBreakBefore: s.style.pageBreakBefore,
    breakBefore: s.style.breakBefore,
    margin: s.style.margin
  }));

  wrapper.style.gap = '0px';
  sheets.forEach(s => {
    s.style.pageBreakBefore = 'auto';
    s.style.breakBefore = 'auto';
    s.style.margin = '0';
  });

  const prevScrollY = window.scrollY;
  window.scrollTo(0, 0);

  try {
    const cleanMat = (currentSearchedMaterial || 'Rekaman_Teknis').replace(/[^a-zA-Z0-9_-]/g, '_');

    const opt = {
      margin: 0,
      filename: `Rekaman_Teknis_${cleanMat}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        scrollX: 0,
        scrollY: 0,
        logging: false
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all'] }
    };

const downloadTime = new Date().toLocaleString('id-ID', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
});
const downloaderPic =
  window.APP_STATE?.currentPIC ||
  document.querySelector('.subpage-pic-name')?.textContent?.trim() ||
  '-';

const prevMetas = Array.from(wrapper.querySelectorAll('.a4-footer-meta')).map(el => {
  const prev = el.textContent;
  el.textContent = `Diunduh: ${downloadTime} • PIC: ${downloaderPic}`;
  return prev;
});

    const worker = html2pdf().set(opt);
    let pdfDoc = null;

    for (let i = 0; i < sheets.length; i++) {
      // Clone per sheet agar html2pdf memproses 1 lembar bersih tanpa sisa halaman kosong
      const clone = sheets[i].cloneNode(true);
      clone.style.margin = '0';
      clone.style.pageBreakBefore = 'auto';
      clone.style.breakBefore = 'auto';

      const canvas = await html2pdf()
        .set(opt)
        .from(clone)
        .toContainer()
        .toCanvas()
        .get('canvas');

      const imgData = canvas.toDataURL('image/jpeg', 0.98);

      if (!pdfDoc) {
        await worker.from(clone).toImg().toPdf().get('pdf').then(p => { pdfDoc = p; });
        // Ganti halaman 1 dengan hasil canvas yang proporsional penuh
        const pageW = pdfDoc.internal.pageSize.getWidth();
        const pageH = pdfDoc.internal.pageSize.getHeight();
        const ratio = canvas.height / canvas.width;
        const renderH = Math.min(pageH, pageW * ratio);

        pdfDoc.deletePage(1);
        pdfDoc.addPage('a4', 'portrait');
        pdfDoc.addImage(imgData, 'JPEG', 0, 0, pageW, renderH, undefined, 'FAST');
      } else {
        const pageW = pdfDoc.internal.pageSize.getWidth();
        const pageH = pdfDoc.internal.pageSize.getHeight();
        const ratio = canvas.height / canvas.width;
        const renderH = Math.min(pageH, pageW * ratio);

        pdfDoc.addPage('a4', 'portrait');
        pdfDoc.addImage(imgData, 'JPEG', 0, 0, pageW, renderH, undefined, 'FAST');
      }
    }

    if (pdfDoc) {
      pdfDoc.save(`Rekaman_Teknis_${cleanMat}.pdf`);
    }
  } catch (err) {
    console.error('PDF export error:', err);
    alert('Gagal membuat PDF: ' + (err?.message || err));
  } finally {
    window.scrollTo(0, prevScrollY);
    wrapper.style.gap = prevGap;
    sheets.forEach((s, i) => {
      s.style.pageBreakBefore = prevBreakStyles[i].pageBreakBefore;
      s.style.breakBefore = prevBreakStyles[i].breakBefore;
      s.style.margin = prevBreakStyles[i].margin;
    });
    if (btnPdf) btnPdf.innerText = prevText || '⬇ Download PDF A4';
  }
}

function runQuickSearchMaterial() {
  const quickEl = document.getElementById('menuQuickSearchInput');
  const raw = String(quickEl?.value || '').trim();
  const code = typeof extractSampleCode10or12 === 'function'
    ? extractSampleCode10or12(raw)
    : raw.split(/\s+/)[0].toUpperCase();

  if (quickEl) quickEl.value = code;
  if (!code) return alert('Masukkan atau scan No. Material terlebih dahulu!');

  const searchEl = document.getElementById('search_noMaterial');
  if (searchEl) searchEl.value = code;

  if (typeof showPage === 'function') showPage('pencarian');
  if (typeof searchMaterialData === 'function') searchMaterialData();
}

function initQuickSearchHid() {
  const quickEl = document.getElementById('menuQuickSearchInput');
  if (!quickEl || quickEl.dataset.hidQuickBound === '1') return;

  quickEl.dataset.hidQuickBound = '1';
  quickEl.setAttribute('maxlength', '64');

  let isNormalizing = false;
  let lockedToken = '';
  let enterTimer = null;

  const extractCode = (val) => {
    if (typeof extractSampleCode10or12 === 'function') {
      return extractSampleCode10or12(val);
    }
    const first = String(val || '').replace(/[\r\n]+/g, ' ').trim().split(/\s+/)[0] || '';
    const alpha = first.replace(/[^A-Za-z0-9]/g, '');
    const match = alpha.match(/^[A-Za-z0-9]{12}|^[A-Za-z0-9]{10}/);
    return (match ? match[0] : first).toUpperCase();
  };

  const clampOnCommit = () => {
    isNormalizing = true;
    try {
      const raw = String(quickEl.value || '').replace(/[\r\n]+/g, ' ').trim();
      const finalVal = raw ? extractCode(raw) : '';
      quickEl.value = finalVal;
      lockedToken = finalVal;
      return finalVal;
    } finally {
      isNormalizing = false;
    }
  };

  const syncHidInput = () => {
    if (isNormalizing) return;
    isNormalizing = true;
    try {
      const cleaned = String(quickEl.value || '').replace(/[\r\n]+/g, ' ').replace(/^\s+/, '');
      if (!cleaned) {
        lockedToken = '';
        quickEl.value = '';
        return;
      }
      if (/\s/.test(cleaned)) {
        const extracted = extractCode(cleaned.split(/\s+/)[0]);
        lockedToken = extracted;
        if (quickEl.value !== extracted) quickEl.value = extracted;
      }
    } finally {
      isNormalizing = false;
    }
  };

  quickEl.addEventListener('beforeinput', (e) => {
    if (isNormalizing) return;
    if (lockedToken && (e.inputType === 'insertText' || e.inputType === 'insertCompositionText')) {
      if (String(quickEl.value || '').trim().length > 0 && e.data && !/[\r\n]/.test(e.data)) {
        e.preventDefault();
      }
    }
  });

  quickEl.addEventListener('input', () => {
    if (/[\r\n]/.test(quickEl.value)) {
      clampOnCommit();
      clearTimeout(enterTimer);
      enterTimer = setTimeout(() => {
        if (typeof runQuickSearchMaterial === 'function') runQuickSearchMaterial();
      }, 50);
      return;
    }
    if (!String(quickEl.value || '').trim()) lockedToken = '';
    syncHidInput();
  });

  quickEl.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    isNormalizing = true;
    try {
      const finalVal = extractCode(text);
      quickEl.value = finalVal;
      lockedToken = finalVal;
    } finally {
      isNormalizing = false;
    }
  });

  quickEl.addEventListener('blur', clampOnCommit);
  quickEl.addEventListener('focus', () => {
    if (!String(quickEl.value || '').trim()) lockedToken = '';
  });

  quickEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.keyCode !== 13) return;
    e.preventDefault();
    e.stopPropagation();
    const code = clampOnCommit();
    if (code && typeof runQuickSearchMaterial === 'function') {
      runQuickSearchMaterial();
    }
  }, true);
}
