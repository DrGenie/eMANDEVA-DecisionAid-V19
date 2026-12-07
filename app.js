/* =======================================================================
   eMANDEVAL Future, version 5.0.0
   Vaccine mandate decision aid for Australia, France and Italy.

   Predicted public support comes from a class-share-weighted two-class
   latent class choice model, estimated separately for each country and
   outbreak situation. The coefficients below are unchanged from version
   4.4. Everything else (interface, valuation, outputs) was rebuilt in 5.0.
   ======================================================================= */
(function () {
'use strict';

const APP_VERSION = '5.0.0';
const APP_DATE = '7 December 2026';
const STUDY_MIN = 10;
const STUDY_MAX = 40;
const MAX_SAVED = 4;

/* -----------------------------------------------------------------------
   Two-class latent class model
   P(support) = sum_c pi_c * 1 / (1 + exp(ASC_NoMandate_c - V_policy_c))
   V_policy_c = b_ScopeAll*ScopeAll + b_ExemptMR*ExemptMR + b_ExemptMRP*ExemptMRP
              + b_Cov70*Cov70 + b_Cov90*Cov90 + b_Lives*LivesSaved
   Reference levels: high risk occupations, medical exemptions only,
   lift at 50 percent. The Policy A display constant is set to zero.
   ----------------------------------------------------------------------- */
const LC_MODELS = {
  "Australia": {
    "mild": { "classes": [
      { "label":"supporter", "share":0.74672, "ASC_NoMandate":-1.010, "ScopeAll":-0.193, "ExemptMR":-0.179, "ExemptMRP":-0.210, "Coverage70":0.101, "Coverage90":0.167, "LivesSaved":0.039 },
      { "label":"resister",  "share":0.25328, "ASC_NoMandate":2.948,  "ScopeAll":-0.266, "ExemptMR":0.108,  "ExemptMRP":0.153,  "Coverage70":-0.095,"Coverage90":-0.261,"LivesSaved":0.015 }
    ]},
    "severe": { "classes": [
      { "label":"resister",  "share":0.21857, "ASC_NoMandate":2.725,  "ScopeAll":-0.012, "ExemptMR":-0.094, "ExemptMRP":0.053,  "Coverage70":0.104, "Coverage90":0.055, "LivesSaved":0.010 },
      { "label":"supporter", "share":0.78143, "ASC_NoMandate":-0.792, "ScopeAll":0.116,  "ExemptMR":-0.152, "ExemptMRP":-0.233, "Coverage70":0.162, "Coverage90":0.241, "LivesSaved":0.045 }
    ]}
  },
  "France": {
    "mild": { "classes": [
      { "label":"supporter", "share":0.72384, "ASC_NoMandate":-0.627, "ScopeAll":-0.112, "ExemptMR":-0.161, "ExemptMRP":-0.149, "Coverage70":0.119, "Coverage90":0.186, "LivesSaved":0.034 },
      { "label":"resister",  "share":0.27616, "ASC_NoMandate":2.779,  "ScopeAll":-0.192, "ExemptMR":0.069,  "ExemptMRP":0.180,  "Coverage70":-0.024,"Coverage90":-0.025,"LivesSaved":0.009 }
    ]},
    "severe": { "classes": [
      { "label":"supporter", "share":0.77124, "ASC_NoMandate":-0.439, "ScopeAll":0.059,  "ExemptMR":-0.124, "ExemptMRP":-0.176, "Coverage70":0.149, "Coverage90":0.260, "LivesSaved":0.036 },
      { "label":"resister",  "share":0.22876, "ASC_NoMandate":2.565,  "ScopeAll":-0.234, "ExemptMR":-0.115, "ExemptMRP":-0.024, "Coverage70":0.148, "Coverage90":0.208, "LivesSaved":0.001 }
    ]}
  },
  "Italy": {
    "mild": { "classes": [
      { "label":"supporter", "share":0.71230, "ASC_NoMandate":-0.867, "ScopeAll":-0.177, "ExemptMR":-0.133, "ExemptMRP":-0.229, "Coverage70":0.132, "Coverage90":0.172, "LivesSaved":0.028 },
      { "label":"resister",  "share":0.28771, "ASC_NoMandate":2.716,  "ScopeAll":-0.256, "ExemptMR":-0.162, "ExemptMRP":0.033,  "Coverage70":-0.135,"Coverage90":-0.194,"LivesSaved":0.008 }
    ]},
    "severe": { "classes": [
      { "label":"supporter", "share":0.76117, "ASC_NoMandate":-0.633, "ScopeAll":0.170,  "ExemptMR":-0.120, "ExemptMRP":-0.224, "Coverage70":0.195, "Coverage90":0.354, "LivesSaved":0.033 },
      { "label":"resister",  "share":0.23883, "ASC_NoMandate":2.749,  "ScopeAll":-0.089, "ExemptMR":-0.169, "ExemptMRP":0.107,  "Coverage70":-0.074,"Coverage90":-0.029,"LivesSaved":0.003 }
    ]}
  }
};
const LC_COUNTRY = { AU:'Australia', FR:'France', IT:'Italy' };

/* -----------------------------------------------------------------------
   Valuation defaults, with sources (full references in methodology.html)
   ----------------------------------------------------------------------- */
const VALUES = {
  vsl: {
    AU: { v:5900000, src:'Office of Impact Analysis (2026), 2025 Australian dollars.' },
    FR: { v:3430000, src:'Quinet (2013), updated to 2018 euros by France Stratégie (2022).' },
    IT: { v:3600000, src:'No official Italian value. EU28 value in the Handbook on the External Costs of Transport (CE Delft, 2019), based on OECD (2012), 2016 euros.' }
  },
  vsly: {
    AU: { v:253000, src:'Office of Impact Analysis (2026), 2025 Australian dollars.' },
    FR: { v:131000, src:'Quinet (2013), updated to 2018 euros by France Stratégie (2022).' },
    IT: { v:70000,  src:'No official Italian value. European average value of a life year used by CE Delft (2020), 2015 to 2016 euros.' }
  }
};
const LY_PER_DEATH_DEFAULT = 16;     /* Pifarre i Arolas et al. (2021) */
/* Salje et al. (2020): 2.9% of infections hospitalised, 0.5% die, 19.0% of
   hospitalised patients enter ICU. 2.9/0.5 = 5.8 admissions per death;
   5.8 x 0.190 = 1.1 ICU admissions per death. */
const HOSP_PER_DEATH = 5.8;
const ICU_PER_DEATH = 1.1;

const COUNTRY_NAME = { AU:'Australia', FR:'France', IT:'Italy' };
const OUTBREAK_NAME = { mild:'mild or endemic', severe:'severe outbreak' };
const SCOPE_NAME = { highrisk:'high risk occupations only', all:'all occupations and public spaces' };
const EX_NAME = { medical:'medical reasons only', medrel:'medical or religious reasons', medrelpers:'medical, religious or personal belief' };
const COV_NAME = { '0.5':'50 percent vaccinated', '0.7':'70 percent vaccinated', '0.9':'90 percent vaccinated' };
const SCOPE_SHORT = { highrisk:'High risk occupations', all:'All occupations and public spaces' };
const EX_SHORT = { medical:'Medical only', medrel:'Medical or religious', medrelpers:'Medical, religious or personal belief' };
const METRIC_NAME = { vsl:'value of a statistical life', vsly:'life years gained' };
const COST_KEYS = ['it', 'comms', 'enf', 'comp', 'admin', 'other'];
const COST_NAME = { it:'Digital systems', comms:'Public information', enf:'Enforcement', comp:'Monitoring and compensation', admin:'Administration', other:'Other' };

const PRESETS = {
  balanced: { country:'AU', outbreak:'mild',   scope:'highrisk', exemptions:'medrel',     coverage:0.7, lives:25 },
  strict:   { country:'AU', outbreak:'severe', scope:'all',      exemptions:'medical',    coverage:0.9, lives:30 },
  lenient:  { country:'AU', outbreak:'mild',   scope:'highrisk', exemptions:'medrelpers', coverage:0.5, lives:18 }
};

function currencyFor(c) { return c === 'AU' ? 'AUD' : 'EUR'; }

/* =======================================================================
   Calculation engine
   ======================================================================= */
function computeSupportLC(cfg) {
  const model = LC_MODELS[LC_COUNTRY[cfg.country]][cfg.outbreak];
  const ScopeAll = cfg.scope === 'all' ? 1 : 0;
  const ExemptMR = cfg.exemptions === 'medrel' ? 1 : 0;
  const ExemptMRP = cfg.exemptions === 'medrelpers' ? 1 : 0;
  const cov = Number(cfg.coverage);
  const Coverage70 = cov === 0.7 ? 1 : 0;
  const Coverage90 = cov === 0.9 ? 1 : 0;
  const LivesSaved = Number(cfg.lives) || 0;
  let weighted = 0;
  const classBreakdown = [];
  model.classes.forEach(c => {
    const V = c.ScopeAll * ScopeAll + c.ExemptMR * ExemptMR + c.ExemptMRP * ExemptMRP +
              c.Coverage70 * Coverage70 + c.Coverage90 * Coverage90 + c.LivesSaved * LivesSaved;
    const p = 1 / (1 + Math.exp(c.ASC_NoMandate - V));
    weighted += c.share * p;
    classBreakdown.push({ label:c.label, share:c.share, support:p, weightedContribution:c.share * p });
  });
  /* Supporter class first, so charts and tables keep one order. */
  classBreakdown.sort((a, b) => (a.label === 'supporter' ? -1 : 1) - (b.label === 'supporter' ? -1 : 1));
  return { predictedSupport:weighted, predictedSupportPercent:weighted * 100, classBreakdown };
}
function supportOf(cfg) { return computeSupportLC(cfg).predictedSupport * 100; }

function perDeathValue(set) {
  return set.metric === 'vsly' ? set.value * set.lyPerDeath : set.value;
}
function computeDerived(s) {
  const cfg = s.config, set = s.settings;
  const pop = set.population || 0;
  const lives = Number(cfg.lives) || 0;
  const livesTotal = lives / 100000 * pop;
  const benefit = livesTotal * perDeathValue(set);
  const costTotal = s.costs ? COST_KEYS.reduce((a, k) => a + (s.costs[k] || 0), 0) : 0;
  const net = benefit - costTotal;
  const bcr = costTotal > 0 ? benefit / costTotal : null;
  const lc = computeSupportLC(cfg);
  return {
    lc, support:lc.predictedSupport, livesTotal, benefit, costTotal, net, bcr,
    hosp: livesTotal * HOSP_PER_DEATH,
    icu: livesTotal * ICU_PER_DEATH,
    extrapolated: lives < STUDY_MIN || lives > STUDY_MAX
  };
}

/* Support change from switching one feature, holding the rest fixed. */
const FEATURES = [
  { key:'scope', levels:['highrisk', 'all'], name:v => SCOPE_SHORT[v] },
  { key:'exemptions', levels:['medical', 'medrel', 'medrelpers'], name:v => 'Opt out: ' + EX_SHORT[v].toLowerCase() },
  { key:'coverage', levels:[0.5, 0.7, 0.9], name:v => 'Lift at ' + Math.round(v * 100) + '%' }
];
function computeDrivers(cfg) {
  const base = supportOf(cfg);
  const rows = [];
  FEATURES.forEach(f => {
    f.levels.forEach(l => {
      if (String(l) === String(cfg[f.key])) return;
      const alt = Object.assign({}, cfg, { [f.key]: l });
      const s = supportOf(alt);
      rows.push({ key:f.key, level:l, label:f.name(l), support:s, change:s - base, livesNeeded:livesToMatch(alt, base) });
    });
  });
  return rows;
}
/* Lives saved per 100,000 at which cfg reaches the target support (percent).
   Support rises with lives saved in every class, so bisection is safe. */
function livesToMatch(cfg, target) {
  const f = L => supportOf(Object.assign({}, cfg, { lives:L })) - target;
  let lo = -400, hi = 1000;
  if (f(lo) > 0 || f(hi) < 0) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}
function rankDesigns(cfg) {
  const out = [];
  FEATURES[0].levels.forEach(sc => FEATURES[1].levels.forEach(ex => FEATURES[2].levels.forEach(cv => {
    const c = Object.assign({}, cfg, { scope:sc, exemptions:ex, coverage:cv });
    out.push({ scope:sc, exemptions:ex, coverage:cv, support:supportOf(c),
      current: sc === cfg.scope && ex === cfg.exemptions && Number(cv) === Number(cfg.coverage) });
  })));
  out.sort((a, b) => b.support - a.support);
  return out;
}
function computeTornado(s) {
  const base = computeDerived(s);
  if (base.bcr == null) return [];
  const rows = [];
  const vary = (label, mut) => {
    const lo = computeDerived(mut(0.8)).bcr, hi = computeDerived(mut(1.2)).bcr;
    if (lo == null || hi == null) return;
    rows.push({ label, lo, hi, range:Math.abs(hi - lo) });
  };
  vary('Lives saved', f => Object.assign({}, s, { config:Object.assign({}, s.config, { lives:s.config.lives * f }) }));
  vary(s.settings.metric === 'vsly' ? 'Value of a life year' : 'Value of a statistical life',
    f => Object.assign({}, s, { settings:Object.assign({}, s.settings, { value:s.settings.value * f }) }));
  if (s.settings.metric === 'vsly')
    vary('Life years per death', f => Object.assign({}, s, { settings:Object.assign({}, s.settings, { lyPerDeath:s.settings.lyPerDeath * f }) }));
  COST_KEYS.forEach(k => {
    if (s.costs && s.costs[k] > 0)
      vary(COST_NAME[k] + ' cost', f => Object.assign({}, s, { costs:Object.assign({}, s.costs, { [k]:s.costs[k] * f }) }));
  });
  rows.sort((a, b) => b.range - a.range);
  return rows;
}

/* =======================================================================
   Formatting
   ======================================================================= */
function fmtInt(v) { return Math.round(v).toLocaleString('en-AU'); }
function fmtPct(v, d) { return (v == null || !isFinite(v)) ? 'n/a' : v.toFixed(d == null ? 0 : d) + '%'; }
function fmtPts(v) { const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(1); }
function money(v, cur) {
  if (v == null || !isFinite(v)) return 'n/a';
  const a = Math.abs(v), sign = v < 0 ? '−' : '';
  let s;
  if (a >= 1e9) s = (a / 1e9).toFixed(2) + ' billion';
  else if (a >= 1e6) s = (a / 1e6).toFixed(2) + ' million';
  else s = Math.round(a).toLocaleString('en-AU');
  return sign + cur + ' ' + s;
}
function fmtLives(v) { return v < 10 ? (Math.round(v * 10) / 10).toLocaleString('en-AU') : fmtInt(v); }
function inWords(p) {
  if (p >= 80) return 'about four in five people';
  if (p >= 72) return 'about three in four people';
  if (p >= 63) return 'about two in three people';
  if (p >= 55) return 'a clear majority of people';
  if (p >= 45) return 'about half of people';
  if (p >= 30) return 'about one in three people';
  return 'a minority of people';
}
function level(p) { return p >= 70 ? 'high' : p >= 50 ? 'moderate' : 'low'; }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* =======================================================================
   State
   ======================================================================= */
function defaultState() {
  return {
    config:   { country:'AU', outbreak:'mild', scope:'highrisk', exemptions:'medical', coverage:0.5, lives:25 },
    settings: { population:1000000, metric:'vsl', value:VALUES.vsl.AU.v, lyPerDeath:LY_PER_DEATH_DEFAULT, valuePerLife:VALUES.vsl.AU.v, currency:'AUD' },
    costs:    null,
    allowExtrap: false,
    derived:  null
  };
}
const state = Object.assign(defaultState(), { scenarios:[] });
const $ = id => document.getElementById(id);
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const charts = {};
const LS_WORK = 'emandeval_v5_work', LS_SAVED = 'emandeval_v5_saved', LS_PREF = 'emandeval_v5_prefs';

function radioVal(name) { const el = document.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : null; }
function setRadio(name, v) { const el = document.querySelector('input[name="' + name + '"][value="' + v + '"]'); if (el) el.checked = true; }
function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d; }

function readForm() {
  const c = state.config, s = state.settings;
  c.country = radioVal('country') || 'AU';
  c.outbreak = radioVal('outbreak') || 'mild';
  c.scope = radioVal('scope') || 'highrisk';
  c.exemptions = radioVal('exemptions') || 'medical';
  c.coverage = parseFloat(radioVal('coverage') || '0.5');
  state.allowExtrap = $('allow-extrap').checked;
  const lo = state.allowExtrap ? 0 : STUDY_MIN, hi = state.allowExtrap ? 100 : STUDY_MAX;
  c.lives = Math.min(hi, Math.max(lo, num($('lives').value, 25)));
  s.population = Math.max(0, num($('population').value, 1000000));
  s.metric = radioVal('metric') || 'vsl';
  s.value = Math.max(0, num($('value').value, 0));
  s.lyPerDeath = Math.max(0, num($('ly').value, LY_PER_DEATH_DEFAULT));
  s.currency = currencyFor(c.country);
  s.valuePerLife = perDeathValue(s);
  const costs = {};
  let any = false;
  COST_KEYS.forEach(k => { const v = Math.max(0, num($('c-' + k).value, 0)); costs[k] = v; if (v > 0) any = true; });
  state.costs = any ? costs : null;
}
function writeForm(snap) {
  const c = snap.config, s = snap.settings;
  setRadio('country', c.country); setRadio('outbreak', c.outbreak); setRadio('scope', c.scope);
  setRadio('exemptions', c.exemptions); setRadio('coverage', String(c.coverage));
  $('allow-extrap').checked = !!snap.allowExtrap;
  setSliderRange();
  $('lives').value = c.lives;
  $('population').value = s.population;
  setRadio('metric', s.metric);
  $('value').value = s.value;
  $('ly').value = s.lyPerDeath;
  COST_KEYS.forEach(k => { $('c-' + k).value = snap.costs ? (snap.costs[k] || 0) : 0; });
}
function snapshot() {
  return JSON.parse(JSON.stringify({ config:state.config, settings:state.settings, costs:state.costs, allowExtrap:state.allowExtrap }));
}
function setSliderRange() {
  const on = $('allow-extrap').checked;
  const sl = $('lives');
  sl.min = on ? 0 : STUDY_MIN; sl.max = on ? 100 : STUDY_MAX;
  const v = num(sl.value, 25);
  if (!on) sl.value = Math.min(STUDY_MAX, Math.max(STUDY_MIN, v));
  $('lives-range-note').textContent = on ? 'Values outside that range are flagged.' : '';
}

/* =======================================================================
   Update cycle
   ======================================================================= */
let updateTimer = null;
function scheduleUpdate() {
  clearTimeout(updateTimer);
  updateTimer = setTimeout(update, 80);
}
function update() {
  readForm();
  state.derived = computeDerived(state);
  renderAll();
  saveWork();
  announce();
}
function renderAll() {
  renderControls();
  renderHeadline();
  renderFigures();
  renderSummary();
  renderDrivers();
  renderOpenFolds();
}

function renderControls() {
  const c = state.config, s = state.settings, cur = s.currency;
  $('lives-out').textContent = c.lives;
  $('lives').setAttribute('aria-valuetext', c.lives + ' lives per 100,000');
  document.querySelectorAll('.cur').forEach(el => { el.textContent = cur; });
  $('value-unit').textContent = cur;
  const isLy = s.metric === 'vsly';
  $('value-label').textContent = isLy ? 'Value of a life year' : 'Value of a statistical life';
  $('ly-field').hidden = !isLy;
  const def = VALUES[s.metric][c.country];
  $('value-source').textContent = 'Default ' + money(def.v, cur) + '. ' + def.src;
  $('value-default').hidden = Math.round(s.value) === def.v;
  const ct = state.costs ? COST_KEYS.reduce((a, k) => a + state.costs[k], 0) : 0;
  $('cost-total').textContent = ct > 0 ? money(ct, cur) : 'not entered';
}

function renderHeadline() {
  const d = state.derived, c = state.config;
  const sp = d.support * 100;
  $('context-line').textContent = COUNTRY_NAME[c.country] + ', ' + OUTBREAK_NAME[c.outbreak];
  $('support-num').textContent = sp.toFixed(0);
  $('mb-support').textContent = sp.toFixed(0) + '%';
  $('support-bar').style.width = Math.max(0, Math.min(100, sp)) + '%';
  $('support-text').textContent = 'Predicted ' + level(sp) + ' support: ' + inWords(sp) +
    ' would choose this mandate over no mandate. The mark shows 50%.';
  const ex = $('extrap');
  if (d.extrapolated) {
    ex.hidden = false;
    ex.textContent = 'Lives saved (' + c.lives + ' per 100,000) is outside the survey range of ' + STUDY_MIN + ' to ' + STUDY_MAX +
      '. The support estimate and the benefits are extrapolations. Treat them with care.';
  } else ex.hidden = true;
}

function renderFigures() {
  const d = state.derived, cur = state.settings.currency;
  $('f-lives').textContent = fmtLives(d.livesTotal);
  $('f-benefit').textContent = money(d.benefit, cur);
  const has = d.costTotal > 0;
  $('f-cost').textContent = has ? money(d.costTotal, cur) : 'Not entered';
  $('f-net').textContent = has ? money(d.net, cur) : 'Needs costs';
  $('f-bcr').textContent = has ? d.bcr.toFixed(2) : 'Needs costs';
  $('m-hosp').textContent = fmtInt(d.hosp);
  $('m-icu').textContent = fmtInt(d.icu);
}

function summaryText(s, d) {
  const c = s.config, cur = s.settings.currency, sp = d.support * 100;
  let t = 'In ' + COUNTRY_NAME[c.country] + ' during a ' + OUTBREAK_NAME[c.outbreak] + ' situation, a mandate for ' +
    SCOPE_NAME[c.scope] + ', with exemptions for ' + EX_NAME[c.exemptions] + ', lifted at ' + COV_NAME[String(c.coverage)] +
    ', has predicted support of ' + sp.toFixed(0) + '%. ';
  t += 'If it saves ' + c.lives + ' lives per 100,000, that is about ' + fmtLives(d.livesTotal) + ' lives among ' +
    fmtInt(s.settings.population) + ' people, valued at ' + money(d.benefit, cur) + ' using the ' + METRIC_NAME[s.settings.metric] + '. ';
  if (d.bcr == null) t += 'Enter costs to compare this value with the cost.';
  else if (d.bcr >= 1) t += 'The value of lives saved is ' + d.bcr.toFixed(2) + ' times the cost you entered.';
  else t += 'The value of lives saved is less than the cost you entered (ratio ' + d.bcr.toFixed(2) + ').';
  if (d.extrapolated) t += ' Lives saved is outside the survey range, so these figures are extrapolations.';
  return t;
}
function renderSummary() { $('summary-text').textContent = summaryText(state, state.derived); }

/* =======================================================================
   Charts
   ======================================================================= */
const C = { main:'#1F3A5F', neg:'#A4472D', grey:'#8C96A0', light:'#C9D2DC', ink:'#1B2229', grid:'rgba(27,34,41,0.08)' };
function themeColors() {
  if (document.body.classList.contains('hc')) return { main:'#000000', neg:'#000000', grey:'#555555', light:'#999999', ink:'#000000', grid:'rgba(0,0,0,0.25)' };
  return C;
}
const valueLabels = {
  id:'valueLabels',
  afterDatasetsDraw(chart) {
    /* Read the raw options: Chart.js would call the formatter as a scriptable option. */
    const raw0 = chart.config && chart.config.options && chart.config.options.plugins;
    const o = raw0 && raw0.valueLabels;
    if (!o || !o.display) return;
    const ctx = chart.ctx;
    ctx.save();
    ctx.font = '600 12px "Source Sans 3", system-ui, sans-serif';
    ctx.fillStyle = themeColors().ink;
    chart.data.datasets.forEach((ds, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((el, i) => {
        const raw = ds.data[i];
        if (raw == null) return;
        const v = Array.isArray(raw) ? raw[1] : raw;
        const text = o.formatter ? o.formatter(raw, i, di) : String(v);
        if (!text) return;
        if (chart.options.indexAxis === 'y') {
          ctx.textBaseline = 'middle';
          if (!Array.isArray(raw) && v < 0) { ctx.textAlign = 'right'; ctx.fillText(text, el.x - 5, el.y); }
          else { ctx.textAlign = 'left'; ctx.fillText(text, el.x + 5, el.y); }
        } else {
          ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(text, el.x, Math.min(el.y, el.base) - 3);
        }
      });
    });
    ctx.restore();
  }
};
if (window.Chart) {
  Chart.register(valueLabels);
  Chart.defaults.font.family = '"Source Sans 3", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
}
function baseOpts(extra) {
  const t = themeColors();
  const o = {
    responsive:true, maintainAspectRatio:false,
    animation: reduceMotion ? false : { duration:250 },
    plugins:{ legend:{ display:false }, valueLabels:{ display:true }, tooltip:{ enabled:true } },
    scales:{
      x:{ grid:{ color:t.grid }, ticks:{ color:t.ink }, border:{ display:false } },
      y:{ grid:{ color:t.grid }, ticks:{ color:t.ink }, border:{ display:false } }
    }
  };
  return deepMerge(o, extra || {});
}
function deepMerge(a, b) {
  Object.keys(b).forEach(k => {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]);
    else a[k] = b[k];
  });
  return a;
}
function drawChart(key, canvasId, config) {
  if (!window.Chart) return;
  const cv = $(canvasId);
  if (!cv) return;
  if (charts[key]) { charts[key].destroy(); charts[key] = null; }
  charts[key] = new Chart(cv, config);
}
function fillTable(id, rows) {
  const tb = $(id).querySelector('tbody');
  tb.innerHTML = rows.map(r => '<tr>' + r.map((c, i) => i === 0 ? '<th scope="row">' + esc(c) + '</th>' : '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
}
const chartData = {};   /* for CSV downloads: { key: { header:[], rows:[] } } */

function renderDrivers() {
  const rows = computeDrivers(state.config);
  const cur = state.derived.support * 100;
  const L = state.config.lives;
  const t = themeColors();
  chartData.drivers = { header:['Change', 'Support (%)', 'Change (points)', 'Lives per 100,000 needed to keep support unchanged'],
    rows:rows.map(r => [r.label, r.support.toFixed(1), (r.change).toFixed(1), r.livesNeeded == null ? 'not reachable' : r.livesNeeded.toFixed(1)]) };
  fillTable('tbl-drivers', chartData.drivers.rows);
  drawChart('drivers', 'chart-drivers', {
    type:'bar',
    data:{ labels:rows.map(r => r.label), datasets:[{ data:rows.map(r => +r.change.toFixed(2)),
      backgroundColor:rows.map(r => r.change >= 0 ? t.main : t.neg), borderRadius:2, barThickness:18 }] },
    options:baseOpts({
      indexAxis:'y',
      layout:{ padding:{ left:6, right:40 } },
      plugins:{ valueLabels:{ formatter:r => fmtPts(r) },
        tooltip:{ callbacks:{ label:c => fmtPts(c.raw) + ' points, support ' + rows[c.dataIndex].support.toFixed(1) + '%' } } },
      scales:{ x:{ title:{ display:true, text:'Change in support (percentage points)' },
        suggestedMin:-Math.max(4, ...rows.map(r => Math.abs(r.change))) - 1,
        suggestedMax:Math.max(4, ...rows.map(r => Math.abs(r.change))) + 1 },
        y:{ grid:{ display:false } } }
    })
  });
  $('chart-drivers').setAttribute('aria-label', 'Change in support if one feature changes: ' +
    rows.map(r => r.label + ' ' + fmtPts(r.change) + ' points').join('; ') + '.');

  /* Trade-off table */
  const tb = $('tbl-tradeoff').querySelector('tbody');
  tb.innerHTML = rows.map(r => {
    let need, diff;
    if (r.livesNeeded == null) { need = 'Not reachable'; diff = 'The change cannot be offset by lives saved'; }
    else {
      const out = r.livesNeeded < STUDY_MIN || r.livesNeeded > STUDY_MAX;
      need = r.livesNeeded.toFixed(1) + (out ? ' (outside survey range)' : '');
      const dd = r.livesNeeded - L;
      diff = Math.abs(dd) < 0.05 ? 'No change' : (dd > 0 ? dd.toFixed(1) + ' more' : Math.abs(dd).toFixed(1) + ' fewer');
    }
    return '<tr><th scope="row">' + esc(r.label) + '</th><td>' + esc(need) + '</td><td>' + esc(diff) + '</td></tr>';
  }).join('');
}

function renderRank() {
  const c = state.config;
  const rows = rankDesigns(c);
  document.querySelectorAll('.ctx-inline').forEach(el => { el.textContent = COUNTRY_NAME[c.country] + ', ' + OUTBREAK_NAME[c.outbreak]; });
  document.querySelectorAll('.lives-inline').forEach(el => { el.textContent = c.lives; });
  const showAll = $('rank-more').getAttribute('aria-expanded') === 'true';
  const tb = $('tbl-rank').querySelector('tbody');
  tb.innerHTML = rows.map((r, i) => {
    const hide = !showAll && i >= 5 && !r.current;
    return '<tr' + (r.current ? ' class="is-current"' : '') + (hide ? ' hidden' : '') + '>' +
      '<th scope="row">' + (i + 1) + '</th><td>' + esc(SCOPE_SHORT[r.scope]) + '</td><td>' + esc(EX_SHORT[r.exemptions]) +
      '</td><td>' + Math.round(r.coverage * 100) + '%</td><td>' + r.support.toFixed(1) + '</td><td>' +
      (r.current ? '<span class="tag">Your design</span>' :
        '<button type="button" class="link-btn" data-use="' + r.scope + '|' + r.exemptions + '|' + r.coverage + '">Use this</button>') +
      '</td></tr>';
  }).join('');
  $('rank-more').textContent = showAll ? 'Show top 5' : 'Show all 18';
}

function renderCurve() {
  const c = state.config;
  const lo = state.allowExtrap ? 0 : STUDY_MIN, hi = state.allowExtrap ? 100 : STUDY_MAX;
  const step = state.allowExtrap ? 5 : 1;
  const xs = [];
  for (let L = lo; L <= hi; L += step) xs.push(L);
  if (xs.indexOf(c.lives) === -1) { xs.push(c.lives); xs.sort((a, b) => a - b); }
  const ys = xs.map(L => supportOf(Object.assign({}, c, { lives:L })));
  const t = themeColors();
  chartData.curve = { header:['Lives per 100,000', 'Support (%)'], rows:xs.map((x, i) => [String(x), ys[i].toFixed(1)]) };
  fillTable('tbl-curve', chartData.curve.rows);
  drawChart('curve', 'chart-curve', {
    type:'line',
    data:{ labels:xs, datasets:[{ data:ys, borderColor:t.main, borderWidth:2, tension:0,
      pointRadius:xs.map(x => x === c.lives ? 5 : 0), pointBackgroundColor:t.main, fill:false }] },
    options:baseOpts({
      plugins:{ valueLabels:{ display:false }, tooltip:{ callbacks:{ title:i => i[0].label + ' lives per 100,000', label:i => i.raw.toFixed(1) + '% support' } } },
      scales:{ x:{ title:{ display:true, text:'Lives saved per 100,000' }, ticks:{ maxTicksLimit:8 } },
        y:{ title:{ display:true, text:'Predicted support (%)' }, suggestedMin:Math.floor(Math.min(...ys) - 3), suggestedMax:Math.ceil(Math.max(...ys) + 3) } }
    })
  });
  $('chart-curve').setAttribute('aria-label', 'Predicted support rises from ' + ys[0].toFixed(0) + '% at ' + xs[0] +
    ' to ' + ys[ys.length - 1].toFixed(0) + '% at ' + xs[xs.length - 1] + ' lives saved per 100,000.');
}

function renderCountry() {
  const c = state.config;
  const t = themeColors();
  const codes = ['AU', 'FR', 'IT'];
  const mild = codes.map(k => supportOf(Object.assign({}, c, { country:k, outbreak:'mild' })));
  const sev = codes.map(k => supportOf(Object.assign({}, c, { country:k, outbreak:'severe' })));
  chartData.country = { header:['Country', 'Mild or endemic (%)', 'Severe outbreak (%)'], rows:codes.map((k, i) => [COUNTRY_NAME[k], mild[i].toFixed(1), sev[i].toFixed(1)]) };
  fillTable('tbl-country', chartData.country.rows);
  drawChart('country', 'chart-country', {
    type:'bar',
    data:{ labels:codes.map(k => COUNTRY_NAME[k]), datasets:[
      { label:'Mild or endemic', data:mild, backgroundColor:t.light, borderColor:t.main, borderWidth:1, borderRadius:2 },
      { label:'Severe outbreak', data:sev, backgroundColor:t.main, borderRadius:2 }] },
    options:baseOpts({
      plugins:{ legend:{ display:true, position:'bottom', labels:{ color:t.ink, boxWidth:12 } },
        valueLabels:{ formatter:r => r.toFixed(0) + '%' },
        tooltip:{ callbacks:{ label:i => i.dataset.label + ': ' + i.raw.toFixed(1) + '%' } } },
      scales:{ y:{ min:0, max:100, title:{ display:true, text:'Predicted support (%)' } }, x:{ grid:{ display:false } } }
    })
  });
}

function renderClasses() {
  const lc = state.derived.lc;
  const t = themeColors();
  const name = l => l === 'supporter' ? 'Supporters' : 'Resisters';
  const labels = lc.classBreakdown.map(k => name(k.label) + ' (' + (k.share * 100).toFixed(0) + '% of people)').concat(['Everyone (weighted)']);
  const vals = lc.classBreakdown.map(k => k.support * 100).concat([lc.predictedSupport * 100]);
  chartData.classes = { header:['Group', 'Share of people (%)', 'Support in group (%)', 'Contribution to overall (points)'],
    rows:lc.classBreakdown.map(k => [name(k.label), (k.share * 100).toFixed(1), (k.support * 100).toFixed(1), (k.weightedContribution * 100).toFixed(1)])
      .concat([['Everyone', '100.0', (lc.predictedSupport * 100).toFixed(1), (lc.predictedSupport * 100).toFixed(1)]]) };
  fillTable('tbl-classes', chartData.classes.rows);
  drawChart('classes', 'chart-classes', {
    type:'bar',
    data:{ labels, datasets:[{ data:vals, backgroundColor:[t.main, t.grey, t.ink], borderRadius:2, barThickness:18 }] },
    options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:40 } },
      plugins:{ valueLabels:{ formatter:r => r.toFixed(0) + '%' } },
      scales:{ x:{ min:0, max:100, title:{ display:true, text:'Predicted support (%)' } }, y:{ grid:{ display:false } } } })
  });
}

