/* ============================================================
   GLOBAL STATE
============================================================ */
const OSRM_PUBLIK = 'https://router.project-osrm.org';
const OSRM_KEY = 'routepro_osrm_v12';
const GRAPHHOPPER_BASE = 'https://graphhopper.com/api/1';
const GRAPHHOPPER_MAX_POINTS = 5;
const FETCH_TIMEOUT = 30000;
const CONFIG_KEY = 'routepro_config_v12';
const REQ_KEY = 'routepro_reqjam_v12';
const JALUR_KEY = 'routepro_jalur_v12';
const MANUAL_KEY = 'routepro_manual_v12';

let dataToko = [];
let hasilRute = [];
let map = null, mapJalur = null, mapAnimasi = null;
let rincianWaktu = null;
let bbmRincian = null;
let multiHariLog = [];
let jamRequestData = {};
let reqJamList = [];
let daftarJalurBaru = [];
let ruteManual = [];
let tokoManual = [];
let firstTokoTerpilih = null;
let customRestStops = [];
function renderRestStopInputs() {
  const host = document.getElementById('restStopList'); if (!host) return;
  host.innerHTML = customRestStops.map((p,i) => `<div class="card" style="padding:10px;margin:8px 0;border:1px solid var(--border);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><b>Titik Istirahat ${i+1}</b><button type="button" class="btn btn-danger btn-sm" data-rest-remove="${i}">Hapus</button></div><div class="row"><div class="form-group"><label>Nama Lokasi</label><input type="text" data-rest-name="${i}" value="${escapeHtml(p.name||'')}" placeholder="Nama tempat istirahat"></div><div class="form-group"><label>Latitude</label><input type="number" step="any" data-rest-lat="${i}" value="${p.lat??''}" placeholder="-6.9"></div><div class="form-group"><label>Longitude</label><input type="number" step="any" data-rest-lon="${i}" value="${p.lon??''}" placeholder="107.5"></div></div></div>`).join('');
}
document.getElementById('btnAddRestStop')?.addEventListener('click', () => { customRestStops.push({name:'',lat:'',lon:''}); renderRestStopInputs(); });
document.getElementById('restStopList')?.addEventListener('input', e => { const el=e.target; const i=Number(el.dataset.restName??el.dataset.restLat??el.dataset.restLon); if(!Number.isInteger(i)||!customRestStops[i]) return; if(el.dataset.restName!==undefined) customRestStops[i].name=el.value; if(el.dataset.restLat!==undefined) customRestStops[i].lat=el.value; if(el.dataset.restLon!==undefined) customRestStops[i].lon=el.value; });
document.getElementById('restStopList')?.addEventListener('click', e => { const b=e.target.closest('[data-rest-remove]'); if(!b) return; customRestStops.splice(Number(b.dataset.restRemove),1); renderRestStopInputs(); });


const gpsState = { points: [], polyline: null, markerLayer: null, heatLayer: null, arrowLayer: null, startEndLayer: null, color: '#2E86C1', lineWidth: 4, lineOpacity: 0.8, fileName: '', workbook: null };
const GPS_PALETTE = ['#2E86C1','#E74C3C','#27AE60','#F39C12','#8E44AD','#16A085','#E91E63','#34495E','#000000','#FFFFFF'];

let gpsMap = null;
let gpsWorkbook = null, optWorkbook = null, trackerWorkbook = null;
let gpsSelectedSheet = null, optSelectedSheet = null, trackerSelectedSheet = null;
let gpsFileName = '', optFileName = '', trackerFileName = '';
let petaHasilTerakhir = null;

const animState = { source: 'jalur', jalurId: null, marker: null, trail: null, fullPath: [], cumDist: [], totalDist: 0, progress: 0, isPlaying: false, speedMultiplier: 30, rafId: null, baseSpeed: 60 };
const trackerState = { points: [], marker: null, trail: null, fullPath: [], cumDist: [], totalDist: 0, progress: 0, isPlaying: false, speedMultiplier: 30, rafId: null, lastTs: 0, fileName: '', startTime: null, endTime: null };

/* ============================================================
   PAGE NAVIGATION
============================================================ */
const PAGE_META = {
  gps: { title:'📍 GPS Route Viewer', sub:'Import file GPS, visualisasi jalur, heatmap, dan export KML' },
  optimasi: { title:'🚀 Optimasi Rute', sub:'Upload data toko, atur parameter, dan hitung rute optimal' },
  hasil: { title:'📊 Hasil Optimasi', sub:'Lihat ringkasan, peta, dan detail urutan kunjungan' },
  animasi: { title:'🎬 Animasi Rute', sub:'Putar simulasi dari jalur tersimpan atau file tracker sopir' },
  jalur: { title:'🛣️ Jalur Tersimpan', sub:'Daftar jalur baru yang sudah dibuat dan tersimpan' },
  kelola: { title:'🏪 Kelola Toko', sub:'Tambah, edit, dan hapus toko manual' },
  export: { title:'💾 Export & Backup', sub:'Download KML/GeoJSON atau backup seluruh data' },
  odoo: { title:'🏭 Odoo Transport Scheduling', sub:'Optimasi jadwal transport dari data export Odoo' },
  cektoko: { title:'🔎 Cek Toko Dilewati', sub:'Bandingkan jalur KML sopir dengan titik toko' }
};

function switchPage(page) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  document.querySelectorAll('.page-view').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
  const meta = PAGE_META[page] || {};
  document.getElementById('pageTitle').textContent = meta.title || '';
  document.getElementById('pageSub').textContent = meta.sub || '';
  window.scrollTo({top:0, behavior:'smooth'});
  if (page === 'gps') setTimeout(() => { if (!gpsMap) gpsInitMap(); else gpsMap.invalidateSize(); }, 150);
  if (page === 'jalur') setTimeout(() => { if (mapJalur) mapJalur.invalidateSize(); }, 150);
  if (page === 'animasi') setTimeout(() => { if (mapAnimasi) mapAnimasi.invalidateSize(); }, 150);
  if (page === 'hasil') {
    setTimeout(() => { if (map) map.invalidateSize(); else if (petaHasilTerakhir) renderPetaHasil(petaHasilTerakhir); }, 150);
    setTimeout(() => { if (map) map.invalidateSize(); }, 400);
  }
  if (page === 'cektoko') {
    const frame = document.getElementById('cekTokoFrame');
    if (frame && !frame.dataset.loaded) {
      frame.src = 'cek-toko/index.html';
      frame.dataset.loaded = '1';
    }
  }
  if (page === 'odoo') {
    const frame = document.getElementById('odooModuleFrame');
    if (frame && !frame.dataset.loaded) {
      frame.src = 'odoo/index.html';
      frame.dataset.loaded = '1';
    }
  }
}

/* ===== INTEGRASI ODOO SCH KE OPTIMASI UTAMA ===== */
window.addEventListener('message', function(event) {
  const frame = document.getElementById('odooModuleFrame');
  if (!frame || event.source !== frame.contentWindow) return;
  const msg = event.data || {};
  if (msg.type === 'ROUTEPRO_ODOO_REQ_CONFIG') {
    const gv = id => { const el = document.getElementById(id); return el ? el.value : ''; };
    const gn = id => { const v = parseFloat(gv(id)); return Number.isFinite(v) ? v : null; };
    try {
      event.source.postMessage({type:'ROUTEPRO_ODOO_CONFIG', config:{
        kecepatan:gn('paramKecepatan'), bongkar:gn('paramBongkar'), persiapan:gn('paramPersiapan'), istirahat:gn('paramIstirahat'),
        istirahatSetelahJam:gn('istirahatSetelahJam'), jamBerangkat:gv('jamBerangkat'), jamMulai:gv('jamMulai'), jamSelesai:gv('jamSelesai'),
        modeRute:ambilModeRute(), osrmServer:gv('osrmServer').trim(),
        pakaiTol:!!(document.getElementById('pakaiTol')||{}).checked, arahTol:(document.getElementById('arahTol')||{}).value||'pp', ghApiKey:gv('ghApiKey').trim(),
        kecepatanTol:gn('paramKecepatanTol'), biayaTolPerKm:gn('paramBiayaTol'), gerbangTolMenit:gn('paramGerbangTol'),
        konsumsiBBM:gn('paramKonsumsiBBM'), hargaBBM:gn('paramHargaBBM'),
        customRestStops:(customRestStops||[]).map(p => ({name:p.name, lat:p.lat, lon:p.lon}))
      }}, '*');
    } catch (e) { console.warn('Gagal mengirim konfigurasi ke modul Odoo', e); }
    return;
  }
  if (msg.type !== 'ROUTEPRO_ODDO_SCH') return;
  if (!Array.isArray(msg.stops) || !msg.stops.length) {
    showToast('SCH tidak memiliki titik koordinat valid.', 'warn'); return;
  }
  const rows = msg.stops.map((t, i) => ({
    'Nama Toko': String(t.nama || `Titik ${i+1}`),
    'Latitude': Number(t.lat),
    'Longitude': Number(t.lon),
    'Jenis Odoo': String(t.jenis || '')
  })).filter(r => Number.isFinite(r.Latitude) && Number.isFinite(r.Longitude));
  if (!rows.length) { showToast('Tidak ada koordinat valid dari SCH tersebut.', 'error'); return; }
  prosesDataToko(rows, `Odoo SCH ${msg.sch}`, `Odoo Transport Scheduling · ${msg.sch}`);
  if (msg.depot && Number.isFinite(Number(msg.depot.lat)) && Number.isFinite(Number(msg.depot.lng))) {
    document.getElementById('gudangLat').value = Number(msg.depot.lat);
    document.getElementById('gudangLon').value = Number(msg.depot.lng);
  }
  document.getElementById('optFileInfo').insertAdjacentHTML('afterbegin',
    `<div class="info-box success" style="margin-bottom:8px;">✅ Sumber data: Odoo Transport Scheduling · SCH <b>${escapeHtml(msg.sch)}</b>. ${rows.length} titik valid diimpor. Anda tetap dapat mengganti sumber dengan upload Excel/CSV seperti biasa.</div>`);
  document.getElementById('uploadStatus').innerHTML =
    `<div class="info-box success">✅ ${rows.length} titik dari SCH ${escapeHtml(msg.sch)} siap dioptimasi.</div>`;
  switchPage('optimasi');
  showToast(`SCH ${msg.sch}: ${rows.length} titik berhasil dikirim ke Optimasi Rute.`, 'success', 5000);
});

document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => switchPage(btn.dataset.page)));

/* ============================================================
   THEME
============================================================ */
const btnTheme = document.getElementById('btnTheme');
btnTheme.addEventListener('click', () => {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  btnTheme.innerHTML = isDark ? '<span>☀️</span><span>Mode Terang</span>' : '<span>🌙</span><span>Mode Gelap</span>';
  localStorage.setItem('routepro_theme', isDark ? 'dark' : 'light');
});
if (localStorage.getItem('routepro_theme') === 'dark') {
  document.body.classList.add('dark');
  btnTheme.innerHTML = '<span>☀️</span><span>Mode Terang</span>';
}

/* ============================================================
   TOAST / LOADING
============================================================ */
function showToast(msg, type='info', duration=3500) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = msg;
  c.appendChild(t);
  setTimeout(() => { t.classList.add('fade-out'); setTimeout(() => t.remove(), 300); }, duration);
}
function showLoading(text='Memproses...') { document.getElementById('loadingText').textContent = text; document.getElementById('loadingOverlay').classList.add('show'); }
function hideLoading() { document.getElementById('loadingOverlay').classList.remove('show'); }

async function fetchWithTimeout(url, options={}, timeout=FETCH_TIMEOUT) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeout);
  try { const res = await fetch(url, {...options, signal:ctrl.signal}); clearTimeout(id); return res; }
  catch (err) { clearTimeout(id); if (err.name==='AbortError') throw new Error('Timeout: server tidak merespons'); throw err; }
}

/* ============================================================
   MAP BASE
============================================================ */
function initMapBase(mapInstance) {
  try { L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/positron' }).addTo(mapInstance); }
  catch(e) { L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapInstance); }
}

