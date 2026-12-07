/* =======================================================================
   eMANDEVAL Future, version 5.1.0
   Vaccine mandate policy decision aid for Australia, France and Italy.

   Predicted public support comes from a class-share-weighted two-class
   latent class choice model, estimated separately for each country and
   outbreak situation. The coefficients are unchanged from version 4.4.
   ======================================================================= */
(function () {
'use strict';

const APP_VERSION = '5.1.0';
const APP_DATE = '7 December 2026';
const STUDY_MIN = 10;
const STUDY_MAX = 40;
const MAX_SAVED = 4;

/* -----------------------------------------------------------------------
   Two-class latent class model
   P(support) = sum_c pi_c / (1 + exp(ASC_NoMandate_c - V_c))
   V_c = b_ScopeAll*ScopeAll + b_ExemptMR*ExemptMR + b_ExemptMRP*ExemptMRP
       + b_Cov70*Cov70 + b_Cov90*Cov90 + b_Lives*LivesSaved
   Reference levels: high risk occupations, medical exemptions only,
   ends at 50 percent. The Policy A display constant is set to zero.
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
   Valuation defaults (references in methodology.html)
   ----------------------------------------------------------------------- */
const VALUES = {
  vsl: {
    AU: { v:5900000, src:'Office of Impact Analysis (2026), 2025 Australian dollars.' },
    FR: { v:3430000, src:'Quinet (2013), updated to 2018 euros by France Stratégie (2022).' },
    IT: { v:3600000, src:'No official Italian value. EU28 value in the Handbook on the External Costs of Transport (van Essen et al., 2019), based on OECD (2012), 2016 euros.' }
  },
  vsly: {
    AU: { v:253000, src:'Office of Impact Analysis (2026), 2025 Australian dollars.' },
    FR: { v:131000, src:'Quinet (2013), updated to 2018 euros by France Stratégie (2022).' },
    IT: { v:70000,  src:'No official Italian value. European average value of a life year used by CE Delft (2020), 2015 to 2016 euros.' }
  }
};
const LY_PER_DEATH_DEFAULT = 16;     /* Pifarre i Arolas et al. (2021) */
/* Salje et al. (2020): 2.9% hospitalised, 0.5% die, 19.0% of hospitalised
   enter ICU. 2.9/0.5 = 5.8 admissions and 5.8 x 0.190 = 1.1 ICU per death. */
const HOSP_PER_DEATH = 5.8;
const ICU_PER_DEATH = 1.1;

/* -----------------------------------------------------------------------
   Indicative implementation costs, per person covered.
   National programme spending is divided by the national population.
   Employer items use OSHA's estimate for its 2021 COVID-19 vaccination
   and testing standard: USD 149m (policy set-up), 313m (vaccination
   records) and 1,911m (paid time for vaccination and recovery) for about
   84 million covered workers over six months.
   Currency: ATO 2021 calendar-year averages, USD 0.7514 and EUR 0.6351
   per Australian dollar.
   ----------------------------------------------------------------------- */
const FX = { usdPerAud:0.7514, eurPerAud:0.6351 };
const USD_TO = { AUD:1 / FX.usdPerAud, EUR:FX.eurPerAud / FX.usdPerAud };
const POP = { AU:25688000, FR:67407000, IT:59236213 };
const OSHA_WORKERS = 84e6;
const OSHA_USD = { admin:149e6, verify:313e6, leave:1911e6 };
const NATIONAL = {
  AU: { digital:19e6, info:31e6, comp:32e6 },                 /* AUD */
  FR: { digital:15e6, info:null, comp:72 * 105880 },          /* EUR */
  IT: { digital:1.83e6, info:null, comp:150e6 }               /* EUR */
};
const COST_KEYS = ['digital', 'info', 'admin', 'verify', 'leave', 'comp', 'other'];
const COST_NAME = { digital:'Digital certificate systems', info:'Public information', admin:'Employer policy set-up',
  verify:'Checking and record keeping', leave:'Paid time off for vaccination', comp:'Vaccine injury compensation', other:'Other costs' };
const COST_BASIS = {
  digital: { AU:'AUD 19 million contract to upgrade the Australian Immunisation Register, which issues COVID-19 digital certificates, divided by the 2021 population.',
             FR:'EUR 15 million reported cost of the TousAntiCovid application (development and hosting), which carried the pass sanitaire, divided by the 2021 population.',
             IT:'EUR 1.83 million authorised for 2022 operation of the national Green Pass platform, divided by the 2021 population. Build costs are not included.' },
  info:    { AU:'AUD 31 million Australian Government COVID-19 vaccine public information campaign, divided by the 2021 population.',
             FR:'No French figure found. Australian per-person amount converted to euros.',
             IT:'No Italian figure found. Australian per-person amount converted to euros.' },
  admin:   { all:'OSHA estimate of USD 149 million for employers to set up a vaccination policy, per covered worker, converted.' },
  verify:  { all:'OSHA estimate of USD 313 million for checking and recording vaccination status, per covered worker, converted.' },
  leave:   { all:'OSHA estimate of USD 1,911 million for paid time to get vaccinated and recover from side effects, per covered worker, converted.' },
  comp:    { AU:'AUD 32 million paid by the COVID-19 Vaccine Claims Scheme by September 2024, divided by the 2021 population.',
             FR:'72 claims accepted by ONIAM by June 2023 times the ONIAM average award of EUR 105,880 in 2022, divided by the 2021 population.',
             IT:'EUR 150 million fund for COVID-19 vaccine injury compensation (Decree-Law 4/2022), divided by the 2021 population.' }
};
function costPerPerson(country) {
  const cur = currencyFor(country);
  const n = NATIONAL[country];
  const out = {};
  out.digital = n.digital / POP[country];
  out.info = n.info != null ? n.info / POP[country] : (NATIONAL.AU.info / POP.AU) * FX.eurPerAud;
  out.comp = n.comp / POP[country];
  ['admin', 'verify', 'leave'].forEach(k => { out[k] = OSHA_USD[k] / OSHA_WORKERS * USD_TO[cur]; });
  out.other = 0;
  return out;
}
function indicativeCosts(country, population) {
  const pp = costPerPerson(country);
  const o = {};
  COST_KEYS.forEach(k => { o[k] = Math.round(pp[k] * population); });
  return o;
}

const COUNTRY_NAME = { AU:'Australia', FR:'France', IT:'Italy' };
const OUTBREAK_NAME = { mild:'mild or endemic', severe:'severe outbreak' };
const SCOPE_NAME = { highrisk:'high risk occupations only', all:'all occupations and public spaces' };
const EX_NAME = { medical:'medical reasons only', medrel:'medical or religious reasons', medrelpers:'medical, religious or personal belief' };
const COV_NAME = { '0.5':'50 percent vaccinated', '0.7':'70 percent vaccinated', '0.9':'90 percent vaccinated' };
const SCOPE_SHORT = { highrisk:'High risk occupations', all:'All occupations and public spaces' };
const EX_SHORT = { medical:'Medical only', medrel:'Medical or religious', medrelpers:'Medical, religious or personal belief' };
const METRIC_NAME = { vsl:'value of a statistical life', vsly:'life years gained' };

const PRESETS = {
  balanced: { country:'AU', outbreak:'mild',   scope:'highrisk', exemptions:'medrel',     coverage:0.7, lives:25 },
  strict:   { country:'AU', outbreak:'severe', scope:'all',      exemptions:'medical',    coverage:0.9, lives:30 },
  lenient:  { country:'AU', outbreak:'mild',   scope:'highrisk', exemptions:'medrelpers', coverage:0.5, lives:18 }
};
const PRESET_NAME = { balanced:'Balanced', strict:'Strict', lenient:'Lenient' };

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
  classBreakdown.sort((a, b) => (a.label === 'supporter' ? -1 : 1) - (b.label === 'supporter' ? -1 : 1));
  return { predictedSupport:weighted, predictedSupportPercent:weighted * 100, classBreakdown };
}
function supportOf(cfg) { return computeSupportLC(cfg).predictedSupport * 100; }
function perDeathValue(set) { return set.metric === 'vsly' ? set.value * set.lyPerDeath : set.value; }
function costTotalOf(costs) { return costs ? COST_KEYS.reduce((a, k) => a + (costs[k] || 0), 0) : 0; }

function computeDerived(s) {
  const cfg = s.config, set = s.settings;
  const pop = set.population || 0;
  const lives = Number(cfg.lives) || 0;
  const livesTotal = lives / 100000 * pop;
  const vpd = perDeathValue(set);
  const benefit = livesTotal * vpd;
  const costTotal = costTotalOf(s.costs);
  const net = benefit - costTotal;
  const bcr = costTotal > 0 ? benefit / costTotal : null;
  const breakEven = (costTotal > 0 && pop > 0 && vpd > 0) ? costTotal / (pop / 100000 * vpd) : null;
  const lc = computeSupportLC(cfg);
  return { lc, support:lc.predictedSupport, livesTotal, benefit, costTotal, net, bcr, breakEven,
    hosp:livesTotal * HOSP_PER_DEATH, icu:livesTotal * ICU_PER_DEATH,
    extrapolated: lives < STUDY_MIN || lives > STUDY_MAX };
}

const FEATURES = [
  { key:'scope', levels:['highrisk', 'all'], name:v => SCOPE_SHORT[v] },
  { key:'exemptions', levels:['medical', 'medrel', 'medrelpers'], name:v => 'Opt out: ' + EX_SHORT[v].toLowerCase() },
  { key:'coverage', levels:[0.5, 0.7, 0.9], name:v => 'Ends at ' + Math.round(v * 100) + '%' }
];
function computeDrivers(cfg) {
  const base = supportOf(cfg);
  const rows = [];
  FEATURES.forEach(f => f.levels.forEach(l => {
    if (String(l) === String(cfg[f.key])) return;
    const alt = Object.assign({}, cfg, { [f.key]:l });
    const s = supportOf(alt);
    rows.push({ key:f.key, level:l, label:f.name(l), support:s, change:s - base, livesNeeded:livesToMatch(alt, base) });
  }));
  return rows;
}
/* Lives saved per 100,000 at which cfg reaches the target support (percent).
   Support rises with lives saved in every class, so bisection is safe. */
function livesToMatch(cfg, target) {
  const f = L => supportOf(Object.assign({}, cfg, { lives:L })) - target;
  let lo = -400, hi = 1000;
  if (f(lo) > 0 || f(hi) < 0) return null;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; }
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
      vary(COST_NAME[k], f => Object.assign({}, s, { costs:Object.assign({}, s.costs, { [k]:s.costs[k] * f }) }));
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
  if (p >= 80) return 'about four in five adults';
  if (p >= 72) return 'about three in four adults';
  if (p >= 63) return 'about two in three adults';
  if (p >= 55) return 'a clear majority of adults';
  if (p >= 45) return 'about half of adults';
  if (p >= 30) return 'about one in three adults';
  return 'a minority of adults';
}
function level(p) { return p >= 70 ? 'High' : p >= 50 ? 'Moderate' : 'Low'; }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* =======================================================================
   State: "state" holds the applied design; the form holds pending edits.
   ======================================================================= */
