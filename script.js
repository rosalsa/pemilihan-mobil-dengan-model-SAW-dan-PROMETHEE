//  CONSTANTS
const CARS = [
  { id:'ev',  name:'Mobil Listrik (EV)',  type:'Battery EV · Ioniq6 / BYD Seal / Atto3',  col:'ev'  },
  { id:'hev', name:'Mobil Hybrid (HEV)', type:'Hybrid EV · Kijang HEV / Yaris Cross HEV', col:'hev' },
  { id:'ice', name:'Mobil Bensin (ICE)', type:'ICE · CR-V Turbo / Fortuner / XL7',        col:'ice' },
];

const CRITS = [
  { id:'c1', name:'Efisiensi Energi',    type:'benefit', col:'#1D6B4A', wDefault:.30 },
  { id:'c2', name:'Biaya Operasional',   type:'cost',    col:'#C4501A', wDefault:.25 },
  { id:'c3', name:'Ketahanan Krisis BBM',type:'benefit', col:'#D4900A', wDefault:.18 },
  { id:'c4', name:'Infrastruktur',       type:'benefit', col:'#1B4F8A', wDefault:.15 },
  { id:'c5', name:'Harga Beli',          type:'cost',    col:'#7C4DFF', wDefault:.07 },
  { id:'c6', name:'Nilai Jual & Servis', type:'benefit', col:'#555',    wDefault:.05 },
];

//  STATE
let weights = CRITS.map(c => c.wDefault);


//  INIT WEIGHT SLIDERS
function initWeightRows() {
  const el = document.getElementById('weight-rows');
  el.innerHTML = CRITS.map((c, i) => `
    <div class="wt-row">
      <div class="wt-name">
        <div class="wt-dot" style="background:${c.col};display:inline-block;vertical-align:middle;margin-right:5px"></div>
        ${c.name}
        <span style="font-size:.65rem;color:var(--ink3);margin-left:4px">(${c.type==='benefit'?'↑':'↓'})</span>
      </div>
      <input type="range" min="0" max="60" step="1" value="${Math.round(c.wDefault*100)}"
             id="wsl-${i}" oninput="updateWeight(${i},this.value)"
             style="width:75px;accent-color:${c.col}">
      <div class="wt-val" id="wv-${i}" style="color:${c.col}">${Math.round(c.wDefault*100)}%</div>
    </div>`).join('');
  updateWeightTotal();
}

function updateWeight(idx, val) {
  weights[idx] = parseInt(val) / 100;
  document.getElementById(`wv-${idx}`).textContent = val + '%';
  updateWeightTotal();
}

function updateWeightTotal() {
  const total = weights.reduce((s, w) => s + w, 0);
  const el = document.getElementById('wt-total');
  const pct = (total * 100).toFixed(0);
  el.className = 'wt-total ' + (Math.abs(total - 1) < 0.015 ? 'wt-ok' : 'wt-warn');
  el.innerHTML = `<span>Total bobot</span><span>${pct}%${Math.abs(total-1)<.015?' ✓':' ≠ 100'}</span>`;
}

//  SLIDER SYNC
const macLabel = ['', 'Ringan', 'Sedang', 'Parah'];
function syncSlider(id, val) {
  const v = parseFloat(val);
  if (id === 'bbm')    document.getElementById('v-bbm').textContent = Math.round(v).toLocaleString('id-ID');
  if (id === 'km')     document.getElementById('v-km').textContent = v + ' km';
  if (id === 'mac')    document.getElementById('v-mac').textContent = macLabel[Math.round(v)];
  if (id === 'home')   document.getElementById('v-home').textContent = v == 1 ? 'Ada' : 'Tidak ada';
  if (id === 'luar')   document.getElementById('v-luar').textContent = v + '×/bln';
  if (id === 'budget') document.getElementById('v-budget').textContent = v + ' jt';
}

function getInputs() {
  return {
    bbm:    parseFloat(document.getElementById('sl-bbm').value),
    km:     parseFloat(document.getElementById('sl-km').value),
    mac:    parseInt(document.getElementById('sl-mac').value),
    home:   parseInt(document.getElementById('sl-home').value),
    luar:   parseFloat(document.getElementById('sl-luar').value),
    budget: parseFloat(document.getElementById('sl-budget').value),
  };
}