function renderValueForMoney() {
  const d = state.derived, cur = state.settings.currency;
  const has = d.costTotal > 0;
  $('vfm-empty').hidden = has;
  $('vfm-body').hidden = !has;
  if (!has) return;
  const t = themeColors();
  const vals = [d.benefit, d.costTotal, d.net];
  chartData.bc = { header:['Item', 'Value (' + cur + ')'], rows:[['Value of lives saved', Math.round(d.benefit)], ['Total cost', Math.round(d.costTotal)], ['Net benefit', Math.round(d.net)]] };
  drawChart('bc', 'chart-bc', {
    type:'bar',
    data:{ labels:['Value of lives saved', 'Total cost', 'Net benefit'], datasets:[{ data:vals, backgroundColor:[t.main, t.grey, d.net >= 0 ? t.main : t.neg], borderRadius:2, barThickness:18 }] },
    options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:90, left:10 } },
      plugins:{ valueLabels:{ formatter:r => money(r, cur) }, tooltip:{ callbacks:{ label:i => money(i.raw, cur) } } },
      scales:{ x:{ title:{ display:true, text:cur + (Math.max(...vals.map(Math.abs)) >= 1e9 ? ' billion' : ' million') },
        ticks:{ callback:v => { const big = Math.max(...vals.map(Math.abs)) >= 1e9; return (v / (big ? 1e9 : 1e6)).toLocaleString('en-AU', { maximumFractionDigits:2 }); } } },
        y:{ grid:{ display:false } } } })
  });
  const tor = computeTornado(state);
  chartData.tornado = { header:['Input', 'Ratio at minus 20%', 'Ratio at plus 20%'], rows:tor.map(r => [r.label, r.lo.toFixed(2), r.hi.toFixed(2)]) };
  fillTable('tbl-tornado', chartData.tornado.rows);
  drawChart('tornado', 'chart-tornado', {
    type:'bar',
    data:{ labels:tor.map(r => r.label), datasets:[{ data:tor.map(r => [Math.min(r.lo, r.hi), Math.max(r.lo, r.hi)]), backgroundColor:t.main, borderRadius:2, barThickness:16 }] },
    options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:40 } },
      plugins:{ valueLabels:{ formatter:r => r[0].toFixed(2) + ' to ' + r[1].toFixed(2) },
        tooltip:{ callbacks:{ label:i => 'Ratio from ' + i.raw[0].toFixed(2) + ' to ' + i.raw[1].toFixed(2) } } },
      scales:{ x:{ beginAtZero:false, title:{ display:true, text:'Benefit to cost ratio (current ' + d.bcr.toFixed(2) + ')' } }, y:{ grid:{ display:false } } } })
  });
  const lo = computeDerived(Object.assign({}, state, { config:Object.assign({}, state.config, { lives:STUDY_MIN }) })).bcr;
  const hi = computeDerived(Object.assign({}, state, { config:Object.assign({}, state.config, { lives:STUDY_MAX }) })).bcr;
  $('bcr-range').textContent = 'Across the survey range of ' + STUDY_MIN + ' to ' + STUDY_MAX + ' lives saved per 100,000, the ratio runs from ' +
    lo.toFixed(2) + ' to ' + hi.toFixed(2) + '.';
}