function defaultSnap() {
  return {
    config:   { country:'AU', outbreak:'mild', scope:'highrisk', exemptions:'medical', coverage:0.5, lives:25 },
    settings: { population:1000000, metric:'vsl', value:VALUES.vsl.AU.v, lyPerDeath:LY_PER_DEATH_DEFAULT, valuePerLife:VALUES.vsl.AU.v, currency:'AUD' },
    costs: null, allowExtrap: false
  };
}
const state = Object.assign(defaultSnap(), { derived:null, scenarios:[] });
const $ = id => document.getElementById(id);
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const charts = {};
const chartBuilders = {};
const chartData = {};
const LS_WORK = 'emandeval_v5_work', LS_SAVED = 'emandeval_v5_saved', LS_PREF = 'emandeval_v5_prefs';
let prevSupport = null;
let lastIndicative = null;   /* { country, pop, costs } when indicative costs were loaded */
let formPrev = { country:'AU', metric:'vsl' };   /* form values before the latest change */

function radioVal(name) { const el = document.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : null; }
function setRadio(name, v) { const el = document.querySelector('input[name="' + name + '"][value="' + v + '"]'); if (el) el.checked = true; }
function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d; }

function readForm() {
  const allow = $('allow-extrap').checked;
  const lo = allow ? 0 : STUDY_MIN, hi = allow ? 100 : STUDY_MAX;
  const country = radioVal('country') || 'AU';
  const settings = {
    population: Math.max(0, num($('population').value, 1000000)),
    metric: radioVal('metric') || 'vsl',
    value: Math.max(0, num($('value').value, 0)),
    lyPerDeath: Math.max(0, num($('ly').value, LY_PER_DEATH_DEFAULT)),
    currency: currencyFor(country)
  };
  settings.valuePerLife = perDeathValue(settings);
  const costs = {}; let any = false;
  COST_KEYS.forEach(k => { const v = Math.max(0, num($('c-' + k).value, 0)); costs[k] = v; if (v > 0) any = true; });
  return {
    config: { country, outbreak:radioVal('outbreak') || 'mild', scope:radioVal('scope') || 'highrisk',
      exemptions:radioVal('exemptions') || 'medical', coverage:parseFloat(radioVal('coverage') || '0.5'),
      lives:Math.min(hi, Math.max(lo, num($('lives').value, 25))) },
    settings, costs:any ? costs : null, allowExtrap:allow
  };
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
  formPrev = { country:c.country, metric:s.metric };
  syncFormDisplay();
}
function snapshot(src) {
  const s = src || state;
  return JSON.parse(JSON.stringify({ config:s.config, settings:s.settings, costs:s.costs, allowExtrap:s.allowExtrap }));
}
function setSliderRange() {
  const on = $('allow-extrap').checked;
  const sl = $('lives');
  sl.min = on ? 0 : STUDY_MIN; sl.max = on ? 100 : STUDY_MAX;
  if (!on) sl.value = Math.min(STUDY_MAX, Math.max(STUDY_MIN, num(sl.value, 25)));
  $('lives-range-note').textContent = on ? 'Values outside that range are flagged.' : '';
}

/* Human-readable list of differences between two snapshots */
function diffSnaps(a, b) {
  const out = [];
  const add = (label, x, y) => { if (x !== y) out.push({ label, from:x, to:y }); };
  add('Country', COUNTRY_NAME[a.config.country], COUNTRY_NAME[b.config.country]);
  add('Outbreak', OUTBREAK_NAME[a.config.outbreak], OUTBREAK_NAME[b.config.outbreak]);
  add('Applies to', SCOPE_SHORT[a.config.scope], SCOPE_SHORT[b.config.scope]);
  add('Opt out', EX_SHORT[a.config.exemptions], EX_SHORT[b.config.exemptions]);
  add('Ends at', Math.round(a.config.coverage * 100) + '%', Math.round(b.config.coverage * 100) + '%');
  add('Lives saved per 100,000', String(a.config.lives), String(b.config.lives));
  add('People covered', fmtInt(a.settings.population), fmtInt(b.settings.population));
  add('Valuation', METRIC_NAME[a.settings.metric], METRIC_NAME[b.settings.metric]);
  add(b.settings.metric === 'vsly' ? 'Value of a life year' : 'Value of a statistical life',
    money(a.settings.value, a.settings.currency), money(b.settings.value, b.settings.currency));
  if (b.settings.metric === 'vsly') add('Life years per death', String(a.settings.lyPerDeath), String(b.settings.lyPerDeath));
  const ca = costTotalOf(a.costs), cb = costTotalOf(b.costs);
  add('Total cost', ca > 0 ? money(ca, a.settings.currency) : 'not entered', cb > 0 ? money(cb, b.settings.currency) : 'not entered');
  add('Extrapolation', a.allowExtrap ? 'allowed' : 'off', b.allowExtrap ? 'allowed' : 'off');
  return out;
}

/* =======================================================================
   Apply cycle
   ======================================================================= */
function pendingDiff() { return diffSnaps(snapshot(), readForm()); }
function refreshPending() {
  syncFormDisplay();
  const d = pendingDiff();
  const n = d.length;
  $('apply-btn').disabled = n === 0;
  $('undo-btn').disabled = n === 0;
  $('apply-bar').classList.toggle('is-pending', n > 0);
  $('apply-status').textContent = n === 0 ? 'Results are up to date.' :
    n + (n === 1 ? ' change' : ' changes') + ' not yet applied: ' + d.map(x => x.label).join(', ') + '.';
  if (n > 0 && $('auto-update').checked) { clearTimeout(refreshPending.t); refreshPending.t = setTimeout(() => applyForm('auto'), 450); }
}
function applyForm(source) {
  const next = readForm();
  const changes = diffSnaps(snapshot(), next);
  const before = state.derived ? state.derived.support * 100 : null;
  Object.assign(state, next);
  state.derived = computeDerived(state);
  prevSupport = before;
  renderAll(true);
  saveWork();
  refreshPending();
  announce();
  if (source !== 'silent') {
    const after = state.derived.support * 100;
    if (!changes.length && source === 'button') { toast('No changes to apply', ['The results already reflect the current design.']); return; }
    if (!changes.length) return;
    const lines = changes.slice(0, 6).map(c => c.label + ': ' + c.from + ' → ' + c.to);
    if (changes.length > 6) lines.push('and ' + (changes.length - 6) + ' more');
    const head = (before == null || before.toFixed(0) === after.toFixed(0)) ? 'Results updated' : 'Results updated: support ' + before.toFixed(0) + '% → ' + after.toFixed(0) + '%';
    toast(head, lines, 'good');
  }
}
function undoPending() {
  writeForm(snapshot());
  refreshPending();
  toast('Changes undone', ['The design is back to the last applied version.']);
}

function syncFormDisplay() {
  const country = radioVal('country') || 'AU';
  const cur = currencyFor(country);
  const metric = radioVal('metric') || 'vsl';
  $('lives-out').textContent = $('lives').value;
  $('lives').setAttribute('aria-valuetext', $('lives').value + ' lives per 100,000');
  document.querySelectorAll('.cur').forEach(el => { el.textContent = cur; });
  $('value-label').textContent = metric === 'vsly' ? 'Value of a life year' : 'Value of a statistical life';
  $('ly-field').hidden = metric !== 'vsly';
  const def = VALUES[metric][country];
  $('value-source').textContent = 'Default ' + money(def.v, cur) + '. ' + def.src;
  $('value-default').hidden = Math.round(num($('value').value, 0)) === def.v;
  let ct = 0; COST_KEYS.forEach(k => { ct += Math.max(0, num($('c-' + k).value, 0)); });
  $('cost-total').textContent = ct > 0 ? money(ct, cur) : 'not entered';
}

/* =======================================================================
   Rendering
   ======================================================================= */