//  COMPUTE RAW SCORES
function computeRaw(inp) {
  const { bbm, km, mac, home, luar, budget } = inp;
  const hari = 22, kmBulan = km * hari;
  const kmLBensin = [10, 8, 7, 5.5][mac];
  const kmLHEV    = [18, 16, 14, 12][mac];
  const tarifEV   = home ? 1699 : 2500;

  const biayaEV   = (kmBulan / 6.5) * tarifEV;
  const biayaHEV  = (kmBulan / kmLHEV) * bbm;
  const biayaICE  = (kmBulan / kmLBensin) * bbm;

  const macBonus = [0, 0.06, 0.12, 0.20][mac];
  const luarPen  = Math.min(luar / 10, 0.30);
  const budRatio = Math.min((budget - 250) / 650, 1);

  // C1 efisiensi energi (km per rupiah, benefit) — higher is better
  const c1 = [
    kmBulan / biayaEV * 1000,
    kmBulan / biayaHEV * 1000,
    kmBulan / biayaICE * 1000,
  ];
  // C2 biaya operasional (cost) — lower is better → store as actual cost
  const c2 = [biayaEV, biayaHEV, biayaICE];
  // C3 ketahanan krisis BBM (benefit)
  const c3 = [1.00, 0.55, 0.06];
  // C4 infrastruktur (benefit)
  const evInf = Math.max(0.28, 0.82 + (home ? 0.10 : 0) - luarPen * 0.55);
  const c4 = [evInf, 0.68, 0.52];
  // C5 harga beli (cost) — store OTR proxy; lower budget → bensin lebih baik
  const hEV  = Math.max(0.30, 0.82 - budRatio * 0.45); // 0.30..0.82 (higher = lebih mahal relatif)
  const hHEV = Math.max(0.28, 0.65 - budRatio * 0.38);
  const hICE = Math.max(0.20, 0.48 - budRatio * 0.30);
  const c5 = [hEV, hHEV, hICE]; // cost — smaller = lebih murah = lebih baik
  // C6 nilai jual & servis (benefit)
  const c6 = [0.42, 0.72, 0.60];

  return { c1, c2, c3, c4, c5, c6, biaya: [biayaEV, biayaHEV, biayaICE] };
}

//  NORMALIZE (min-max per SAW rules)
//  benefit: norm = (val - min) / (max - min)
//  cost:    norm = (min / val) → classical SAW cost normalization
function normalizeSAW(raw) {
  const keys = ['c1','c2','c3','c4','c5','c6'];
  const normalized = {};
  keys.forEach((k, ki) => {
    const arr = raw[k];
    const isCost = CRITS[ki].type === 'cost';
    if (isCost) {
      const minV = Math.min(...arr);
      normalized[k] = arr.map(v => minV / v);
    } else {
      const maxV = Math.max(...arr);
      normalized[k] = arr.map(v => v / maxV);
    }
  });
  return normalized;
}

//  SAW  — Weighted Sum
function calcSAW(raw) {
  const norm = normalizeSAW(raw);
  const keys = ['c1','c2','c3','c4','c5','c6'];
  // Normalize weights (in case sum != 1)
  const wSum = weights.reduce((s,w) => s+w, 0);
  const W = weights.map(w => w / wSum);

  const scores = [0, 1, 2].map(ci =>
    keys.reduce((s, k, ki) => s + W[ki] * norm[k][ci], 0)
  );
  return { scores, norm, W };
}

//  PROMETHEE II  — Net Flow
//  Preference function: linear (Gaussian Type III)
//  p-threshold = range of criterion, q-threshold = 0
function prefLinear(d, p) {
  if (d <= 0) return 0;
  if (p === 0) return 1;
  return Math.min(d / p, 1);
}

function calcPROMETHEE(raw) {
  const keys = ['c1','c2','c3','c4','c5','c6'];
  const n = 3; // alternatives
  const wSum = weights.reduce((s,w) => s+w, 0);
  const W = weights.map(w => w / wSum);

  // Compute p-threshold per criterion = range of values
  const pThresh = keys.map((k, ki) => {
    const arr = raw[k];
    return Math.max(...arr) - Math.min(...arr) || 1e-9;
  });

  // Unicriterion preference matrix π[a][b][k] for each pair
  // Then aggregated preference P[a][b] = Σ w_k * π[a][b][k]
  const P = Array.from({length:n}, () => Array(n).fill(0));
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      keys.forEach((k, ki) => {
        const isCost = CRITS[ki].type === 'cost';
        // For cost: prefer smaller (d = v_b - v_a)
        const d = isCost
          ? raw[k][b] - raw[k][a]
          : raw[k][a] - raw[k][b];
        P[a][b] += W[ki] * prefLinear(d, pThresh[ki]);
      });
    }
  }

  // Positive flow φ⁺, negative flow φ⁻, net flow φ
  const phi_pos = [0,1,2].map(a => [0,1,2].filter(b=>b!==a).reduce((s,b) => s + P[a][b], 0) / (n-1));
  const phi_neg = [0,1,2].map(a => [0,1,2].filter(b=>b!==a).reduce((s,b) => s + P[b][a], 0) / (n-1));
  const phi_net = [0,1,2].map(a => phi_pos[a] - phi_neg[a]);

  return { phi_pos, phi_neg, phi_net, P, W };
}

