async function searchMaterialData() {
  const noMat = document.getElementById('search_noMaterial').value.trim();
  if (!noMat) return alert("Masukkan No Material!");
  const container = document.getElementById('searchResultContainer');
  container.innerHTML = `<p class="text-sm text-slate-500">Mencari riwayat rekaman teknis...</p>`;

  try {
    const res = await fetch(`${CONFIG.GAS_URL}?action=searchMaterial&no_material=${encodeURIComponent(noMat)}`);
    const data = await res.json();
    if (data.status !== 'success') {
      container.innerHTML = `<div class="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">${data.message}</div>`;
      return;
    }

    container.innerHTML = `
      <div class="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
        <h3 class="font-bold text-lg text-emerald-950">No. Material: ${data.no_material}</h3>
      </div>

      <div class="border rounded-lg p-3">
        <h4 class="font-bold text-blue-900 mb-2">1. Komposit Sampel</h4>
        ${data.komposit.map(k => `<div class="text-sm border-b py-1">Kode Komposit: <b>${k.kode_komposit}</b> | Timbang: <b>${k.hasil_timbang} g</b> | PIC: ${k.pic} | Waktu: ${k.timestamp}</div>`).join('')}
      </div>

      <div class="border rounded-lg p-3">
        <h4 class="font-bold text-blue-900 mb-2">2. Inokulasi</h4>
        ${data.inokulasi.length ? data.inokulasi.map(i => `<div class="text-sm border-b py-1">No Unik Media: <b>${i.no_unik_media}</b> | Pengenceran: ${i.faktor_pengenceran} | Agar: ${i.media_agar} | Durasi: <b>${i.durasi}</b> | PIC: ${i.pic} | Waktu: ${i.timestamp}</div>`).join('') : '<p class="text-xs text-slate-400">Belum ada data inokulasi</p>'}
      </div>

      <div class="border rounded-lg p-3">
        <h4 class="font-bold text-blue-900 mb-2">3. Inkubasi</h4>
        ${data.inkubasi.length ? data.inkubasi.map(ink => `<div class="text-sm border-b py-1">Inkubator: <b>${ink.kode_inkubator}</b> | Suhu: ${ink.suhu}°C | Durasi: <b>${ink.durasi}</b> | PIC: ${ink.pic} | Waktu: ${ink.timestamp}</div>`).join('') : '<p class="text-xs text-slate-400">Belum ada data inkubasi</p>'}
      </div>

      <div class="border rounded-lg p-3 bg-slate-50">
        <h4 class="font-bold text-indigo-900 mb-2">4. Media yang Digunakan (Traceability Media)</h4>
        <p class="text-xs font-bold mt-2">Cek pH Media:</p>
        ${data.media_used.ph.map(p => `<div class="text-sm">No Unik: <b>${p.no_unik_media}</b> | pH: <b>${p.hasil_pH}</b></div>`).join('') || '<span class="text-xs text-slate-400">-</span>'}
        
        <p class="text-xs font-bold mt-2">Pembuatan Media (Penimbangan & Pelarutan):</p>
        ${data.media_used.penimbangan.map(tm => `<div class="text-sm">Tgl: ${tm.timestamp} | Timbang: <b>${tm.hasil_timbang} g</b> | PIC: ${tm.pic}</div>`).join('') || '<span class="text-xs text-slate-400">-</span>'}
        ${data.media_used.pelarutan.map(pl => `<div class="text-sm">Aquades: <b>${pl.kode_aquades}</b> | Volume: <b>${pl.volume} mL</b> | PIC: ${pl.pic}</div>`).join('') || ''}

        <p class="text-xs font-bold mt-2">Sterilisasi Media:</p>
        ${data.media_used.sterilisasi.map(sm => `<div class="text-sm">Tgl: ${sm.timestamp} | Autoclave: <b>${sm.autoclave}</b> | Suhu: ${sm.suhu}°C | Tekanan: ${sm.tekanan} | PIC: ${sm.pic}</div>`).join('') || '<span class="text-xs text-slate-400">-</span>'}
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p class="text-red-600 text-sm">Error: ${err}</p>`;
  }
}
