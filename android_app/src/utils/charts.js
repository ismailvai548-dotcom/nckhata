// Data-driven SVG Sparkline & Monthly Income/Expense Chart builders for NC Khata

const BN_MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toLocalDayKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates a responsive smooth sparkline SVG from actual recent transactions.
 */
export function buildSparklineSvg(transactions = [], { width = 94, height = 36, days = 14, gradId = 'spGrad' } = {}) {
  const active = (transactions || []).filter((t) => !t.deleted && Number.isFinite(Number(t.amount)) && Number(t.amount) > 0);
  const wAttr = typeof width === 'number' ? width : 260;
  const h = Number(height) || 36;
  const padX = 2;
  const padY = 4;

  if (active.length === 0) {
    const midY = Math.round(h * 0.65);
    return `<svg viewBox="0 0 ${wAttr} ${h}" width="${width}" height="${h}" fill="none" preserveAspectRatio="none">
      <line x1="${padX}" y1="${midY}" x2="${wAttr - padX}" y2="${midY}" stroke="var(--border)" stroke-width="1.8" stroke-dasharray="3 3" stroke-linecap="round" />
    </svg>`;
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - (days - 1));

  // Initial cumulative baseline before the window
  let running = 0;
  const dayDeltas = new Map();
  for (let i = 0; i < days; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    dayDeltas.set(toLocalDayKey(d), 0);
  }

  for (const tx of active) {
    const txDate = new Date(tx.created_at || Date.now());
    if (Number.isNaN(txDate.getTime()) || txDate > endOfToday) continue;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const delta = tx.type === 'income' ? amt : -amt;
    const key = toLocalDayKey(txDate);
    if (txDate < startDate) {
      running += delta;
    } else if (dayDeltas.has(key)) {
      dayDeltas.set(key, dayDeltas.get(key) + delta);
    }
  }

  const series = [];
  for (const [, dVal] of dayDeltas) {
    running += dVal;
    series.push(running);
  }

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min;

  const usableW = Math.max(10, wAttr - padX * 2);
  const usableH = Math.max(8, h - padY * 2);

  const pts = series.map((val, idx) => {
    const x = padX + (series.length > 1 ? (idx / (series.length - 1)) * usableW : usableW / 2);
    const y = span === 0
      ? padY + usableH * 0.5
      : padY + usableH - ((val - min) / span) * usableH;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });

  let lineD = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const cx = Math.round(((prev[0] + cur[0]) / 2) * 10) / 10;
    lineD += ` Q ${prev[0]} ${prev[1]}, ${cx} ${Math.round(((prev[1] + cur[1]) / 2) * 10) / 10}`;
  }
  const last = pts[pts.length - 1];
  lineD += ` L ${last[0]} ${last[1]}`;

  const areaD = `${lineD} L ${last[0]} ${h - 1} L ${pts[0][0]} ${h - 1} Z`;
  const strokeColor = series[series.length - 1] >= series[0] ? 'var(--accent)' : 'var(--negative)';

  return `<svg viewBox="0 0 ${wAttr} ${h}" width="${width}" height="${h}" fill="none" preserveAspectRatio="none">
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.26" />
        <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path d="${areaD}" fill="url(#${gradId})" />
    <path d="${lineD}" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

/**
 * Generates a paired 6-month Income vs Expense vertical bar chart SVG.
 */
export function buildMonthlyChartSvg(transactions = [], { isBn = true, months = 6 } = {}) {
  const active = (transactions || []).filter((t) => !t.deleted && Number.isFinite(Number(t.amount)) && Number(t.amount) > 0);
  const now = new Date();
  const buckets = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const label = isBn ? BN_MONTHS[d.getMonth()] : EN_MONTHS[d.getMonth()];
    buckets.push({ key, label, income: 0, expense: 0 });
  }

  const map = new Map(buckets.map((b) => [b.key, b]));
  for (const tx of active) {
    const d = new Date(tx.created_at || Date.now());
    if (Number.isNaN(d.getTime())) continue;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const bucket = map.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (!bucket) continue;
    if (tx.type === 'income') bucket.income += amt;
    else if (tx.type === 'expense') bucket.expense += amt;
  }

  const maxVal = Math.max(1, ...buckets.map((b) => Math.max(b.income, b.expense)));
  const svgW = 360;
  const svgH = 148;
  const chartTop = 14;
  const chartBottom = 118;
  const chartH = chartBottom - chartTop;
  const slotW = svgW / buckets.length;
  const barW = 14;
  const gap = 5;

  const barsSvg = buckets.map((b, idx) => {
    const cx = idx * slotW + slotW / 2;
    const xIn = cx - barW - gap / 2;
    const xEx = cx + gap / 2;
    const hIn = b.income > 0 ? Math.max(4, Math.round((b.income / maxVal) * chartH)) : 2;
    const hEx = b.expense > 0 ? Math.max(4, Math.round((b.expense / maxVal) * chartH)) : 2;
    const yIn = chartBottom - hIn;
    const yEx = chartBottom - hEx;

    return `
      <rect x="${xIn.toFixed(1)}" y="${yIn}" width="${barW}" height="${hIn}" rx="4" fill="var(--accent)" fill-opacity="${b.income > 0 ? '0.92' : '0.18'}" />
      <rect x="${xEx.toFixed(1)}" y="${yEx}" width="${barW}" height="${hEx}" rx="4" fill="var(--negative)" fill-opacity="${b.expense > 0 ? '0.78' : '0.15'}" />
      <text x="${cx.toFixed(1)}" y="137" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-weight="500">${b.label}</text>
    `;
  }).join('');

  return `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="148" fill="none" style="display:block">
    <line x1="8" y1="${chartBottom}" x2="${svgW - 8}" y2="${chartBottom}" stroke="var(--border)" stroke-width="1" />
    ${barsSvg}
  </svg>`;
}