let activeSub = 'summary';
function renderAll(animate) {
  renderHeadline(animate);
  renderSummary();
  renderSub(activeSub);
  if (!$('compare').hidden) renderCompare();
}
function renderHeadline(animate) {
  const d = state.derived, c = state.config;
  const sp = d.support * 100;
  $('context-line').textContent = COUNTRY_NAME[c.country] + ', ' + OUTBREAK_NAME[c.outbreak] + '. ' +
    SCOPE_SHORT[c.scope] + '; opt out ' + EX_SHORT[c.exemptions].toLowerCase() + '; ends at ' + Math.round(c.coverage * 100) + '%; ' + c.lives + ' lives per 100,000.';
  countTo($('support-num'), sp, animate);
  $('support-bar').style.width = Math.max(0, Math.min(100, sp)) + '%';
  $('support-text').textContent = level(sp) + ' support. ' + capital(inWords(sp)) + ' would choose this mandate over no mandate.';
  const del = $('support-delta');
  if (prevSupport != null && Math.abs(sp - prevSupport) >= 0.05) {
    del.hidden = false;
    del.className = 'delta ' + (sp > prevSupport ? 'up' : 'down');
    del.textContent = fmtPts(sp - prevSupport) + ' points from the previous result';
  } else del.hidden = true;
  const ex = $('extrap');
  if (d.extrapolated) {
    ex.hidden = false;
    ex.textContent = 'Lives saved (' + c.lives + ' per 100,000) is outside the survey range of ' + STUDY_MIN + ' to ' + STUDY_MAX +
      '. Support and benefits are extrapolations.';
  } else ex.hidden = true;
}
function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function countTo(el, target, animate) {
  const from = parseFloat(el.dataset.v || target);
  el.dataset.v = target;
  if (!animate || reduceMotion || Math.abs(from - target) < 0.5) { el.textContent = target.toFixed(0); return; }
  const t0 = performance.now(), dur = 450;
  const step = t => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = (from + (target - from) * e).toFixed(0);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function summaryText(s, d) {
  const c = s.config, cur = s.settings.currency, sp = d.support * 100;
  let t = 'In ' + COUNTRY_NAME[c.country] + ' during a ' + OUTBREAK_NAME[c.outbreak] + ' situation, a mandate for ' +
    SCOPE_NAME[c.scope] + ', with exemptions for ' + EX_NAME[c.exemptions] + ', ending at ' + COV_NAME[String(c.coverage)] +
    ', has predicted support of ' + sp.toFixed(0) + '%. ';
  t += 'At ' + c.lives + ' lives saved per 100,000, about ' + fmtLives(d.livesTotal) + ' lives are saved among ' +
    fmtInt(s.settings.population) + ' people, valued at ' + money(d.benefit, cur) + ' using the ' + METRIC_NAME[s.settings.metric] + '. ';
  if (d.bcr == null) t += 'No costs have been entered, so value for money is not assessed.';
  else if (d.bcr >= 1) t += 'The value of lives saved is ' + d.bcr.toFixed(2) + ' times the cost of ' + money(d.costTotal, cur) + '.';
  else t += 'The value of lives saved is below the cost of ' + money(d.costTotal, cur) + ' (ratio ' + d.bcr.toFixed(2) + ').';
  if (d.extrapolated) t += ' Lives saved is outside the survey range, so the figures are extrapolations.';
  return t;
}
function renderSummary() {
  const d = state.derived, cur = state.settings.currency;
  const has = d.costTotal > 0;
  $('f-lives').textContent = fmtLives(d.livesTotal);
  $('f-benefit').textContent = money(d.benefit, cur);
  $('f-cost').textContent = has ? money(d.costTotal, cur) : 'Not entered';
  $('f-net').textContent = has ? money(d.net, cur) : 'Needs costs';
  $('f-bcr').textContent = has ? d.bcr.toFixed(2) : 'Needs costs';
  $('m-hosp').textContent = fmtInt(d.hosp);
  $('m-icu').textContent = fmtInt(d.icu);
  $('summary-text').textContent = summaryText(state, d);
  const tb = $('tbl-targets').querySelector('tbody');
  const L = state.config.lives;
  tb.innerHTML = [50, 60, 70, 80].map(tg => {
    const need = livesToMatch(state.config, tg);
    let n, st;
    if (need == null) { n = 'Not reachable'; st = 'This design cannot reach ' + tg + '% through lives saved'; }
    else if (need <= 0) { n = '0'; st = 'Reached at any lives saved value'; }
    else {
      n = need.toFixed(1) + ((need < STUDY_MIN || need > STUDY_MAX) ? ' (outside survey range)' : '');
      st = L >= need ? 'Reached' : 'Needs ' + (need - L).toFixed(1) + ' more';
    }
    return '<tr><th scope="row">' + tg + '%</th><td>' + esc(n) + '</td><td>' + esc(st) + '</td></tr>';
  }).join('');
}

/* ---------- Charts ---------- */
const PAL = { navy:'#0B2545', blue:'#2F5D8C', light:'#A9BCD6', grey:'#8A8F98', rust:'#A13D2D', ink:'#1B1F23', grid:'#E3E6EA' };
function pal() {
  if (document.body.classList.contains('hc')) return { navy:'#000000', blue:'#000000', light:'#7A7A7A', grey:'#555555', rust:'#000000', ink:'#000000', grid:'#9A9A9A' };
  return PAL;
}
const valueLabels = {
  id:'valueLabels',
  afterDatasetsDraw(chart) {
    const raw0 = chart.config && chart.config.options && chart.config.options.plugins;
    const o = raw0 && raw0.valueLabels;
    if (!o || o.display === false) return;
    const ctx = chart.ctx;
    ctx.save();
    ctx.font = '600 ' + (o.size || 12) + 'px "Public Sans", Arial, sans-serif';
    ctx.fillStyle = pal().ink;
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
          if (!Array.isArray(raw) && v < 0) { ctx.textAlign = 'right'; ctx.fillText(text, el.x - 6, el.y); }
          else { ctx.textAlign = 'left'; ctx.fillText(text, el.x + 6, el.y); }
        } else {
          ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(text, el.x, Math.min(el.y, el.base) - 4);
        }
      });
    });
    ctx.restore();
  }
};
if (window.Chart) {
  Chart.register(valueLabels);
  Chart.defaults.font.family = '"Public Sans", Arial, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = '#1B1F23';
}
function baseOpts(extra) {
  const t = pal();
  const o = {
    responsive:true, maintainAspectRatio:false,
    devicePixelRatio: Math.max(2, window.devicePixelRatio || 1),
    animation: reduceMotion ? false : { duration:300 },
    plugins:{ legend:{ display:false }, valueLabels:{ display:true }, title:{ display:false }, subtitle:{ display:false },
      tooltip:{ backgroundColor:'#0B2545', titleFont:{ weight:'600' }, padding:8, cornerRadius:2, displayColors:false } },
    scales:{
      x:{ grid:{ color:t.grid, drawTicks:false }, border:{ color:'#6B7280' }, ticks:{ color:t.ink, padding:6 } },
      y:{ grid:{ color:t.grid, drawTicks:false }, border:{ color:'#6B7280' }, ticks:{ color:t.ink, padding:6 } }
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
function drawChart(key, canvasId, builder) {
  chartBuilders[key] = builder;
  if (!window.Chart) return;
  const cv = $(canvasId);
  if (!cv) return;
  if (charts[key]) { charts[key].destroy(); charts[key] = null; }
  charts[key] = new Chart(cv, builder());
}
function fillTable(id, rows) {
  const tb = $(id).querySelector('tbody');
  tb.innerHTML = rows.map(r => '<tr>' + r.map((c, i) => i === 0 ? '<th scope="row">' + esc(c) + '</th>' : '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
}
function ctxLabel() {
  const c = state.config;
  return COUNTRY_NAME[c.country] + ', ' + OUTBREAK_NAME[c.outbreak] + '; ' + SCOPE_SHORT[c.scope].toLowerCase() + '; opt out ' +
    EX_SHORT[c.exemptions].toLowerCase() + '; ends at ' + Math.round(c.coverage * 100) + '%; ' + c.lives + ' lives per 100,000';
}

function renderSub(name) {
  ({ summary:() => {}, drivers:renderDrivers, rank:renderRank, country:renderCountry, vfm:renderValueForMoney, groups:renderClasses }[name] || (() => {}))();
}

function renderDrivers() {
  const rows = computeDrivers(state.config);
  const L = state.config.lives;
  chartData.drivers = { title:'Change in support when one feature changes', header:['Change', 'Support (%)', 'Change (points)', 'Lives per 100,000 needed to keep support unchanged'],
    rows:rows.map(r => [r.label, r.support.toFixed(1), r.change.toFixed(1), r.livesNeeded == null ? 'not reachable' : r.livesNeeded.toFixed(1)]) };
  fillTable('tbl-drivers', rows.map(r => [r.label, r.support.toFixed(1), fmtPts(r.change)]));
  const lim = Math.max(3, ...rows.map(r => Math.abs(r.change))) + 1.5;
  drawChart('drivers', 'chart-drivers', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:rows.map(r => r.label), datasets:[{ data:rows.map(r => +r.change.toFixed(2)),
        backgroundColor:rows.map(r => r.change >= 0 ? t.navy : t.rust), borderWidth:0, barPercentage:0.7, categoryPercentage:0.85 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:24, left:4 } },
        plugins:{ valueLabels:{ formatter:r => fmtPts(r) },
          tooltip:{ callbacks:{ label:c => fmtPts(c.raw) + ' points; support ' + rows[c.dataIndex].support.toFixed(1) + '%' } } },
        scales:{ x:{ min:-Math.ceil(lim), max:Math.ceil(lim), title:{ display:true, text:'Change in predicted support (percentage points)', color:t.ink },
            grid:{ color:ctx => ctx.tick.value === 0 ? '#1B1F23' : t.grid, lineWidth:ctx => ctx.tick.value === 0 ? 1.5 : 1 } },
          y:{ grid:{ display:false } } } }) };
  });
  $('chart-drivers').setAttribute('aria-label', 'Change in support: ' + rows.map(r => r.label + ' ' + fmtPts(r.change) + ' points').join('; ') + '.');
  $('tbl-tradeoff').querySelector('tbody').innerHTML = rows.map(r => {
    let need, diff;
    if (r.livesNeeded == null) { need = 'Not reachable'; diff = 'Cannot be offset by lives saved'; }
    else {
      const out = r.livesNeeded < STUDY_MIN || r.livesNeeded > STUDY_MAX;
      need = r.livesNeeded.toFixed(1) + (out ? ' (outside survey range)' : '');
      const dd = r.livesNeeded - L;
      diff = Math.abs(dd) < 0.05 ? 'No change' : (dd > 0 ? dd.toFixed(1) + ' more' : Math.abs(dd).toFixed(1) + ' fewer');
    }
    return '<tr><th scope="row">' + esc(r.label) + '</th><td>' + esc(need) + '</td><td>' + esc(diff) + '</td></tr>';
  }).join('');
  renderCurve();
}

function renderCurve() {
  const c = state.config;
  const lo = state.allowExtrap ? 0 : STUDY_MIN, hi = state.allowExtrap ? 100 : STUDY_MAX;
  const step = state.allowExtrap ? 2 : 1;
  const xs = [];
  for (let L = lo; L <= hi; L += step) xs.push(L);
  if (xs.indexOf(c.lives) === -1) { xs.push(c.lives); xs.sort((a, b) => a - b); }
  const ys = xs.map(L => supportOf(Object.assign({}, c, { lives:L })));
  chartData.curve = { title:'Predicted support across lives saved', header:['Lives per 100,000', 'Support (%)'], rows:xs.map((x, i) => [String(x), ys[i].toFixed(2)]) };
  drawChart('curve', 'chart-curve', () => {
    const t = pal();
    return { type:'line',
      data:{ datasets:[{ data:xs.map((x, i) => ({ x, y:ys[i] })), borderColor:t.navy, borderWidth:2.5, tension:0,
        pointRadius:xs.map(x => x === c.lives ? 6 : 0), pointBackgroundColor:'#FFBF47', pointBorderColor:t.navy, pointBorderWidth:2, fill:false }] },
      options:baseOpts({
        plugins:{ valueLabels:{ display:false }, tooltip:{ callbacks:{ title:i => i[0].raw.x + ' lives per 100,000', label:i => i.raw.y.toFixed(1) + '% support' } } },
        scales:{ x:{ type:'linear', min:lo, max:hi, title:{ display:true, text:'Lives saved per 100,000', color:t.ink }, ticks:{ stepSize:state.allowExtrap ? 10 : 5 } },
          y:{ title:{ display:true, text:'Predicted support (%)', color:t.ink }, suggestedMin:Math.floor(Math.min(...ys) - 2), suggestedMax:Math.ceil(Math.max(...ys) + 2) } } }) };
  });
  $('chart-curve').setAttribute('aria-label', 'Predicted support rises from ' + ys[0].toFixed(0) + '% at ' + xs[0] + ' to ' + ys[ys.length - 1].toFixed(0) + '% at ' + xs[xs.length - 1] + ' lives saved per 100,000.');
}

function renderRank() {
  const c = state.config;
  const rows = rankDesigns(c);
  document.querySelectorAll('.ctx-inline').forEach(el => { el.textContent = COUNTRY_NAME[c.country] + ', ' + OUTBREAK_NAME[c.outbreak]; });
  document.querySelectorAll('.lives-inline').forEach(el => { el.textContent = c.lives; });
  const showAll = $('rank-more').getAttribute('aria-expanded') === 'true';
  const max = rows[0].support, min = rows[rows.length - 1].support;
  $('tbl-rank').querySelector('tbody').innerHTML = rows.map((r, i) => {
    const hide = !showAll && i >= 6 && !r.current;
    const w = max > min ? (r.support - min) / (max - min) * 100 : 100;
    return '<tr' + (r.current ? ' class="is-current"' : '') + (hide ? ' hidden' : '') + '>' +
      '<th scope="row">' + (i + 1) + '</th><td>' + esc(SCOPE_SHORT[r.scope]) + '</td><td>' + esc(EX_SHORT[r.exemptions]) +
      '</td><td>' + Math.round(r.coverage * 100) + '%</td><td><span class="inbar"><span style="width:' + Math.max(4, w).toFixed(0) + '%"></span></span>' + r.support.toFixed(1) + '</td><td>' +
      (r.current ? '<span class="tag">Current design</span>' :
        '<button type="button" class="btn btn-small" data-use="' + r.scope + '|' + r.exemptions + '|' + r.coverage + '">Apply this design</button>') +
      '</td></tr>';
  }).join('');
  $('rank-more').textContent = showAll ? 'Show top 6 designs' : 'Show all 18 designs';
}

function renderCountry() {
  const c = state.config;
  const codes = ['AU', 'FR', 'IT'];
  const mild = codes.map(k => supportOf(Object.assign({}, c, { country:k, outbreak:'mild' })));
  const sev = codes.map(k => supportOf(Object.assign({}, c, { country:k, outbreak:'severe' })));
  chartData.country = { title:'Predicted support for this design by country', header:['Country', 'Mild or endemic (%)', 'Severe outbreak (%)'], rows:codes.map((k, i) => [COUNTRY_NAME[k], mild[i].toFixed(1), sev[i].toFixed(1)]) };
  fillTable('tbl-country', chartData.country.rows);
  drawChart('country', 'chart-country', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:codes.map(k => COUNTRY_NAME[k]), datasets:[
        { label:'Mild or endemic', data:mild, backgroundColor:t.light, borderColor:t.navy, borderWidth:1, barPercentage:0.8, categoryPercentage:0.7 },
        { label:'Severe outbreak', data:sev, backgroundColor:t.navy, barPercentage:0.8, categoryPercentage:0.7 }] },
      options:baseOpts({
        plugins:{ legend:{ display:true, position:'top', align:'start', labels:{ color:t.ink, boxWidth:14, boxHeight:14, padding:16 } },
          valueLabels:{ formatter:r => r.toFixed(0) + '%' },
          tooltip:{ displayColors:true, callbacks:{ label:i => i.dataset.label + ': ' + i.raw.toFixed(1) + '%' } } },
        scales:{ y:{ min:0, max:100, ticks:{ stepSize:20 }, title:{ display:true, text:'Predicted support (%)', color:t.ink } }, x:{ grid:{ display:false } } } }) };
  });
}