//  FORMAT HELPERS
const fRp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const f2  = n => n.toFixed(3);
const fpct= n => (n * 100).toFixed(1) + '%';

function rank(scores, higher = true) {
  return scores
    .map((s, i) => ({ s, i }))
    .sort((a, b) => higher ? b.s - a.s : a.s - b.s);
}

//  RENDER
function carColor(id) {
  return id === 'ev' ? 'var(--ev)' : id === 'hev' ? 'var(--hev)' : 'var(--ice)';
}

function rankBadge(rank) {
  const medals = ['🥇', '🥈', '🥉'];
  return medals[rank] || (rank + 1);
}

function renderRankCard(car, score, scoreLabel, rank, methodColor, phi) {
  const isWinner = rank === 0;
  const col = carColor(car.id);
  const pctWidth = Math.min(100, Math.max(3, score * 100));

  let phiHtml = '';
  if (phi) {
    phiHtml = `<div class="phi-detail">
      <div class="phi-box">
        <div class="phi-label">φ⁺ (leaving)</div>
        <div class="phi-val" style="color:var(--ev)">${f2(phi.pos)}</div>
      </div>
      <div class="phi-box">
        <div class="phi-label">φ⁻ (entering)</div>
        <div class="phi-val" style="color:var(--ice)">${f2(phi.neg)}</div>
      </div>
      <div class="phi-box">
        <div class="phi-label">φ net</div>
        <div class="phi-val" style="color:${col};font-size:.95rem">${f2(phi.net)}</div>
      </div>
    </div>`;
  }

  return `<div class="rank-card ${isWinner ? 'winner' : ''}" style="${isWinner ? `border-color:${col}` : ''}">
    <div class="rank-num" style="color:${col}">${rankBadge(rank)}</div>
    <div class="rank-info">
      <div class="rank-name" style="${isWinner ? `color:${col}` : ''}">${car.name}</div>
      <div class="rank-type">${car.type}</div>
      ${phiHtml}
    </div>
    <div class="rank-score-wrap">
      <div class="rank-score" style="color:${col}">${scoreLabel}</div>
      <div class="rank-score-label">${phi ? 'Net Flow φ' : 'Skor SAW'}</div>
    </div>
    <div class="rank-bar-wrap">
      <div class="rank-bar-track">
        <div class="rank-bar-fill" style="width:${pctWidth}%;background:${col}"></div>
      </div>
    </div>
  </div>`;
}

