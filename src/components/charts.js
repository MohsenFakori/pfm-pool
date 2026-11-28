/* eslint-disable */
// components/charts.js — classic script (بدون ES Module)؛ namespace: HM.Components.Charts
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('./ui.js');
    require('../utils/formatters.js');
    require('../app/app-state.js');
  }
  const { escapeHtml } = HM.Components.UI;
  const { formatMoney } = HM.Utils.Formatters;
  const { state } = HM.AppState;

// نمودارهای ساده SVG (فاز ۳/۱۰) — خوانا در موبایل، دارای خلاصه متنی (PRD §10.12، §11.5)



const CHART_COLORS = ['#0080ff', '#ff7f00', '#36b37e', '#6554c0', '#ffab00', '#e5484d', '#22ccee', '#a3b3c9'];

/* ---------- دونات (ui-kit: Donut chart) ---------- */
function donutChart({ items, centerLabel = 'کل', centerValue = null, currency = 'IRT', size = 150 }) {
  const clean = items.filter((i) => (i.value ?? 0) > 0);
  const total = clean.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return '';
  const r = 60;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const segs = clean.map((item, idx) => {
    const frac = item.value / total;
    const len = frac * C;
    const seg = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${item.color || CHART_COLORS[idx % CHART_COLORS.length]}"
      stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="round" class="donut-segment"></circle>`;
    offset += len;
    return seg;
  }).join('');
  const center = centerValue != null
    ? formatMoney(centerValue, currency, { digitStyle: state.settings.digitStyle, compact: true, withUnit: false }).num
    : '';
  const legend = clean.map((item, idx) => `
    <div class="chart-legend-row">
      <span class="flex items-center gap-1.5"><span class="legend-dot" style="background:${item.color || CHART_COLORS[idx % CHART_COLORS.length]}"></span>
      <span class="text-[12px/1.6]">${escapeHtml(item.label)}</span></span>
      <span class="tabular-nums text-[12px/1.6] font-semibold">${Math.round((item.value / total) * 100)}٪</span>
    </div>`).join('');
  const textual = clean.map((item) => `${item.label} ${Math.round((item.value / total) * 100)}٪`).join('؛ ');
  return `
  <figure class="donut-wrap" style="margin:0">
    <div class="flex items-center gap-2.5 justify-center items-center" style="margin-bottom:12px">
      <div style="position:relative;width:${size}px;height:${size}px">
        <svg viewBox="0 0 160 160" style="width:100%;height:100%;transform:rotate(-90deg)" role="img" aria-label="نمودار توزیع: ${escapeHtml(textual)}">
          <circle cx="80" cy="80" r="${r}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="16"></circle>
          ${segs}
        </svg>
        <div style="position:absolute;inset:0" class="flex flex-col justify-center items-center">
          <p class="text-[10px/1.5] text-fg-muted" style="margin:0">${escapeHtml(centerLabel)}</p>
          <p class="text-[18px/1.5] font-bold tabular-nums" style="margin:0">${center}</p>
        </div>
      </div>
    </div>
    <figcaption>${legend}</figcaption>
  </figure>`;
}

/* ---------- ستونی دوتایی درآمد/هزینه (ui-kit: Bar chart) ---------- */
function barChart({ bars, height = 130, seriesA = 'درآمد', seriesB = 'هزینه' }) {
  if (!bars.length) return '';
  const maxVal = Math.max(...bars.flatMap((b) => [b.income ?? 0, b.expense ?? 0]), 1);
  const cols = bars.map((b) => `
    <div class="bar-col">
      <div class="bar" style="height:${Math.max(((b.income ?? 0) / maxVal) * 100, b.income ? 3 : 0)}%;background:var(--brand);opacity:.55"></div>
      <div class="bar" style="height:${Math.max(((b.expense ?? 0) / maxVal) * 100, b.expense ? 3 : 0)}%;background:var(--cta);opacity:.85"></div>
      <span class="text-[9px/1.5] text-fg-muted" style="margin-top:4px">${escapeHtml(b.label)}</span>
    </div>`).join('');
  return `
  <div>
    <div class="bars" style="height:${height}px">${cols}</div>
    <div class="flex items-center gap-4 mt-2 text-[10px/1.5] text-fg-muted">
      <span class="flex items-center gap-1.5"><span class="legend-dot" style="background:var(--brand)"></span>${escapeHtml(seriesA)}</span>
      <span class="flex items-center gap-1.5"><span class="legend-dot" style="background:var(--cta)"></span>${escapeHtml(seriesB)}</span>
    </div>
  </div>`;
}

/* ---------- خط روند (ui-kit: line chart) ---------- */
function lineChart({ points, width = 320, height = 90, color = '#0080ff' }) {
  const vals = points.map((p) => p.value);
  if (vals.length < 2) return '';
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 1);
  const span = max - min || 1;
  const step = width / (vals.length - 1);
  const xy = vals.map((v, i) => [i * step, height - 8 - ((v - min) / span) * (height - 20)]);
  const path = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${path} L ${width} ${height} L 0 ${height} Z`;
  const last = xy[xy.length - 1];
  const gid = `lg-${Math.random().toString(36).slice(2, 8)}`;
  return `
  <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:${height}px" role="img" aria-label="نمودار روند">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.35"></stop>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"></stop>
      </linearGradient>
    </defs>
    <path d="${area}" fill="url(#${gid})"></path>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" fill="${color}" stroke="#0a1628" stroke-width="2"></circle>
  </svg>`;
}

/* ---------- حلقه پیشرفت (ui-kit: progress ring) ---------- */
function progressRing({ pct, size = 84, stroke = 8, color = 'var(--brand)', label, sub }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(pct, 1));
  const dash = clamped * C;
  return `
  <div class="flex items-center gap-3">
    <div style="position:relative;width:${size}px;height:${size}px;flex-shrink:0">
      <svg viewBox="0 0 ${size} ${size}" style="width:100%;height:100%;transform:rotate(-90deg)" class="progress-ring">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="${stroke}"></circle>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-dasharray="${dash.toFixed(1)} ${C.toFixed(1)}" stroke-linecap="round" style="transition:none"></circle>
      </svg>
      <div style="position:absolute;inset:0" class="flex flex-col justify-center items-center">
        <span class="text-[13px/1.6] font-bold tabular-nums">${Math.round(clamped * 100)}٪</span>
      </div>
    </div>
    <div class="flex flex-col grow">
      ${label ? `<span class="text-[13px/1.6] font-semibold">${escapeHtml(label)}</span>` : ''}
      ${sub ? `<span class="text-[11px/1.6] text-fg-muted">${sub}</span>` : ''}
    </div>
  </div>`;
}

  HM.Components = HM.Components || {};
  HM.Components.Charts = HM.Components.Charts || {};
  HM.Components.Charts = { donutChart, barChart, lineChart, progressRing };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Components.Charts;
})(typeof window !== 'undefined' ? window : globalThis);