function renderClasses() {
  const lc = state.derived.lc;
  const name = l => l === 'supporter' ? 'Supporters' : 'Resisters';
  const labels = lc.classBreakdown.map(k => name(k.label) + ' (' + (k.share * 100).toFixed(0) + '% of adults)').concat(['All adults (weighted)']);
  const vals = lc.classBreakdown.map(k => k.support * 100).concat([lc.predictedSupport * 100]);
  chartData.classes = { title:'Support by preference group', header:['Group', 'Share of people (%)', 'Support in group (%)', 'Contribution to overall (points)'],
    rows:lc.classBreakdown.map(k => [name(k.label), (k.share * 100).toFixed(1), (k.support * 100).toFixed(1), (k.weightedContribution * 100).toFixed(1)])
      .concat([['All adults', '100.0', (lc.predictedSupport * 100).toFixed(1), (lc.predictedSupport * 100).toFixed(1)]]) };
  fillTable('tbl-classes', chartData.classes.rows);
  drawChart('classes', 'chart-classes', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels, datasets:[{ data:vals, backgroundColor:[t.blue, t.grey, t.navy], barPercentage:0.65 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:40 } },
        plugins:{ valueLabels:{ formatter:r => r.toFixed(0) + '%' } },
        scales:{ x:{ min:0, max:100, ticks:{ stepSize:20 }, title:{ display:true, text:'Predicted support (%)', color:t.ink } }, y:{ grid:{ display:false } } } }) };
  });
}