/* ============================================================
   UTIL
============================================================ */
function haversine(lat1,lon1,lat2,lon2) {
  const R=6371, toRad = d => d*Math.PI/180;
  const dLat = toRad(lat2-lat1), dLon = toRad(lon2-lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
  return 2*R*Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
function jarakKeDurasi(jarakMeter, kecepatanKmh) { return (jarakMeter/1000/kecepatanKmh)*3600; }
function menitKeHHMM(totalMenit) { let sisa = totalMenit % (24*60); if (sisa<0) sisa += 24*60; return String(Math.floor(sisa/60)).padStart(2,'0') + ':' + String(Math.round(sisa%60)).padStart(2,'0'); }
function menitKeHHMMDenganHari(totalMenit) { let hari = Math.floor(totalMenit/(24*60)); let sisa = totalMenit%(24*60); if (sisa<0) sisa += 24*60; const hhmm = String(Math.floor(sisa/60)).padStart(2,'0') + ':' + String(Math.round(sisa%60)).padStart(2,'0'); return hari>0 ? `${hhmm} (H+${hari})` : hhmm; }
function parseJamKeMenit(str) { if (!str) return null; const p = str.split(':'); if (p.length<2) return null; const h=parseInt(p[0],10),m=parseInt(p[1],10); if (isNaN(h)||isNaN(m)) return null; return h*60+m; }
function formatDurasi(detik) { if (!detik && detik!==0) return '-'; if (isNaN(detik)) return '-'; const tm = Math.round(detik/60), h = Math.floor(tm/60), m = tm%60; return h>0 ? `${h}j ${m}m` : `${m} mnt`; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeXML(s) { return String(s).replace(/[<>&'"]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[c])); }
function downloadFile(nama, konten, mime) {
  const blob = new Blob([konten], {type:mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ============================================================
   OSRM
============================================================ */
function osrmBase() { const el = document.getElementById('osrmServer'); const v = el ? el.value.trim() : ''; return v ? v.replace(/\/+$/,'') : OSRM_PUBLIK; }
let osrmTerakhir = 0;
async function osrmFetch(url, timeout=30000) {
  if (osrmBase()===OSRM_PUBLIK) { const tunggu = 1100-(Date.now()-osrmTerakhir); if (tunggu>0) await new Promise(r => setTimeout(r,tunggu)); osrmTerakhir = Date.now(); }
  const res = await fetchWithTimeout(url, {}, timeout);
  if (!res.ok) throw new Error(`OSRM error: ${res.status}`);
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error(`OSRM: ${data.code}`);
  return data;
}
const osrmKoord = pts => pts.map(p => `${p[1]},${p[0]}`).join(';');

async function ambilMatriksOSRM(points) {
  const N = points.length, B = 50;
  if (N <= 100) {
    const data = await osrmFetch(`${osrmBase()}/table/v1/driving/${osrmKoord(points)}?annotations=distance,duration`);
    return {dist:data.distances, dur:data.durations};
  }
  const dist = Array.from({length:N}, () => Array(N).fill(0));
  const dur = Array.from({length:N}, () => Array(N).fill(0));
  for (let i0=0; i0<N; i0+=B) {
    const A = points.slice(i0, i0+B);
    for (let j0=0; j0<N; j0+=B) {
      const C = points.slice(j0, j0+B);
      const src = A.map((_,k) => k).join(';');
      const dst = C.map((_,k) => A.length+k).join(';');
      const url = `${osrmBase()}/table/v1/driving/${osrmKoord(A.concat(C))}?sources=${src}&destinations=${dst}&annotations=distance,duration`;
      const data = await osrmFetch(url);
      for (let r=0; r<A.length; r++) for (let c=0; c<C.length; c++) { dist[i0+r][j0+c] = data.distances[r][c]; dur[i0+r][j0+c] = data.durations[r][c]; }
    }
  }
  return {dist, dur};
}

async function ambilRuteOSRM(points) {
  const MAX = 90;
  const satu = async pts => (await osrmFetch(`${osrmBase()}/route/v1/driving/${osrmKoord(pts)}?overview=full&geometries=geojson`)).routes[0];
  if (points.length <= MAX) return satu(points);
  let coords = [], distance = 0, duration = 0;
  for (let i=0; i<points.length-1; i+=MAX-1) {
    const r = await satu(points.slice(i, i+MAX));
    coords = coords.concat(coords.length ? r.geometry.coordinates.slice(1) : r.geometry.coordinates);
    distance += r.distance; duration += r.duration;
  }
  return {geometry:{type:'LineString',coordinates:coords}, distance, duration};
}

/* ============================================================
   GRAPHHOPPER — CHUNKING 5 TITIK
============================================================ */
async function ghRequestSingle(points, hindariTol, apiKey) {
  if (points.length > GRAPHHOPPER_MAX_POINTS) throw new Error(`Melebihi ${GRAPHHOPPER_MAX_POINTS} titik.`);
  const body = {
    profile:'car',
    points: points.map(p => [p[1],p[0]]),
    points_encoded:false,
    instructions:false,
    ...(hindariTol ? {avoid:'toll'} : {})
  };
  const res = await fetchWithTimeout(`${GRAPHHOPPER_BASE}/route?key=${apiKey}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  }, 30000);
  if (!res.ok) { const t = await res.text(); throw new Error(`HTTP ${res.status}: ${t.substring(0,200)}`); }
  const data = await res.json();
  if (!data.paths || !data.paths.length) throw new Error('Tidak ada rute dari GraphHopper');
  return data.paths[0];
}

/* ===== Arah penggunaan tol: pergi saja / pulang saja / pergi & pulang ===== */
function gabungRuteGH(a, b) {
  const ca = (a.points && a.points.coordinates) || [];
  const cb = (b.points && b.points.coordinates) || [];
  return {
    points: { type:'LineString', coordinates: ca.concat(ca.length && cb.length ? cb.slice(1) : cb) },
    distance: (a.distance||0) + (b.distance||0),
    time: (a.time||0) + (b.time||0),
    _chunked: !!(a._chunked || b._chunked),
    _chunks: (a._chunks||1) + (b._chunks||1)
  };
}
// titik = [pabrik, toko..., pabrik]. "Pergi" = pabrik sampai toko terakhir; "pulang" = toko terakhir kembali ke pabrik.
async function ambilRuteArahTol(titik, arah, apiKey) {
  if (arah === 'pp' || titik.length < 3) return await ambilRuteGraphHopper(titik, false, apiKey);
  const pergi = titik.slice(0, titik.length - 1);
  const pulang = titik.slice(titik.length - 2);
  if (arah === 'pergi') {
    const a = await ambilRuteGraphHopper(pergi, false, apiKey);
    const b = await ambilRuteGraphHopper(pulang, true, apiKey);
    return gabungRuteGH(a, b);
  }
  const a = await ambilRuteGraphHopper(pergi, true, apiKey);
  const b = await ambilRuteGraphHopper(pulang, false, apiKey);
  return gabungRuteGH(a, b);
}

async function ambilRuteGraphHopper(points, hindariTol, apiKey, onProgress) {
  if (points.length <= GRAPHHOPPER_MAX_POINTS) {
    if (onProgress) onProgress(1, 1);
    return await ghRequestSingle(points, hindariTol, apiKey);
  }
  const realChunks = [];
  let i = 0;
  while (i < points.length - 1) {
    const start = i;
    const end = Math.min(start + GRAPHHOPPER_MAX_POINTS - 1, points.length - 1);
    const chunk = points.slice(start, end + 1);
    if (chunk.length >= 2) realChunks.push(chunk);
    if (end >= points.length - 1) break;
    i = end;
  }
  const totalReq = realChunks.length;
  let doneReq = 0;
  let allCoords = [], totalDistM = 0, totalDurMs = 0;
  for (let ci = 0; ci < realChunks.length; ci++) {
    const chunk = realChunks[ci];
    if (chunk.length > GRAPHHOPPER_MAX_POINTS) throw new Error(`Chunk ${ci+1} berukuran ${chunk.length}.`);
    try {
      const path = await ghRequestSingle(chunk, hindariTol, apiKey);
      const coords = (path.points && path.points.coordinates) ? path.points.coordinates.map(c => [c[1], c[0]]) : [];
      const coordsToAdd = (ci === 0) ? coords : coords.slice(1);
      allCoords = allCoords.concat(coordsToAdd);
      totalDistM += path.distance || 0;
      totalDurMs += path.time || 0;
      doneReq++;
      if (onProgress) onProgress(doneReq, totalReq);
      if (ci < realChunks.length - 1) await new Promise(r => setTimeout(r, 400));
    } catch (err) { throw new Error(`Chunk ${ci+1}/${totalReq}: ${err.message}`); }
  }
  return {
    points: { type: 'LineString', coordinates: allCoords.map(c => [c[1], c[0]]) },
    distance: totalDistM, time: totalDurMs,
    _chunked: true, _chunks: totalReq
  };
}
function ghPathKeLatLng(ghPath) {
  if (!ghPath.points || !ghPath.points.coordinates) return [];
  return ghPath.points.coordinates.map(c => [c[1],c[0]]);
}

/* ============================================================
   OPTIMASI ALGORITMA (3-OPT LIGHT untuk hasil lebih optimal)
============================================================ */
function hitungTotalRute(urutan, mD) {
  if (!urutan.length) return 0;
  let total = mD[0][urutan[0]] || 0;
  for (let i=0; i<urutan.length-1; i++) total += mD[urutan[i]][urutan[i+1]] || 0;
  total += mD[urutan[urutan.length-1]][0] || 0;
  return total;
}
function nearestNeighbor(n, mD) {
  const dikunjungi = new Array(n+1).fill(false); dikunjungi[0] = true;
  let cur = 0; const urutan = [];
  for (let step=0; step<n; step++) {
    let best = -1, bestDist = Infinity;
    for (let j=1; j<=n; j++) { if (dikunjungi[j]) continue; const d = mD[cur][j]; if (d!=null && d<bestDist) {bestDist=d;best=j;} }
    if (best===-1) break;
    dikunjungi[best] = true; urutan.push(best); cur = best;
  }
  return urutan;
}
function farthestNeighbor(n, mD) {
  const visited = new Array(n+1).fill(false); visited[0] = true;
  let cur = 0; const order = [];
  for (let step=0; step<n; step++) {
    let best = -1, bestDist = -Infinity;
    for (let j=1; j<=n; j++) { if (visited[j]) continue; const d = mD[cur][j]; if (d!=null && d>bestDist) {bestDist=d;best=j;} }
    if (best=== -1) break;
    visited[best] = true; order.push(best); cur = best;
  }
  return order;
}
/* Urutan sadar request jam: pilih toko berdasarkan keterlambatan yang diperkirakan,
   kemudian jarak; optimasi lokal menjaga request waktu sebagai prioritas utama. */
function orderSadarRequest(n, matriks, toko, jamMulai, persiapan, bongkar, mode='dist') {
  const m = mode==='dur' ? matriks.dur : matriks.dist;
  const remaining = new Set(Array.from({length:n},(_,i)=>i+1));
  let cur=0, time=jamMulai+persiapan, order=[];
  while(remaining.size) {
    let chosen=-1, bestScore=Infinity;
    for(const j of remaining) {
      const travel=(matriks.dur[cur][j]||0)/60;
      const arrival=time+travel;
      const req=parseJamKeMenit(toko[j-1].jamRequest||'');
      let late=0, wait=0;
      if(req!==null) { let target=req; while(target<time-720) target+=1440; late=Math.max(0,arrival-target); wait=Math.max(0,target-arrival); }
      const metric=(m[cur][j]||0);
      const score=late*100000 + wait*0.25 + metric;
      if(score<bestScore){bestScore=score;chosen=j;}
    }
    if(chosen<0) break;
    const travel=(matriks.dur[cur][chosen]||0)/60;
    let arrival=time+travel, req=parseJamKeMenit(toko[chosen-1].jamRequest||'');
    if(req!==null){let target=req;while(target<arrival-720)target+=1440;arrival=Math.max(arrival,target);}
    order.push(chosen);remaining.delete(chosen);cur=chosen;time=arrival+bongkar;
  }
  // 2-opt lokal dengan penalti besar pada keterlambatan request
  function scoreRoute(seq){let t=jamMulai+persiapan, prev=0, score=0;
    for(const j of seq){t+=(matriks.dur[prev][j]||0)/60;const req=parseJamKeMenit(toko[j-1].jamRequest||'');if(req!==null){let target=req;while(target<t-720)target+=1440;if(t>target)score+=(t-target)*100000;else t=target;}score+=(m[prev][j]||0);t+=bongkar;prev=j;} score+=(m[prev][0]||0);return score;}
  let improved=true, passes=0;
  while(improved&&passes++<(order.length>100?1:order.length>60?2:4)){improved=false;let base=scoreRoute(order);
    for(let i=0;i<order.length-1;i++)for(let j=i+1;j<order.length;j++){
      const cand=[...order.slice(0,i),...order.slice(i,j+1).reverse(),...order.slice(j+1)];const sc=scoreRoute(cand);
      if(sc<base-1e-6){order=cand;base=sc;improved=true;}
    }
  }
  return order;
}
function twoOpt(urutan, mD, maxIter=8) {
  // Evaluasi delta O(1) per kandidat; satu pembalikan per sweep agar prefix arah selalu valid.
  let best=[...urutan], bestDist=hitungTotalRute(best,mD), iter=0;
  maxIter=Math.min(maxIter,best.length>100?3:best.length>50?5:8);
  while(iter++<maxIter){
    const len=best.length, revPrefix=[0];
    for(let k=0;k<len-1;k++) revPrefix.push(revPrefix[k]+((mD[best[k+1]][best[k]]||0)-(mD[best[k]][best[k+1]]||0)));
    let changed=false;
    for(let i=0;i<len-1&&!changed;i++) for(let j=i+1;j<len;j++){
      const a=i===0?0:best[i-1], b=best[i], c=best[j], d=j===len-1?0:best[j+1];
      const delta=(mD[a][c]||0)+(mD[b][d]||0)-(mD[a][b]||0)-(mD[c][d]||0)+(revPrefix[j]-revPrefix[i]);
      if(delta < -1e-9){best=[...best.slice(0,i),...best.slice(i,j+1).reverse(),...best.slice(j+1)];bestDist+=delta;changed=true;break;}
    }
    if(!changed) break;
  }
  return {urutan:best,jarak:bestDist};
}
/* Or-opt: pindahkan 1 segmen kecil ke posisi lain — melengkapi 2-opt */
function orOpt(urutan, mD, maxIter=2) {
  let best = [...urutan]; let bestDist = hitungTotalRute(best, mD);
  let improved = true, iter = 0;
  maxIter = Math.min(maxIter, best.length > 80 ? 1 : 2);
  while (improved && iter < maxIter) {
    improved = false; iter++;
    for (let segLen = 1; segLen <= Math.min(3, best.length - 2); segLen++) {
      for (let i = 0; i < best.length - segLen; i++) {
        const seg = best.slice(i, i + segLen);
        const sisa = [...best.slice(0, i), ...best.slice(i + segLen)];
        for (let j = 0; j <= sisa.length; j++) {
          if (j === i) continue;
          const baru = [...sisa.slice(0, j), ...seg, ...sisa.slice(j)];
          const d = hitungTotalRute(baru, mD);
          if (d < bestDist - 1e-9) { best = baru; bestDist = d; improved = true; }
        }
      }
    }
  }
  return {urutan: best, jarak: bestDist};
}
/* Kombinasi 2-opt + Or-opt = pseudo 3-opt, hasil jauh lebih optimal */
function optimalkanRute(urutan, mD) {
  let current = [...urutan], dist = hitungTotalRute(current, mD);
  // Toko besar: gunakan 2-opt saja agar waktu proses tidak meledak; Or-opt hanya dataset kecil.
  const rounds = current.length > 100 ? 1 : current.length > 50 ? 2 : 3;
  for (let round=0; round<rounds; round++) {
    const t=twoOpt(current,mD,current.length>100?3:current.length>50?5:8);
    if (t.jarak < dist-1e-9) { current=t.urutan; dist=t.jarak; }
    else break;
    if (current.length<=35) {
      const o=orOpt(current,mD,1);
      if (o.jarak<dist-1e-9) { current=o.urutan; dist=o.jarak; }
    }
  }
  return {urutan:current, jarak:dist};
}
function twoOptDenganFirst(urutanSisa, mD, firstIdx) {
  if (urutanSisa.length <= 1) return {urutan:[...urutanSisa], jarak:0};
  // Fixed-start 2-opt delta O(1) per kandidat; batasi sweep agar browser tidak freeze.
  let best=[...urutanSisa], bestDist=0, prev=firstIdx;
  for (const idx of best) { bestDist += mD[prev][idx]||0; prev=idx; }
  bestDist += mD[prev][0]||0;
  const n=best.length, maxSweeps=n>100?2:n>50?3:6;
  for (let sweep=0; sweep<maxSweeps; sweep++) {
    const reverseDelta=[0];
    for(let k=0;k<n-1;k++) reverseDelta.push(reverseDelta[k]+((mD[best[k+1]][best[k]]||0)-(mD[best[k]][best[k+1]]||0)));
    let changed=false;
    for(let i=0;i<n-1&&!changed;i++) for(let j=i+1;j<n;j++) {
      const a=i===0?firstIdx:best[i-1], b=best[i], c=best[j], d=j===n-1?0:best[j+1];
      const delta=(mD[a][c]||0)+(mD[b][d]||0)-(mD[a][b]||0)-(mD[c][d]||0)+(reverseDelta[j]-reverseDelta[i]);
      if(delta < -1e-6) { best=[...best.slice(0,i),...best.slice(i,j+1).reverse(),...best.slice(j+1)]; bestDist+=delta; changed=true; break; }
    }
    if(!changed) break;
  }
  return {urutan:best, jarak:bestDist};
}
function nnDenganFirst(sisaToko, mD, firstIdx) {
  let cur = firstIdx; const dikunjungi = new Set([firstIdx]); const urutan = [firstIdx]; const sisaKerja = [...sisaToko];
  while (sisaKerja.length) {
    let best = -1, bestDist = Infinity;
    for (const j of sisaKerja) { if (dikunjungi.has(j)) continue; const d = mD[cur][j]; if (d!=null && d<bestDist) {bestDist=d;best=j;} }
    if (best===-1) break;
    dikunjungi.add(best); urutan.push(best); sisaKerja.splice(sisaKerja.indexOf(best),1); cur = best;
  }
  return urutan;
}
function ambilModeRute() { for (const r of document.getElementsByName('modeRute')) if (r.checked) return r.value; return 'optimal'; }
function labelModeRute(mode) {
  switch (mode) {
    case 'terdekat': return 'Toko Terdekat';
    case 'terjauh': return 'Toko Terjauh';
    case 'terdekat_opt': return 'Terdekat + 2-opt';
    case 'waktu_tersingkat': return '⭐ Waktu Tersingkat';
    default: return 'Optimal (2-opt)';
  }
}

function updateTolChunkInfo() {
  const total = dataToko.length ? dataToko.length + 2 : 0;
  const reqCount = total > 0 ? Math.ceil(total / GRAPHHOPPER_MAX_POINTS) : 0;
  const elTotal = document.getElementById('tolChunkTotal');
  const elReq = document.getElementById('tolChunkRequests');
  if (elTotal) elTotal.textContent = total;
  if (elReq) elReq.textContent = reqCount;
}

/* ============================================================
   TOGGLE FIELDS
============================================================ */
document.getElementById('pakaiTol').addEventListener('change', function() { const f = document.getElementById('tolFields'); f.style.opacity = this.checked ? '1' : '.4'; f.style.pointerEvents = this.checked ? 'auto' : 'none'; if (this.checked) updateTolChunkInfo(); });
document.getElementById('pakaiFirst').addEventListener('change', function() { const f = document.getElementById('firstFields'); f.style.opacity = this.checked ? '1' : '.4'; f.style.pointerEvents = this.checked ? 'auto' : 'none'; });
document.getElementById('pakaiReqJam').addEventListener('change', function() { const f = document.getElementById('reqJamFields'); f.style.opacity = this.checked ? '1' : '.4'; f.style.pointerEvents = this.checked ? 'auto' : 'none'; if (this.checked) bangunTabelReqJam(); });

/* ============================================================
   AUTOCOMPLETE FIRST TOKO — DIPERBAIKI (mousedown + z-index tinggi)
============================================================ */
const firstTokoInput = document.getElementById('firstTokoInput');
const firstTokoList = document.getElementById('firstTokoList');
const firstTokoSelectedBadge = document.getElementById('firstTokoSelectedBadge');
let acActiveIndex = -1, acFiltered = [];

function closeAutocomplete() { firstTokoList.classList.remove('open'); acActiveIndex = -1; }
function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }

function updateFirstTokoBadge() {
  if (firstTokoTerpilih) {
    firstTokoSelectedBadge.innerHTML = `<div class="ac-selected-badge">✅ Terpilih: ${escapeHtml(firstTokoTerpilih.nama)} (${firstTokoTerpilih.lat.toFixed(4)}, ${firstTokoTerpilih.lon.toFixed(4)})</div>`;
  } else {
    firstTokoSelectedBadge.innerHTML = '';
  }
}

function bukaAutocomplete(query='') {
  const namaK = document.getElementById('colNama').value;
  if (!dataToko.length || !namaK) {
    firstTokoList.innerHTML = '<div class="ac-empty">⚠️ Upload data toko dulu</div>';
    firstTokoList.classList.add('open');
    return;
  }
  const q = query.toLowerCase().trim();
  const latK = document.getElementById('colLat').value, lonK = document.getElementById('colLon').value;
  acFiltered = [];
  dataToko.forEach((row, i) => {
    const nama = String(row[namaK]||'').trim();
    if (!nama) return;
    const lat = parseFloat(row[latK]), lon = parseFloat(row[lonK]);
    if (isNaN(lat)||isNaN(lon)) return;
    if (!q || nama.toLowerCase().includes(q)) acFiltered.push({ idx:i+1, sourceRow:i, nama, lat, lon });
  });
  if (!acFiltered.length) {
    firstTokoList.innerHTML = `<div class="ac-empty">Tidak ada toko cocok dengan "${escapeHtml(query)}"</div>`;
  } else {
    const limited = acFiltered.slice(0, 100);
    firstTokoList.innerHTML = limited.map((t,i) => {
      const hl = q ? escapeHtml(t.nama).replace(new RegExp(`(${escapeRegex(q)})`,'ig'),'<mark style="background:#fde047;padding:0 2px;">$1</mark>') : escapeHtml(t.nama);
      return `<div class="ac-item" data-realidx="${i}">
        <span class="ac-name">${t.idx}. ${hl}</span>
        <span class="ac-coord">${t.lat.toFixed(4)}, ${t.lon.toFixed(4)}</span>
      </div>`;
    }).join('');
  }
  acActiveIndex = -1;
  firstTokoList.classList.add('open');
}

function updateActiveItem(items) {
  items.forEach((el,i) => el.classList.toggle('active', i===acActiveIndex));
  if (items[acActiveIndex]) items[acActiveIndex].scrollIntoView({block:'nearest'});
}

firstTokoInput.addEventListener('input', () => {
  if (firstTokoTerpilih && firstTokoTerpilih.nama !== firstTokoInput.value) {
    firstTokoTerpilih = null;
    updateFirstTokoBadge();
  }
  bukaAutocomplete(firstTokoInput.value);
});
firstTokoInput.addEventListener('focus', () => bukaAutocomplete(firstTokoInput.value));
firstTokoInput.addEventListener('click', () => bukaAutocomplete(firstTokoInput.value));
firstTokoInput.addEventListener('keydown', e => {
  const items = firstTokoList.querySelectorAll('.ac-item');
  if (!items.length) return;
  if (e.key==='ArrowDown') { e.preventDefault(); acActiveIndex = Math.min(acActiveIndex+1, items.length-1); updateActiveItem(items); }
  else if (e.key==='ArrowUp') { e.preventDefault(); acActiveIndex = Math.max(acActiveIndex-1, 0); updateActiveItem(items); }
  else if (e.key==='Enter') {
    e.preventDefault();
    if (acActiveIndex>=0 && items[acActiveIndex]) items[acActiveIndex].dispatchEvent(new Event('mousedown'));
    else if (items.length===1) items[0].dispatchEvent(new Event('mousedown'));
  }
  else if (e.key==='Escape') closeAutocomplete();
});
/* Gunakan mousedown agar tidak bentrok dengan blur input */
firstTokoList.addEventListener('mousedown', e => {
  const item = e.target.closest('.ac-item');
  if (!item) return;
  e.preventDefault();
  e.stopPropagation();
  const realIdx = parseInt(item.dataset.realidx, 10);
  const data = acFiltered[realIdx];
  if (data) {
    firstTokoTerpilih = { nama:data.nama, lat:data.lat, lon:data.lon, sourceRow:data.sourceRow };
    firstTokoInput.value = data.nama;
    firstTokoInput.value = data.nama;
    closeAutocomplete();
    updateFirstTokoBadge();
    showToast(`✅ Toko pertama: ${data.nama}`, 'success');
  }
});
document.addEventListener('click', e => {
  if (!e.target.closest('.ac-wrap')) closeAutocomplete();
});

/* ============================================================
   TABEL REQUEST JAM
============================================================ */
function bangunTabelReqJam() {
  const tbody = document.querySelector('#tabelReqJam tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (!dataToko.length) { tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--muted);font-style:italic;padding:12px;">Upload data toko dulu</td></tr>'; updateReqSummary(); return; }
  const namaK = document.getElementById('colNama').value;
  const latK = document.getElementById('colLat').value, lonK = document.getElementById('colLon').value;
  dataToko.forEach((row, i) => {
    const nama = String(row[namaK]||'(tanpa nama)').trim();
    const lat = parseFloat(row[latK]), lon = parseFloat(row[lonK]);
    if (isNaN(lat)||isNaN(lon)) return;
    const tr = document.createElement('tr');
    const jamVal = jamRequestData[i] || '';
    tr.innerHTML = `<td style="text-align:center;color:var(--muted);font-weight:600;">${i+1}</td><td>${escapeHtml(nama)}</td><td><input type="time" class="req-input" data-idx="${i}" value="${jamVal}" style="padding:5px 7px;font-size:12px;"></td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('.req-input').forEach(inp => {
    inp.addEventListener('change', e => {
      const idx = parseInt(e.target.dataset.idx, 10);
      if (e.target.value) jamRequestData[idx] = e.target.value; else delete jamRequestData[idx];
      updateReqSummary();
    });
  });
  updateReqSummary();
}
function updateReqSummary() { const jumlah = Object.values(jamRequestData).filter(v => v).length; const el = document.getElementById('reqSummary'); if (el) el.innerHTML = `<b>${jumlah}</b> toko memiliki request jam.`; }
document.getElementById('btnClearReq').addEventListener('click', () => { jamRequestData = {}; bangunTabelReqJam(); showToast('🗑️ Semua request jam dihapus','info'); });
function muatRequestTersimpan() {
  try {
    const raw = localStorage.getItem(REQ_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const namaK = document.getElementById('colNama').value;
      if (namaK && saved.byName) {
        jamRequestData = {};
        dataToko.forEach((row,i) => { const nama = String(row[namaK]||'').trim(); if (nama && saved.byName[nama]) jamRequestData[i] = saved.byName[nama]; });
      }
    }
  } catch(e) {}
}
function simpanRequest() {
  try {
    const namaK = document.getElementById('colNama').value;
    const byName = {};
    if (namaK) dataToko.forEach((row,i) => { if (jamRequestData[i]) { const nama = String(row[namaK]||'').trim(); if (nama) byName[nama] = jamRequestData[i]; } });
    localStorage.setItem(REQ_KEY, JSON.stringify({byName, savedAt:Date.now()}));
  } catch(e) {}
}

/* ============================================================
   OSRM & GH TEST
============================================================ */
(function() {
  const inp = document.getElementById('osrmServer');
  try { inp.value = localStorage.getItem(OSRM_KEY) || ''; } catch(e) {}
  inp.addEventListener('change', () => { try { localStorage.setItem(OSRM_KEY, inp.value.trim()); } catch(e) {} });
  document.getElementById('btnTestOsrm').addEventListener('click', async () => {
    const st = document.getElementById('testOsrmStatus');
    st.innerHTML = '<span style="color:var(--muted);">🔄 Menguji...</span>';
    try {
      const t0 = Date.now();
      await osrmFetch(`${osrmBase()}/route/v1/driving/106.8456,-6.2088;106.8272,-6.1751?overview=false`, 15000);
      st.innerHTML = `<span style="color:var(--success);">✅ Aktif (${Date.now()-t0} ms)</span>`;
    } catch (err) { st.innerHTML = `<span style="color:var(--danger);">❌ ${err.message}</span>`; }
  });
})();
document.getElementById('btnTestKey').addEventListener('click', async () => {
  const key = document.getElementById('ghApiKey').value.trim();
  const statusEl = document.getElementById('testKeyStatus');
  if (!key) { statusEl.innerHTML = '<span style="color:var(--danger);">❌ API key kosong</span>'; return; }
  statusEl.innerHTML = '<span style="color:var(--muted);">🔄 Menguji...</span>';
  try {
    const res = await fetchWithTimeout(`${GRAPHHOPPER_BASE}/route?key=${key}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({profile:'car', points:[[106.8,-6.2],[106.9,-6.3]], points_encoded:false}) }, 15000);
    if (!res.ok) { statusEl.innerHTML = `<span style="color:var(--danger);">❌ Gagal (${res.status})</span>`; return; }
    const data = await res.json();
    if (data.paths && data.paths.length) { statusEl.innerHTML = '<span style="color:var(--success);">✅ API key valid</span>'; showToast('✅ API key valid','success'); }
    else statusEl.innerHTML = '<span style="color:var(--danger);">❌ Tidak ada rute</span>';
  } catch (err) { statusEl.innerHTML = `<span style="color:var(--danger);">❌ ${err.message}</span>`; }
});

/* ============================================================
   UPLOAD TOKO
============================================================ */
document.getElementById('optDropZone').addEventListener('click', () => document.getElementById('fileInput').click());
document.getElementById('fileInput').addEventListener('change', function(e) { const file = e.target.files[0]; if (!file) return; bacaFileToko(file); e.target.value = ''; });
['dragover','dragenter'].forEach(ev => document.getElementById('optDropZone').addEventListener(ev, e => { e.preventDefault(); document.getElementById('optDropZone').classList.add('dragover'); }));
['dragleave','drop'].forEach(ev => document.getElementById('optDropZone').addEventListener(ev, e => { e.preventDefault(); document.getElementById('optDropZone').classList.remove('dragover'); }));
document.getElementById('optDropZone').addEventListener('drop', e => { if (e.dataTransfer.files.length) bacaFileToko(e.dataTransfer.files[0]); });

function bacaFileToko(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const reader = new FileReader();
  reader.onload = function(evt) {
    try {
      if (ext === 'csv') {
        optWorkbook = null; optFileName = file.name;
        document.getElementById('optSheetPicker').classList.add('hidden');
        const parsed = Papa.parse(evt.target.result, {header:true, skipEmptyLines:true});
        prosesDataToko(parsed.data, null, file.name);
      } else {
        optWorkbook = XLSX.read(evt.target.result, {type:'binary'});
        optFileName = file.name;
        optSelectedSheet = optWorkbook.SheetNames[0];
        tampilkanSheetPickerToko(optWorkbook.SheetNames);
        showToast(`📋 File memiliki ${optWorkbook.SheetNames.length} sheet. Pilih sheet yang akan diproses.`, 'info');
      }
    } catch (err) { document.getElementById('uploadStatus').innerHTML = `<div class="info-box error">❌ Gagal: ${err.message}</div>`; showToast('❌ Gagal baca file: ' + err.message, 'error'); }
  };
  if (ext === 'csv') reader.readAsText(file); else reader.readAsBinaryString(file);
}

function tampilkanSheetPickerToko(sheetNames) {
  const picker = document.getElementById('optSheetPicker');
  const list = document.getElementById('optSheetList');
  list.innerHTML = '';
  sheetNames.forEach((nama, i) => {
    const isSelected = (nama === optSelectedSheet);
    const div = document.createElement('label');
    div.className = 'sheet-option' + (isSelected ? ' selected' : '');
    div.innerHTML = `<input type="radio" name="optSheetRadio" value="${escapeHtml(nama)}" ${isSelected?'checked':''}><span class="so-name">${i+1}. ${escapeHtml(nama)}</span><span class="so-meta">${isSelected?'dipilih':''}</span>`;
    div.addEventListener('click', () => {
      optSelectedSheet = nama;
      list.querySelectorAll('.sheet-option').forEach(el => el.classList.remove('selected'));
      div.classList.add('selected');
      list.querySelectorAll('.so-meta').forEach(el => el.textContent = '');
      div.querySelector('.so-meta').textContent = 'dipilih';
    });
    list.appendChild(div);
  });
  picker.classList.remove('hidden');
  const btnProses = document.getElementById('optBtnProsesSheet');
  const newBtn = btnProses.cloneNode(true);
  btnProses.parentNode.replaceChild(newBtn, btnProses);
  newBtn.addEventListener('click', () => {
    if (!optWorkbook) return;
    if (!optSelectedSheet) { showToast('⚠️ Pilih sheet terlebih dahulu','warn'); return; }
    const sheet = optWorkbook.Sheets[optSelectedSheet];
    if (!sheet) { showToast('❌ Sheet tidak ditemukan','error'); return; }
    const rows = XLSX.utils.sheet_to_json(sheet, {defval:''});
    prosesDataToko(rows, optSelectedSheet, optFileName);
    document.getElementById('optSheetPicker').classList.add('hidden');
  });
}

function prosesDataToko(rows, namaSheet, fileName) {
  if (!rows.length) { document.getElementById('uploadStatus').innerHTML = `<div class="info-box error">❌ File kosong</div>`; return; }
  dataToko = rows; jamRequestData = {};
  const kolom = Object.keys(rows[0]);
  ['colNama','colLat','colLon'].forEach(id => { const sel = document.getElementById(id); sel.innerHTML = ''; kolom.forEach(k => { const opt = document.createElement('option'); opt.value = k; opt.textContent = k; sel.appendChild(opt); }); });
  const selJamReq = document.getElementById('colJamReq');
  selJamReq.innerHTML = '<option value="">— Tidak ada / isi manual —</option>';
  kolom.forEach(k => { const opt = document.createElement('option'); opt.value = k; opt.textContent = k; selJamReq.appendChild(opt); });
  autoPilih(kolom, 'colNama', ['nama','toko','name','store','outlet']);
  autoPilih(kolom, 'colLat', ['lat','latitude','lintang']);
  autoPilih(kolom, 'colLon', ['lon','lng','long','longitude','bujur']);
  const kandidatReq = kolom.find(k => { const lk = k.toLowerCase(); return lk.includes('request')||lk.includes('jam kirim')||lk.includes('jam req')||lk.includes('waktu kirim'); });
  if (kandidatReq) selJamReq.value = kandidatReq;
  updateGudangDefault(); refreshFirstTokoData(); muatRequestTersimpan();
  if (selJamReq.value) isiJamRequestDariKolom(selJamReq.value);
  ['optColumnCard','optJamKerjaCard','optReqJamCard','optFirstCard','optModeCard','optParamCard','optTolCard'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.remove('hidden'); });
  bangunTabelReqJam(); sinkronTokoManual();
  updateTolChunkInfo();
  const infoSheet = namaSheet ? ` dari sheet "<b>${namaSheet}</b>"` : '';
  document.getElementById('optFileInfo').innerHTML = `<div class="file-info"><div class="fi-icon">📄</div><div class="fi-text"><div class="fi-name">${escapeHtml(fileName||'data')}${namaSheet?' · '+namaSheet:''}</div><div class="fi-meta">${rows.length} toko dimuat${infoSheet}</div></div></div><button type="button" class="btn btn-ghost btn-sm btn-full" id="optBtnChangeSheet" style="margin-top:8px;">📋 Ganti Sheet / Pilih Data Lain</button>`;
  document.getElementById('uploadStatus').innerHTML = `<div class="info-box success">✅ ${rows.length} toko berhasil dimuat dari sheet "${namaSheet||'-'}"</div>`;
  showToast(`✅ ${rows.length} toko berhasil dimuat`, 'success');
}

document.getElementById('optFileInfo').addEventListener('click', e => {
  if (!e.target.closest('#optBtnChangeSheet')) return;
  if (!optWorkbook || !optWorkbook.SheetNames || !optWorkbook.SheetNames.length) { showToast('File Excel belum tersedia. Upload file dahulu.','warn'); return; }
  tampilkanSheetPickerToko(optWorkbook.SheetNames);
  document.getElementById('optSheetPicker').classList.remove('hidden');
  document.getElementById('optSheetPicker').scrollIntoView({behavior:'smooth',block:'nearest'});
});

function isiJamRequestDariKolom(namaKolom) {
  dataToko.forEach((row,i) => {
    const val = String(row[namaKolom]||'').trim();
    if (val) { const match = val.match(/(\d{1,2})[:.](\d{2})/); if (match) jamRequestData[i] = String(parseInt(match[1],10)).padStart(2,'0') + ':' + match[2]; }
  });
  updateReqSummary();
  if (Object.keys(jamRequestData).length > 0) {
    document.getElementById('pakaiReqJam').checked = true;
    document.getElementById('reqJamFields').style.opacity = '1';
    document.getElementById('reqJamFields').style.pointerEvents = 'auto';
    bangunTabelReqJam();
    showToast(`📦 ${Object.keys(jamRequestData).length} request terdeteksi`,'success');
  }
}
document.getElementById('colJamReq').addEventListener('change', e => { jamRequestData = {}; if (e.target.value) isiJamRequestDariKolom(e.target.value); else bangunTabelReqJam(); });
function autoPilih(kolom, id, keywords) { const sel = document.getElementById(id); for (const k of kolom) if (keywords.some(kw => k.toLowerCase().includes(kw))) { sel.value = k; return; } }
function updateGudangDefault() { if (!dataToko.length) return; const latK = document.getElementById('colLat').value, lonK = document.getElementById('colLon').value; const first = dataToko[0]; if (first[latK] !== undefined) document.getElementById('gudangLat').value = first[latK]; if (first[lonK] !== undefined) document.getElementById('gudangLon').value = first[lonK]; }
['colLat','colLon'].forEach(id => document.addEventListener('change', e => { if (e.target.id === id) updateGudangDefault(); }));
document.getElementById('colNama').addEventListener('change', () => { refreshFirstTokoData(); bangunTabelReqJam(); });
function refreshFirstTokoData() {
  firstTokoTerpilih = null;
  firstTokoInput.value = '';
  closeAutocomplete();
  updateFirstTokoBadge();
}

/* ============================================================
   BERSIHKAN TOKO
============================================================ */
document.getElementById('optBtnClearData').addEventListener('click', () => {
  if (!confirm('Bersihkan semua data toko dan mulai dari awal?')) return;
  dataToko = []; jamRequestData = {}; customRestStops = []; renderRestStopInputs(); optWorkbook = null; optSelectedSheet = null; optFileName = '';
  hasilRute = []; rincianWaktu = null; bbmRincian = null; petaHasilTerakhir = null;
  document.getElementById('fileInput').value = '';
  document.getElementById('optFileInfo').innerHTML = '';
  document.getElementById('uploadStatus').innerHTML = '';
  document.getElementById('optSheetPicker').classList.add('hidden');
  ['optColumnCard','optJamKerjaCard','optReqJamCard','optFirstCard','optModeCard','optParamCard','optTolCard'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
  document.getElementById('hasilContent').classList.add('hidden');
  document.getElementById('emptyState').classList.remove('hidden');
  const tb = document.getElementById('tolNotifBanner');
  if (tb) tb.classList.remove('show');
  const eb = document.getElementById('earlyStartBanner');
  if (eb) eb.innerHTML = '';
  refreshFirstTokoData(); bangunTabelReqJam(); updateGudangDefault();
  updateTolChunkInfo();
  showToast('🗑️ Data toko berhasil dibersihkan','success');
});

/* ============================================================
   HITUNG RUTE UTAMA
============================================================ */
document.getElementById('btnHitung').addEventListener('click', async function() {
  const namaK = document.getElementById('colNama').value;
  const latK = document.getElementById('colLat').value;
  const lonK = document.getElementById('colLon').value;
  const gLat = parseFloat(document.getElementById('gudangLat').value);
  const gLon = parseFloat(document.getElementById('gudangLon').value);
  const kecepatanEngkel = parseFloat(document.getElementById('paramKecepatan').value);
  const bongkarPerTokoMenit = parseFloat(document.getElementById('paramBongkar').value);
  const istirahatMenit = parseFloat(document.getElementById('paramIstirahat').value);
  const persiapanMenit = parseFloat(document.getElementById('paramPersiapan').value);
  const konsumsiBBM = parseFloat(document.getElementById('paramKonsumsiBBM').value);
  const hargaBBM = parseFloat(document.getElementById('paramHargaBBM').value);
  const pakaiTol = document.getElementById('pakaiTol').checked;
  const ghApiKey = document.getElementById('ghApiKey').value.trim();
  const kecepatanTol = parseFloat(document.getElementById('paramKecepatanTol').value);
  const biayaTolPerKm = parseFloat(document.getElementById('paramBiayaTol').value);
  const gerbangTolMenit = parseFloat(document.getElementById('paramGerbangTol').value);
  const modeRute = ambilModeRute();
  const jamMulaiStr = document.getElementById('jamMulai').value;
  const jamMulaiMenit = parseJamKeMenit(jamMulaiStr);
  const jamSelesaiStr = document.getElementById('jamSelesai').value;
  const jamSelesaiMenit = parseJamKeMenit(jamSelesaiStr);
  const jamBerangkatStr = document.getElementById('jamBerangkat').value;
  const jamBerangkatMenit = parseJamKeMenit(jamBerangkatStr);
  const istirahatSetelahJam = parseFloat(document.getElementById('istirahatSetelahJam').value);
  const pakaiFirst = document.getElementById('pakaiFirst').checked;
  const pakaiReqJam = document.getElementById('pakaiReqJam').checked;

  const statusEl = document.getElementById('hitungStatus');
  const btn = document.getElementById('btnHitung');
  const progressWrap = document.getElementById('progressWrap');
  const progressBar = document.getElementById('progressBar');

  if (!dataToko.length) { statusEl.innerHTML = '<div class="info-box error">❌ Upload data toko dulu</div>'; showToast('❌ Belum ada data toko','error'); return; }
  if (isNaN(gLat)||isNaN(gLon)) { statusEl.innerHTML = '<div class="info-box error">❌ Koordinat pabrik tidak valid</div>'; return; }
  if (isNaN(kecepatanEngkel)||kecepatanEngkel<=0) { statusEl.innerHTML = '<div class="info-box error">❌ Kecepatan tidak valid</div>'; return; }
  if ([bongkarPerTokoMenit,istirahatMenit,persiapanMenit].some(v => isNaN(v)||v<0)) { statusEl.innerHTML = '<div class="info-box error">❌ Parameter waktu tidak valid</div>'; return; }
  if (isNaN(konsumsiBBM)||konsumsiBBM<=0||isNaN(hargaBBM)||hargaBBM<0) { statusEl.innerHTML = '<div class="info-box error">❌ Parameter BBM tidak valid</div>'; return; }
  if (pakaiTol && (isNaN(kecepatanTol)||kecepatanTol<=0||isNaN(biayaTolPerKm)||biayaTolPerKm<0||isNaN(gerbangTolMenit)||gerbangTolMenit<0)) { statusEl.innerHTML = '<div class="info-box error">❌ Parameter tol tidak valid</div>'; return; }
  if (pakaiFirst && !firstTokoTerpilih) { statusEl.innerHTML = '<div class="info-box error">❌ Pilih toko pertama dari daftar dropdown autocomplete</div>'; showToast('⚠️ Pilih toko pertama dari dropdown','warn'); return; }
  if (customRestStops.some(p => !String(p.name||'').trim() || p.lat==='' || p.lon==='' || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lon)) || Math.abs(Number(p.lat))>90 || Math.abs(Number(p.lon))>180)) { statusEl.innerHTML = '<div class="info-box error">❌ Lengkapi nama, latitude, dan longitude semua titik istirahat, atau hapus titik yang belum lengkap.</div>'; return; }
  if (jamMulaiMenit===null||jamSelesaiMenit===null||jamBerangkatMenit===null) { statusEl.innerHTML = '<div class="info-box error">❌ Jam tidak valid</div>'; return; }
  if (jamSelesaiMenit <= jamMulaiMenit) { statusEl.innerHTML = '<div class="info-box error">❌ Jam selesai harus > jam mulai</div>'; return; }
  if (isNaN(istirahatSetelahJam)||istirahatSetelahJam<=0) { statusEl.innerHTML = '<div class="info-box error">❌ Istirahat setelah jam tidak valid</div>'; return; }

  const toko = [];
  for (let ri=0; ri<dataToko.length; ri++) {
    const row = dataToko[ri];
    const lat = parseFloat(row[latK]), lon = parseFloat(row[lonK]);
    if (isNaN(lat)||isNaN(lon)) continue;
    toko.push({ nama: String(row[namaK] || '(tanpa nama)').trim(), lat, lon, jamRequest: jamRequestData[ri] || '', sourceRow: ri });
  }
  if (!toko.length) { statusEl.innerHTML = '<div class="info-box error">❌ Tidak ada toko valid</div>'; return; }
  simpanRequest();

  let firstIdx = -1, firstTokoNamaReal = '';
  if (pakaiFirst && firstTokoTerpilih) {
    const normName = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\s\u00a0]+/g,' ').trim();
    let found = toko.findIndex(t => t.sourceRow === firstTokoTerpilih.sourceRow);
    if (found < 0) found = toko.findIndex(t => Math.abs(t.lat-firstTokoTerpilih.lat) < 1e-7 && Math.abs(t.lon-firstTokoTerpilih.lon) < 1e-7);
    if (found < 0) found = toko.findIndex(t => normName(t.nama) === normName(firstTokoTerpilih.nama));
    if (found === -1) { statusEl.innerHTML = `<div class="info-box error">❌ Toko pertama "${escapeHtml(firstTokoTerpilih.nama)}" tidak dapat dicocokkan. Coba pilih ulang dari daftar toko yang tampil.</div>`; showToast('Toko pertama tidak cocok dengan data terpilih; silakan pilih ulang.','warn'); return; }
    firstIdx = found + 1;
    firstTokoNamaReal = toko[found].nama;
  }

  btn.disabled = true; progressWrap.classList.remove('hidden'); progressBar.style.width = '10%';
  statusEl.innerHTML = '<div class="info-box">🔄 Mengambil matriks jarak & durasi dari OSRM...</div>';
  showLoading('Mengambil matriks jarak & durasi...');
  try {

  const points = [[gLat,gLon], ...toko.map(t => [t.lat, t.lon])];
  const n = toko.length;
  let matriks = null, pakaiOSRM = true;

  try {
    matriks = await ambilMatriksOSRM(points);
    const total = points.length;
    for (let i=0; i<total; i++) for (let j=0; j<total; j++) { if (!matriks.dur[i][j] || matriks.dur[i][j] <= 0) matriks.dur[i][j] = jarakKeDurasi(matriks.dist[i][j]||0, kecepatanEngkel); }
    progressBar.style.width = '35%';
  } catch (err) {
    pakaiOSRM = false;
    statusEl.innerHTML = '<div class="info-box warn">⚠️ OSRM tidak tersedia, pakai Haversine</div>';
    showToast('⚠️ OSRM gagal, pakai estimasi garis lurus','warn');
    const total = points.length;
    const dist = Array.from({length:total}, () => Array(total).fill(0));
    const dur = Array.from({length:total}, () => Array(total).fill(0));
    for (let i=0; i<total; i++) for (let j=0; j<total; j++) { const d = haversine(points[i][0], points[i][1], points[j][0], points[j][1]); dist[i][j] = d*1000; dur[i][j] = jarakKeDurasi(d*1000, kecepatanEngkel); }
    matriks = {dist, dur};
    progressBar.style.width = '35%';
  }

  statusEl.innerHTML = '<div class="info-box">🔄 Menghitung rute awal...</div>';
  showLoading('Menghitung rute...');
  let urutanFinal = [], nnUrutan = [], nnDist = 0;

  const metrik = (modeRute === 'waktu_tersingkat') ? 'dur' : 'dist';
  const M = metrik === 'dur' ? matriks.dur : matriks.dist;

  if (pakaiFirst && firstIdx > 0) {
    const sisaToko = [];
    for (let i=1; i<=n; i++) if (i!==firstIdx) sisaToko.push(i);
    urutanFinal = (modeRute === 'terjauh') ? [firstIdx, ...sisaToko.slice().sort((a,b)=>(M[firstIdx][b]||0)-(M[firstIdx][a]||0))] : nnDenganFirst(sisaToko, M, firstIdx);
    if (modeRute === 'terdekat_opt' || modeRute === 'optimal' || modeRute === 'waktu_tersingkat') {
      const sisaUrutan = urutanFinal.slice(1);
      const optSisa = twoOptDenganFirst(sisaUrutan, M, firstIdx);
      urutanFinal = [firstIdx, ...optSisa.urutan];
    }
    nnUrutan = [...urutanFinal];
    nnDist = hitungTotalRute(nnUrutan, matriks.dist);
  } else {
    nnUrutan = nearestNeighbor(n, M);
    nnDist = hitungTotalRute(nnUrutan, matriks.dist);
    if (modeRute === 'terdekat') {
      urutanFinal = [...nnUrutan];
    } else if (modeRute === 'terjauh') {
      urutanFinal = farthestNeighbor(n, M);
    } else {
      await new Promise(r => setTimeout(r, 20));
      // Untuk waktu_tersingkat dan optimal: gunakan 2-opt + or-opt = pseudo 3-opt
      urutanFinal = optimalkanRute(nnUrutan, M).urutan;
    }
  }

  // Bila request jam diaktifkan, susun ulang berdasarkan simulasi waktu tiba, keterlambatan request,
  // waktu tunggu, dan matriks jalan. Request jam bukan sekadar indikator—ia mempengaruhi urutan kunjungan.
  if (pakaiReqJam && Object.values(jamRequestData).some(v => v)) {
    const requestAware = orderSadarRequest(n, matriks, toko, jamBerangkatMenit, persiapanMenit, bongkarPerTokoMenit, modeRute==='waktu_tersingkat'?'dur':'dist');
    if (pakaiFirst && firstIdx>0 && requestAware[0]!==firstIdx) {
      requestAware.splice(requestAware.indexOf(firstIdx),1); requestAware.unshift(firstIdx);
    }
    urutanFinal = requestAware;
  }
  progressBar.style.width = '60%';

  let titikRute = [[gLat,gLon], ...urutanFinal.map(idx => [toko[idx-1].lat, toko[idx-1].lon]), [gLat,gLon]];
  let ghPath = null, ghPathNoToll = null, pakaiGraphHopper = false, ghError = '';
  let jarakTolAkurat = 0;
  let jumlahRequestGH = Math.ceil(titikRute.length / GRAPHHOPPER_MAX_POINTS);

  if (pakaiTol) {
    if (!ghApiKey) { ghError = 'API key kosong → estimasi'; }
    else {
      statusEl.innerHTML = `<div class="info-box star">⭐ Mengambil jalur tol dari GraphHopper (${titikRute.length} titik → ${jumlahRequestGH} request)...</div>`;
      showLoading(`GraphHopper: request 1 dari ${jumlahRequestGH}...`);
      try {
        const arahTol = (document.getElementById('arahTol')||{}).value || 'pp';
        ghPath = await ambilRuteArahTol(titikRute, arahTol, ghApiKey);
        pakaiGraphHopper = true;
        progressBar.style.width = '85%';
        try {
          ghPathNoToll = await ambilRuteGraphHopper(titikRute, true, ghApiKey, (done, total) => {
            showLoading(`GraphHopper non-tol: request ${done} dari ${total}...`);
          });
        } catch(e2) { console.warn('non-tol gagal:', e2); }
        progressBar.style.width = '88%';
      } catch (err) { ghError = err.message; }
    }
  }

  hasilRute = []; multiHariLog = []; reqJamList = [];
  let totalDist = 0;
  let totalDurJalanNonTol = 0, totalDurJalanTol = 0;

  if (pakaiGraphHopper && ghPath) totalDist = ghPath.distance/1000;
  else { let prevIdx = 0; urutanFinal.forEach(idx => { totalDist += (matriks.dist[prevIdx][idx]||0)/1000; prevIdx = idx; }); totalDist += (matriks.dist[prevIdx][0]||0)/1000; }

  if (pakaiTol && pakaiGraphHopper && ghPathNoToll) {
    const jarakTanpaTolKm = ghPathNoToll.distance/1000;
    jarakTolAkurat = Math.max(0, jarakTanpaTolKm - totalDist) + (ghPathNoToll.distance > 0 ? totalDist*0.3 : 0);
    if (jarakTolAkurat <= 0) jarakTolAkurat = totalDist*0.6;
  }

  if (pakaiTol) {
    let porsiTol;
    if (pakaiGraphHopper && ghPathNoToll) porsiTol = Math.min(0.85, Math.max(0.3, jarakTolAkurat/totalDist));
    else porsiTol = 0.6;
    const jarakTolEst = totalDist*porsiTol;
    totalDurJalanTol = (jarakTolEst/kecepatanTol)*3600;
    totalDurJalanNonTol = ((totalDist-jarakTolEst)/kecepatanEngkel)*3600;
  } else totalDurJalanNonTol = (totalDist/kecepatanEngkel)*3600;

  /* ============================================================
     PERHITUNGAN JAM BERANGKAT MUNDUR (jika ada request jam)
     Prinsip: hitung total waktu tempuh dari pabrik ke toko pertama,
     lalu mundurkan jam berangkat agar toko dengan request jam bisa
     dicapai tepat waktu, TANPA menambah hari.
  ============================================================ */
  let jamBerangkatMenitEfektif = jamBerangkatMenit;

  if (pakaiReqJam && reqJamList.length === 0) {
    // reqJamList belum diisi, kita cek dulu dari toko
  }
  if (pakaiReqJam) {
    // Kumpulkan semua request jam dari toko
    const semuaReq = [];
    toko.forEach((t, i) => {
      if (t.jamRequest) {
        const m = parseJamKeMenit(t.jamRequest);
        if (m !== null) semuaReq.push({ idx: i, jamMenit: m, nama: t.nama });
      }
    });
    if (semuaReq.length > 0) {
      // Cari request paling awal
      semuaReq.sort((a,b) => a.jamMenit - b.jamMenit);
      const reqAwal = semuaReq[0];

      // Cari posisi reqAwal di urutanFinal
      const posisiReqAwal = urutanFinal.findIndex(idx => idx === reqAwal.idx + 1);

      if (posisiReqAwal >= 0) {
        // Hitung durasi perjalanan dari pabrik ke toko yang punya request paling awal,
        // termasuk bongkar-muat di toko-toko sebelumnya + istirahat
        let durasiSampaiReq = 0;
        let prev = 0;
        let jamJalanKumulatif = 0;
        let istirahatTerpakai = 0;
        for (let k = 0; k <= posisiReqAwal; k++) {
          const curIdx = urutanFinal[k];
          const segDur = (matriks.dur[prev][curIdx] || 0) / 60; // menit
          durasiSampaiReq += segDur;
          jamJalanKumulatif += segDur / 60;
          // Cek istirahat
          if (istirahatMenit > 0 && jamJalanKumulatif >= istirahatSetelahJam * (istirahatTerpakai + 1)) {
            durasiSampaiReq += istirahatMenit;
            istirahatTerpakai++;
          }
          // Bongkar/muat (untuk toko sebelum reqAwal, bukan reqAwal sendiri)
          if (k < posisiReqAwal) durasiSampaiReq += bongkarPerTokoMenit;
          prev = curIdx;
        }
        // Jam berangkat ideal agar tiba tepat waktu di reqAwal (dengan toleransi 5 menit)
        const jamBerangkatIdeal = reqAwal.jamMenit - durasiSampaiReq - persiapanMenit + 5;
        if (jamBerangkatIdeal < jamBerangkatMenitEfektif) {
          jamBerangkatMenitEfektif = jamBerangkatIdeal;
        }
      }
    }
  }

  let waktuSekarangMenit = jamBerangkatMenitEfektif + persiapanMenit;
  let totalJamJalan = 0, istirahatSudahDiambil = 0, hariKe = 1, prevIdx = 0, kumulatifMenit = 0, totalWaktuTunggu = 0;
  const urutanSelesai = [];
  const jamBukaToko = 7*60+30, jamTutupToko = 17*60;
  let activeRestOrigin = null, restStopUsed = 0;
  const validRestStops = customRestStops.filter(p => p.name && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)) && Math.abs(Number(p.lat))<=90 && Math.abs(Number(p.lon))<=180).map(p=>({name:p.name,lat:Number(p.lat),lon:Number(p.lon)}));
  let restMatrix=null;
  if(validRestStops.length) { try { restMatrix=await ambilMatriksOSRM([...toko.map(t=>[t.lat,t.lon]),...validRestStops.map(p=>[p.lat,p.lon])]); } catch(e) { console.warn('OSRM matrix titik istirahat gagal, fallback estimasi garis lurus',e); } }
  function restToStoreLeg(rest, storeIdx) { const t=toko[storeIdx-1], rIdx=toko.length+rest.originIndex; if(restMatrix && restMatrix.dur[rIdx]?.[storeIdx-1] && restMatrix.dist[rIdx]?.[storeIdx-1]) return {km:restMatrix.dist[rIdx][storeIdx-1]/1000,mins:restMatrix.dur[rIdx][storeIdx-1]/60,road:true}; const km=haversine(rest.lat,rest.lon,t.lat,t.lon); return {km,mins:jarakKeDurasi(km*1000,kecepatanEngkel)/60,road:false}; }
  function storeToRestLeg(storeIdx, rest) { if(storeIdx===0) { const km=haversine(gLat,gLon,rest.lat,rest.lon); return {km,mins:jarakKeDurasi(km*1000,kecepatanEngkel)/60,road:false}; } const rIdx=toko.length+rest.originIndex; if(restMatrix && restMatrix.dur[storeIdx-1]?.[rIdx] && restMatrix.dist[storeIdx-1]?.[rIdx]) return {km:restMatrix.dist[storeIdx-1][rIdx]/1000,mins:restMatrix.dur[storeIdx-1][rIdx]/60,road:true}; const t=toko[storeIdx-1],km=haversine(t.lat,t.lon,rest.lat,rest.lon); return {km,mins:jarakKeDurasi(km*1000,kecepatanEngkel)/60,road:false}; }
  function nextDayAtRest(fromIdx) {
    const oldDay=hariKe;
    const stop=validRestStops.length ? {...validRestStops[restStopUsed % validRestStops.length],originIndex:restStopUsed % validRestStops.length} : null;
    if (stop) restStopUsed++;
    const fromName=fromIdx===0?'🏭 Pabrik':toko[fromIdx-1].nama;
    if(stop) {
      // Explicit rest coordinates are a real route waypoint: include road leg distance/time in totals and schedule.
      const leg=storeToRestLeg(fromIdx,stop);
      const restArrival=waktuSekarangMenit+leg.mins;
      kumulatifMenit+=leg.mins;
      totalJamJalan+=leg.mins/60;
      totalWaktuTunggu+=0;
      hasilRute.push({dari:fromName,ke:`🛌 ${stop.name}`,lat:stop.lat,lon:stop.lon,jarak:leg.km,durasi:leg.mins*60,kumulatifDetik:kumulatifMenit*60,jamSampai:restArrival,tipe:'istirahat',isFirst:false,hari:oldDay,jamRequest:'',customRest:true,roadRoute:leg.road});
      waktuSekarangMenit=restArrival;
      activeRestOrigin=stop;
    } else if(fromIdx!==0) {
      const last=toko[fromIdx-1]; hasilRute.push({dari:fromName,ke:'🛌 Istirahat',lat:last.lat,lon:last.lon,jarak:0,durasi:0,kumulatifDetik:kumulatifMenit*60,jamSampai:waktuSekarangMenit,tipe:'istirahat',isFirst:false,hari:oldDay,jamRequest:'',customRest:false});
      activeRestOrigin=null;
    }
    multiHariLog.push({hari:hariKe,mulai:menitKeHHMM(hariKe===1?jamBerangkatMenitEfektif:jamMulaiMenit),selesai:menitKeHHMM(waktuSekarangMenit),tokoSelesai:urutanSelesai.length,tokoTotal:n,istirahatDi:stop?stop.name:(fromIdx===0?'🏭 Pabrik':toko[fromIdx-1].nama)});
    hariKe++; totalJamJalan=0; istirahatSudahDiambil=0;
    waktuSekarangMenit=jamMulaiMenit+(hariKe-1)*1440;
  }
  for (let i=0; i<urutanFinal.length; i++) {
    const idx=urutanFinal[i], t=toko[idx-1];
    let segDistKm=(matriks.dist[prevIdx][idx]||0)/1000, segDurMenit=(matriks.dur[prevIdx][idx]||0)/60;
    if(activeRestOrigin && i===urutanSelesai.length) { const leg=restToStoreLeg(activeRestOrigin,idx); segDistKm=leg.km; segDurMenit=leg.mins; }
    let arrival=waktuSekarangMenit+segDurMenit, wait=0;
    const req=parseJamKeMenit(pakaiReqJam&&t.jamRequest?t.jamRequest:'');
    if(arrival<jamBukaToko+(hariKe-1)*1440) { wait=jamBukaToko+(hariKe-1)*1440-arrival; arrival+=wait; }
    if(req!==null) { let reqAbs=req+(hariKe-1)*1440; if(reqAbs<jamBukaToko+(hariKe-1)*1440) reqAbs=jamBukaToko+(hariKe-1)*1440; if(arrival<reqAbs){wait+=reqAbs-arrival; arrival=reqAbs;} }
    const finish=arrival+bongkarPerTokoMenit;
    // Store service is strictly limited to 07:30–17:00. If arrival/service would exceed closing, defer this store to next day.
    if(finish>jamTutupToko+(hariKe-1)*1440) {
      nextDayAtRest(prevIdx);
      if(activeRestOrigin) { const leg=restToStoreLeg(activeRestOrigin,idx); segDistKm=leg.km; segDurMenit=leg.mins; }
      else { segDistKm=(matriks.dist[prevIdx][idx]||0)/1000; segDurMenit=(matriks.dur[prevIdx][idx]||0)/60; }
      arrival=waktuSekarangMenit+segDurMenit; wait=0;
      if(arrival<jamBukaToko+(hariKe-1)*1440) { wait=jamBukaToko+(hariKe-1)*1440-arrival; arrival+=wait; }
      if(req!==null) { let reqAbs=req+(hariKe-1)*1440; reqAbs=Math.max(reqAbs,jamBukaToko+(hariKe-1)*1440); if(arrival<reqAbs){wait+=reqAbs-arrival;arrival=reqAbs;} }
    }
    if(arrival>jamTutupToko+(hariKe-1)*1440 || arrival+bongkarPerTokoMenit>jamTutupToko+(hariKe-1)*1440) {
      // Avoid night delivery even if the request cannot fit into the day window; carry store to next day.
      nextDayAtRest(prevIdx);
      if(activeRestOrigin) { const leg=restToStoreLeg(activeRestOrigin,idx); segDistKm=leg.km; segDurMenit=leg.mins; }
      else { segDistKm=(matriks.dist[prevIdx][idx]||0)/1000; segDurMenit=(matriks.dur[prevIdx][idx]||0)/60; }
      arrival=waktuSekarangMenit+segDurMenit; wait=0;
      if(arrival<jamBukaToko+(hariKe-1)*1440){wait=jamBukaToko+(hariKe-1)*1440-arrival;arrival+=wait;}
    }
    waktuSekarangMenit=arrival+bongkarPerTokoMenit; kumulatifMenit+=segDurMenit+wait+bongkarPerTokoMenit; totalJamJalan+=segDurMenit/60; totalWaktuTunggu+=wait;
    const isFirst=(pakaiFirst&&idx===firstIdx);
    hasilRute.push({dari:activeRestOrigin?activeRestOrigin.name:(prevIdx===0?'🏭 Pabrik':toko[prevIdx-1].nama),ke:t.nama,lat:t.lat,lon:t.lon,jarak:segDistKm,durasi:segDurMenit*60,kumulatifDetik:kumulatifMenit*60,jamSampai:arrival,tipe:'toko',isFirst,hari:hariKe,jamRequest:t.jamRequest||'',waktuTunggu:wait,estimasiDariTitikIstirahat:!!activeRestOrigin});
    if(pakaiReqJam&&t.jamRequest) reqJamList.push({urutan:i+1,nama:t.nama,jamRequest:t.jamRequest,jamSampai:menitKeHHMMDenganHari(arrival),selisihMenit:arrival-parseJamKeMenit(t.jamRequest)});
    urutanSelesai.push(idx); prevIdx=idx; activeRestOrigin=null;
  }
  multiHariLog.push({hari:hariKe,mulai:menitKeHHMM(hariKe===1?jamBerangkatMenitEfektif:jamMulaiMenit),selesai:menitKeHHMM(waktuSekarangMenit),tokoSelesai:urutanSelesai.length,tokoTotal:n,istirahatDi:'-'});
  const segDistAkhirKm = prevIdx===0 ? 0 : (matriks.dist[prevIdx][0]||0)/1000;
  const segDurAkhirMenit = (matriks.dur[prevIdx][0]||0)/60;
  waktuSekarangMenit += segDurAkhirMenit; kumulatifMenit += segDurAkhirMenit;
  if (istirahatMenit > 0 && totalJamJalan >= istirahatSetelahJam*(istirahatSudahDiambil+1)) { waktuSekarangMenit += istirahatMenit; istirahatSudahDiambil++; }
  const jamKembaliMenit = waktuSekarangMenit;
  multiHariLog.push({hari:hariKe, mulai:menitKeHHMM(hariKe===1?jamBerangkatMenitEfektif:jamMulaiMenit), selesai:menitKeHHMM(jamKembaliMenit), tokoSelesai:urutanSelesai.length, tokoTotal:n, istirahatDi:'-'});
  hasilRute.push({dari: prevIdx===0?'🏭 Pabrik':toko[prevIdx-1].nama, ke:'🏭 Pabrik', lat:gLat, lon:gLon, jarak:segDistAkhirKm, durasi:segDurAkhirMenit*60, kumulatifDetik:kumulatifMenit*60, jamSampai:jamKembaliMenit, tipe:'pabrik', isFirst:false, hari:hariKe, jamRequest:''});
  totalDist = hasilRute.reduce((sum,r)=>sum+(Number(r.jarak)||0),0);

  const bongkarDetik = n*bongkarPerTokoMenit*60;
  const istirahatDetik = istirahatSudahDiambil*istirahatMenit*60;
  const persiapanDetik = persiapanMenit*60;
  const gerbangTolDetik = pakaiTol ? gerbangTolMenit*60 : 0;
  const tungguDetik = totalWaktuTunggu*60;
  const totalDurJalan = totalDurJalanNonTol + totalDurJalanTol + gerbangTolDetik;
  const totalDurOperasional = totalDurJalan + bongkarDetik + istirahatDetik + persiapanDetik + tungguDetik;

  const jarakTolTotal = pakaiTol ? (pakaiGraphHopper && ghPathNoToll ? jarakTolAkurat : totalDist*0.6) : 0;
  const biayaTolTotal = pakaiTol ? jarakTolTotal*biayaTolPerKm : 0;
  const hematWaktuTol = pakaiTol ? Math.max(0, ((totalDist/kecepatanEngkel)*3600) - (totalDurJalanNonTol + totalDurJalanTol)) : 0;

  let reqPalingAwalMenit = null, reqPalingAwalStr = '';
  reqJamList.forEach(r => { const m = parseJamKeMenit(r.jamRequest); if (m !== null) { if (reqPalingAwalMenit===null || m<reqPalingAwalMenit) { reqPalingAwalMenit = m; reqPalingAwalStr = r.jamRequest; } } });

  const totalBufferMenit = bongkarPerTokoMenit*n + persiapanMenit;
  let estimasiBerangkatMenit = null, estimasiBerangkatStr = '';
  if (reqPalingAwalMenit !== null) {
    const totalWaktuTempuhMenit = totalDist/kecepatanEngkel*60;
    estimasiBerangkatMenit = reqPalingAwalMenit - totalWaktuTempuhMenit - totalBufferMenit;
    while (estimasiBerangkatMenit < 0) estimasiBerangkatMenit += 24*60;
    estimasiBerangkatStr = menitKeHHMM(estimasiBerangkatMenit);
  }

  const totalJarakKm = totalDist;
  const literBBM = konsumsiBBM > 0 ? totalJarakKm/konsumsiBBM : 0;
  const biayaBBM = literBBM*hargaBBM;
  bbmRincian = {konsumsiBBM, hargaBBM, totalJarakKm, literBBM, biayaBBM};

  rincianWaktu = {
    tempuhNonTol:totalDurJalanNonTol, tempuhTol:totalDurJalanTol, gerbang:gerbangTolDetik,
    bongkar:bongkarDetik, istirahat:istirahatDetik, istirahatKali:istirahatSudahDiambil,
    persiapan:persiapanDetik, tunggu:tungguDetik, total:totalDurOperasional,
    jumlahToko:n, bongkarPerTokoMenit, pakaiTol, pakaiGraphHopper,
    jarakTolTotal, biayaTolTotal, hematWaktuTol, totalDist, modeRute, modeLabel:labelModeRute(modeRute),
    pakaiFirst, firstTokoNama:firstTokoNamaReal,
    jamBerangkat:jamBerangkatMenitEfektif, jamKembali:jamKembaliMenit,
    jamBerangkatAsli:jamBerangkatMenit,
    jamBerangkatStr:menitKeHHMM(jamBerangkatMenitEfektif),
    jamBerangkatAsliStr:jamBerangkatStr,
    jamMulaiStr, jamSelesaiStr, multiHariLog, jumlahHari:hariKe,
    pakaiReqJam, reqJamList, reqPalingAwalStr, reqPalingAwalMenit,
    estimasiBerangkatStr, estimasiBerangkatMenit, totalWaktuTunggu,
    gudang:{lat:gLat, lon:gLon}, urutanFinal:[...urutanFinal], toko:[...toko], pakaiOSRM,
    dimundurkan: jamBerangkatMenitEfektif < jamBerangkatMenit
  };

  const nnTotal = nnDist/1000;
  const hemat = nnTotal - totalDist;

  const tbody = document.querySelector('#tabelHasil tbody');
  tbody.innerHTML = '';
  let hariTerakhirRender = 1;
  hasilRute.forEach((r, i) => {
    if (r.hari && r.hari > hariTerakhirRender) {
      const trHari = document.createElement('tr');
      trHari.innerHTML = `<td colspan="9" style="text-align:center;font-weight:700;color:var(--purple);padding:9px;background:rgba(124,58,237,.08);">─── 📅 HARI KE-${r.hari} (lanjut dari toko terakhir) ───</td>`;
      tbody.appendChild(trHari);
      hariTerakhirRender = r.hari;
    }
    const tr = document.createElement('tr');
    if (r.tipe === 'pabrik') tr.style.background = 'rgba(220,38,38,.08)';
    else if (r.tipe === 'istirahat') tr.style.background = 'rgba(217,119,6,.08)';
    else if (r.isFirst) tr.style.background = 'rgba(217,119,6,.06)';
    else if (r.jamRequest) tr.style.background = 'rgba(2,132,199,.06)';

    let badge = '';
    if (r.tipe === 'pabrik') badge = '<span class="badge" style="background:var(--danger);color:#fff;">PABRIK</span>';
    else if (r.tipe === 'istirahat') badge = '<span class="badge" style="background:var(--warning);color:#fff;">ISTIRAHAT</span>';
    else if (r.isFirst) badge = '<span class="badge badge-first">PERTAMA</span>';
    else badge = '<span class="badge" style="background:var(--success);color:#fff;">TOKO</span>';
    const badgeReq = r.jamRequest ? '<span class="badge badge-req">REQUEST</span>' : '';
    const badgeHari = (r.hari && r.hari > 1) ? `<span class="badge badge-day">H+${r.hari-1}</span>` : '';

    tr.innerHTML = `<td>${i+1}</td><td>${escapeHtml(r.dari)}</td><td>${escapeHtml(r.ke)} ${badge}${badgeReq}${badgeHari}</td>
      <td>${r.jarak.toFixed(2)}</td><td>${formatDurasi(r.durasi)}</td><td style="color:var(--muted);font-size:11px;">${formatDurasi(r.kumulatifDetik)}</td>
      <td style="color:var(--req);font-weight:700;">${r.jamRequest||'—'}</td><td style="color:var(--purple);font-weight:700;">${menitKeHHMMDenganHari(r.jamSampai)}</td>
      <td style="font-size:11px;color:var(--muted);">${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</td>`;
    tbody.appendChild(tr);
  });

  const reqListCard = document.getElementById('reqListCard');
  const reqListBadge = document.getElementById('reqListBadge');
  const tbodyReq = document.querySelector('#tabelReqList tbody');
  if (pakaiReqJam && reqJamList.length > 0) {
    reqListCard.style.display = 'block';
    reqListBadge.textContent = `${reqJamList.length} request aktif`;
    tbodyReq.innerHTML = '';
    reqJamList.forEach(r => {
      const tr = document.createElement('tr');
      const selisih = r.selisihMenit;
      let statusText = '', statusColor = '';
      if (selisih > 0) { statusText = `Tunggu ${selisih} mnt`; statusColor = 'var(--warning)'; }
      else if (selisih < -30) { statusText = `Terlambat ${Math.abs(selisih)} mnt`; statusColor = 'var(--danger)'; }
      else { statusText = '✅ Tepat waktu'; statusColor = 'var(--success)'; }
      tr.innerHTML = `<td>${r.urutan}</td><td>${escapeHtml(r.nama)}</td><td style="color:var(--req);font-weight:700;">${r.jamRequest}</td><td style="color:var(--purple);font-weight:700;">${r.jamSampai}</td><td>${selisih>0?'+'+selisih:selisih} mnt</td><td style="color:${statusColor};font-weight:700;">${statusText}</td>`;
      tbodyReq.appendChild(tr);
    });
  } else reqListCard.style.display = 'none';

  document.getElementById('statMode').textContent = labelModeRute(modeRute) + (pakaiFirst?' + Toko Pertama':'') + (pakaiReqJam?' + Request Jam':'');
  document.getElementById('statJarak').textContent = totalDist.toFixed(2) + ' km';
  document.getElementById('statWaktuTempuh').textContent = formatDurasi(totalDurJalan);
  document.getElementById('statWaktuTotal').textContent = formatDurasi(totalDurOperasional);
  document.getElementById('statToko').textContent = n;
  document.getElementById('statHemat').textContent = hemat > 0.01 ? `${hemat.toFixed(2)} km` : '—';
  document.getElementById('statReqCount').textContent = reqJamList.length;
  document.getElementById('statJamBerangkat').textContent = menitKeHHMM(jamBerangkatMenitEfektif) + (rincianWaktu.dimundurkan ? ' ⏰' : '');
  document.getElementById('statJamKembali').textContent = menitKeHHMMDenganHari(jamKembaliMenit);
  document.getElementById('statHari').textContent = hariKe > 1 ? `${hariKe} hari` : '1 hari';
  document.getElementById('statReqAwal').textContent = reqPalingAwalStr || '—';

  if (pakaiTol) {
    document.getElementById('tolStatCard').style.display = 'block';
    document.getElementById('statBiayaTol').textContent = 'Rp ' + biayaTolTotal.toLocaleString('id-ID');
    document.getElementById('statJarakTol').textContent = jarakTolTotal.toFixed(2) + ' km';
    document.getElementById('statPenghematanTol').textContent = hematWaktuTol > 0 ? formatDurasi(hematWaktuTol) : '—';
  } else document.getElementById('tolStatCard').style.display = 'none';

  document.getElementById('bbmKonsumsi').textContent = konsumsiBBM + ' km/L';
  document.getElementById('bbmHarga').textContent = 'Rp ' + hargaBBM.toLocaleString('id-ID');
  document.getElementById('bbmJarak').textContent = totalJarakKm.toFixed(2) + ' km';
  document.getElementById('bbmLiter').textContent = literBBM.toFixed(2) + ' L';
  document.getElementById('bbmBiaya').textContent = 'Rp ' + biayaBBM.toLocaleString('id-ID');

  document.getElementById('rincianTempuh').textContent = formatDurasi(totalDurJalanNonTol);
  document.getElementById('rincianJumlahToko').textContent = n;
  document.getElementById('rincianBongkar').textContent = formatDurasi(bongkarDetik);
  document.getElementById('rincianJumlahIstirahat').textContent = istirahatSudahDiambil;
  document.getElementById('rincianIstirahat').textContent = formatDurasi(istirahatDetik);
  document.getElementById('rincianPersiapan').textContent = formatDurasi(persiapanDetik);
  document.getElementById('rincianTotal').textContent = formatDurasi(totalDurOperasional);
  if (pakaiTol) {
    document.getElementById('rincianBarisTol').style.display = 'table-row';
    document.getElementById('rincianBarisGerbang').style.display = 'table-row';
    document.getElementById('rincianTempuhTol').textContent = formatDurasi(totalDurJalanTol);
    document.getElementById('rincianGerbang').textContent = formatDurasi(gerbangTolDetik);
  } else {
    document.getElementById('rincianBarisTol').style.display = 'none';
    document.getElementById('rincianBarisGerbang').style.display = 'none';
  }

  // Use actual itinerary waypoints (including custom overnight stops) for route geometry and animation.
  titikRute = [[gLat,gLon], ...hasilRute.filter(r=>r.tipe==='toko'||(r.tipe==='istirahat'&&r.customRest)).map(r=>[r.lat,r.lon]), [gLat,gLon]];
  petaHasilTerakhir = { pakaiOSRM, gLat, gLon, urutan: [...urutanFinal], toko: [...toko], ghPath, pakaiTol, firstIdx, pakaiFirst, ghPathNoToll };

  document.getElementById('emptyState').classList.add('hidden');
  document.getElementById('hasilContent').classList.remove('hidden');

  switchPage('hasil');
  await new Promise(r => setTimeout(r, 200));
  await gambarPeta(pakaiOSRM, gLat, gLon, urutanFinal, toko, ghPath, pakaiTol, firstIdx, pakaiFirst, ghPathNoToll);

  progressBar.style.width = '90%';
  showLoading('Mengambil geometri jalur...');

  let jalurGeometry = null, jalurDistance = 0, jalurDuration = 0, jalurIsStreet = false;
  try {
    if (pakaiGraphHopper && ghPath && !validRestStops.length) {
      jalurGeometry = ghPathKeLatLng(ghPath);
      jalurDistance = ghPath.distance;
      jalurDuration = ghPath.time / 1000;
      jalurIsStreet = true;
    } else {
      const rute = await ambilRuteOSRM(titikRute);
      jalurGeometry = rute.geometry.coordinates.map(c => [c[1], c[0]]);
      jalurDistance = rute.distance;
      jalurDuration = rute.duration;
      jalurIsStreet = true;
    }
  } catch (err) {
    jalurGeometry = titikRute.map(p => [p[0], p[1]]);
    jalurDistance = totalDist * 1000;
    jalurDuration = totalDurJalanNonTol;
    jalurIsStreet = false;
  }

  const jalurBaru = {
    id: 'jalur_' + Date.now(),
    nama: `Rute ${labelModeRute(modeRute)} ${new Date().toLocaleString('id-ID')}${pakaiTol && pakaiGraphHopper?' ⭐'+((document.getElementById('arahTol')||{}).value&&document.getElementById('arahTol').value!=='pp'?' ('+(document.getElementById('arahTol').value==='pergi'?'pergi saja':'pulang saja')+')':''):''}`,
    tanggal: new Date().toISOString(),
    geometry: jalurGeometry, isStreet: jalurIsStreet, distance: jalurDistance, duration: jalurDuration,
    pakaiTol: pakaiTol && pakaiGraphHopper,
    urutanToko: urutanFinal.map(idx => ({ nama: toko[idx-1].nama, lat: toko[idx-1].lat, lon: toko[idx-1].lon, jamRequest: toko[idx-1].jamRequest || '' })),
    pabrik: { lat: gLat, lon: gLon },
    stat: { jarakKm: totalDist, totalWaktuDetik: totalDurOperasional, jumlahToko: n, jumlahHari: hariKe, jamBerangkat: menitKeHHMM(jamBerangkatMenitEfektif), jamKembali: menitKeHHMMDenganHari(jamKembaliMenit), biayaBBM, literBBM, pakaiTol, modeRute, reqCount: reqJamList.length }
  };

  daftarJalurBaru.unshift(jalurBaru);
  simpanJalurBaru(); renderJalurList(); updateJalurCount(); updateExportSelect(); updateAnimSelect();

  progressBar.style.width = '100%';
  btn.disabled = false; hideLoading();

  /* ===== BANNER TOL ===== */
  const tolBanner = document.getElementById('tolNotifBanner');
  if (tolBanner) {
    if (modeRute === 'waktu_tersingkat' && pakaiTol && pakaiGraphHopper) {
      tolBanner.className = 'show';
      tolBanner.style.background = 'linear-gradient(135deg,rgba(5,150,105,.15),rgba(16,185,129,.1))';
      tolBanner.style.border = '2px solid rgba(5,150,105,.5)';
      tolBanner.style.color = 'var(--success)';
      const chunkNote = ghPath._chunked ? ` · dibagi ${ghPath._chunks} request GraphHopper` : '';
      tolBanner.innerHTML = `⭐ <b>Rute Waktu Tersingkat MENGGUNAKAN JALAN TOL</b><span class="small-text">Perjalanan dipercepat lewat tol${chunkNote} · Biaya tol: <b>Rp ${biayaTolTotal.toLocaleString('id-ID')}</b> · ${jarakTolTotal.toFixed(2)} km lewat tol · Hemat ${hematWaktuTol > 0 ? formatDurasi(hematWaktuTol) : '-'}</span>`;
    } else if (modeRute === 'waktu_tersingkat' && pakaiTol && !pakaiGraphHopper) {
      tolBanner.className = 'show';
      tolBanner.style.background = 'linear-gradient(135deg,rgba(217,119,6,.15),rgba(245,158,11,.1))';
      tolBanner.style.border = '2px solid rgba(217,119,6,.6)';
      tolBanner.style.color = 'var(--warning)';
      tolBanner.innerHTML = `⚠️ <b>Mode Waktu Tersingkat dipilih, tapi API Key GraphHopper belum valid</b><span class="small-text">Hasil saat ini <b>BELUM pakai tol nyata</b>. Minta admin <b>aktifkan API key GraphHopper</b>.${ghError?' (Error: '+ghError+')':''}</span>`;
    } else if (modeRute === 'waktu_tersingkat' && !pakaiTol) {
      tolBanner.className = 'show';
      tolBanner.style.background = 'linear-gradient(135deg,rgba(2,132,199,.12),rgba(14,165,233,.08))';
      tolBanner.style.border = '2px solid rgba(2,132,199,.5)';
      tolBanner.style.color = 'var(--req)';
      tolBanner.innerHTML = `💡 <b>Info: Mode Waktu Tersingkat belum mengaktifkan tol</b><span class="small-text">Untuk hasil <b>paling cepat</b>, aktifkan checkbox <b>⭐ Gunakan jalan tol</b>.</span>`;
    } else {
      tolBanner.className = '';
    }
  }

  /* ===== BANNER JAM BERANGKAT DIMUNDURKAN ===== */
  const earlyBanner = document.getElementById('earlyStartBanner');
  if (earlyBanner) {
    if (rincianWaktu.dimundurkan) {
      earlyBanner.innerHTML = `<div class="early-start-banner">
        ⏰ <b>Jam berangkat dimundurkan otomatis</b><br>
        Karena ada toko dengan request jam <b>${reqPalingAwalStr}</b>, sistem memundurkan jam berangkat dari <b>${jamBerangkatStr}</b> menjadi <b>${menitKeHHMM(jamBerangkatMenitEfektif)}</b> agar tetap <b>1 hari tanpa menginap</b>.
      </div>`;
    } else {
      earlyBanner.innerHTML = '';
    }
  }

  let pesanSukses = `✅ Rute ${labelModeRute(modeRute)} berhasil dihitung — <b>${totalDist.toFixed(2)} km</b> · ${n} toko · ${hariKe} hari<br>🕐 Berangkat ${menitKeHHMM(jamBerangkatMenitEfektif)}${rincianWaktu.dimundurkan?' (dimundurkan)':''} → ${menitKeHHMMDenganHari(jamKembaliMenit)}`;
  statusEl.innerHTML = `<div class="info-box success">${pesanSukses}</div>`;

  if (modeRute === 'waktu_tersingkat' && pakaiTol && pakaiGraphHopper) showToast('⭐ Rute Waktu Tersingkat via TOL berhasil', 'success');
  else if (modeRute === 'waktu_tersingkat' && pakaiTol && !pakaiGraphHopper) showToast('⚠️ API Key GraphHopper kosong — tol belum aktif', 'warn', 5000);
  else if (modeRute === 'waktu_tersingkat' && !pakaiTol) showToast('💡 Aktifkan ⭐ tol untuk hasil lebih cepat', 'info', 5000);
  else showToast('✅ Rute optimal & jalur baru berhasil dibuat', 'success');
  if (rincianWaktu.dimundurkan) setTimeout(() => showToast(`⏰ Jam berangkat dimundurkan ke ${menitKeHHMM(jamBerangkatMenitEfektif)} untuk menyesuaikan request jam`, 'info', 5000), 800);
  } catch (error) {
    console.error('Route calculation failed:', error);
    btn.disabled = false; progressWrap.classList.add('hidden'); hideLoading();
    statusEl.innerHTML = `<div class="info-box error">❌ Proses routing gagal/terhenti: ${escapeHtml(error.message || error)}. Silakan coba ulang.</div>`;
    showToast('Routing gagal: ' + (error.message || error), 'error', 7000);
  }
});

/* ============================================================
   PETA HASIL
============================================================ */
async function gambarPeta(pakaiOSRM, gLat, gLon, urutan, toko, ghPath, pakaiTol, firstIdx, pakaiFirst, ghPathNoToll) {
  const mapEl = document.getElementById('map');
  if (!mapEl) return;
  if (map) { map.remove(); map = null; }
  map = L.map('map', { zoomControl: true }).setView([gLat, gLon], 12);
  initMapBase(map);
  setTimeout(() => { if (map) map.invalidateSize(); }, 100);
  setTimeout(() => { if (map) map.invalidateSize(); }, 400);

  L.marker([gLat,gLon], {icon:L.divIcon({html:'<div style="background:#dc2626;color:#fff;padding:6px 10px;border-radius:7px;font-weight:bold;border:2px solid #fff;box-shadow:0 0 6px rgba(0,0,0,.5);font-size:12px;">🏭 PABRIK</div>', className:'', iconSize:[90,30], iconAnchor:[45,15]})}).addTo(map).bindPopup('<b>🏭 Pabrik</b>');

  urutan.forEach((idx, i) => {
    const t = toko[idx-1];
    const isFirst = (pakaiFirst && idx === firstIdx);
    const adaReq = !!t.jamRequest;
    let html, size;
    if (isFirst) { html = `<div style="background:#d97706;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:13px;border:3px solid #fff;box-shadow:0 0 8px rgba(0,0,0,.5);">${i+1}</div>`; size = [32,32]; }
    else if (adaReq) { html = `<div style="background:#0284c7;color:#fff;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;border:3px solid #fde047;box-shadow:0 0 6px rgba(2,132,199,.6);">${i+1}</div>`; size = [30,30]; }
    else { html = `<div style="background:#059669;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;border:2px solid #fff;box-shadow:0 0 4px rgba(0,0,0,.4);">${i+1}</div>`; size = [28,28]; }
    const ruteItem = hasilRute.find(r => r.tipe==='toko' && r.ke===t.nama);
    const jamStr = ruteItem ? menitKeHHMMDenganHari(ruteItem.jamSampai) : '';
    const hariStr = ruteItem && ruteItem.hari > 1 ? `<br>📅 Hari ke-${ruteItem.hari}` : '';
    const reqStr = t.jamRequest ? `<br>📦 Request: <b style="color:#0284c7;">${t.jamRequest}</b>` : '';
    L.marker([t.lat,t.lon], {icon:L.divIcon({html, className:'', iconSize:size, iconAnchor:[size[0]/2,size[1]/2]})})
      .addTo(map).bindPopup(`<b>${i+1}. ${escapeHtml(t.nama)}</b><br>🕐 Sampai: <b>${jamStr}</b>${reqStr}${hariStr}${isFirst?'<br><span style="color:#d97706;font-weight:bold;">📦 Kirim pertama</span>':''}`);
  });

  // Build route path from actual computed itinerary, including configured overnight/rest locations.
  const hasilNodes = (hasilRute||[]).filter(r => r.tipe==='toko' || (r.tipe==='istirahat' && r.customRest) || r.tipe==='pabrik');
  const titikRute = [[gLat,gLon], ...hasilNodes.filter(r => r.tipe!=='pabrik').map(r => [r.lat,r.lon]), [gLat,gLon]];
  (hasilRute||[]).filter(r => r.tipe==='istirahat' && r.customRest).forEach(r => {
    const restIcon=L.divIcon({html:'<div style="background:#d97706;color:#fff;padding:5px 8px;border-radius:8px;border:2px solid #fff;font-weight:bold;box-shadow:0 0 6px rgba(0,0,0,.4)">🛌</div>',className:'',iconSize:[38,30],iconAnchor:[19,15]});
    L.marker([r.lat,r.lon],{icon:restIcon}).addTo(map).bindPopup(`<b>🛌 Titik Istirahat</b><br>${escapeHtml(String(r.ke).replace(/^🛌\s*/,''))}<br>Hari: ${r.hari}<br>Jam tiba: ${menitKeHHMMDenganHari(r.jamSampai)}`);
  });

  if ((hasilRute||[]).some(r => r.tipe==='istirahat' && r.customRest)) {
    // Check the computed itinerary instead of validRestStops, which is scoped inside the optimizer.
    try { const ruteWaypoints=await ambilRuteOSRM(titikRute); const roadCoords=ruteWaypoints.geometry.coordinates.map(c=>[c[1],c[0]]); if(roadCoords.length) L.polyline(roadCoords,{color:'#1e40af',weight:4,opacity:.85}).addTo(map); else L.polyline(titikRute,{color:'#1e40af',weight:3,dashArray:'6,6'}).addTo(map); }
    catch(err) { L.polyline(titikRute,{color:'#1e40af',weight:3,opacity:.6,dashArray:'6,6'}).addTo(map); }
  } else if (pakaiTol && ghPath) {
    const coords = ghPathKeLatLng(ghPath);
    if (coords.length) L.polyline(coords, {color:'#059669', weight:5, opacity:0.9}).addTo(map).bindPopup('<b>⭐ Jalur tol</b>');
    if (ghPathNoToll) { const c2 = ghPathKeLatLng(ghPathNoToll); if (c2.length) L.polyline(c2, {color:'#94a3b8', weight:2, opacity:0.5, dashArray:'5,5'}).addTo(map); }
  } else if (pakaiOSRM) {
    try {
      const rute = await ambilRuteOSRM(titikRute);
      const coords = rute.geometry.coordinates.map(c => [c[1], c[0]]);
      L.polyline(coords, {color:'#1e40af', weight:4, opacity:0.8}).addTo(map);
    } catch (err) { L.polyline(titikRute, {color:'#1e40af', weight:3, opacity:0.6, dashArray:'6,6'}).addTo(map); }
  } else L.polyline(titikRute, {color:'#94a3b8', weight:3, opacity:0.6, dashArray:'6,6'}).addTo(map);

  map.fitBounds(L.latLngBounds(titikRute), {padding:[30,30]});
  setTimeout(() => { if (map) { map.invalidateSize(); map.fitBounds(L.latLngBounds(titikRute), {padding:[30,30]}); } }, 300);
}
async function renderPetaHasil(data) { if (!data) return; await gambarPeta(data.pakaiOSRM, data.gLat, data.gLon, data.urutan, data.toko, data.ghPath, data.pakaiTol, data.firstIdx, data.pakaiFirst, data.ghPathNoToll); }

/* ============================================================
   JALUR BARU
============================================================ */
function simpanJalurBaru() { try { localStorage.setItem(JALUR_KEY, JSON.stringify(daftarJalurBaru)); } catch(e) { showToast('⚠️ Gagal simpan jalur','warn'); } }
function muatJalurBaru() { try { const raw = localStorage.getItem(JALUR_KEY); if (raw) daftarJalurBaru = JSON.parse(raw) || []; } catch(e) { daftarJalurBaru = []; } }
function simpanRuteManual() { try { localStorage.setItem(MANUAL_KEY, JSON.stringify({toko:tokoManual, rute:ruteManual})); } catch(e) {} }
function muatRuteManual() { try { const raw = localStorage.getItem(MANUAL_KEY); if (raw) { const p = JSON.parse(raw); tokoManual = p.toko || []; ruteManual = p.rute || []; } } catch(e) { tokoManual = []; ruteManual = []; } }

function renderJalurList() {
  const list = document.getElementById('jalurList');
  const badge = document.getElementById('jalurCountBadge');
  if (!list) return;
  badge.textContent = `${daftarJalurBaru.length} jalur`;
  if (!daftarJalurBaru.length) {
    list.innerHTML = '<div class="empty-state" style="padding:40px 20px;"><div class="icon">🛣️</div><h3>Belum ada jalur baru</h3><p>Klik "Hitung Rute & Buat Jalur Baru" di halaman Optimasi Rute.</p></div>';
    return;
  }
  list.innerHTML = daftarJalurBaru.map(j => {
    const tgl = new Date(j.tanggal).toLocaleString('id-ID');
    const stat = j.stat || {};
    const tolBadge = j.pakaiTol ? '<span class="badge badge-tol">⭐ TOL</span>' : '';
    return `<div class="route-item">
      <div class="ri-meta">
        <div class="ri-title">🛣️ ${escapeHtml(j.nama)} ${tolBadge} <span class="badge ${j.isStreet?'badge-street':'badge-straight'}">${j.isStreet?'✓ jalan':'⚠ garis lurus'}</span></div>
        <div class="ri-sub">${tgl} · ${stat.jarakKm?stat.jarakKm.toFixed(2):'-'} km · ${stat.jumlahToko||'-'} toko · ${stat.jumlahHari||1} hari</div>
        <div class="ri-sub">${stat.jamBerangkat||'-'} → ${stat.jamKembali||'-'} · BBM Rp ${(stat.biayaBBM||0).toLocaleString('id-ID')}</div>
      </div>
      <div class="ri-actions">
        <button class="btn btn-primary btn-sm" onclick="lihatJalur('${j.id}')">👁️ Lihat</button>
        <button class="btn btn-success btn-sm" onclick="animasiJalur('${j.id}')">🎬 Animasi</button>
        <button class="btn btn-danger btn-sm" onclick="hapusJalur('${j.id}')">🗑️</button>
      </div>
    </div>`;
  }).join('');
}
function lihatJalur(id) { const j = daftarJalurBaru.find(x => x.id === id); if (!j) return; switchPage('jalur'); setTimeout(() => { renderMapJalur(j); document.getElementById('jalurPreviewBadge').textContent = j.nama; if (mapJalur) mapJalur.invalidateSize(); }, 200); }
function hapusJalur(id) { if (!confirm('Hapus jalur baru ini?')) return; daftarJalurBaru = daftarJalurBaru.filter(j => j.id !== id); simpanJalurBaru(); renderJalurList(); updateJalurCount(); updateExportSelect(); updateAnimSelect(); showToast('🗑️ Jalur dihapus','info'); }
function renderMapJalur(j) {
  if (mapJalur) mapJalur.remove();
  const center = j.pabrik || {lat:-6.2, lon:106.8};
  mapJalur = L.map('mapJalur').setView([center.lat, center.lon], 12);
  initMapBase(mapJalur);
  if (j.geometry && j.geometry.length) L.polyline(j.geometry, { color: j.isStreet ? '#7c3aed' : '#a855f7', weight: j.isStreet ? 5 : 3, opacity: j.isStreet ? 0.9 : 0.6, dashArray: j.isStreet ? null : '8,6' }).addTo(mapJalur).bindPopup(`<b>${escapeHtml(j.nama)}</b>`);
  if (j.pabrik) L.marker([j.pabrik.lat, j.pabrik.lon], {icon:L.divIcon({html:'<div style="background:#d97706;color:#fff;padding:6px 10px;border-radius:7px;font-weight:bold;border:2px solid #fff;font-size:12px;">🏭</div>', className:'', iconSize:[42,30], iconAnchor:[21,15]})}).addTo(mapJalur).bindPopup('<b>🏭 Pabrik</b>');
  (j.urutanToko || []).forEach((t, i) => L.marker([t.lat, t.lon], {icon:L.divIcon({html:`<div style="background:#059669;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;border:2px solid #fff;">${i+1}</div>`, className:'', iconSize:[28,28], iconAnchor:[14,14]})}).addTo(mapJalur).bindPopup(`<b>${i+1}. ${escapeHtml(t.nama)}</b>${t.jamRequest?'<br>📦 Request: '+t.jamRequest:''}`));
  const bounds = [];
  if (j.geometry) j.geometry.forEach(c => bounds.push(c));
  if (j.pabrik) bounds.push([j.pabrik.lat, j.pabrik.lon]);
  if (bounds.length) mapJalur.fitBounds(L.latLngBounds(bounds), {padding:[30,30]});
  setTimeout(() => { if (mapJalur) mapJalur.invalidateSize(); }, 200);
}
function updateJalurCount() { const el = document.getElementById('navJalurCount'); if (!el) return; if (daftarJalurBaru.length > 0) { el.style.display = 'inline-block'; el.textContent = daftarJalurBaru.length; } else el.style.display = 'none'; }
function updateExportSelect() { const sel = document.getElementById('exportJalurSelect'); if (!sel) return; sel.innerHTML = ''; if (!daftarJalurBaru.length) { sel.innerHTML = '<option value="">— Belum ada jalur —</option>'; return; } daftarJalurBaru.forEach(j => { const opt = document.createElement('option'); opt.value = j.id; opt.textContent = `${j.nama} (${new Date(j.tanggal).toLocaleDateString('id-ID')})`; sel.appendChild(opt); }); }

/* ============================================================
   ANIMASI
============================================================ */
document.querySelector('.anim-tabs').addEventListener('click', e => {
  const tab = e.target.closest('.anim-tab');
  if (!tab) return;
  const target = tab.dataset.animTab;
  if (!target) return;
  document.querySelectorAll('.anim-tab').forEach(t => t.classList.toggle('active', t.dataset.animTab === target));
  document.querySelectorAll('.anim-sub').forEach(s => { s.classList.remove('active'); });
  const sub = document.getElementById('animSub-' + target);
  if (sub) sub.classList.add('active');
  stopAnimasiJalur();
  stopAnimasiTracker();
  if (target === 'tracker') {
    if (!mapAnimasi) initMapAnimasi([-6.2, 106.8]);
    setTimeout(() => { if (mapAnimasi) mapAnimasi.invalidateSize(); }, 150);
  } else {
    const selId = document.getElementById('animJalurSelect')?.value;
    if (selId) setTimeout(() => loadAnimasiJalur(selId), 150);
  }
});

function updateAnimSelect() {
  const sel = document.getElementById('animJalurSelect');
  if (!sel) return;
  sel.innerHTML = '';
  if (!daftarJalurBaru.length) { sel.innerHTML = '<option value="">— Belum ada jalur —</option>'; return; }
  daftarJalurBaru.forEach(j => { const opt = document.createElement('option'); opt.value = j.id; opt.textContent = `${j.nama} (${new Date(j.tanggal).toLocaleDateString('id-ID')})`; sel.appendChild(opt); });
}
function animasiJalur(id) {
  switchPage('animasi');
  document.querySelectorAll('.anim-tab').forEach(t => t.classList.toggle('active', t.dataset.animTab === 'jalur'));
  document.querySelectorAll('.anim-sub').forEach(s => s.classList.remove('active'));
  document.getElementById('animSub-jalur').classList.add('active');
  setTimeout(() => { document.getElementById('animJalurSelect').value = id; loadAnimasiJalur(id); }, 200);
}

function initMapAnimasi(center) {
  if (mapAnimasi) { mapAnimasi.remove(); mapAnimasi = null; }
  mapAnimasi = L.map('mapAnimasi', { zoomControl: true }).setView(center || [-6.2, 106.8], 12);
  initMapBase(mapAnimasi);
  setTimeout(() => { if (mapAnimasi) mapAnimasi.invalidateSize(); }, 200);
}

function loadAnimasiJalur(id) {
  const j = daftarJalurBaru.find(x => x.id === id);
  if (!j) return;
  animState.jalurId = id; animState.source = 'jalur';
  stopAnimasiJalur();
  initMapAnimasi([j.pabrik?.lat || -6.2, j.pabrik?.lon || 106.8]);
  const path = (j.geometry && j.geometry.length) ? j.geometry.map(c => [c[0], c[1]]) : [];
  animState.fullPath = path;
  animState.cumDist = [0];
  let tot = 0;
  for (let i = 1; i < path.length; i++) { tot += haversine(path[i-1][0], path[i-1][1], path[i][0], path[i][1]); animState.cumDist.push(tot); }
  animState.totalDist = tot;
  if (path.length > 1) { L.polyline(path, { color: '#7c3aed', weight: 5, opacity: 0.3 }).addTo(mapAnimasi); L.polyline(path, { color: '#a855f7', weight: 2, opacity: 0.8, dashArray: '10,10' }).addTo(mapAnimasi); }
  if (j.pabrik) L.marker([j.pabrik.lat, j.pabrik.lon], {icon:L.divIcon({html:'<div style="background:#d97706;color:#fff;padding:6px 10px;border-radius:7px;font-weight:bold;border:2px solid #fff;font-size:12px;">🏭</div>', className:'', iconSize:[42,30], iconAnchor:[21,15]})}).addTo(mapAnimasi).bindPopup('<b>🏭 Pabrik</b>');
  (j.urutanToko || []).forEach((t, i) => L.marker([t.lat, t.lon], {icon:L.divIcon({html:`<div style="background:#059669;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;border:2px solid #fff;">${i+1}</div>`, className:'', iconSize:[28,28], iconAnchor:[14,14]})}).addTo(mapAnimasi).bindPopup(`<b>${i+1}. ${escapeHtml(t.nama)}</b>${t.jamRequest?'<br>📦 Request: '+t.jamRequest:''}`));
  animState.trail = L.polyline([], { color: '#dc2626', weight: 6, opacity: 0.9 }).addTo(mapAnimasi);
  if (path.length > 0) { const icon = L.divIcon({ className: '', html: `<div class="anim-marker" style="position:relative;">🚚</div>`, iconSize: [44, 44], iconAnchor: [22, 22] }); animState.marker = L.marker(path[0], { icon, zIndexOffset: 1000 }).addTo(mapAnimasi); }
  const bounds = []; path.forEach(c => bounds.push(c)); if (j.pabrik) bounds.push([j.pabrik.lat, j.pabrik.lon]);
  if (bounds.length) mapAnimasi.fitBounds(L.latLngBounds(bounds), { padding: [40, 40] });
  const stat = j.stat || {};
  document.getElementById('animInfoBadge').textContent = j.nama;
  document.getElementById('animMapBadge').textContent = `${path.length} titik`;
  document.getElementById('aiJarak').textContent = (stat.jarakKm || 0).toFixed(2) + ' km';
  document.getElementById('aiToko').textContent = stat.jumlahToko || 0;
  document.getElementById('aiDurasi').textContent = formatDurasi((stat.totalWaktuDetik || 0)) || '—';
  document.getElementById('aiWaktuTiba').textContent = stat.jamKembali || '—';
  const lastToko = (j.urutanToko || [])[j.urutanToko.length - 1];
  document.getElementById('aiTokoTerakhir').textContent = lastToko ? lastToko.nama : '—';
  animState.progress = 0; updateAnimMarkerPosition(0);
  document.getElementById('animProgress').value = 0;
  document.getElementById('animProgressBadge').textContent = '0%';
  document.getElementById('animBtnPlay').style.display = 'inline-flex';
  document.getElementById('animBtnPause').style.display = 'none';
  setTimeout(() => { if (mapAnimasi) mapAnimasi.invalidateSize(); }, 200);
}

function updateAnimMarkerPosition(progress) {
  if (!animState.marker || animState.fullPath.length < 2) return;
  progress = Math.max(0, Math.min(1, progress));
  const targetDist = progress * animState.totalDist;
  let idx = 0;
  for (let i = 0; i < animState.cumDist.length - 1; i++) { if (animState.cumDist[i+1] >= targetDist) { idx = i; break; } idx = i + 1; }
  const segStart = animState.cumDist[idx] || 0;
  const segEnd = animState.cumDist[idx+1] || segStart;
  const segLen = segEnd - segStart;
  const t = segLen > 0 ? (targetDist - segStart) / segLen : 0;
  const p1 = animState.fullPath[idx], p2 = animState.fullPath[idx+1] || p1;
  const lat = p1[0] + (p2[0] - p1[0]) * t;
  const lon = p1[1] + (p2[1] - p1[1]) * t;
  animState.marker.setLatLng([lat, lon]);
  const trailCoords = animState.fullPath.slice(0, idx + 1); trailCoords.push([lat, lon]);
  animState.trail.setLatLngs(trailCoords);
  document.getElementById('animProgressBadge').textContent = Math.round(progress * 100) + '%';
  document.getElementById('animProgress').value = Math.round(progress * 1000);
}

let animLastTs = 0;
function animLoop(ts) {
  if (!animState.isPlaying) return;
  if (!animLastTs) animLastTs = ts;
  const dt = (ts - animLastTs) / 1000; animLastTs = ts;
  const durasiDetikSimulasi = (animState.totalDist / animState.baseSpeed) * 3600;
  const durasiAnimasiNyata = durasiDetikSimulasi / animState.speedMultiplier;
  const deltaProgress = durasiAnimasiNyata > 0 ? (dt / durasiAnimasiNyata) : 0;
  animState.progress = Math.min(1, animState.progress + deltaProgress);
  updateAnimMarkerPosition(animState.progress);
  if (animState.progress >= 1) { stopAnimasiJalur(); showToast('✅ Animasi selesai', 'success'); return; }
  animState.rafId = requestAnimationFrame(animLoop);
}
function startAnimasiJalur() { if (animState.fullPath.length < 2) { showToast('⚠️ Jalur kosong','warn'); return; } if (animState.progress >= 1) { animState.progress = 0; updateAnimMarkerPosition(0); } animState.isPlaying = true; animLastTs = 0; document.getElementById('animBtnPlay').style.display = 'none'; document.getElementById('animBtnPause').style.display = 'inline-flex'; animState.rafId = requestAnimationFrame(animLoop); }
function pauseAnimasiJalur() { animState.isPlaying = false; if (animState.rafId) cancelAnimationFrame(animState.rafId); document.getElementById('animBtnPlay').style.display = 'inline-flex'; document.getElementById('animBtnPause').style.display = 'none'; }
function stopAnimasiJalur() { animState.isPlaying = false; if (animState.rafId) cancelAnimationFrame(animState.rafId); animState.rafId = null; document.getElementById('animBtnPlay').style.display = 'inline-flex'; document.getElementById('animBtnPause').style.display = 'none'; }
function resetAnimasiJalur() { stopAnimasiJalur(); animState.progress = 0; updateAnimMarkerPosition(0); if (animState.trail) animState.trail.setLatLngs([]); }

/* ============================================================
   TRACKER
============================================================ */
const trackerDropZone = document.getElementById('trackerDropZone');
const trackerFileInput = document.getElementById('trackerFileInput');
trackerDropZone.addEventListener('click', () => trackerFileInput.click());
trackerFileInput.addEventListener('change', e => { if (e.target.files.length) trackerBacaFile(e.target.files[0]); e.target.value = ''; });
['dragover','dragenter'].forEach(ev => trackerDropZone.addEventListener(ev, e => { e.preventDefault(); trackerDropZone.classList.add('dragover'); }));
['dragleave','drop'].forEach(ev => trackerDropZone.addEventListener(ev, e => { e.preventDefault(); trackerDropZone.classList.remove('dragover'); }));
trackerDropZone.addEventListener('drop', e => { if (e.dataTransfer.files.length) trackerBacaFile(e.dataTransfer.files[0]); });

async function trackerBacaFile(file) {
  showLoading('Membaca file tracker...');
  trackerFileName = file.name;
  try {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'csv') {
      const text = await file.text();
      const parsed = Papa.parse(text, {header:true, skipEmptyLines:true});
      trackerWorkbook = null;
      document.getElementById('trackerSheetPicker').classList.add('hidden');
      trackerProsesData(parsed.data, null, file.name);
      return;
    }
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: 'array', cellDates: true });
    trackerWorkbook = wb; trackerSelectedSheet = wb.SheetNames[0];
    trackerTampilkanSheetPicker(wb.SheetNames);
    showToast(`📋 File memiliki ${wb.SheetNames.length} sheet. Pilih sheet.`, 'info');
  } catch (err) { showToast('❌ Gagal baca tracker: ' + err.message, 'error'); }
  finally { hideLoading(); }
}
function trackerTampilkanSheetPicker(sheetNames) {
  const picker = document.getElementById('trackerSheetPicker');
  const list = document.getElementById('trackerSheetList');
  list.innerHTML = '';
  sheetNames.forEach((nama, i) => {
    const isSelected = (nama === trackerSelectedSheet);
    const div = document.createElement('label');
    div.className = 'sheet-option' + (isSelected ? ' selected' : '');
    div.innerHTML = `<input type="radio" name="trackerSheetRadio" value="${escapeHtml(nama)}" ${isSelected?'checked':''}><span class="so-name">${i+1}. ${escapeHtml(nama)}</span><span class="so-meta">${isSelected?'dipilih':''}</span>`;
    div.addEventListener('click', () => { trackerSelectedSheet = nama; list.querySelectorAll('.sheet-option').forEach(el => el.classList.remove('selected')); div.classList.add('selected'); list.querySelectorAll('.so-meta').forEach(el => el.textContent = ''); div.querySelector('.so-meta').textContent = 'dipilih'; });
    list.appendChild(div);
  });
  picker.classList.remove('hidden');
  const btnProses = document.getElementById('trackerBtnProsesSheet');
  const newBtn = btnProses.cloneNode(true);
  btnProses.parentNode.replaceChild(newBtn, btnProses);
  newBtn.addEventListener('click', () => {
    if (!trackerWorkbook) return;
    if (!trackerSelectedSheet) { showToast('⚠️ Pilih sheet dulu','warn'); return; }
    const sheet = trackerWorkbook.Sheets[trackerSelectedSheet];
    if (!sheet) { showToast('❌ Sheet tidak ditemukan','error'); return; }
    const rows = XLSX.utils.sheet_to_json(sheet, {defval:'', raw:false});
    trackerProsesData(rows, trackerSelectedSheet, trackerFileName);
    document.getElementById('trackerSheetPicker').classList.add('hidden');
  });
}
function trackerProsesData(rows, sheetName, fileName) {
  try {
    if (!rows.length) throw new Error('File kosong.');
    const sample = rows[0];
    const keys = Object.keys(sample);
    const findKey = (candidates) => keys.find(k => candidates.includes(k.toLowerCase().trim()));
    const latKey = findKey(['lat','latitude','lintang']);
    const lonKey = findKey(['lon','lng','long','longitude','bujur']);
    const timeKey = findKey(['gps_time','time','waktu','timestamp','datetime']);
    if (!latKey || !lonKey) throw new Error('Kolom lat & lon tidak ditemukan.');
    const points = [];
    rows.forEach(r => {
      const lat = parseFloat(String(r[latKey]).replace(',', '.'));
      const lon = parseFloat(String(r[lonKey]).replace(',', '.'));
      if (!isNaN(lat) && !isNaN(lon)) points.push({ lat, lon, time: timeKey ? String(r[timeKey]) : '' });
    });
    if (points.length < 2) throw new Error('Minimal butuh 2 titik.');
    trackerState.points = points; trackerState.fileName = fileName;
    trackerState.fullPath = points.map(p => [p.lat, p.lon]);
    trackerState.cumDist = [0];
    let tot = 0;
    for (let i = 1; i < trackerState.fullPath.length; i++) { tot += haversine(points[i-1].lat, points[i-1].lon, points[i].lat, points[i].lon); trackerState.cumDist.push(tot); }
    trackerState.totalDist = tot;
    let startTime = null, endTime = null;
    if (points[0].time && points[points.length-1].time) {
      try { startTime = new Date(points[0].time); endTime = new Date(points[points.length-1].time); if (isNaN(startTime.getTime())) startTime = null; if (isNaN(endTime.getTime())) endTime = null; } catch(e) {}
    }
    trackerState.startTime = startTime; trackerState.endTime = endTime;
    document.getElementById('trackerFileInfo').innerHTML = `<div class="file-info"><div class="fi-icon">📡</div><div class="fi-text"><div class="fi-name">${escapeHtml(fileName)}${sheetName?' · '+sheetName:''}</div><div class="fi-meta">${points.length} titik tracker</div></div></div>`;
    document.getElementById('trkPoints').textContent = points.length;
    document.getElementById('trkJarak').textContent = tot.toFixed(2) + ' km';
    document.getElementById('trkDurasi').textContent = (startTime && endTime) ? formatDurasi((endTime - startTime)/1000) : '—';
    document.getElementById('trkMulai').textContent = startTime ? startTime.toLocaleString('id-ID', {dateStyle:'short', timeStyle:'short'}) : (points[0].time || '—');
    document.getElementById('trkSelesai').textContent = endTime ? endTime.toLocaleString('id-ID', {dateStyle:'short', timeStyle:'short'}) : (points[points.length-1].time || '—');
    renderTrackerAnimation();
    showToast(`📡 ${points.length} titik tracker dimuat`, 'success');
  } catch (err) {
    showToast('❌ Gagal proses tracker: ' + err.message, 'error');
    document.getElementById('trackerFileInfo').innerHTML = `<div class="info-box error" style="margin-top:12px;">❌ <b>Gagal memproses file tracker</b><br>${escapeHtml(err.message)}<br><small>Pastikan file memiliki kolom <b>lat</b> dan <b>lon</b>.</small></div>`;
  }
}
function renderTrackerAnimation() {
  stopAnimasiTracker();
  const path = trackerState.fullPath;
  if (path.length < 2) return;
  initMapAnimasi([path[0][0], path[0][1]]);
  L.polyline(path, { color: '#0284c7', weight: 5, opacity: 0.3 }).addTo(mapAnimasi);
  L.polyline(path, { color: '#0284c7', weight: 2, opacity: 0.8, dashArray: '10,10' }).addTo(mapAnimasi);
  L.circleMarker(path[0], { radius: 10, fillColor: '#059669', color: '#fff', weight: 3, fillOpacity: 1 }).addTo(mapAnimasi).bindPopup('<b>🚩 Titik Awal</b>');
  L.circleMarker(path[path.length-1], { radius: 10, fillColor: '#dc2626', color: '#fff', weight: 3, fillOpacity: 1 }).addTo(mapAnimasi).bindPopup('<b>🏁 Titik Akhir</b>');
  trackerState.trail = L.polyline([], { color: '#dc2626', weight: 6, opacity: 0.9 }).addTo(mapAnimasi);
  const icon = L.divIcon({ className: '', html: `<div class="anim-marker" style="position:relative;">🚚</div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
  trackerState.marker = L.marker(path[0], { icon, zIndexOffset: 1000 }).addTo(mapAnimasi);
  mapAnimasi.fitBounds(L.latLngBounds(path), { padding: [40, 40] });
  document.getElementById('animMapBadge').textContent = `${path.length} titik tracker`;
  trackerState.progress = 0; updateTrackerMarkerPosition(0);
  document.getElementById('animProgress').value = 0;
  document.getElementById('animProgressBadge').textContent = '0%';
  document.getElementById('animBtnPlay').style.display = 'inline-flex';
  document.getElementById('animBtnPause').style.display = 'none';
  setTimeout(() => { if (mapAnimasi) mapAnimasi.invalidateSize(); }, 200);
}
function updateTrackerMarkerPosition(progress) {
  if (!trackerState.marker || trackerState.fullPath.length < 2) return;
  progress = Math.max(0, Math.min(1, progress));
  const targetDist = progress * trackerState.totalDist;
  let idx = 0;
  for (let i = 0; i < trackerState.cumDist.length - 1; i++) { if (trackerState.cumDist[i+1] >= targetDist) { idx = i; break; } idx = i + 1; }
  const segStart = trackerState.cumDist[idx] || 0;
  const segEnd = trackerState.cumDist[idx+1] || segStart;
  const segLen = segEnd - segStart;
  const t = segLen > 0 ? (targetDist - segStart) / segLen : 0;
  const p1 = trackerState.fullPath[idx], p2 = trackerState.fullPath[idx+1] || p1;
  const lat = p1[0] + (p2[0] - p1[0]) * t;
  const lon = p1[1] + (p2[1] - p1[1]) * t;
  trackerState.marker.setLatLng([lat, lon]);
  const trailCoords = trackerState.fullPath.slice(0, idx + 1); trailCoords.push([lat, lon]);
  trackerState.trail.setLatLngs(trailCoords);
  document.getElementById('animProgressBadge').textContent = Math.round(progress * 100) + '%';
  document.getElementById('animProgress').value = Math.round(progress * 1000);
}
let trackerLastTs = 0;
function trackerLoop(ts) {
  if (!trackerState.isPlaying) return;
  if (!trackerLastTs) trackerLastTs = ts;
  const dt = (ts - trackerLastTs) / 1000; trackerLastTs = ts;
  const durasiDetikSimulasi = (trackerState.totalDist / 60) * 3600;
  const durasiAnimasiNyata = durasiDetikSimulasi / trackerState.speedMultiplier;
  const deltaProgress = durasiAnimasiNyata > 0 ? (dt / durasiAnimasiNyata) : 0;
  trackerState.progress = Math.min(1, trackerState.progress + deltaProgress);
  updateTrackerMarkerPosition(trackerState.progress);
  if (trackerState.progress >= 1) { stopAnimasiTracker(); showToast('✅ Animasi tracker selesai', 'success'); return; }
  trackerState.rafId = requestAnimationFrame(trackerLoop);
}
function startAnimasiTracker() { if (trackerState.fullPath.length < 2) { showToast('⚠️ Data tracker kosong','warn'); return; } if (trackerState.progress >= 1) { trackerState.progress = 0; updateTrackerMarkerPosition(0); } trackerState.isPlaying = true; trackerLastTs = 0; document.getElementById('animBtnPlay').style.display = 'none'; document.getElementById('animBtnPause').style.display = 'inline-flex'; trackerState.rafId = requestAnimationFrame(trackerLoop); }
function pauseAnimasiTracker() { trackerState.isPlaying = false; if (trackerState.rafId) cancelAnimationFrame(trackerState.rafId); document.getElementById('animBtnPlay').style.display = 'inline-flex'; document.getElementById('animBtnPause').style.display = 'none'; }
function stopAnimasiTracker() { trackerState.isPlaying = false; if (trackerState.rafId) cancelAnimationFrame(trackerState.rafId); trackerState.rafId = null; document.getElementById('animBtnPlay').style.display = 'inline-flex'; document.getElementById('animBtnPause').style.display = 'none'; }

document.getElementById('animBtnPlay').addEventListener('click', () => { const activeTab = document.querySelector('.anim-tab.active'); if (activeTab && activeTab.dataset.animTab === 'tracker') startAnimasiTracker(); else startAnimasiJalur(); });
document.getElementById('animBtnPause').addEventListener('click', () => { const activeTab = document.querySelector('.anim-tab.active'); if (activeTab && activeTab.dataset.animTab === 'tracker') pauseAnimasiTracker(); else pauseAnimasiJalur(); });
document.getElementById('animBtnReset').addEventListener('click', () => { const activeTab = document.querySelector('.anim-tab.active'); if (activeTab && activeTab.dataset.animTab === 'tracker') { stopAnimasiTracker(); trackerState.progress = 0; updateTrackerMarkerPosition(0); if (trackerState.trail) trackerState.trail.setLatLngs([]); } else resetAnimasiJalur(); });
document.getElementById('animProgress').addEventListener('input', e => { const p = parseInt(e.target.value) / 1000; const activeTab = document.querySelector('.anim-tab.active'); if (activeTab && activeTab.dataset.animTab === 'tracker') { trackerState.progress = p; updateTrackerMarkerPosition(p); } else { animState.progress = p; updateAnimMarkerPosition(p); } });
document.getElementById('animSpeed').addEventListener('input', e => { const v = parseInt(e.target.value); animState.speedMultiplier = v; document.getElementById('animSpeedBadge').textContent = v + 'x'; });
document.getElementById('animJalurSelect').addEventListener('change', e => { if (e.target.value) loadAnimasiJalur(e.target.value); });
document.getElementById('trackerSpeed').addEventListener('input', e => { const v = parseInt(e.target.value); trackerState.speedMultiplier = v; document.getElementById('trackerSpeedBadge').textContent = v + 'x'; });
document.getElementById('trackerBtnClear').addEventListener('click', () => {
  if (!confirm('Bersihkan data tracker?')) return;
  trackerFileInput.value = '';
  trackerState.points = []; trackerState.fullPath = []; trackerState.cumDist = []; trackerState.totalDist = 0; trackerState.progress = 0;
  stopAnimasiTracker();
  document.getElementById('trackerFileInfo').innerHTML = '';
  document.getElementById('trackerSheetPicker').classList.add('hidden');
  document.getElementById('trkPoints').textContent = '—';
  document.getElementById('trkJarak').textContent = '—';
  document.getElementById('trkDurasi').textContent = '—';
  document.getElementById('trkMulai').textContent = '—';
  document.getElementById('trkSelesai').textContent = '—';
  if (mapAnimasi) mapAnimasi.eachLayer(l => { if (l._path || l._icon) mapAnimasi.removeLayer(l); });
  showToast('🗑️ Data tracker dibersihkan','success');
});

/* ============================================================
   EXPORT KML / GeoJSON
============================================================ */
document.getElementById('btnExportKML').addEventListener('click', () => {
  const id = document.getElementById('exportJalurSelect').value;
  const j = daftarJalurBaru.find(x => x.id === id);
  if (!j) { showToast('⚠️ Pilih jalur dulu','warn'); return; }
  let kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n  <name>${escapeXML(j.nama)}</name>\n  <Style id="tokoStyle"><IconStyle><color>ff0a7d33</color><scale>1.1</scale></IconStyle></Style>\n  <Style id="pabrikStyle"><IconStyle><color>ffef6c00</color><scale>1.2</scale></IconStyle></Style>\n  <Style id="ruteStyle"><LineStyle><color>ff7c3aed</color><width>5</width></LineStyle></Style>\n`;
  if (j.pabrik) kml += `  <Placemark><name>🏭 Pabrik</name><styleUrl>#pabrikStyle</styleUrl><Point><coordinates>${j.pabrik.lon},${j.pabrik.lat},0</coordinates></Point></Placemark>\n`;
  (j.urutanToko||[]).forEach((t,i) => { kml += `  <Placemark><name>${i+1}. ${escapeXML(t.nama)}</name><styleUrl>#tokoStyle</styleUrl><Point><coordinates>${t.lon},${t.lat},0</coordinates></Point></Placemark>\n`; });
  if (j.geometry && j.geometry.length) { const coordsStr = j.geometry.map(c => `${c[1]},${c[0]},0`).join(' '); kml += `  <Placemark><name>${escapeXML(j.nama)}</name><styleUrl>#ruteStyle</styleUrl><LineString><tessellate>1</tessellate><coordinates>${coordsStr}</coordinates></LineString></Placemark>\n`; }
  kml += `</Document></kml>`;
  downloadFile(`jalur-baru-${j.id}.kml`, kml, 'application/vnd.google-earth.kml+xml');
  showToast('⬇️ KML diunduh','success');
});
document.getElementById('btnExportGeoJSON').addEventListener('click', () => {
  const id = document.getElementById('exportJalurSelect').value;
  const j = daftarJalurBaru.find(x => x.id === id);
  if (!j) { showToast('⚠️ Pilih jalur dulu','warn'); return; }
  const features = [];
  if (j.pabrik) features.push({type:'Feature', geometry:{type:'Point', coordinates:[j.pabrik.lon,j.pabrik.lat]}, properties:{nama:'Pabrik', tipe:'pabrik'}});
  (j.urutanToko||[]).forEach((t,i) => features.push({type:'Feature', geometry:{type:'Point', coordinates:[t.lon,t.lat]}, properties:{nama:t.nama, urutan:i+1, jamRequest:t.jamRequest||'', tipe:'toko'}}));
  if (j.geometry && j.geometry.length) features.push({type:'Feature', geometry:{type:'LineString', coordinates:j.geometry.map(c => [c[1],c[0]])}, properties:{nama:j.nama, jarak_km:(j.stat?.jarakKm||0).toFixed(2), isStreet:j.isStreet, jumlahToko:j.stat?.jumlahToko||0, jumlahHari:j.stat?.jumlahHari||1, tipe:'rute'}});
  downloadFile(`jalur-baru-${j.id}.geojson`, JSON.stringify({type:'FeatureCollection', features}, null, 2), 'application/geo+json');
  showToast('⬇️ GeoJSON diunduh','success');
});

/* ============================================================
   BACKUP / RESTORE
============================================================ */
document.getElementById('btnExportJSON').addEventListener('click', () => {
  const backup = {
    version: 1, savedAt: new Date().toISOString(),
    config: { gudang: {lat:document.getElementById('gudangLat').value, lon:document.getElementById('gudangLon').value}, jamMulai: document.getElementById('jamMulai').value, jamSelesai: document.getElementById('jamSelesai').value, jamBerangkat: document.getElementById('jamBerangkat').value, istirahatSetelahJam: document.getElementById('istirahatSetelahJam').value, paramKecepatan: document.getElementById('paramKecepatan').value, paramBongkar: document.getElementById('paramBongkar').value, paramIstirahat: document.getElementById('paramIstirahat').value, paramPersiapan: document.getElementById('paramPersiapan').value, paramKonsumsiBBM: document.getElementById('paramKonsumsiBBM').value, paramHargaBBM: document.getElementById('paramHargaBBM').value, pakaiTol: document.getElementById('pakaiTol').checked, arahTol: (document.getElementById('arahTol')||{}).value||'pp', pakaiFirst: document.getElementById('pakaiFirst').checked, pakaiReqJam: document.getElementById('pakaiReqJam').checked, modeRute: ambilModeRute() },
    dataToko, jamRequestData, customRestStops, daftarJalurBaru, ruteManual, tokoManual, gpsPoints: gpsState.points, gpsFileName: gpsState.fileName
  };
  downloadFile(`backup-routepro-${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(backup, null, 2), 'application/json');
  showToast('💾 Backup tersimpan','success');
});
document.getElementById('importJSONFile').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!confirm('Ini akan MENGGANTI semua data saat ini. Lanjutkan?')) return;
      if (parsed.dataToko) dataToko = parsed.dataToko;
      if (parsed.jamRequestData) jamRequestData = parsed.jamRequestData;
      if (Array.isArray(parsed.customRestStops)) { customRestStops = parsed.customRestStops; renderRestStopInputs(); }
      if (parsed.daftarJalurBaru) daftarJalurBaru = parsed.daftarJalurBaru;
      if (parsed.ruteManual) ruteManual = parsed.ruteManual;
      if (parsed.tokoManual) tokoManual = parsed.tokoManual;
      if (parsed.gpsPoints) { gpsState.points = parsed.gpsPoints; gpsState.fileName = parsed.gpsFileName || 'restored'; }
      if (parsed.config) {
        const cfg = parsed.config;
        const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };
        if (cfg.gudang) { set('gudangLat', cfg.gudang.lat); set('gudangLon', cfg.gudang.lon); }
        ['jamMulai','jamSelesai','jamBerangkat','istirahatSetelahJam','paramKecepatan','paramBongkar','paramIstirahat','paramPersiapan','paramKonsumsiBBM','paramHargaBBM'].forEach(k => set(k, cfg[k]));
        if (cfg.arahTol && document.getElementById('arahTol')) document.getElementById('arahTol').value = cfg.arahTol;
        if (cfg.pakaiTol) document.getElementById('pakaiTol').checked = true;
        if (cfg.pakaiFirst) document.getElementById('pakaiFirst').checked = true;
        if (cfg.pakaiReqJam) document.getElementById('pakaiReqJam').checked = true;
        if (cfg.modeRute) document.querySelectorAll('input[name="modeRute"]').forEach(r => r.checked = (r.value === cfg.modeRute));
      }
      simpanJalurBaru(); simpanRuteManual();
      renderJalurList(); updateJalurCount(); updateExportSelect(); updateAnimSelect(); renderManage();
      if (gpsState.points.length) { gpsDrawRoute(); document.getElementById('gpsUploadCard').classList.add('hidden'); document.getElementById('gpsControlCard').classList.remove('hidden'); document.getElementById('gpsStatsCard').classList.remove('hidden'); gpsUpdateStats(); }
      showToast('✅ Data berhasil di-import','success');
    } catch(err) { showToast('❌ Gagal import: ' + err.message,'error'); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

/* ============================================================
   DOWNLOAD EXCEL
============================================================ */
document.getElementById('btnDownload').addEventListener('click', function() {
  if (!hasilRute.length || !rincianWaktu || !bbmRincian) { showToast('⚠️ Belum ada hasil','warn'); return; }
  const wb = XLSX.utils.book_new();
  const ruteData = [['No','Nama Toko','Dari','Ke','Jam Request','Estimasi Jam Sampai','Estimasi Berangkat','Jarak (km)','Latitude','Longitude']];
  hasilRute.forEach((r,i) => ruteData.push([i+1, r.tipe==='toko'?r.ke:(r.tipe==='pabrik'?'🏭 Pabrik':r.ke), r.dari, r.ke, r.jamRequest||'', menitKeHHMMDenganHari(r.jamSampai), (i===0?(rincianWaktu.estimasiBerangkatStr||rincianWaktu.jamBerangkatStr):''), parseFloat(r.jarak.toFixed(2)), r.lat, r.lon]));
  const wsRute = XLSX.utils.aoa_to_sheet(ruteData);
  wsRute['!cols'] = [{wch:6},{wch:30},{wch:25},{wch:25},{wch:12},{wch:20},{wch:20},{wch:12},{wch:14},{wch:14}];
  XLSX.utils.book_append_sheet(wb, wsRute, 'Rute');
  const detailData = [['DETAIL WAKTU'], [`Dibuat: ${new Date().toLocaleString('id-ID')}`], [`Mode: ${rincianWaktu.modeLabel}`], [`Tol: ${rincianWaktu.pakaiTol?'YA':'TIDAK'}`], [`Jam Berangkat: ${rincianWaktu.jamBerangkatStr}${rincianWaktu.dimundurkan?' (dimundurkan dari '+rincianWaktu.jamBerangkatAsliStr+')':''}`], []];
  detailData.push(['No','Dari','Ke','Jarak (km)','Waktu','Kumulatif','Jam Request','Jam Sampai','Hari']);
  hasilRute.forEach((r,i) => detailData.push([i+1, r.dari, r.ke, parseFloat(r.jarak.toFixed(2)), formatDurasi(r.durasi), formatDurasi(r.kumulatifDetik), r.jamRequest||'', menitKeHHMMDenganHari(r.jamSampai), r.hari||1]));
  detailData.push([], ['RINGKASAN'], ['Total Jarak', `${rincianWaktu.totalDist.toFixed(2)} km`], ['Total Waktu', formatDurasi(rincianWaktu.total)], ['Jumlah Toko', rincianWaktu.jumlahToko], ['Jumlah Hari', rincianWaktu.jumlahHari]);
  const wsDetail = XLSX.utils.aoa_to_sheet(detailData);
  wsDetail['!cols'] = [{wch:6},{wch:25},{wch:30},{wch:12},{wch:12},{wch:12},{wch:12},{wch:20},{wch:8}];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Waktu');
  const reqData = [['DAFTAR REQUEST JAM'], [`Dibuat: ${new Date().toLocaleString('id-ID')}`], [], ['Request Awal', rincianWaktu.reqPalingAwalStr||'-'], ['Estimasi Berangkat', rincianWaktu.estimasiBerangkatStr||'-'], [], ['Urutan','Nama Toko','Jam Request','Jam Sampai','Selisih','Status']];
  rincianWaktu.reqJamList.forEach(r => { const s = r.selisihMenit; reqData.push([r.urutan, r.nama, r.jamRequest, r.jamSampai, s, s>0?`Tunggu ${s}`:(s<-30?`Terlambat ${Math.abs(s)}`:'Tepat')]); });
  const wsReq = XLSX.utils.aoa_to_sheet(reqData);
  wsReq['!cols'] = [{wch:10},{wch:30},{wch:12},{wch:20},{wch:12},{wch:20}];
  XLSX.utils.book_append_sheet(wb, wsReq, 'Request Jam');
  const bbmData = [['PERHITUNGAN BBM'], [`Dibuat: ${new Date().toLocaleString('id-ID')}`], [], ['Konsumsi', `${bbmRincian.konsumsiBBM} km/L`], ['Harga', `Rp ${bbmRincian.hargaBBM.toLocaleString('id-ID')}`], ['Total Jarak', `${bbmRincian.totalJarakKm.toFixed(2)} km`], ['Kebutuhan', `${bbmRincian.literBBM.toFixed(2)} L`], ['TOTAL BIAYA', `Rp ${bbmRincian.biayaBBM.toLocaleString('id-ID')}`]];
  const wsBBM = XLSX.utils.aoa_to_sheet(bbmData);
  wsBBM['!cols'] = [{wch:25},{wch:30}];
  XLSX.utils.book_append_sheet(wb, wsBBM, 'BBM');
  const jalurData = [['JALUR BARU TERSIMPAN'], [`Total: ${daftarJalurBaru.length} jalur`], [], ['Nama','Tanggal','Jarak (km)','Toko','Hari','Geometri']];
  daftarJalurBaru.forEach(j => jalurData.push([j.nama, new Date(j.tanggal).toLocaleString('id-ID'), (j.stat?.jarakKm||0).toFixed(2), j.stat?.jumlahToko||0, j.stat?.jumlahHari||1, j.isStreet?'jalan':'garis lurus']));
  const wsJalur = XLSX.utils.aoa_to_sheet(jalurData);
  wsJalur['!cols'] = [{wch:35},{wch:25},{wch:12},{wch:8},{wch:8},{wch:15}];
  XLSX.utils.book_append_sheet(wb, wsJalur, 'Jalur Baru');
  XLSX.writeFile(wb, `rute-engkel-${new Date().toISOString().slice(0,10)}.xlsx`);
  showToast('⬇️ Excel 5 sheet diunduh','success');
});

/* ============================================================
   KELOLA TOKO
============================================================ */
function sinkronTokoManual() {
  const namaK = document.getElementById('colNama').value;
  const latK = document.getElementById('colLat').value;
  const lonK = document.getElementById('colLon').value;
  tokoManual = dataToko.map((row, i) => {
    const lat = parseFloat(row[latK]), lon = parseFloat(row[lonK]);
    if (isNaN(lat)||isNaN(lon)) return null;
    return { id: 'toko_' + i, nama: String(row[namaK]||'(tanpa nama)').trim(), lat, lon };
  }).filter(Boolean);
  renderManage();
}
function renderManage() {
  const listToko = document.getElementById('manageList');
  if (!listToko) return;
  listToko.innerHTML = tokoManual.length === 0 ? '<div class="info-box">Belum ada toko. Upload data atau tambah manual di atas.</div>' : tokoManual.map(t => `<div class="route-item"><div class="ri-meta"><div class="ri-title">${escapeHtml(t.nama)}</div><div class="ri-sub">${t.lat.toFixed(5)}, ${t.lon.toFixed(5)}</div></div><div class="ri-actions"><button class="btn btn-danger btn-sm" onclick="hapusTokoManual('${t.id}')">🗑️</button></div></div>`).join('');
}
document.getElementById('btnManageAdd').addEventListener('click', () => {
  const nama = document.getElementById('manage-nama').value.trim();
  const lat = parseFloat(document.getElementById('manage-lat').value);
  const lon = parseFloat(document.getElementById('manage-lon').value);
  if (!nama || isNaN(lat) || isNaN(lon)) { showToast('⚠️ Isi nama & koordinat valid','warn'); return; }
  tokoManual.push({id:'toko_' + Date.now(), nama, lat, lon});
  simpanRuteManual(); renderManage();
  document.getElementById('manage-nama').value = ''; document.getElementById('manage-lat').value = ''; document.getElementById('manage-lon').value = '';
  showToast('✅ Toko ditambahkan','success');
});
function hapusTokoManual(id) {
  if (!confirm('Hapus toko ini?')) return;
  tokoManual = tokoManual.filter(t => t.id !== id);
  simpanRuteManual(); renderManage();
  showToast('🗑️ Toko dihapus','info');
}

/* ============================================================
   SIMPAN / MUAT CONFIG
============================================================ */
document.getElementById('btnSaveConfig').addEventListener('click', () => {
  const cfg = { gudang: { lat: document.getElementById('gudangLat').value, lon: document.getElementById('gudangLon').value }, jamMulai: document.getElementById('jamMulai').value, jamSelesai: document.getElementById('jamSelesai').value, jamBerangkat: document.getElementById('jamBerangkat').value, istirahatSetelahJam: document.getElementById('istirahatSetelahJam').value, paramKecepatan: document.getElementById('paramKecepatan').value, paramBongkar: document.getElementById('paramBongkar').value, paramIstirahat: document.getElementById('paramIstirahat').value, paramPersiapan: document.getElementById('paramPersiapan').value, paramKonsumsiBBM: document.getElementById('paramKonsumsiBBM').value, paramHargaBBM: document.getElementById('paramHargaBBM').value, paramKecepatanTol: document.getElementById('paramKecepatanTol').value, paramBiayaTol: document.getElementById('paramBiayaTol').value, paramGerbangTol: document.getElementById('paramGerbangTol').value, ghApiKey: document.getElementById('ghApiKey').value, pakaiTol: document.getElementById('pakaiTol').checked, arahTol: (document.getElementById('arahTol')||{}).value||'pp', pakaiFirst: document.getElementById('pakaiFirst').checked, pakaiReqJam: document.getElementById('pakaiReqJam').checked, modeRute: ambilModeRute(), customRestStops };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  showToast('✅ Pengaturan disimpan', 'success');
});
document.getElementById('btnLoadConfig').addEventListener('click', () => {
  const raw = localStorage.getItem(CONFIG_KEY);
  if (!raw) { showToast('⚠️ Belum ada pengaturan tersimpan', 'warn'); return; }
  try {
    const cfg = JSON.parse(raw);
    const set = (id, val) => { if (val !== undefined && val !== null) { const el = document.getElementById(id); if (el) el.value = val; } };
    if (cfg.gudang) { set('gudangLat', cfg.gudang.lat); set('gudangLon', cfg.gudang.lon); }
    ['jamMulai','jamSelesai','jamBerangkat','istirahatSetelahJam','paramKecepatan','paramBongkar','paramIstirahat','paramPersiapan','paramKonsumsiBBM','paramHargaBBM','paramKecepatanTol','paramBiayaTol','paramGerbangTol','ghApiKey'].forEach(k => set(k, cfg[k]));
    if (cfg.modeRute) document.querySelectorAll('input[name="modeRute"]').forEach(r => r.checked = (r.value === cfg.modeRute));
    if (Array.isArray(cfg.customRestStops)) { customRestStops = cfg.customRestStops; renderRestStopInputs(); }
    if (cfg.arahTol && document.getElementById('arahTol')) document.getElementById('arahTol').value = cfg.arahTol;
    if (cfg.pakaiTol) { document.getElementById('pakaiTol').checked = true; document.getElementById('tolFields').style.opacity = '1'; document.getElementById('tolFields').style.pointerEvents = 'auto'; }
    if (cfg.pakaiFirst) { document.getElementById('pakaiFirst').checked = true; document.getElementById('firstFields').style.opacity = '1'; document.getElementById('firstFields').style.pointerEvents = 'auto'; }
    if (cfg.pakaiReqJam) { document.getElementById('pakaiReqJam').checked = true; document.getElementById('reqJamFields').style.opacity = '1'; document.getElementById('reqJamFields').style.pointerEvents = 'auto'; }
    showToast('✅ Pengaturan dimuat', 'success');
  } catch (err) { showToast('❌ Gagal memuat: ' + err.message, 'error'); }
});
document.getElementById('btnResetAll').addEventListener('click', () => {
  if (!confirm('Reset semua data & pengaturan? Aplikasi akan dimuat ulang.')) return;
  localStorage.removeItem(CONFIG_KEY); localStorage.removeItem(REQ_KEY); localStorage.removeItem(JALUR_KEY); localStorage.removeItem(MANUAL_KEY);
  location.reload();
});

/* ============================================================
   GPS ROUTE VIEWER
============================================================ */
function gpsInitMap() {
  const mapDiv = document.getElementById('gpsMap');
  if (!mapDiv) return;
  if (gpsMap) { gpsMap.remove(); gpsMap = null; }
  gpsMap = L.map(mapDiv, { zoomControl: true }).setView([-7.2, 108.2], 11);
  initMapBase(gpsMap);
}
function gpsBuildPalette() {
  const paletteEl = document.getElementById('gpsPalette');
  if (!paletteEl) return;
  paletteEl.innerHTML = '';
  GPS_PALETTE.forEach(c => {
    const sw = document.createElement('div');
    sw.style.cssText = `width:28px;height:28px;border-radius:6px;cursor:pointer;background:${c};border:2px solid ${c === gpsState.color ? 'var(--primary)' : '#fff'};box-shadow:0 0 0 1px rgba(0,0,0,.1);transition:transform .15s;`;
    sw.title = c;
    sw.onclick = () => { gpsSetColor(c); document.querySelectorAll('#gpsPalette > div').forEach(s => s.style.borderColor = '#fff'); sw.style.borderColor = 'var(--primary)'; };
    paletteEl.appendChild(sw);
  });
}
function gpsSetColor(hex) { gpsState.color = hex; const picker = document.getElementById('gpsColorPicker'); if (picker) picker.value = hex; gpsUpdatePolylineStyle(); }
function gpsUpdatePolylineStyle() { if (gpsState.polyline) gpsState.polyline.setStyle({ color: gpsState.color, weight: gpsState.lineWidth, opacity: gpsState.lineOpacity }); }

const gpsDropZone = document.getElementById('gpsDropZone');
const gpsFileInput = document.getElementById('gpsFileInput');
gpsDropZone.addEventListener('click', () => gpsFileInput.click());
gpsFileInput.addEventListener('change', e => { if (e.target.files.length) gpsBacaFile(e.target.files[0]); e.target.value = ''; });
['dragover','dragenter'].forEach(ev => gpsDropZone.addEventListener(ev, e => { e.preventDefault(); gpsDropZone.classList.add('dragover'); }));
['dragleave','drop'].forEach(ev => gpsDropZone.addEventListener(ev, e => { e.preventDefault(); gpsDropZone.classList.remove('dragover'); }));
gpsDropZone.addEventListener('drop', e => { if (e.dataTransfer.files.length) gpsBacaFile(e.dataTransfer.files[0]); });
function gpsShowError(msg) { document.getElementById('gpsErrorBox').innerHTML = `<div class="info-box error" style="margin-top:12px;">${msg}</div>`; }

async function gpsBacaFile(file) {
  gpsShowError('');
  showLoading('Membaca file GPS...');
  gpsFileName = file.name; gpsState.fileName = file.name;
  try {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'csv') {
      const text = await file.text();
      const parsed = Papa.parse(text, {header:true, skipEmptyLines:true});
      gpsWorkbook = null; gpsSelectedSheet = null;
      document.getElementById('gpsSheetPicker').classList.add('hidden');
      gpsProsesData(parsed.data, null, file.name);
      return;
    }
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: 'array', cellDates: true });
    gpsWorkbook = wb; gpsSelectedSheet = wb.SheetNames[0];
    gpsTampilkanSheetPicker(wb.SheetNames);
    showToast(`📋 File memiliki ${wb.SheetNames.length} sheet. Pilih sheet.`, 'info');
  } catch (err) { gpsShowError(err.message || 'Gagal membaca file.'); }
  finally { hideLoading(); }
}
function gpsTampilkanSheetPicker(sheetNames) {
  const picker = document.getElementById('gpsSheetPicker');
  const list = document.getElementById('gpsSheetList');
  list.innerHTML = '';
  sheetNames.forEach((nama, i) => {
    const isSelected = (nama === gpsSelectedSheet);
    const div = document.createElement('label');
    div.className = 'sheet-option' + (isSelected ? ' selected' : '');
    div.innerHTML = `<input type="radio" name="gpsSheetRadio" value="${escapeHtml(nama)}" ${isSelected?'checked':''}><span class="so-name">${i+1}. ${escapeHtml(nama)}</span><span class="so-meta">${isSelected?'dipilih':''}</span>`;
    div.addEventListener('click', () => { gpsSelectedSheet = nama; list.querySelectorAll('.sheet-option').forEach(el => el.classList.remove('selected')); div.classList.add('selected'); list.querySelectorAll('.so-meta').forEach(el => el.textContent = ''); div.querySelector('.so-meta').textContent = 'dipilih'; });
    list.appendChild(div);
  });
  picker.classList.remove('hidden');
  const btnProses = document.getElementById('gpsBtnProsesSheet');
  const newBtn = btnProses.cloneNode(true);
  btnProses.parentNode.replaceChild(newBtn, btnProses);
  newBtn.addEventListener('click', () => {
    if (!gpsWorkbook) return;
    if (!gpsSelectedSheet) { showToast('⚠️ Pilih sheet dulu','warn'); return; }
    const sheet = gpsWorkbook.Sheets[gpsSelectedSheet];
    if (!sheet) { showToast('❌ Sheet tidak ditemukan','error'); return; }
    const rows = XLSX.utils.sheet_to_json(sheet, {defval: '', raw: false});
    gpsProsesData(rows, gpsSelectedSheet, gpsFileName);
    document.getElementById('gpsSheetPicker').classList.add('hidden');
  });
}
function gpsProsesData(rows, sheetName, fileName) {
  try {
    if (!rows.length) throw new Error('Sheet kosong atau tidak ada data.');
    const sample = rows[0];
    const keys = Object.keys(sample);
    const findKey = (candidates) => keys.find(k => candidates.includes(k.toLowerCase().trim()));
    const latKey = findKey(['lat','latitude','lintang']);
    const lonKey = findKey(['lon','lng','long','longitude','bujur']);
    const timeKey = findKey(['gps_time','time','waktu','timestamp','datetime']);
    const addrKey = findKey(['address','alamat','lokasi','loc']);
    const speedKey = findKey(['speed','kecepatan']);
    if (!latKey || !lonKey) throw new Error('Kolom <b>lat</b> dan <b>lon</b> tidak ditemukan.');
    const points = [];
    rows.forEach(r => {
      const lat = parseFloat(String(r[latKey]).replace(',', '.'));
      const lon = parseFloat(String(r[lonKey]).replace(',', '.'));
      if (!isNaN(lat) && !isNaN(lon)) points.push({ lat, lon, time: timeKey ? String(r[timeKey]) : '', address: addrKey ? String(r[addrKey]) : '', speed: speedKey ? String(r[speedKey]) : '' });
    });
    if (points.length < 2) throw new Error('Butuh minimal 2 titik dengan koordinat valid.');
    gpsState.points = points;
    if (!gpsMap) gpsInitMap();
    gpsDrawRoute();
    document.getElementById('gpsUploadCard').classList.add('hidden');
    document.getElementById('gpsControlCard').classList.remove('hidden');
    document.getElementById('gpsStatsCard').classList.remove('hidden');
    document.getElementById('gpsFileInfo').innerHTML = `<div class="file-info"><div class="fi-icon">📍</div><div class="fi-text"><div class="fi-name">${escapeHtml(fileName)}${sheetName?' · '+sheetName:''}</div><div class="fi-meta">${points.length} titik · Sheet: ${sheetName||'(CSV)'}</div></div></div>`;
    gpsUpdateStats();
    showToast(`📍 ${points.length} titik GPS dimuat`, 'success');
    setTimeout(() => { if (gpsMap) gpsMap.invalidateSize(); }, 150);
  } catch (err) { gpsShowError(err.message || 'Gagal memproses sheet.'); }
}
function gpsClearMap() {
  if (!gpsMap) return;
  if (gpsState.polyline) { gpsMap.removeLayer(gpsState.polyline); gpsState.polyline = null; }
  if (gpsState.markerLayer) { gpsMap.removeLayer(gpsState.markerLayer); gpsState.markerLayer = null; }
  if (gpsState.heatLayer) { gpsMap.removeLayer(gpsState.heatLayer); gpsState.heatLayer = null; }
  if (gpsState.arrowLayer) { gpsMap.removeLayer(gpsState.arrowLayer); gpsState.arrowLayer = null; }
  if (gpsState.startEndLayer) { gpsMap.removeLayer(gpsState.startEndLayer); gpsState.startEndLayer = null; }
}
function gpsDrawRoute() {
  if (!gpsMap) gpsInitMap();
  if (!gpsMap) return;
  gpsClearMap();
  const points = gpsState.points;
  if (!points.length) return;
  const latlngs = points.map(p => [p.lat, p.lon]);
  gpsState.polyline = L.polyline(latlngs, { color: gpsState.color, weight: gpsState.lineWidth, opacity: gpsState.lineOpacity, smoothFactor: 1 }).addTo(gpsMap);
  if (document.getElementById('gpsChkMarkers').checked) {
    gpsState.markerLayer = L.layerGroup();
    const step = Math.max(1, Math.floor(points.length / 40));
    for (let i = 0; i < points.length; i += step) {
      const p = points[i];
      L.circleMarker([p.lat, p.lon], { radius: 3, fillColor: '#fff', color: gpsState.color, weight: 1.5, fillOpacity: 0.9 }).bindPopup(`<b>${p.time || '—'}</b><br>${p.address || ''}<br>${p.speed ? '🚗 ' + p.speed : ''}`).addTo(gpsState.markerLayer);
    }
    gpsState.markerLayer.addTo(gpsMap);
  }
  if (document.getElementById('gpsChkStartEnd').checked) {
    gpsState.startEndLayer = L.layerGroup();
    L.circleMarker(latlngs[0], { radius: 9, fillColor: '#059669', color: '#fff', weight: 2.5, fillOpacity: 1 }).addTo(gpsState.startEndLayer).bindPopup(`<b>🚩 Titik Awal</b><br>${points[0].time}<br>${points[0].address}`);
    L.circleMarker(latlngs[latlngs.length - 1], { radius: 9, fillColor: '#dc2626', color: '#fff', weight: 2.5, fillOpacity: 1 }).addTo(gpsState.startEndLayer).bindPopup(`<b>🏁 Titik Akhir</b><br>${points[points.length - 1].time}<br>${points[points.length - 1].address}`);
    gpsState.startEndLayer.addTo(gpsMap);
  }
  if (document.getElementById('gpsChkHeat').checked) {
    gpsState.heatLayer = L.layerGroup();
    const step = Math.max(1, Math.floor(points.length / 60));
    for (let i = 0; i < points.length; i += step) { const p = points[i]; L.circleMarker([p.lat, p.lon], { radius: 18, stroke: false, fillColor: gpsState.color, fillOpacity: 0.10 }).addTo(gpsState.heatLayer); }
    gpsState.heatLayer.addTo(gpsMap);
  }
  if (document.getElementById('gpsChkArrows').checked) {
    gpsState.arrowLayer = L.layerGroup();
    const step = Math.max(2, Math.floor(points.length / 20));
    for (let i = step; i < points.length; i += step) {
      const prev = points[i - step], cur = points[i];
      if (prev.lat === cur.lat && prev.lon === cur.lon) continue;
      const bearing = gpsBearingBetween(prev.lat, prev.lon, cur.lat, cur.lon);
      const icon = L.divIcon({ className: '', html: `<div style="transform:rotate(${bearing}deg);color:${gpsState.color};font-size:16px;line-height:1;">➤</div>`, iconSize: [16, 16], iconAnchor: [8, 8] });
      L.marker([cur.lat, cur.lon], { icon }).addTo(gpsState.arrowLayer);
    }
    gpsState.arrowLayer.addTo(gpsMap);
  }
  gpsMap.fitBounds(L.latLngBounds(latlngs), { padding: [30, 30] });
  const badge = document.getElementById('gpsMapBadge');
  if (badge) badge.textContent = `${points.length} titik`;
}
function gpsUpdateStats() {
  const pts = gpsState.points;
  if (!pts.length) return;
  let totalDist = 0;
  for (let i = 1; i < pts.length; i++) totalDist += haversine(pts[i-1].lat, pts[i-1].lon, pts[i].lat, pts[i].lon);
  let durationStr = '—';
  const t0 = gpsParseTime(pts[0].time), t1 = gpsParseTime(pts[pts.length - 1].time);
  if (t0 && t1) durationStr = gpsFormatDuration((t1 - t0) / 1000);
  document.getElementById('gpsStatsBox').innerHTML = `
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--border);"><span style="color:var(--muted);">📄 File</span><span style="font-weight:600;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(gpsState.fileName)}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--border);"><span style="color:var(--muted);">📍 Jumlah Titik</span><span style="font-weight:600;">${pts.length.toLocaleString('id-ID')}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--border);"><span style="color:var(--muted);">📏 Total Jarak</span><span style="font-weight:600;color:var(--primary);">${gpsFormatDist(totalDist)}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--border);"><span style="color:var(--muted);">⏱️ Durasi</span><span style="font-weight:600;">${durationStr}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid var(--border);"><span style="color:var(--muted);">🕐 Mulai</span><span style="font-weight:600;">${pts[0].time || '—'}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;"><span style="color:var(--muted);">🕐 Selesai</span><span style="font-weight:600;">${pts[pts.length - 1].time || '—'}</span></div>`;
}
function gpsBearingBetween(lat1, lon1, lat2, lon2) {
  const toRad = d => d * Math.PI / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function gpsFormatDist(m) { return m >= 1000 ? (m/1000).toFixed(2) + ' km' : Math.round(m) + ' m'; }
function gpsFormatDuration(sec) { const d = Math.floor(sec / 86400); const h = Math.floor((sec % 86400) / 3600); const m = Math.floor((sec % 3600) / 60); const parts = []; if (d) parts.push(d + ' hari'); if (h) parts.push(h + ' jam'); if (m) parts.push(m + ' menit'); return parts.join(' ') || '< 1 menit'; }
function gpsParseTime(str) {
  if (!str) return null;
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2}):(\d{2})/);
  if (m) { const [, dd, mm, yy, HH, MM, SS] = m; const year = yy.length === 2 ? 2000 + parseInt(yy) : parseInt(yy); return new Date(year, parseInt(mm)-1, parseInt(dd), parseInt(HH), parseInt(MM), parseInt(SS)); }
  const d = new Date(str); return isNaN(d.getTime()) ? null : d;
}

gpsBuildPalette();
document.getElementById('gpsColorPicker').addEventListener('input', e => { gpsSetColor(e.target.value); document.querySelectorAll('#gpsPalette > div').forEach(s => s.style.borderColor = '#fff'); });
document.getElementById('gpsLineWidth').addEventListener('input', e => { gpsState.lineWidth = parseInt(e.target.value); document.getElementById('gpsLineWidthVal').textContent = gpsState.lineWidth; gpsUpdatePolylineStyle(); });
document.getElementById('gpsLineOpacity').addEventListener('input', e => { gpsState.lineOpacity = parseInt(e.target.value) / 100; document.getElementById('gpsLineOpacityVal').textContent = e.target.value + '%'; gpsUpdatePolylineStyle(); });
['gpsChkMarkers','gpsChkHeat','gpsChkArrows','gpsChkStartEnd'].forEach(id => document.getElementById(id).addEventListener('change', () => { if (gpsState.points.length >= 2) gpsDrawRoute(); }));

document.getElementById('gpsBtnClearData').addEventListener('click', () => {
  if (!confirm('Bersihkan semua data GPS dan mulai dari awal?\n\nSemua file, titik GPS, dan pengaturan tampilan akan di-reset.')) return;
  gpsFileInput.value = '';
  gpsClearMap();
  gpsState.points = []; gpsState.fileName = ''; gpsState.color = '#2E86C1'; gpsState.lineWidth = 4; gpsState.lineOpacity = 0.8;
  gpsWorkbook = null; gpsSelectedSheet = null; gpsFileName = '';
  document.getElementById('gpsUploadCard').classList.remove('hidden');
  document.getElementById('gpsControlCard').classList.add('hidden');
  document.getElementById('gpsStatsCard').classList.add('hidden');
  document.getElementById('gpsSheetPicker').classList.add('hidden');
  document.getElementById('gpsFileInfo').innerHTML = '';
  document.getElementById('gpsErrorBox').innerHTML = '';
  document.getElementById('gpsMapBadge').textContent = '—';
  document.getElementById('gpsColorPicker').value = '#2E86C1';
  document.getElementById('gpsLineWidth').value = '4'; document.getElementById('gpsLineWidthVal').textContent = '4';
  document.getElementById('gpsLineOpacity').value = '80'; document.getElementById('gpsLineOpacityVal').textContent = '80%';
  document.getElementById('gpsChkMarkers').checked = true;
  document.getElementById('gpsChkHeat').checked = true;
  document.getElementById('gpsChkArrows').checked = true;
  document.getElementById('gpsChkStartEnd').checked = true;
  gpsBuildPalette();
  if (gpsMap) { gpsMap.remove(); gpsMap = null; }
  gpsInitMap();
  showToast('🗑️ Data GPS dibersihkan — siap import file baru', 'success');
});
document.getElementById('gpsBtnKml').addEventListener('click', () => {
  if (!gpsState.points.length) return;
  const kml = gpsBuildKML(gpsState.points, gpsState.color, gpsState.lineWidth);
  const base = gpsState.fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'route';
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
  downloadFile(`${base}_${stamp}.kml`, kml, 'application/vnd.google-earth.kml+xml');
  showToast('⬇️ KML GPS diunduh', 'success');
});
function gpsBuildKML(points, colorHex, widthPx) {
  const hex = colorHex.replace('#', '');
  const r = hex.substring(0, 2), g = hex.substring(2, 4), b = hex.substring(4, 6);
  const kmlColor = `ff${b}${g}${r}`.toLowerCase();
  const kmlLineWidth = Math.max(1, Math.round(widthPx));
  const coords = points.map(p => `${p.lon},${p.lat},0`).join('\n            ');
  const placemarks = points.map((p, i) => {
    const isFirst = i === 0, isLast = i === points.length - 1;
    if (!isFirst && !isLast) return '';
    const label = isFirst ? 'Titik Awal' : 'Titik Akhir';
    return `\n    <Placemark>\n      <name>${escapeXML(label)}</name>\n      <description>${escapeXML(p.time + '\n' + p.address)}</description>\n      <styleUrl>#${isFirst ? 'startStyle' : 'endStyle'}</styleUrl>\n      <Point><coordinates>${p.lon},${p.lat},0</coordinates></Point>\n    </Placemark>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>Rute GPS</name>\n    <description>Diekspor dari RoutePro — ${new Date().toISOString()}</description>\n    <Style id="routeStyle"><LineStyle><color>${kmlColor}</color><width>${kmlLineWidth}</width></LineStyle></Style>\n    <Style id="startStyle"><IconStyle><color>ff00ff00</color><scale>1.2</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/grn-circle.png</href></Icon></IconStyle></Style>\n    <Style id="endStyle"><IconStyle><color>ff0000ff</color><scale>1.2</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/red-circle.png</href></Icon></IconStyle></Style>\n    <Placemark>\n      <name>Jalur Perjalanan</name>\n      <styleUrl>#routeStyle</styleUrl>\n      <LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>\n            ${coords}\n        </coordinates></LineString>\n    </Placemark>\n    ${placemarks}\n  </Document>\n</kml>`;
}

/* ============================================================
   INIT
============================================================ */
muatJalurBaru();
muatRuteManual();
renderJalurList();
updateJalurCount();
updateExportSelect();
updateAnimSelect();
renderManage();
updateTolChunkInfo();

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => { if (!gpsMap) gpsInitMap(); }, 300);
});

/* ===== Iframe Odoo mengikuti tinggi isinya: satu scroll untuk seluruh halaman ===== */
document.addEventListener('DOMContentLoaded', function () {
  ['odooModuleFrame', 'cekTokoFrame'].forEach(function (id) {
  const frame = document.getElementById(id);
  if (!frame) return;
  const fit = function () {
    try {
      const d = frame.contentDocument;
      if (!d || !d.body) return;
      frame.style.height = Math.ceil(d.documentElement.scrollHeight) + 'px';
    } catch (e) {}
  };
  frame.addEventListener('load', function () {
    fit();
    try { new ResizeObserver(fit).observe(frame.contentDocument.body); } catch (e) {}
  });
  window.addEventListener('resize', fit);
  });
});
