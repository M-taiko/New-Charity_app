/* ============================================================================
   Zad UI Pattern - Chart.js presets  (FROZEN)  - OPTIONAL, for apps using Chart.js 4
   Ported from Zad's chart-style.ts / chart-theme.ts. Apps on another chart library
   reproduce the same rules by hand: see references/charts.md.
   Usage:
       const ctx = document.querySelector('canvas').getContext('2d');
       new Chart(ctx, ZadChart.flow(ctx, { labels, in: [...], out: [...], net: [...] }));
       new Chart(ctx, ZadChart.donut([{ label, value, color }]));
       new Chart(ctx, ZadChart.bars({ labels, values, previous }));
   ============================================================================ */
(function (global) {
  'use strict';
  var TOKEN = function (name, fallback) {
    var v = getComputedStyle(document.querySelector('.zad') || document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  };
  var MUTED = function () { return TOKEN('--z-chart-muted', '#94a3b8'); };

  /* Series hues in Zad order (Tailwind v4 hex, see source-map.md) */
  var HUES = ['#2b7fff', '#ff2056', '#ffb900', '#00bc7d', '#8e51ff', '#00d3f2', '#ff8904', '#ff6ac1'];
  var FLOW = { in: '#00bc7d', out: '#ff2056', net: '#00bcff' };

  function font(size, weight) { return { family: TOKEN('--z-font-family', 'Rubik'), size: size, weight: weight || 400 }; }
  function grad(ctx, color, a) {
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, hexA(color, a)); g.addColorStop(1, hexA(color, 0));
    return g;
  }
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* Quiet scales: muted 11px ticks (padding 8), dashed grid at 16% muted, no border line */
  function quietScale(stacked) {
    return {
      x: { stacked: !!stacked, grid: { display: false }, border: { display: false }, ticks: { color: MUTED(), font: font(11), padding: 8 } },
      y: { stacked: !!stacked, beginAtZero: true, border: { display: false }, grid: { color: hexA(MUTED(), .16) }, ticks: { color: MUTED(), font: font(11), padding: 8, maxTicksLimit: 5 } }
    };
  }
  function tooltip() {
    return {
      enabled: true, mode: 'index', intersect: false,
      backgroundColor: TOKEN('--z-surface-700', '#334155'), titleColor: '#fff', bodyColor: '#e2e8f0',
      titleFont: font(12, 600), bodyFont: font(12), padding: 10, cornerRadius: 8, displayColors: true, boxWidth: 8, boxHeight: 8, boxPadding: 4, caretSize: 5
    };
  }
  function interaction() { return { mode: 'index', intersect: false }; }
  function legend(off) { return { display: !off, position: 'bottom', labels: { color: MUTED(), font: font(11), usePointStyle: true, pointStyleWidth: 8, boxHeight: 8, padding: 16 } }; }
  function motion() {
    var reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduce
      ? { animation: { duration: 0 }, transitions: false }
      : { animation: { duration: 900, easing: 'easeOutQuart' }, transitions: { animation: { duration: 600 } }, responsive: true, maintainAspectRatio: false };
  }

  function fadeGradient(ctx, area, color, from, to) {
    var g = ctx.createLinearGradient(0, area.chartArea.top, 0, area.chartArea.bottom);
    g.addColorStop(0, hexA(color, from)); g.addColorStop(1, hexA(color, to));
    return g;
  }

  /* ---- Cash flow: in (emerald, 2.5, fill .35), out (rose, 2.5, fill .25), net (sky, dashed) ---- */
  function flow(ctx, data) {
    var net = data.net || data.in.map(function (v, i) { return v - data.out[i]; });
    return {
      type: 'line',
      data: { labels: data.labels, datasets: [
        { label: data.titles && data.titles.in || 'Money in', data: data.in, borderColor: FLOW.in, backgroundColor: FLOW.in, borderWidth: 2.5, fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, cubicInterpolationMode: 'monotone' },
        { label: data.titles && data.titles.out || 'Money out', data: data.out, borderColor: FLOW.out, backgroundColor: FLOW.out, borderWidth: 2.5, fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, cubicInterpolationMode: 'monotone' },
        { label: data.titles && data.titles.net || 'Net', data: net, borderColor: FLOW.net, borderWidth: 2, borderDash: [6, 5], fill: false, tension: .35, pointRadius: 0, pointHoverRadius: 4, cubicInterpolationMode: 'monotone' }
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, interaction: interaction(),
        plugins: { legend: legend(false), tooltip: tooltip() },
        scales: quietScale(false)
      },
      plugins: [{
        id: 'zad-flow-fill',
        beforeDatasetsDraw: function (chart) {
          var a = chart.chartArea;
          chart.data.datasets[0].backgroundColor = fadeGradient(ctx, a, FLOW.in, .35, 0);
          chart.data.datasets[1].backgroundColor = fadeGradient(ctx, a, FLOW.out, .25, 0);
        }
      }]
    };
  }

  /* ---- Doughnut: cutout 74%, no border, radius 8, spacing 3, hover offset 8 ---- */
  function donut(items, title) {
    return {
      type: 'doughnut',
      data: { labels: items.map(function (i) { return i.label; }), datasets: [{ data: items.map(function (i) { return i.value; }), backgroundColor: items.map(function (i) { return i.color || HUES[items.indexOf(i) % HUES.length]; }), borderWidth: 0, borderRadius: 8, spacing: 3, hoverOffset: 8 }] },
      options: { cutout: '74%', responsive: true, maintainAspectRatio: false, plugins: { legend: legend(false), tooltip: tooltip() }, animation: { animateRotate: true, duration: 900 } }
    };
  }

  /* ---- Bars: radius 6, max thickness 22, fade 1 -> .55, last bar 45% wider, previous muted @.35 ---- */
  function bars(data) {
    var n = data.values.length;
    return {
      type: 'bar',
      data: { labels: data.labels, datasets: [
        { label: data.label || 'Value', data: data.values, backgroundColor: function (c) { return hexA(data.color || FLOW.in, c.dataIndex === n - 1 ? 1 : 1 - (n - 1 - c.dataIndex) * .45 / Math.max(1, n - 1)); }, borderRadius: 6, maxBarThickness: 22, categoryPercentage: .7, barPercentage: .9 },
        data.previous ? { label: data.previousLabel || 'Previous', data: data.previous, backgroundColor: hexA(MUTED(), .35), borderRadius: 6, maxBarThickness: 22, categoryPercentage: .7, barPercentage: .9 } : null
      ].filter(Boolean) },
      options: { responsive: true, maintainAspectRatio: false, interaction: interaction(), plugins: { legend: legend(false), tooltip: tooltip() }, scales: quietScale(false) },
      plugins: [{ id: 'zad-bar-last', afterDatasetDraw: function () {} }]
    };
  }

  /* ---- Income comparison: sky bars, barPercentage .9 / categoryPercentage .7, previous muted @.28 ---- */
  function comparison(labels, current, previous) {
    return {
      type: 'bar',
      data: { labels: labels, datasets: [
        { label: 'This period', data: current, backgroundColor: FLOW.net, borderRadius: 6, barPercentage: .9, categoryPercentage: .7, maxBarThickness: 22 },
        { label: 'Previous', data: previous, backgroundColor: hexA(MUTED(), .28), borderRadius: 6, barPercentage: .9, categoryPercentage: .7, maxBarThickness: 22 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, interaction: interaction(), plugins: { legend: legend(false), tooltip: tooltip() }, scales: quietScale(false) }
    };
  }

  global.ZadChart = { flow: flow, donut: donut, bars: bars, comparison: comparison, HUES: HUES, FLOW: FLOW, quietScale: quietScale, tooltip: tooltip };
})(typeof window !== 'undefined' ? window : this);