function renderValueForMoney() {
  const d = state.derived, cur = state.settings.currency;
  const has = d.costTotal > 0;
  $('vfm-empty').hidden = has;
  $('vfm-body').hidden = !has;
  document.querySelectorAll('.cur-cap').forEach(el => { el.textContent = cur + ', for ' + fmtInt(state.settings.population) + ' people covered'; });
  if (!has) return;
  $('v-bcr').textContent = d.bcr.toFixed(2);
  $('v-net').textContent = money(d.net, cur);
  $('v-be').textContent = d.breakEven != null ? d.breakEven.toFixed(2) : 'n/a';
  const big = Math.max(d.benefit, d.costTotal, Math.abs(d.net)) >= 1e9;
  const unit = big ? 1e9 : 1e6, unitName = cur + (big ? ' billion' : ' million');
  const items = COST_KEYS.filter(k => state.costs[k] > 0).map(k => ({ k, v:state.costs[k] })).sort((a, b) => b.v - a.v);
  chartData.costs = { title:'Costs by item (' + cur + ')', header:['Item', 'Cost (' + cur + ')', 'Share (%)'], rows:items.map(x => [COST_NAME[x.k], Math.round(x.v), (x.v / d.costTotal * 100).toFixed(1)]) };
  const cbig = d.costTotal >= 1e9, cunit = cbig ? 1e9 : 1e6;
  drawChart('costs', 'chart-costs', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:items.map(x => COST_NAME[x.k]), datasets:[{ data:items.map(x => x.v / cunit), backgroundColor:t.blue, barPercentage:0.7 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:70 } },
        plugins:{ valueLabels:{ formatter:(r, i) => r.toFixed(2) + ' (' + (items[i].v / d.costTotal * 100).toFixed(0) + '%)' },
          tooltip:{ callbacks:{ label:i => money(items[i.dataIndex].v, cur) } } },
        scales:{ x:{ beginAtZero:true, title:{ display:true, text:cur + (cbig ? ' billion' : ' million'), color:t.ink } }, y:{ grid:{ display:false } } } }) };
  });
  chartData.bc = { title:'Value of lives saved, cost and net benefit (' + cur + ')', header:['Item', 'Value (' + cur + ')'], rows:[['Value of lives saved', Math.round(d.benefit)], ['Total cost', Math.round(d.costTotal)], ['Net benefit', Math.round(d.net)]] };
  drawChart('bc', 'chart-bc', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:['Value of lives saved', 'Total cost', 'Net benefit'], datasets:[{ data:[d.benefit / unit, d.costTotal / unit, d.net / unit], backgroundColor:[t.navy, t.grey, d.net >= 0 ? t.blue : t.rust], barPercentage:0.65 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:60 } },
        plugins:{ valueLabels:{ formatter:r => r.toFixed(2) }, tooltip:{ callbacks:{ label:i => money(i.raw * unit, cur) } } },
        scales:{ x:{ title:{ display:true, text:unitName, color:t.ink } }, y:{ grid:{ display:false } } } }) };
  });
  const tor = computeTornado(state);
  chartData.tornado = { title:'Benefit to cost ratio at minus and plus 20% of each input', header:['Input', 'Ratio at minus 20%', 'Ratio at plus 20%'], rows:tor.map(r => [r.label, r.lo.toFixed(2), r.hi.toFixed(2)]) };
  drawChart('tornado', 'chart-tornado', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:tor.map(r => r.label), datasets:[{ data:tor.map(r => [Math.min(r.lo, r.hi), Math.max(r.lo, r.hi)]), backgroundColor:t.blue, barPercentage:0.7 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:80 } },
        plugins:{ valueLabels:{ formatter:r => r[0].toFixed(2) + ' to ' + r[1].toFixed(2) },
          tooltip:{ callbacks:{ label:i => 'Ratio from ' + i.raw[0].toFixed(2) + ' to ' + i.raw[1].toFixed(2) } } },
        scales:{ x:{ beginAtZero:false, title:{ display:true, text:'Benefit to cost ratio (current ' + d.bcr.toFixed(2) + ')', color:t.ink },
            grid:{ color:ctx => Math.abs(ctx.tick.value - d.bcr) < 1e-9 ? '#1B1F23' : t.grid } }, y:{ grid:{ display:false } } } }) };
  });
  const lo = computeDerived(Object.assign({}, state, { config:Object.assign({}, state.config, { lives:STUDY_MIN }) })).bcr;
  const hi = computeDerived(Object.assign({}, state, { config:Object.assign({}, state.config, { lives:STUDY_MAX }) })).bcr;
  $('bcr-range').textContent = 'Across the survey range of ' + STUDY_MIN + ' to ' + STUDY_MAX + ' lives saved per 100,000, the ratio runs from ' +
    lo.toFixed(2) + ' to ' + hi.toFixed(2) + '. The value of lives saved equals the cost at ' + (d.breakEven != null ? d.breakEven.toFixed(2) : 'n/a') + ' lives saved per 100,000.';
}

/* ---------- Chart downloads: high resolution, with title and source ---------- */
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
function csvCell(v) { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function toCSV(header, rows) { return [header].concat(rows).map(r => r.map(csvCell).join(',')).join('\r\n'); }
function stamp() { const d = new Date(); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); }
function chartDownload(key, act, btn) {
  if (act === 'table') {
    const box = btn.closest('figure').querySelector('.chart-table');
    if (!box) return;
    box.hidden = !box.hidden;
    btn.setAttribute('aria-expanded', box.hidden ? 'false' : 'true');
    btn.textContent = box.hidden ? 'Show data table' : 'Hide data table';
    return;
  }
  const cd = chartData[key];
  if (act === 'csv') {
    if (!cd) return;
    downloadBlob(new Blob(['﻿' + toCSV(cd.header, cd.rows)], { type:'text/csv;charset=utf-8' }), 'emandeval-' + key + '-' + stamp() + '.csv');
    toast('Data downloaded', [cd.title + ' (CSV)']);
    return;
  }
  if (act === 'png') {
    const builder = chartBuilders[key];
    if (!builder || !window.Chart) return;
    const W = 1600, H = 1000;
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + W + 'px;height:' + H + 'px;';
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    holder.appendChild(cv); document.body.appendChild(holder);
    const cfg = builder();
    cfg.options.responsive = false; cfg.options.animation = false; cfg.options.devicePixelRatio = 1;
    cfg.options.layout = cfg.options.layout || {}; cfg.options.layout.padding = { top:20, right:110, bottom:20, left:30 };
    cfg.options.plugins.title = { display:true, text:cd ? cd.title : key, align:'start', font:{ size:30, weight:'700' }, color:'#0B2545', padding:{ bottom:6 } };
    cfg.options.plugins.subtitle = { display:true, text:[ctxLabel(), 'Source: eMANDEVAL Future ' + APP_VERSION + ', two-class latent class model'], align:'start', font:{ size:17 }, color:'#4B5563', padding:{ bottom:24 } };
    cfg.options.plugins.valueLabels = Object.assign({}, cfg.options.plugins.valueLabels, { size:22 });
    ['x', 'y', 'r'].forEach(ax => {
      const s = cfg.options.scales && cfg.options.scales[ax];
      if (s) { s.ticks = Object.assign({}, s.ticks, { font:{ size:20 } }); if (s.title) s.title.font = { size:21, weight:'600' }; }
    });
    if (cfg.options.plugins.legend && cfg.options.plugins.legend.display) cfg.options.plugins.legend.labels = Object.assign({}, cfg.options.plugins.legend.labels, { font:{ size:20 }, boxWidth:22, boxHeight:22 });
    const bg = { id:'bgWhite', beforeDraw(c) { const x = c.ctx; x.save(); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.restore(); } };
    cfg.plugins = (cfg.plugins || []).concat([bg]);
    const ch = new Chart(cv, cfg);
    cv.toBlob(b => {
      downloadBlob(b, 'emandeval-' + key + '-' + stamp() + '.png');
      ch.destroy(); holder.remove();
      toast('Chart downloaded', [(cd ? cd.title : key) + ' (PNG, 1600 by 1000 pixels)']);
    }, 'image/png');
  }
}

/* =======================================================================
   Saved options and comparison
   ======================================================================= */