/* Folded sections draw only when open, so charts get a real size. */
const FOLD_RENDER = { 'fold-rank':renderRank, 'fold-curve':renderCurve, 'fold-country':renderCountry, 'fold-class':renderClasses, 'fold-value-money':renderValueForMoney };
function renderOpenFolds() {
  Object.keys(FOLD_RENDER).forEach(id => { if ($(id).open) FOLD_RENDER[id](); });
}

/* =======================================================================
   Chart downloads
   ======================================================================= */
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function csvCell(v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function toCSV(header, rows) { return [header].concat(rows).map(r => r.map(csvCell).join(',')).join('\r\n'); }
function stamp() { const d = new Date(); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); }
function chartDownload(key, act) {
  if (act === 'csv') {
    const cd = chartData[key];
    if (!cd) return;
    downloadBlob(new Blob(['﻿' + toCSV(cd.header, cd.rows)], { type:'text/csv;charset=utf-8' }), 'emandeval-' + key + '-' + stamp() + '.csv');
  } else if (act === 'png') {
    const ch = charts[key];
    if (!ch) return;
    const src = ch.canvas;
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    out.toBlob(b => downloadBlob(b, 'emandeval-' + key + '-' + stamp() + '.png'));
  }
}

/* =======================================================================
   Saved options and comparison
   ======================================================================= */
