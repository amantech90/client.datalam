/**
 * Vega-Lite theme — Datalam Linear/Vercel-style minimal, light mode, indigo accent.
 * Replaces the default 'quartz' theme.
 */

export const DATALAM_PALETTE = [
  '#5e6ad2', // indigo (brand)
  '#26b5ce', // teal
  '#f2994a', // amber
  '#8b5cf6', // violet
  '#10b981', // emerald
  '#ef4444', // red
  '#eab308', // yellow
  '#64748b', // slate
];

export const DATALAM_SEQUENTIAL = [
  '#eef0fb',
  '#c9cef0',
  '#9aa3e3',
  '#5e6ad2',
  '#3b46a8',
];

export const VL_THEME = {
  background: 'transparent',
  padding: { top: 8, right: 12, bottom: 8, left: 12 },
  font: 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif',
  view: { stroke: 'transparent', continuousWidth: 400, continuousHeight: 240 },
  axis: {
    domain: false,
    ticks: false,
    labelColor: '#62666d',
    labelFontSize: 11,
    labelFontWeight: 400,
    labelPadding: 6,
    titleColor: '#4b4f73',
    titleFontSize: 11,
    titleFontWeight: 500,
    titlePadding: 10,
    grid: true,
    gridColor: '#e5e7f0',
    gridOpacity: 0.7,
    gridDash: [],
    tickCount: 4,
    labelFlush: true,
  },
  axisX: { grid: false, labelAngle: 0 },
  axisY: { titleAngle: 0, titleAlign: 'left', titleAnchor: 'start', titleY: -8, titleX: 0 },
  legend: {
    orient: 'top',
    direction: 'horizontal',
    symbolType: 'circle',
    symbolSize: 64,
    labelFontSize: 11,
    labelColor: '#4b4f73',
    titleColor: '#4b4f73',
    titleFontWeight: 500,
    offset: 4,
    rowPadding: 4,
  },
  range: {
    category: DATALAM_PALETTE,
    ordinal:  { scheme: DATALAM_SEQUENTIAL },
    ramp:     { scheme: DATALAM_SEQUENTIAL },
    heatmap:  { scheme: DATALAM_SEQUENTIAL },
  },
  line:  { stroke: '#5e6ad2', strokeWidth: 1.75, strokeCap: 'round', strokeJoin: 'round' },
  area:  { fill: '#5e6ad2', fillOpacity: 0.14, line: { stroke: '#5e6ad2', strokeWidth: 1.75 } },
  point: { filled: true, size: 36, stroke: 'white', strokeWidth: 1 },
  bar:   { fill: '#5e6ad2', cornerRadiusEnd: 3 },
  rule:  { stroke: '#9aa3e3', strokeDash: [3, 3] },
  text:  { font: 'Inter, ui-sans-serif, system-ui, sans-serif', fontSize: 11, fill: '#4b4f73' },
  title: { fontSize: 13, fontWeight: 600, color: '#0d0e1a', anchor: 'start', offset: 8 },
  numberFormat: ',.3~s',
};