function saveOption() {
  if (state.scenarios.length >= MAX_SAVED) { toast('Comparison is full', ['Up to ' + MAX_SAVED + ' options can be saved. Delete one under Compare options.'], 'warn'); return; }
  if (pendingDiff().length) toast('Saving the applied design', ['Changes not yet applied are not included.'], 'warn');
  const snap = snapshot();
  snap.name = 'Option ' + (state.scenarios.length + 1);
  snap.derived = computeDerived(snap);
  state.scenarios.push(snap);
  persistSaved();
  updateSavedCount();
  toast(snap.name + ' saved', ['Predicted support ' + (snap.derived.support * 100).toFixed(1) + '%', state.scenarios.length + ' of ' + MAX_SAVED + ' options saved. Open Compare options to view them.'], 'good');
}
function updateSavedCount() {
  const n = state.scenarios.length;
  const el = $('saved-count');
  el.hidden = n === 0; el.textContent = n;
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
  state.scenarios.forEach(s => { s.derived = computeDerived(s); });
  const S = state.scenarios, bd = S[0].derived;
  const sameCur = S.every(s => s.settings.currency === S[0].settings.currency);
  const head = '<tr><th scope="col">Feature</th>' + S.map((s, i) =>
    '<th scope="col"><input class="opt-name" type="text" value="' + esc(s.name) + '" data-i="' + i + '" aria-label="Name of option ' + (i + 1) + '" maxlength="40" />' +
    '<span class="opt-acts"><button type="button" class="link-btn" data-load="' + i + '">Load into design</button> <button type="button" class="link-btn danger" data-del="' + i + '">Delete</button></span></th>').join('') + '</tr>';
  const row = (label, fn) => '<tr><th scope="row">' + esc(label) + '</th>' + S.map((s, i) => '<td>' + fn(s, i) + '</td>').join('') + '</tr>';
  let body = '';
  body += row('Country', s => esc(COUNTRY_NAME[s.config.country]));
  body += row('Outbreak', s => esc(OUTBREAK_NAME[s.config.outbreak]));
  body += row('Applies to', s => esc(SCOPE_SHORT[s.config.scope]));
  body += row('Opt out', s => esc(EX_SHORT[s.config.exemptions]));
  body += row('Ends at', s => Math.round(s.config.coverage * 100) + '%');
  body += row('Lives saved per 100,000', s => esc(s.config.lives + (s.derived.extrapolated ? ' (outside survey range)' : '')));
  body += row('Predicted support', (s, i) => '<strong>' + fmtPct(s.derived.support * 100, 1) + '</strong>' + (i ? esc(diffText(s.derived.support * 100, bd.support * 100, v => v.toFixed(1) + ' points')) : ''));
  body += row('Lives saved', (s, i) => esc(fmtLives(s.derived.livesTotal) + (i ? diffText(s.derived.livesTotal, bd.livesTotal, fmtLives) : '')));
  body += row('Value of lives saved', (s, i) => esc(money(s.derived.benefit, s.settings.currency) + (i && sameCur ? diffText(s.derived.benefit, bd.benefit, v => money(v, s.settings.currency)) : '')));
  body += row('Total cost', s => esc(s.derived.costTotal > 0 ? money(s.derived.costTotal, s.settings.currency) : 'Not entered'));
  body += row('Net benefit', s => esc(s.derived.costTotal > 0 ? money(s.derived.net, s.settings.currency) : 'Needs costs'));
  body += row('Benefit to cost ratio', (s, i) => esc(s.derived.bcr != null ? s.derived.bcr.toFixed(2) + (i && bd.bcr != null ? diffText(s.derived.bcr, bd.bcr, v => v.toFixed(2)) : '') : 'Needs costs'));
  $('compare-table').querySelector('thead').innerHTML = head;
  $('compare-table').querySelector('tbody').innerHTML = body;
  chartData.compare = { title:'Predicted support of saved options', header:['Option', 'Support (%)'], rows:S.map(s => [s.name, (s.derived.support * 100).toFixed(1)]) };
  drawChart('compare', 'chart-compare', () => {
    const t = pal();
    return { type:'bar',
      data:{ labels:S.map(s => s.name), datasets:[{ data:S.map(s => s.derived.support * 100), backgroundColor:S.map((s, i) => i === 0 ? t.navy : t.blue), barPercentage:0.6 }] },
      options:baseOpts({ indexAxis:'y', layout:{ padding:{ right:40 } },
        plugins:{ valueLabels:{ formatter:r => r.toFixed(1) + '%' } },
        scales:{ x:{ min:0, max:100, ticks:{ stepSize:20 }, title:{ display:true, text:'Predicted support (%)', color:t.ink } }, y:{ grid:{ display:false } } } }) };
  });
}
function deleteOption(i) {
  const name = state.scenarios[i].name;
  state.scenarios.splice(i, 1);
  persistSaved(); renderCompare(); updateSavedCount();
  toast(name + ' deleted', [state.scenarios.length + ' option' + (state.scenarios.length === 1 ? '' : 's') + ' remain.']);
}
function loadOption(i) {
  const s = state.scenarios[i];
  writeForm(s);
  applyForm('silent');
  selectTab('workspace');
  toast(s.name + ' loaded', ['The design and results now show this option.'], 'good');
}

/* =======================================================================
   Exports
   ======================================================================= */
function exportRows() {
  return state.scenarios.length ? state.scenarios : [Object.assign(snapshot(), { name:'Current design', derived:state.derived })];
}
function exportCSV() {
  const rows = exportRows();
  const header = ['option', 'country', 'outbreak', 'applies_to', 'opt_out', 'ends_at_percent', 'lives_per_100k', 'outside_survey_range',
    'predicted_support_percent', 'supporter_share', 'supporter_support', 'resister_share', 'resister_support',
    'population', 'lives_saved', 'valuation', 'value_input', 'life_years_per_death', 'currency', 'value_of_lives_saved']
    .concat(COST_KEYS.map(k => 'cost_' + k)).concat(['total_cost', 'net_benefit', 'benefit_cost_ratio', 'break_even_lives_per_100k',
    'hospital_admissions_avoided', 'icu_admissions_avoided', 'tool_version']);
  const out = rows.map(s => {
    const d = computeDerived(s), c = s.config, st = s.settings;
    const sup = d.lc.classBreakdown.find(k => k.label === 'supporter'), res = d.lc.classBreakdown.find(k => k.label === 'resister');
    return [s.name, COUNTRY_NAME[c.country], OUTBREAK_NAME[c.outbreak], SCOPE_NAME[c.scope], EX_NAME[c.exemptions], Math.round(c.coverage * 100),
      c.lives, d.extrapolated ? 'yes' : 'no', (d.support * 100).toFixed(2), sup.share.toFixed(5), (sup.support * 100).toFixed(2),
      res.share.toFixed(5), (res.support * 100).toFixed(2), st.population, d.livesTotal.toFixed(2), METRIC_NAME[st.metric], st.value,
      st.metric === 'vsly' ? st.lyPerDeath : '', st.currency, Math.round(d.benefit)]
      .concat(COST_KEYS.map(k => s.costs ? Math.round(s.costs[k] || 0) : ''))
      .concat([d.costTotal > 0 ? Math.round(d.costTotal) : '', d.costTotal > 0 ? Math.round(d.net) : '', d.bcr != null ? d.bcr.toFixed(3) : '',
        d.breakEven != null ? d.breakEven.toFixed(3) : '', Math.round(d.hosp), Math.round(d.icu), APP_VERSION]);
  });
  downloadBlob(new Blob(['﻿' + toCSV(header, out)], { type:'text/csv;charset=utf-8' }), 'emandeval-options-' + stamp() + '.csv');
  toast('Spreadsheet downloaded', [rows.length + ' option' + (rows.length === 1 ? '' : 's') + ' in CSV format']);
}
function briefContent() {
  const rows = exportRows();
  const today = new Date().toLocaleDateString('en-AU', { day:'numeric', month:'long', year:'numeric' });
  const blocks = [];
  blocks.push({ type:'title', text:'Vaccine mandate options: summary brief' });
  blocks.push({ type:'small', text:'Prepared with eMANDEVAL Future, version ' + APP_VERSION + ', on ' + today + '. ' + toolUrl() });
  blocks.push({ type:'h1', text:'Key points' });
  rows.forEach(s => blocks.push({ type:'bullet', runs:[{ text:s.name + ': ', bold:true }, { text:summaryText(s, computeDerived(s)) }] }));
  blocks.push({ type:'h1', text:'Options compared' });
  const tbl = [['', ...rows.map(s => s.name)]];
  const add = (lab, fn) => tbl.push([lab, ...rows.map(s => fn(s, computeDerived(s)))]);
  add('Country', s => COUNTRY_NAME[s.config.country]);
  add('Outbreak', s => OUTBREAK_NAME[s.config.outbreak]);
  add('Applies to', s => SCOPE_SHORT[s.config.scope]);
  add('Opt out', s => EX_SHORT[s.config.exemptions]);
  add('Ends at', s => Math.round(s.config.coverage * 100) + '%');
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
  if (notes) { blocks.push({ type:'h1', text:'Notes' }); notes.split(/\n{2,}/).forEach(p => blocks.push({ type:'p', text:p.trim() })); }
  blocks.push({ type:'h1', text:'Reading these figures' });
  [
    'Predicted support is the share of adults expected to choose the mandate over no mandate in a discrete choice survey, from a two-class latent class model for each country and outbreak situation. It describes stated acceptability, not vaccination, compliance or voting.',
    'Lives saved is an assumption set by the user. The survey tested 10 to 40 lives saved per 100,000; values outside that range are extrapolations.',
    'Costs are user inputs or indicative values for the people covered. Indicative values use national COVID-19 programme spending per resident and United States employer compliance cost estimates. No discounting is applied.',
    'Legal, ethical, equity and political questions are outside the scope of these figures.'
  ].forEach(t => blocks.push({ type:'bullet', text:t }));
  blocks.push({ type:'h2', text:'Sources for default values' });
  REFERENCES.forEach(t => blocks.push({ type:'small', text:t }));
  return blocks;
}
const REFERENCES = [
  'Australian Taxation Office (2022). Foreign exchange rates, calendar year ending 31 December 2021.',
  'CE Delft (2020). Health costs of air pollution in European cities and the linkage with transport. CE Delft for the European Public Health Alliance, Delft.',
  'Occupational Safety and Health Administration (2021). COVID-19 Vaccination and Testing; Emergency Temporary Standard. Federal Register 86(212), 61402.',
  'Office of Impact Analysis (2026). Value of statistical life: guidance note. Department of the Prime Minister and Cabinet, Canberra.',
  'Pifarré i Arolas, H. et al. (2021). Years of life lost to COVID-19 in 81 countries. Scientific Reports 11, 3504.',
  'Quinet, E. (2013). L’évaluation socio-économique des investissements publics. Commissariat général à la stratégie et à la prospective, Paris. Values in 2018 euros from France Stratégie (2022).',
  'Salje, H. et al. (2020). Estimating the burden of SARS-CoV-2 in France. Science 369(6500), 208-211.',
  'van Essen, H. et al. (2019). Handbook on the external costs of transport, version 2019. CE Delft for the European Commission, DG MOVE.',
  'Cost items: see the method document for each national source (Australian Immunisation Register contract, Australian Government vaccine information campaign, COVID-19 Vaccine Claims Scheme, TousAntiCovid, ONIAM, Italian Green Pass platform and Decree-Law 4/2022).'
];
function exportDocx() {
  try {
    const bytes = window.DocxLite.buildDocx(briefContent(), { title:'Vaccine mandate options: summary brief', author:'eMANDEVAL Future' });
    downloadBlob(new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'emandeval-brief-' + stamp() + '.docx');
    toast('Word brief downloaded', [exportRows().length + ' option' + (exportRows().length === 1 ? '' : 's') + ' included']);
  } catch (e) { console.error(e); toast('The Word file could not be created', ['Try the print option instead.'], 'warn'); }
}
function exportPrint() {
  let h = '', inList = false;
  briefContent().forEach(b => {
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
  if (!state.scenarios.length) { toast('Nothing to save', ['Save an option from the results first.'], 'warn'); return; }
  const data = { tool:'eMANDEVAL Future', version:APP_VERSION, saved:state.scenarios.map(s => ({ name:s.name, config:s.config, settings:s.settings, costs:s.costs, allowExtrap:s.allowExtrap })) };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type:'application/json' }), 'emandeval-options-' + stamp() + '.json');
  toast('Options saved to a file', [state.scenarios.length + ' option' + (state.scenarios.length === 1 ? '' : 's')]);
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
      persistSaved(); renderCompare(); updateSavedCount();
      toast('Options loaded', [state.scenarios.length + ' option' + (state.scenarios.length === 1 ? '' : 's') + ' from ' + file.name], 'good');
    } catch (e) { toast('File not recognised', ['The file does not contain eMANDEVAL options.'], 'warn'); }
  };
  r.readAsText(file);
}
/* Accept only known values, so links and files cannot inject anything.
   Version 5.0 cost keys are mapped to the 5.1 items. */