function optionName(snap) {
  const c = snap.config;
  return COUNTRY_NAME[c.country] + ', ' + (c.outbreak === 'mild' ? 'mild' : 'severe') + ', ' +
    (c.scope === 'all' ? 'everyone' : 'high risk') + ', ' + EX_SHORT[c.exemptions].toLowerCase() + ', ' + Math.round(c.coverage * 100) + '%';
}
function saveOption() {
  if (state.scenarios.length >= MAX_SAVED) { toast('You can save up to ' + MAX_SAVED + ' options. Delete one first.', 'warn'); return; }
  const snap = snapshot();
  snap.name = 'Option ' + (state.scenarios.length + 1);
  snap.derived = computeDerived(snap);
  state.scenarios.push(snap);
  persistSaved();
  renderCompare();
  toast(snap.name + ' saved. See Compare and export.', 'good');
}
function refreshSavedDerived() {
  state.scenarios.forEach(s => { s.derived = computeDerived(s); });
}
function diffText(v, base, fmt) {
  if (base == null || v == null) return '';
  const d = v - base;
  if (Math.abs(d) < 1e-9) return '';
  return ' (' + (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + ')';
}
function renderCompare() {
  const n = state.scenarios.length;
  $('compare-empty').hidden = n > 0;
  $('compare-body').hidden = n === 0;
  if (!n) return;
  refreshSavedDerived();
  const S = state.scenarios;
  const b = S[0], bd = b.derived;
  const head = '<tr><th scope="col">Feature</th>' + S.map((s, i) =>
    '<th scope="col"><input class="opt-name" type="text" value="' + esc(s.name) + '" data-i="' + i + '" aria-label="Name of option ' + (i + 1) + '" maxlength="40" />' +
    '<span class="opt-acts"><button type="button" class="link-btn" data-load="' + i + '">Load</button> <button type="button" class="link-btn" data-del="' + i + '">Delete</button></span></th>').join('') + '</tr>';
  const row = (label, fn) => '<tr><th scope="row">' + esc(label) + '</th>' + S.map((s, i) => '<td>' + fn(s, i) + '</td>').join('') + '</tr>';
  const sameCur = S.every(s => s.settings.currency === b.settings.currency);
  let body = '';
  body += row('Country', s => esc(COUNTRY_NAME[s.config.country]));
  body += row('Outbreak', s => esc(OUTBREAK_NAME[s.config.outbreak]));
  body += row('Applies to', s => esc(SCOPE_SHORT[s.config.scope]));
  body += row('Opt out', s => esc(EX_SHORT[s.config.exemptions]));
  body += row('Lift at', s => Math.round(s.config.coverage * 100) + '%');
  body += row('Lives saved per 100,000', s => esc(s.config.lives + (s.derived.extrapolated ? ' (outside survey range)' : '')));
  body += row('Predicted support', (s, i) => '<strong>' + fmtPct(s.derived.support * 100, 1) + '</strong>' + (i ? esc(diffText(s.derived.support * 100, bd.support * 100, v => v.toFixed(1) + ' points')) : ''));
  body += row('Lives saved', (s, i) => esc(fmtLives(s.derived.livesTotal) + (i ? diffText(s.derived.livesTotal, bd.livesTotal, fmtLives) : '')));
  body += row('Value of lives saved', (s, i) => esc(money(s.derived.benefit, s.settings.currency) + (i && sameCur ? diffText(s.derived.benefit, bd.benefit, v => money(v, s.settings.currency)) : '')));
  body += row('Total cost', s => esc(s.derived.costTotal > 0 ? money(s.derived.costTotal, s.settings.currency) : 'Not entered'));
  body += row('Net benefit', s => esc(s.derived.costTotal > 0 ? money(s.derived.net, s.settings.currency) : 'Needs costs'));
  body += row('Benefit to cost ratio', (s, i) => esc(s.derived.bcr != null ? s.derived.bcr.toFixed(2) + (i && bd.bcr != null ? diffText(s.derived.bcr, bd.bcr, v => v.toFixed(2)) : '') : 'Needs costs'));
  $('compare-table').querySelector('thead').innerHTML = head;
  $('compare-table').querySelector('tbody').innerHTML = body;
}
function deleteOption(i) {
  state.scenarios.splice(i, 1);
  persistSaved(); renderCompare();
  toast('Option deleted.', 'good');
}
function loadOption(i) {
  const s = state.scenarios[i];
  writeForm(s); update();
  toast(s.name + ' loaded into the design.', 'good');
  safeScroll($('results'));
}

/* =======================================================================
   Exports: CSV, Word brief, printed brief, JSON
   ======================================================================= */
function exportRows() {
  return state.scenarios.length ? state.scenarios : [Object.assign(snapshot(), { name:'Current design', derived:state.derived })];
}
function exportCSV() {
  const rows = exportRows();
  const header = ['option', 'country', 'outbreak', 'applies_to', 'opt_out', 'lift_at_percent', 'lives_per_100k', 'outside_survey_range',
    'predicted_support_percent', 'supporter_share', 'supporter_support', 'resister_share', 'resister_support',
    'population', 'lives_saved', 'valuation', 'value_input', 'life_years_per_death', 'currency',
    'value_of_lives_saved', 'total_cost', 'net_benefit', 'benefit_cost_ratio', 'hospital_admissions_avoided', 'icu_admissions_avoided', 'tool_version'];
  const out = rows.map(s => {
    const d = computeDerived(s), c = s.config, st = s.settings;
    const sup = d.lc.classBreakdown.find(k => k.label === 'supporter'), res = d.lc.classBreakdown.find(k => k.label === 'resister');
    return [s.name, COUNTRY_NAME[c.country], OUTBREAK_NAME[c.outbreak], SCOPE_NAME[c.scope], EX_NAME[c.exemptions], Math.round(c.coverage * 100),
      c.lives, d.extrapolated ? 'yes' : 'no', (d.support * 100).toFixed(2), sup.share.toFixed(5), (sup.support * 100).toFixed(2),
      res.share.toFixed(5), (res.support * 100).toFixed(2), st.population, d.livesTotal.toFixed(2), METRIC_NAME[st.metric], st.value,
      st.metric === 'vsly' ? st.lyPerDeath : '', st.currency, Math.round(d.benefit), d.costTotal > 0 ? Math.round(d.costTotal) : '',
      d.costTotal > 0 ? Math.round(d.net) : '', d.bcr != null ? d.bcr.toFixed(3) : '', Math.round(d.hosp), Math.round(d.icu), APP_VERSION];
  });
  downloadBlob(new Blob(['﻿' + toCSV(header, out)], { type:'text/csv;charset=utf-8' }), 'emandeval-options-' + stamp() + '.csv');
  toast('Spreadsheet downloaded.', 'good');
}

/* Brief content, shared by the Word and print versions */
function briefContent() {
  const rows = exportRows();
  const today = new Date().toLocaleDateString('en-AU', { day:'numeric', month:'long', year:'numeric' });
  const blocks = [];
  blocks.push({ type:'title', text:'Vaccine mandate options: summary brief' });
  blocks.push({ type:'small', text:'Prepared with eMANDEVAL Future, version ' + APP_VERSION + ', on ' + today + '. ' + toolUrl() });
  blocks.push({ type:'h1', text:'Key points' });
  rows.forEach(s => {
    const d = computeDerived(s);
    blocks.push({ type:'bullet', runs:[{ text:s.name + ': ', bold:true }, { text:summaryText(s, d) }] });
  });
  blocks.push({ type:'h1', text:'Options compared' });
  const tbl = [['', ...rows.map(s => s.name)]];
  const add = (lab, fn) => tbl.push([lab, ...rows.map(s => fn(s, computeDerived(s)))]);
  add('Country', s => COUNTRY_NAME[s.config.country]);
  add('Outbreak', s => OUTBREAK_NAME[s.config.outbreak]);
  add('Applies to', s => SCOPE_SHORT[s.config.scope]);
  add('Opt out', s => EX_SHORT[s.config.exemptions]);
  add('Lift at', s => Math.round(s.config.coverage * 100) + '%');
  add('Lives saved per 100,000', s => s.config.lives + ((s.config.lives < STUDY_MIN || s.config.lives > STUDY_MAX) ? ' (outside survey range)' : ''));
  add('Predicted support', (s, d) => (d.support * 100).toFixed(1) + '%');
  add('People covered', s => fmtInt(s.settings.population));
  add('Lives saved', (s, d) => fmtLives(d.livesTotal));
  add('Valuation', s => s.settings.metric === 'vsly' ? 'Life years (' + s.settings.lyPerDeath + ' per death, ' + money(s.settings.value, s.settings.currency) + ' per year)' : 'VSL ' + money(s.settings.value, s.settings.currency));
  add('Value of lives saved', (s, d) => money(d.benefit, s.settings.currency));
  add('Total cost', (s, d) => d.costTotal > 0 ? money(d.costTotal, s.settings.currency) : 'Not entered');
  add('Net benefit', (s, d) => d.costTotal > 0 ? money(d.net, s.settings.currency) : 'Needs costs');
  add('Benefit to cost ratio', (s, d) => d.bcr != null ? d.bcr.toFixed(2) : 'Needs costs');
  blocks.push({ type:'table', rows:tbl });
  const notes = ($('brief-notes').value || '').trim();
  if (notes) {
    blocks.push({ type:'h1', text:'Notes' });
    notes.split(/\n{2,}/).forEach(p => blocks.push({ type:'p', text:p.trim() }));
  }
  blocks.push({ type:'h1', text:'How to read these figures' });
  [
    'Predicted support is the share of adults who would choose the mandate over no mandate in a discrete choice survey. It comes from a two-class latent class model for each country and outbreak situation. It is not a forecast of vaccination, compliance or votes.',
    'Lives saved is an assumption set by the user, not a model output. The survey tested 10 to 40 lives saved per 100,000. Values outside that range are extrapolations.',
    'Costs are user inputs for the period the mandate is in place. No discounting is applied.',
    'The tool does not assess whether a mandate is lawful, fair or appropriate. Those questions need separate advice.'
  ].forEach(t => blocks.push({ type:'bullet', text:t }));
  blocks.push({ type:'h2', text:'Sources for default values' });
  [
    'Office of Impact Analysis (2026). Value of statistical life: guidance note. Department of the Prime Minister and Cabinet, Canberra.',
    'Quinet, E. (2013). L’évaluation socio-économique des investissements publics. Commissariat général à la stratégie et à la prospective, Paris. Values in 2018 euros from France Stratégie (2022), Évaluation socio-économique des effets santé des projets d’investissement public.',
    'van Essen, H. et al. (2019). Handbook on the external costs of transport, version 2019. CE Delft for the European Commission, DG MOVE.',
    'CE Delft (2020). Health costs of air pollution in European cities and the linkage with transport. CE Delft for the European Public Health Alliance, Delft.',
    'Pifarré i Arolas, H. et al. (2021). Years of life lost to COVID-19 in 81 countries. Scientific Reports 11, 3504.',
    'Salje, H. et al. (2020). Estimating the burden of SARS-CoV-2 in France. Science 369(6500), 208-211.'
  ].forEach(t => blocks.push({ type:'small', text:t }));
  return blocks;
}
function exportDocx() {
  try {
    const bytes = window.DocxLite.buildDocx(briefContent(), { title:'Vaccine mandate options: summary brief', author:'eMANDEVAL Future' });
    downloadBlob(new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'emandeval-brief-' + stamp() + '.docx');
    toast('Word brief downloaded.', 'good');
  } catch (e) { console.error(e); toast('The Word file could not be created.', 'warn'); }
}
function exportPrint() {
  const blocks = briefContent();
  let h = '';
  let inList = false;
  blocks.forEach(b => {
    const txt = b.runs ? b.runs.map(r => r.bold ? '<strong>' + esc(r.text) + '</strong>' : esc(r.text)).join('') : esc(b.text);
    if (b.type !== 'bullet' && inList) { h += '</ul>'; inList = false; }
    if (b.type === 'title') h += '<h1>' + txt + '</h1>';
    else if (b.type === 'h1') h += '<h2>' + txt + '</h2>';
    else if (b.type === 'h2') h += '<h3>' + txt + '</h3>';
    else if (b.type === 'small') h += '<p class="small">' + txt + '</p>';
    else if (b.type === 'bullet') { if (!inList) { h += '<ul>'; inList = true; } h += '<li>' + txt + '</li>'; }
    else if (b.type === 'table') h += '<table>' + b.rows.map((r, i) => '<tr>' + r.map(c => i === 0 ? '<th>' + esc(c) + '</th>' : '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table>';
    else h += '<p>' + txt + '</p>';
  });
  if (inList) h += '</ul>';
  $('print-brief').innerHTML = h;
  document.body.classList.add('printing-brief');
  const done = () => { document.body.classList.remove('printing-brief'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 1500);
}
function exportJSON() {
  if (!state.scenarios.length) { toast('Save an option first.', 'warn'); return; }
  const data = { tool:'eMANDEVAL Future', version:APP_VERSION, saved:state.scenarios.map(s => ({ name:s.name, config:s.config, settings:s.settings, costs:s.costs, allowExtrap:s.allowExtrap })) };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type:'application/json' }), 'emandeval-options-' + stamp() + '.json');
  toast('Options saved to a file.', 'good');
}
function importJSON(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      const list = (data && Array.isArray(data.saved)) ? data.saved : [];
      const clean = list.map(validSnap).filter(Boolean);
      if (!clean.length) throw new Error('none');
      state.scenarios = clean.slice(0, MAX_SAVED);
      persistSaved(); renderCompare();
      toast(state.scenarios.length + ' option' + (state.scenarios.length === 1 ? '' : 's') + ' loaded.', 'good');
    } catch (e) { toast('That file does not contain eMANDEVAL options.', 'warn'); }
  };
  r.readAsText(file);
}
/* Accept only known values, so shared links and files cannot inject anything. */
function validSnap(o) {
  if (!o || !o.config || !o.settings) return null;
  const c = o.config, s = o.settings;
  if (!COUNTRY_NAME[c.country] || !OUTBREAK_NAME[c.outbreak] || !SCOPE_NAME[c.scope] || !EX_NAME[c.exemptions]) return null;
  const cov = Number(c.coverage);
  if ([0.5, 0.7, 0.9].indexOf(cov) === -1) return null;
  const allow = !!o.allowExtrap;
  const lives = Math.min(allow ? 100 : STUDY_MAX, Math.max(allow ? 0 : STUDY_MIN, Number(c.lives) || 25));
  const metric = s.metric === 'vsly' ? 'vsly' : 'vsl';
  const snap = {
    name: String(o.name || 'Option').slice(0, 40),
    config:{ country:c.country, outbreak:c.outbreak, scope:c.scope, exemptions:c.exemptions, coverage:cov, lives },
    settings:{ population:Math.max(0, Number(s.population) || 0), metric, value:Math.max(0, Number(s.value) || VALUES[metric][c.country].v),
      lyPerDeath:Math.max(0, Number(s.lyPerDeath) || LY_PER_DEATH_DEFAULT), currency:currencyFor(c.country) },
    costs:null, allowExtrap:allow
  };
  snap.settings.valuePerLife = perDeathValue(snap.settings);
  if (o.costs) {
    const k = {}; let any = false;
    COST_KEYS.forEach(x => { k[x] = Math.max(0, Number(o.costs[x]) || 0); if (k[x] > 0) any = true; });
    snap.costs = any ? k : null;
  }
  return snap;
}