function runAll() {
  const inp = getInputs();
  const raw = computeRaw(inp);

  const saw  = calcSAW(raw);
  const prom = calcPROMETHEE(raw);

  const sawRank  = rank(saw.scores, true);
  const promRank = rank(prom.phi_net, true);

  // Check agreement
  const agree = sawRank.map((r, i) => r.i === promRank[i].i);
  const fullAgree = agree.every(Boolean);

  const col = document.getElementById('resultsCol');

  // SAW RESULT 
  const sawCards = sawRank.map((r, ri) =>
    renderRankCard(CARS[r.i], r.s, fpct(r.s), ri, 'var(--saw)', null)
  ).join('');

  // PROMETHEE RESULT 
  const promCards = promRank.map((r, ri) =>
    renderRankCard(CARS[r.i], (prom.phi_net[r.i] + 1) / 2, f2(prom.phi_net[r.i]), ri, 'var(--pro)', {
      pos: prom.phi_pos[r.i], neg: prom.phi_neg[r.i], net: prom.phi_net[r.i]
    })
  ).join('');

  // CRITERIA BREAKDOWN TABLE 
  const keys = ['c1','c2','c3','c4','c5','c6'];
  const critRows = keys.map((k, ki) => {
    const norm = saw.norm[k];
    const rawArr = raw[k];
    const bestNorm = Math.max(...norm);
    const isCost = CRITS[ki].type === 'cost';
    const cells = [0,1,2].map(ci => {
      const isBest = Math.abs(norm[ci] - bestNorm) < 0.001;
      const rawVal = ki === 1 ? fRp(rawArr[ci]) : rawArr[ci].toFixed(3);
      return `<td class="${isBest ? 'best-cell' : ''}" style="${isBest ? `color:${CRITS[ki].col}` : ''}">
        ${rawVal}<br><span style="font-size:.65rem;color:var(--ink3)">${fpct(norm[ci])}</span>
      </td>`;
    }).join('');
    return `<tr>
      <td>
        <span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${CRITS[ki].col};margin-right:5px;vertical-align:middle"></span>
        ${CRITS[ki].name}
        <span style="font-size:.65rem;color:var(--ink3);margin-left:3px">(${isCost ? 'cost' : 'benefit'})</span>
      </td>
      ${cells}
      <td style="color:${CRITS[ki].col};font-weight:600">${(weights[ki]*100).toFixed(0)}%</td>
    </tr>`;
  }).join('');

  // COMPARISON TABLE 
  const cmpRows = CARS.map((car, ci) => {
    const sawR  = sawRank.findIndex(r => r.i === ci) + 1;
    const promR = promRank.findIndex(r => r.i === ci) + 1;
    const a = sawR === promR;
    return `<tr>
      <td style="font-weight:600;color:${carColor(car.id)}">${car.name}</td>
      <td style="color:var(--saw);font-weight:600">#${sawR} (${fpct(saw.scores[ci])})</td>
      <td style="color:var(--pro);font-weight:600">#${promR} (${f2(prom.phi_net[ci])})</td>
      <td><span class="agree-badge ${a ? 'agree-yes' : 'agree-no'}">${a ? 'Sama ✓' : 'Beda !'}</span></td>
    </tr>`;
  }).join('');

  // INSIGHT BOX 
  const winSAW  = CARS[sawRank[0].i].name;
  const winPROM = CARS[promRank[0].i].name;
  let insightText = '';
  if (fullAgree) {
    insightText = `<strong>Kedua metode sepakat</strong> — ${winSAW} adalah pilihan terbaik. Konsensus antar metode memperkuat validitas rekomendasi. Anda bisa lebih percaya diri dengan pilihan ini.`;
  } else {
    insightText = `<strong>Terdapat perbedaan rekomendasi.</strong> SAW merekomendasikan <strong>${winSAW}</strong> sementara PROMETHEE II merekomendasikan <strong>${winPROM}</strong>.
    <br><br>Mengapa bisa berbeda? SAW melakukan normalisasi linear sederhana lalu menjumlahkan — sensitif terhadap skala nilai absolut.
    PROMETHEE II membandingkan setiap pasang alternatif secara berpasangan menggunakan fungsi preferensi — lebih tahan terhadap outlier dan perbedaan skala antar kriteria.
    <br><br>Dalam situasi ini, pertimbangkan apakah ada kriteria tertentu yang lebih Anda prioritaskan — lalu sesuaikan bobotnya.`;
  }

  // Render pref flow matrix (PROMETHEE)
  const pairRows = CARS.map((carA, a) => {
    const cells = CARS.map((carB, b) => {
      if (a === b) return `<td style="background:var(--bg2);color:var(--ink3)">—</td>`;
      const v = prom.P[a][b];
      const intensity = Math.min(1, v / 0.8);
      return `<td style="background:color-mix(in srgb,${carColor(carA.id)} ${Math.round(intensity*30)}%,transparent);font-weight:${v>.3?'600':'400'}">${f2(v)}</td>`;
    }).join('');
    return `<tr>
      <td style="font-weight:600;color:${carColor(carA.id)};font-size:.72rem">${carA.name.split(' ')[2]||carA.id.toUpperCase()}</td>
      ${cells}
      <td style="color:var(--ev);font-weight:600">${f2(prom.phi_pos[a])}</td>
      <td style="color:var(--ice);font-weight:600">${f2(prom.phi_neg[a])}</td>
      <td style="font-weight:700;color:${carColor(carA.id)}">${f2(prom.phi_net[a])}</td>
    </tr>`;
  }).join('');

  col.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem" class="animate-in">

      <div class="panel">
        <div class="res-header">
          <span class="res-method-tag rt-saw">SAW</span>
          <span class="res-title">Simple Additive Weighting</span>
        </div>
        <div class="method-explain me-saw">
          Normalisasi nilai tiap kriteria (min/max), lalu dikalikan bobot dan dijumlahkan.
          <strong>Skor = Σ wᵢ × rᵢ</strong> — semakin tinggi semakin baik.
        </div>
        <div class="rank-grid">${sawCards}</div>
      </div>

      <div class="panel">
        <div class="res-header">
          <span class="res-method-tag rt-pro">PROMETHEE II</span>
          <span class="res-title">Outranking Net Flow</span>
        </div>
        <div class="method-explain me-pro">
          Bandingkan setiap pasang alternatif menggunakan fungsi preferensi linear.
          <strong>φ net = φ⁺ − φ⁻</strong> — semakin tinggi net flow semakin unggul.
        </div>
        <div class="rank-grid">${promCards}</div>
      </div>
    </div>

    <div class="cmp-card animate-in" style="animation-delay:.1s">
      <div class="cmp-title">Perbandingan Peringkat Kedua Metode</div>
      <div class="cmp-sub">Apakah SAW dan PROMETHEE menghasilkan rekomendasi yang sama?</div>
      <table class="cmp-table">
        <thead><tr>
          <th>Alternatif</th>
          <th style="color:var(--saw)">SAW</th>
          <th style="color:var(--pro)">PROMETHEE II</th>
          <th>Kesepakatan</th>
        </tr></thead>
        <tbody>${cmpRows}</tbody>
      </table>
    </div>

    <div class="insight animate-in" style="animation-delay:.15s;border-color:${fullAgree ? 'var(--ev)' : 'var(--accent2)'}">
      <div class="insight-title" style="color:${fullAgree ? 'var(--ev)' : 'var(--accent)'}">
        ${fullAgree ? '✓ Konsensus Metode' : '⚠ Perbedaan Rekomendasi'}
      </div>
      <div style="font-size:.8rem;color:var(--ink2);line-height:1.75">${insightText}</div>
    </div>

    <div class="cmp-card animate-in" style="animation-delay:.2s">
      <div class="cmp-title">Breakdown Nilai & Normalisasi per Kriteria</div>
      <div class="cmp-sub">Nilai asli (atas) · Normalisasi SAW (bawah, %) · Sel hijau = terbaik pada kriteria tersebut</div>
      <div class="break-wrap">
        <table class="break-table">
          <thead><tr>
            <th style="text-align:left">Kriteria</th>
            <th style="color:var(--ev)">EV</th>
            <th style="color:var(--hev)">HEV</th>
            <th style="color:var(--ice)">Bensin</th>
            <th>Bobot</th>
          </tr></thead>
          <tbody>${critRows}</tbody>
        </table>
      </div>
    </div>

    <div class="cmp-card animate-in" style="animation-delay:.25s">
      <div class="cmp-title">Matriks Preferensi PROMETHEE</div>
      <div class="cmp-sub">P(a→b): seberapa besar a lebih disukai dari b secara agregat. φ⁺=leaving, φ⁻=entering, φ=net flow</div>
      <div class="break-wrap" style="margin-top:.75rem">
        <table class="break-table">
          <thead><tr>
            <th style="text-align:left">a \\ b</th>
            <th style="color:var(--ev)">EV</th>
            <th style="color:var(--hev)">HEV</th>
            <th style="color:var(--ice)">Bensin</th>
            <th style="color:var(--ev)">φ⁺</th>
            <th style="color:var(--ice)">φ⁻</th>
            <th>φ net</th>
          </tr></thead>
          <tbody>${pairRows}</tbody>
        </table>
      </div>
    </div>

    <div class="cmp-card animate-in" style="animation-delay:.3s">
      <div class="cmp-title">Estimasi Biaya Energi Bulanan</div>
      <div class="cmp-sub">Berdasarkan ${inp.km} km/hari PP · kemacetan ${macLabel[inp.mac].toLowerCase()} · ${inp.home ? 'charging di rumah' : 'SPKLU umum'} · BBM Rp ${inp.bbm.toLocaleString('id-ID')}/liter</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin-top:.9rem">
        ${CARS.map((car, ci) => `
          <div style="border-radius:10px;border:1.5px solid ${carColor(car.id)};padding:.9rem 1rem;text-align:center">
            <div style="font-size:.72rem;color:var(--ink3);margin-bottom:.25rem">${car.name}</div>
            <div style="font-family:var(--ff-head);font-size:1.2rem;font-weight:700;color:${carColor(car.id)}">${fRp(raw.biaya[ci])}</div>
            <div style="font-size:.7rem;color:var(--ink3);margin-top:.2rem">per bulan</div>
            <div style="font-size:.72rem;margin-top:.4rem;color:${ci===0?'var(--ev)':ci===1?'var(--hev)':'var(--ice)'}">
              ${ci < 2 ? `Hemat ${fRp(raw.biaya[2]-raw.biaya[ci])}/bln` : 'Referensi'}
            </div>
          </div>`).join('')}
      </div>
    </div>
  `;
}

//  THEME TOGGLE
const themeBtn = document.getElementById('themeBtn');
themeBtn.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? '' : 'dark');
  themeBtn.textContent = isDark ? '☀' : '☾';
});


initWeightRows();