const OLD_COST = { it:'digital', comms:'info', enf:'verify', comp:'comp', admin:'admin', other:'other' };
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
    name:String(o.name || 'Option').slice(0, 40),
    config:{ country:c.country, outbreak:c.outbreak, scope:c.scope, exemptions:c.exemptions, coverage:cov, lives },
    settings:{ population:Math.max(0, Number(s.population) || 0), metric, value:Math.max(0, Number(s.value) || VALUES[metric][c.country].v),
      lyPerDeath:Math.max(0, Number(s.lyPerDeath) || LY_PER_DEATH_DEFAULT), currency:currencyFor(c.country) },
    costs:null, allowExtrap:allow
  };
  snap.settings.valuePerLife = perDeathValue(snap.settings);
  if (o.costs) {
    const k = {}; let any = false;
    COST_KEYS.forEach(x => { k[x] = 0; });
    Object.keys(o.costs).forEach(x => {
      const key = COST_KEYS.indexOf(x) !== -1 ? x : OLD_COST[x];
      if (key) { k[key] += Math.max(0, Number(o.costs[x]) || 0); }
    });
    COST_KEYS.forEach(x => { if (k[x] > 0) any = true; });
    snap.costs = any ? k : null;
  }
  return snap;
}

/* =======================================================================
   Share links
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
      history.replaceState(null, '', location.pathname + location.search + '#workspace');
      return data.saved && data.saved.length ? 'compare' : 'workspace';
    } catch (e) { return null; }
  }
  if (h.indexOf('country=') !== -1) {
    try {
      const p = new URLSearchParams(h.slice(1));
      const L = Number(p.get('lives'));
      const snap = validSnap({ config:{ country:p.get('country'), outbreak:p.get('outbreak'), scope:p.get('scope'), exemptions:p.get('exemptions'),
        coverage:p.get('coverage'), lives:p.get('lives') }, settings:{ population:p.get('pop'), metric:'vsl' }, allowExtrap:L < STUDY_MIN || L > STUDY_MAX });
      if (snap) writeForm(snap);
      history.replaceState(null, '', location.pathname + location.search + '#workspace');
      return snap ? 'workspace' : null;
    } catch (e) { return null; }
  }
  return null;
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
  try { const w = validSnap(JSON.parse(localStorage.getItem(LS_WORK) || 'null')); if (w) writeForm(w); } catch (e) {}
  try {
    const list = JSON.parse(localStorage.getItem(LS_SAVED) || '[]');
    if (Array.isArray(list)) state.scenarios = list.map(validSnap).filter(Boolean).slice(0, MAX_SAVED);
  } catch (e) {}
}
function prefs() { try { return JSON.parse(localStorage.getItem(LS_PREF) || '{}') || {}; } catch (e) { return {}; } }
function setPref(k, v) { const p = prefs(); p[k] = v; try { localStorage.setItem(LS_PREF, JSON.stringify(p)); } catch (e) {} }

/* =======================================================================
   Notices (bottom right)
   ======================================================================= */
function toast(title, lines, kind) {
  if (typeof lines === 'string' && (lines === 'good' || lines === 'warn')) { kind = lines; lines = null; }
  const box = $('toasts');
  if (!box) return;
  while (box.children.length >= 3) box.firstElementChild.remove();
  const t = document.createElement('div');
  t.className = 'toast' + (kind === 'warn' ? ' warn' : kind === 'good' ? ' good' : '');
  t.setAttribute('role', 'status');
  t.innerHTML = '<div class="toast-body"><p class="toast-title"></p>' + (lines && lines.length ? '<ul></ul>' : '') + '</div>' +
    '<button type="button" class="toast-x" aria-label="Dismiss notice">×</button>';
  t.querySelector('.toast-title').textContent = title;
  if (lines && lines.length) { const ul = t.querySelector('ul'); lines.forEach(l => { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); }); }
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 250); };
  t.querySelector('.toast-x').addEventListener('click', close);
  let timer = setTimeout(close, 6500);
  t.addEventListener('mouseenter', () => clearTimeout(timer));
  t.addEventListener('mouseleave', () => { timer = setTimeout(close, 3000); });
  box.appendChild(t);
}
function copyText(text, title, line) {
  const ok = () => toast(title, line ? [line] : null, 'good');
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    if (done) ok(); else toast('Copy failed', ['Please copy by hand.'], 'warn');
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, fallback);
  else fallback();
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

/* =======================================================================
   Tabs
   ======================================================================= */
const TABS = ['overview', 'workspace', 'compare', 'method', 'about'];
function selectTab(name, opts) {
  opts = opts || {};
  if (TABS.indexOf(name) === -1) name = 'overview';
  TABS.forEach(t => {
    const on = t === name;
    $('tab-' + t).setAttribute('aria-selected', on ? 'true' : 'false');
    $('tab-' + t).tabIndex = on ? 0 : -1;
    $(t).hidden = !on;
  });
  if (!opts.noHash) history.replaceState(null, '', location.pathname + location.search + '#' + name);
  if (name === 'compare') renderCompare();
  if (name === 'workspace') renderSub(activeSub);
  if (opts.anchor) { const a = $(opts.anchor); if (a) setTimeout(() => a.scrollIntoView({ behavior:reduceMotion ? 'auto' : 'smooth', block:'start' }), 30); }
  else if (!opts.keepScroll) window.scrollTo({ top:0, behavior:'auto' });
  if (opts.focus) $('tab-' + name).focus();
}
const SUBS = ['summary', 'drivers', 'rank', 'country', 'vfm', 'groups'];
function selectSub(name, focus) {
  activeSub = name;
  SUBS.forEach(s => {
    const on = s === name;
    $('st-' + s).setAttribute('aria-selected', on ? 'true' : 'false');
    $('st-' + s).tabIndex = on ? 0 : -1;
    $('sp-' + s).hidden = !on;
  });
  renderSub(name);
  if (focus) $('st-' + name).focus();
}
function tabKeys(list, ids, select) {
  list.addEventListener('keydown', e => {
    const i = ids.indexOf(document.activeElement.id);
    if (i === -1) return;
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % ids.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = ids.length - 1;
    if (j == null) return;
    e.preventDefault();
    select(j);
  });
}

/* =======================================================================
   Display preferences
   ======================================================================= */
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
  renderSub(activeSub);
  if (!$('compare').hidden) renderCompare();
}

/* =======================================================================
   Actions
   ======================================================================= */
function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  const snap = readForm();
  const prevCountry = snap.config.country;
  Object.assign(snap.config, p);
  if (snap.settings.value === VALUES[snap.settings.metric][prevCountry].v) snap.settings.value = VALUES[snap.settings.metric][p.country].v;
  writeForm(snap);
  selectTab('workspace');
  applyForm('preset');
  toast(PRESET_NAME[name] + ' example loaded', ['Every setting can be changed in the design panel.'], 'good');
}
function resetAll() {
  writeForm(defaultSnap());
  ['fold-value', 'fold-costs', 'fold-adv'].forEach(id => { $(id).open = false; });
  lastIndicative = null;
  refreshPending();
  toast('Design reset', ['All settings are back to their defaults. Select Update results to apply.']);
}
function loadIndicativeCosts(andApply) {
  const country = radioVal('country') || 'AU';
  const pop = Math.max(0, num($('population').value, 1000000));
  const c = indicativeCosts(country, pop);
  COST_KEYS.forEach(k => { $('c-' + k).value = c[k]; });
  lastIndicative = { country, pop, costs:c };
  $('fold-costs').open = true;
  if (andApply) { applyForm('costs'); selectSub('vfm'); }
  else {
    refreshPending();
    toast('Indicative costs entered', ['Total ' + money(costTotalOf(c), currencyFor(country)) + ' for ' + fmtInt(pop) + ' people in ' + COUNTRY_NAME[country] + '.', 'Select Update results to apply.']);
  }
}
/* Keep indicative costs in step with country and population, unless edited. */
function maybeRefreshIndicative() {
  if (!lastIndicative) return;
  const same = COST_KEYS.every(k => Math.round(num($('c-' + k).value, 0)) === lastIndicative.costs[k]);
  if (!same) { lastIndicative = null; return; }
  const country = radioVal('country') || 'AU';
  const pop = Math.max(0, num($('population').value, 1000000));
  if (country === lastIndicative.country && pop === lastIndicative.pop) return;
  const c = indicativeCosts(country, pop);
  COST_KEYS.forEach(k => { $('c-' + k).value = c[k]; });
  lastIndicative = { country, pop, costs:c };
}
function onCountryOrMetricChange(prevCountry, prevMetric) {
  const v = num($('value').value, 0);
  if (Math.round(v) === VALUES[prevMetric][prevCountry].v) $('value').value = VALUES[radioVal('metric')][radioVal('country')].v;
}
function renderCostSources() {
  const tb = $('tbl-costsrc').querySelector('tbody');
  const pp = { AU:costPerPerson('AU'), FR:costPerPerson('FR'), IT:costPerPerson('IT') };
  tb.innerHTML = COST_KEYS.filter(k => k !== 'other').map(k => {
    const b = COST_BASIS[k];
    const basis = b.all ? b.all : 'Australia: ' + b.AU + ' France: ' + b.FR + ' Italy: ' + b.IT;
    return '<tr><th scope="row">' + esc(COST_NAME[k]) + '</th><td>' + pp.AU[k].toFixed(2) + '</td><td>' + pp.FR[k].toFixed(2) + '</td><td>' + pp.IT[k].toFixed(2) + '</td><td>' + esc(basis) + '</td></tr>';
  }).join('') + '<tr class="total"><th scope="row">Total per person</th>' + ['AU', 'FR', 'IT'].map(c => '<td>' + COST_KEYS.reduce((a, k) => a + pp[c][k], 0).toFixed(2) + '</td>').join('') + '<td></td></tr>';
}