/* =======================================================================
   Share links (current design and all saved options)
   ======================================================================= */
function toolUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
function b64e(obj) { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64d(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return JSON.parse(decodeURIComponent(escape(atob(str)))); }
function pack(s) { return { n:s.name, c:s.config, s:{ population:s.settings.population, metric:s.settings.metric, value:s.settings.value, lyPerDeath:s.settings.lyPerDeath }, k:s.costs, x:s.allowExtrap ? 1 : 0 }; }
function unpack(p) { return validSnap({ name:p.n, config:p.c, settings:p.s, costs:p.k, allowExtrap:!!p.x }); }
function linkFor(includeSaved) {
  const data = { v:5, cur:pack(Object.assign(snapshot(), { name:'Current' })) };
  if (includeSaved) data.saved = state.scenarios.map(pack);
  return toolUrl() + '#d=' + b64e(data);
}
function readLink() {
  const h = location.hash || '';
  if (h.indexOf('#d=') === 0) {
    try {
      const data = b64d(h.slice(3));
      const cur = unpack(data.cur);
      if (cur) writeForm(cur);
      if (Array.isArray(data.saved)) {
        const list = data.saved.map(unpack).filter(Boolean).slice(0, MAX_SAVED);
        if (list.length) { state.scenarios = list; persistSaved(); }
      }
      history.replaceState(null, '', location.pathname + location.search);
      return true;
    } catch (e) { return false; }
  }
  /* Version 4 links: #country=AU&outbreak=mild&... */
  if (h.indexOf('country=') !== -1) {
    try {
      const p = new URLSearchParams(h.slice(1));
      const snap = validSnap({ config:{ country:p.get('country'), outbreak:p.get('outbreak'), scope:p.get('scope'), exemptions:p.get('exemptions'),
        coverage:p.get('coverage'), lives:p.get('lives') }, settings:{ population:p.get('pop'), metric:'vsl' }, allowExtrap:Number(p.get('lives')) < STUDY_MIN || Number(p.get('lives')) > STUDY_MAX });
      if (snap) writeForm(snap);
      history.replaceState(null, '', location.pathname + location.search);
      return !!snap;
    } catch (e) { return false; }
  }
  return false;
}

/* =======================================================================
   Storage
   ======================================================================= */
function saveWork() { try { localStorage.setItem(LS_WORK, JSON.stringify(snapshot())); } catch (e) {} }
function persistSaved() {
  try { localStorage.setItem(LS_SAVED, JSON.stringify(state.scenarios.map(s => ({ name:s.name, config:s.config, settings:s.settings, costs:s.costs, allowExtrap:s.allowExtrap })))); } catch (e) {}
  if (typeof window.updateBadges === 'function') { try { window.updateBadges(); } catch (e) {} }
}
function loadStored() {
  try {
    const w = validSnap(JSON.parse(localStorage.getItem(LS_WORK) || 'null'));
    if (w) writeForm(w);
  } catch (e) {}
  try {
    const list = JSON.parse(localStorage.getItem(LS_SAVED) || '[]');
    if (Array.isArray(list)) state.scenarios = list.map(validSnap).filter(Boolean).slice(0, MAX_SAVED);
  } catch (e) {}
}
function prefs() { try { return JSON.parse(localStorage.getItem(LS_PREF) || '{}') || {}; } catch (e) { return {}; } }
function setPref(k, v) { const p = prefs(); p[k] = v; try { localStorage.setItem(LS_PREF, JSON.stringify(p)); } catch (e) {} }

/* =======================================================================
   Small UI helpers
   ======================================================================= */
function toast(msg, kind) {
  const box = $('toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast' + (kind === 'warn' ? ' warn' : '');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2600);
}
function copyText(text, ok) {
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    toast(done ? ok : 'Copy failed. Please copy by hand.', done ? 'good' : 'warn');
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => toast(ok, 'good'), fallback);
  else fallback();
}
function safeScroll(el) {
  try { el.scrollIntoView({ behavior:reduceMotion ? 'auto' : 'smooth', block:'start' }); } catch (e) { el.scrollIntoView(); }
}
let announceTimer = null;
function announce() {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const d = state.derived;
    $('live-results').textContent = 'Predicted support ' + (d.support * 100).toFixed(0) + ' percent.' +
      (d.bcr != null ? ' Benefit to cost ratio ' + d.bcr.toFixed(2) + '.' : '') + (d.extrapolated ? ' Lives saved is outside the survey range.' : '');
  }, 700);
}
function applyTextSize(step) {
  const sizes = [0.9, 1, 1.1, 1.25];
  const i = Math.max(0, Math.min(sizes.length - 1, step));
  document.documentElement.style.fontSize = (sizes[i] * 100) + '%';
  setPref('text', i);
  $('text-dec').disabled = i === 0; $('text-inc').disabled = i === sizes.length - 1;
  Object.values(charts).forEach(c => { if (c) c.resize(); });
}
function applyContrast(on) {
  document.body.classList.toggle('hc', on);
  $('contrast-toggle').checked = on;
  setPref('hc', on);
  renderDrivers(); renderOpenFolds();
}

/* =======================================================================
   Wiring
   ======================================================================= */
function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  const snap = snapshot();
  Object.assign(snap.config, p);
  if (snap.settings.value === VALUES[snap.settings.metric][state.config.country].v) snap.settings.value = VALUES[snap.settings.metric][p.country].v;
  writeForm(snap); update();
  toast('Example loaded. Change anything you like.', 'good');
}
function resetAll() {
  const d = defaultState();
  writeForm(d);
  $('preset').value = '';
  $('fold-value').open = false; $('fold-costs').open = false; $('fold-adv').open = false;
  update();
  toast('Design reset to defaults.', 'good');
}
function onCountryOrMetricChange(prevCountry, prevMetric) {
  /* Keep a user's own value; only move a default to the new default. */
  const v = num($('value').value, 0);
  if (Math.round(v) === VALUES[prevMetric][prevCountry].v) {
    $('value').value = VALUES[radioVal('metric')][radioVal('country')].v;
  }
}

function init() {
  document.querySelectorAll('.app-version').forEach(el => { el.textContent = APP_VERSION; });
  document.querySelectorAll('.app-date').forEach(el => { el.textContent = APP_DATE; });
  $('footer-year').textContent = String(new Date().getFullYear());
  $('cite-text').textContent = 'Genie, M. (' + new Date().getFullYear() + '). eMANDEVAL Future: vaccine mandate decision aid (version ' + APP_VERSION +
    ') [Web application]. Newcastle Business School, The University of Newcastle. ' + toolUrl();

  if (/[?&]embed=1\b/.test(location.search)) document.body.classList.add('embed');

  const p = prefs();
  if (p.howto === 'hidden') $('howto').hidden = true;
  applyTextSize(p.text == null ? 1 : p.text);
  if (p.hc) { document.body.classList.add('hc'); $('contrast-toggle').checked = true; }

  loadStored();
  readLink();
  setSliderRange();

  document.getElementById('design').addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'preset') { applyPreset(t.value); return; }
    if (t.name === 'country' || t.name === 'metric') onCountryOrMetricChange(state.config.country, state.settings.metric);
    if (t.id === 'allow-extrap') setSliderRange();
    if (['country', 'outbreak', 'scope', 'exemptions', 'coverage', 'lives'].indexOf(t.name || t.id) !== -1) $('preset').value = '';
    scheduleUpdate();
  });
  document.getElementById('design').addEventListener('input', e => {
    if (e.target.id === 'lives') { $('lives-out').textContent = e.target.value; }
    if (e.target.matches('input[type="range"], input[type="number"]')) scheduleUpdate();
  });
  $('value-default').addEventListener('click', () => { $('value').value = VALUES[radioVal('metric')][radioVal('country')].v; update(); });
  $('reset-all').addEventListener('click', resetAll);

  document.querySelectorAll('button.info').forEach(b => b.addEventListener('click', () => {
    const t = $(b.dataset.info); const open = t.hidden;
    t.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }));

  Object.keys(FOLD_RENDER).forEach(id => $(id).addEventListener('toggle', () => { if ($(id).open) FOLD_RENDER[id](); }));
  $('rank-more').addEventListener('click', () => {
    const b = $('rank-more'); b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); renderRank();
  });
  $('tbl-rank').addEventListener('click', e => {
    const b = e.target.closest('[data-use]'); if (!b) return;
    const [sc, ex, cv] = b.dataset.use.split('|');
    setRadio('scope', sc); setRadio('exemptions', ex); setRadio('coverage', cv);
    $('preset').value = '';
    update();
    toast('Design updated.', 'good');
  });

  document.querySelectorAll('figure.chart').forEach(fig => fig.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    chartDownload(fig.dataset.chart, b.dataset.act);
  }));

  $('save-option').addEventListener('click', saveOption);
  $('copy-summary').addEventListener('click', () => copyText(summaryText(state, state.derived) + '\n\n' + 'eMANDEVAL Future ' + APP_VERSION + ', ' + toolUrl(), 'Summary copied.'));
  $('copy-link').addEventListener('click', () => copyText(linkFor(false), 'Link copied. It opens this design.'));
  $('share-all').addEventListener('click', () => {
    if (!state.scenarios.length) { toast('Save an option first.', 'warn'); return; }
    copyText(linkFor(true), 'Link copied. It opens all saved options.');
  });

  $('compare-table').addEventListener('click', e => {
    const d = e.target.closest('[data-del]'); if (d) { deleteOption(+d.dataset.del); return; }
    const l = e.target.closest('[data-load]'); if (l) loadOption(+l.dataset.load);
  });
  $('compare-table').addEventListener('change', e => {
    if (!e.target.classList.contains('opt-name')) return;
    const i = +e.target.dataset.i;
    state.scenarios[i].name = (e.target.value || '').trim().slice(0, 40) || ('Option ' + (i + 1));
    persistSaved();
  });
  $('export-csv').addEventListener('click', exportCSV);
  $('export-docx').addEventListener('click', exportDocx);
  $('export-pdf').addEventListener('click', exportPrint);
  $('export-json').addEventListener('click', exportJSON);
  $('import-json').addEventListener('change', e => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ''; });
  $('clear-all').addEventListener('click', () => {
    if (!state.scenarios.length) return;
    if (!confirm('Delete all saved options? This cannot be undone.')) return;
    state.scenarios = []; persistSaved(); renderCompare(); toast('All saved options deleted.', 'good');
  });

  $('howto-close').addEventListener('click', () => { $('howto').hidden = true; setPref('howto', 'hidden'); });
  $('text-dec').addEventListener('click', () => applyTextSize((prefs().text == null ? 1 : prefs().text) - 1));
  $('text-inc').addEventListener('click', () => applyTextSize((prefs().text == null ? 1 : prefs().text) + 1));
  $('contrast-toggle').addEventListener('change', e => applyContrast(e.target.checked));
  document.addEventListener('click', e => {
    const m = document.querySelector('.display-menu');
    if (m && m.open && !m.contains(e.target)) m.open = false;
  });

  /* Mobile bar shows while the results headline is off screen. */
  if ('IntersectionObserver' in window) {
    const bar = $('mobile-bar');
    new IntersectionObserver(es => es.forEach(en => { bar.classList.toggle('show', !en.isIntersecting); }), { threshold:0 }).observe($('headline'));
  }

  update();
  renderCompare();
}

/* Expose what the Policy Assistant reads. */
window.state = state;
window.COUNTRY_NAME = COUNTRY_NAME;
window.OUTBREAK_NAME = OUTBREAK_NAME;
window.SCOPE_NAME = SCOPE_NAME;
window.EX_NAME = EX_NAME;
window.METRIC_NAME = METRIC_NAME;
window.computeSupportLC = computeSupportLC;
window.computeDrivers = computeDrivers;
window.toast = toast;
window.eMANDEVAL = { version:APP_VERSION, computeSupportLC, computeDerived, computeDrivers, rankDesigns, livesToMatch, VALUES };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