/* =======================================================================
   Init
   ======================================================================= */
function init() {
  document.querySelectorAll('.app-version').forEach(el => { el.textContent = APP_VERSION; });
  document.querySelectorAll('.app-date').forEach(el => { el.textContent = APP_DATE; });
  $('footer-year').textContent = String(new Date().getFullYear());
  $('cite-text').textContent = 'Genie, M. (' + new Date().getFullYear() + '). eMANDEVAL Future: vaccine mandate policy decision aid (version ' + APP_VERSION +
    ') [Web application]. Newcastle Business School, The University of Newcastle. ' + toolUrl();
  if (/[?&]embed=1\b/.test(location.search)) document.body.classList.add('embed');
  renderCostSources();

  const p = prefs();
  applyTextSize(p.text == null ? 1 : p.text);
  if (p.hc) { document.body.classList.add('hc'); $('contrast-toggle').checked = true; }
  if (p.auto) $('auto-update').checked = true;

  loadStored();
  const linkTab = readLink();
  setSliderRange();
  Object.assign(state, readForm());
  formPrev = { country:radioVal('country'), metric:radioVal('metric') };
  state.derived = computeDerived(state);
  renderHeadline(false);
  renderSummary();
  updateSavedCount();
  refreshPending();

  /* Tabs */
  TABS.forEach(t => $('tab-' + t).addEventListener('click', () => selectTab(t)));
  tabKeys(document.querySelector('.tabs'), TABS.map(t => 'tab-' + t), j => selectTab(TABS[j], { focus:true }));
  SUBS.forEach(s => $('st-' + s).addEventListener('click', () => selectSub(s)));
  tabKeys(document.querySelector('.subtabs'), SUBS.map(s => 'st-' + s), j => selectSub(SUBS[j], true));
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); selectTab(g.dataset.go, { anchor:g.dataset.anchor }); return; }
    const tl = e.target.closest('[data-tab-link]');
    if (tl) { e.preventDefault(); selectTab(tl.dataset.tabLink); }
  });
  const fromHash = (location.hash || '').replace('#', '');
  selectTab(linkTab || (TABS.indexOf(fromHash) !== -1 ? fromHash : 'overview'), { noHash:!linkTab && !fromHash, keepScroll:true });
  window.addEventListener('hashchange', () => {
    const h = location.hash.replace('#', '');
    if (TABS.indexOf(h) !== -1) selectTab(h, { noHash:true });
  });

  /* Design form */
  const form = $('design');
  form.addEventListener('submit', e => { e.preventDefault(); applyForm('button'); });
  form.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'country' || t.name === 'metric') { onCountryOrMetricChange(formPrev.country, formPrev.metric); }
    formPrev = { country:radioVal('country'), metric:radioVal('metric') };
    if (t.id === 'allow-extrap') setSliderRange();
    if (t.id === 'auto-update') { setPref('auto', t.checked); toast(t.checked ? 'Automatic updates on' : 'Automatic updates off', [t.checked ? 'Results update after each change.' : 'Select Update results to apply changes.']); }
    if (t.name === 'country' || t.id === 'population') maybeRefreshIndicative();
    refreshPending();
  });
  form.addEventListener('input', e => { if (e.target.matches('input[type="range"], input[type="number"]')) refreshPending(); });
  document.querySelectorAll('.stepper').forEach(b => b.addEventListener('click', () => {
    const sl = $('lives');
    sl.value = Math.min(+sl.max, Math.max(+sl.min, num(sl.value, 25) + Number(b.dataset.step)));
    refreshPending();
  }));
  $('apply-btn').addEventListener('click', () => applyForm('button'));
  $('undo-btn').addEventListener('click', undoPending);
  $('value-default').addEventListener('click', () => { $('value').value = VALUES[radioVal('metric')][radioVal('country')].v; refreshPending(); });
  $('reset-all').addEventListener('click', resetAll);
  $('load-costs').addEventListener('click', () => loadIndicativeCosts(false));
  $('clear-costs').addEventListener('click', () => { COST_KEYS.forEach(k => { $('c-' + k).value = 0; }); lastIndicative = null; refreshPending(); toast('Costs cleared', ['Select Update results to apply.']); });
  $('vfm-load').addEventListener('click', () => loadIndicativeCosts(true));
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.preset)));

  /* Results */
  $('rank-more').addEventListener('click', () => {
    const b = $('rank-more'); b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); renderRank();
  });
  $('tbl-rank').addEventListener('click', e => {
    const b = e.target.closest('[data-use]'); if (!b) return;
    const [sc, ex, cv] = b.dataset.use.split('|');
    setRadio('scope', sc); setRadio('exemptions', ex); setRadio('coverage', cv);
    applyForm('rank');
  });
  document.querySelectorAll('figure.chart').forEach(fig => fig.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    chartDownload(fig.dataset.chart, b.dataset.act, b);
  }));
  $('save-option').addEventListener('click', saveOption);
  $('copy-summary').addEventListener('click', () => copyText(summaryText(state, state.derived) + '\n\neMANDEVAL Future ' + APP_VERSION + ', ' + toolUrl(), 'Summary copied', 'Paste it into a document or email.'));
  $('copy-link').addEventListener('click', () => copyText(linkFor(false), 'Link copied', 'The link opens this design with its results.'));

  /* Compare */
  $('share-all').addEventListener('click', () => {
    if (!state.scenarios.length) { toast('Nothing to share', ['Save an option from the results first.'], 'warn'); return; }
    copyText(linkFor(true), 'Link copied', 'The link opens all ' + state.scenarios.length + ' saved options.');
  });
  $('compare-table').addEventListener('click', e => {
    const d = e.target.closest('[data-del]'); if (d) { deleteOption(+d.dataset.del); return; }
    const l = e.target.closest('[data-load]'); if (l) loadOption(+l.dataset.load);
  });
  $('compare-table').addEventListener('change', e => {
    if (!e.target.classList.contains('opt-name')) return;
    const i = +e.target.dataset.i;
    state.scenarios[i].name = (e.target.value || '').trim().slice(0, 40) || ('Option ' + (i + 1));
    persistSaved(); renderCompare();
    toast('Option renamed', [state.scenarios[i].name]);
  });
  $('export-csv').addEventListener('click', exportCSV);
  $('export-docx').addEventListener('click', exportDocx);
  $('export-pdf').addEventListener('click', exportPrint);
  $('export-json').addEventListener('click', exportJSON);
  $('import-json').addEventListener('change', e => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ''; });
  $('clear-all').addEventListener('click', () => {
    if (!state.scenarios.length) return;
    if (!confirm('Delete all saved options? This cannot be undone.')) return;
    state.scenarios = []; persistSaved(); renderCompare(); updateSavedCount();
    toast('All saved options deleted');
  });

  /* Display */
  $('text-dec').addEventListener('click', () => applyTextSize((prefs().text == null ? 1 : prefs().text) - 1));
  $('text-inc').addEventListener('click', () => applyTextSize((prefs().text == null ? 1 : prefs().text) + 1));
  $('contrast-toggle').addEventListener('change', e => applyContrast(e.target.checked));
  document.addEventListener('click', e => {
    const m = document.querySelector('.display-menu');
    if (m && m.open && !m.contains(e.target)) m.open = false;
  });

  /* Back to top */
  const topBtn = $('to-top');
  const onScroll = () => { topBtn.hidden = window.scrollY < 500; };
  window.addEventListener('scroll', onScroll, { passive:true });
  onScroll();
  const goTop = e => {
    if (e) e.preventDefault();
    window.scrollTo({ top:0, behavior:reduceMotion ? 'auto' : 'smooth' });
    setTimeout(() => { const f = document.querySelector('.tab[aria-selected="true"]'); if (f) f.focus({ preventScroll:true }); }, 400);
  };
  topBtn.addEventListener('click', goTop);
  $('footer-top').addEventListener('click', goTop);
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
window.eMANDEVAL = { version:APP_VERSION, computeSupportLC, computeDerived, computeDrivers, rankDesigns, livesToMatch, costPerPerson, indicativeCosts, VALUES };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
