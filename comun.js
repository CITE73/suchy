// comun.js — lógica compartida por los módulos (app.js) y el dashboard: productos, motor de costos ABC,
// formato, historial local y sincronización con Google Sheets. Se corrige aquí una sola vez.
const EMPRESA = 'SUCHY';
const STORAGE_KEY = 'suchy_lotes';          // un solo historial local; cada lote lleva su `producto`
const IGV = 0.18;                            // IGV = precio × 1.18 (nunca precio − precio/1.18)
const HORAS_DIA = 8;
const AGUA_L_X_KG = 2 / 14;                  // 2 litros de agua por cada 14 kg de fruta (despulpado)
const FLETE_KG = 0.10;                       // S/ por kg de fruta (ambos productos)

// Envases por unidad: Tablero de Control del Excel, según la presentación. Litros = kg (1 L = 1 kg).
// ⚠ «2.5 Litro Bolsa» no tiene precio en el Tablero: se usa S/ 2.00 de la hoja Datos. Confirmar.
const PRESENTACIONES = {
  '0.5 Litro Doypack':  { l: 0.5, p: 0.93, d: 'Doypack con válvula' },
  '1 Litro Bolsa':      { l: 1,   p: 0.50, d: 'Bolsa de polietileno HDPE' },
  '1.8 Litro Bolsa':    { l: 1.8, p: 1.00, d: 'Bolsa de polietileno HDPE' },
  '1.8 Litro Galonera': { l: 1.8, p: 1.80, d: 'Galonero' },
  '2 Litro Bolsa':      { l: 2,   p: 1.50, d: 'Bolsa de polietileno HDPE' },
  '2.5 Litro Bolsa':    { l: 2.5, p: 2.00, d: 'Bolsa de polietileno HDPE (precio de la hoja Datos)' },
};
const PRES_DEFECTO = '1 Litro Bolsa';

// ───────── PRODUCTOS ─────────
// Etapa: merma (% de peso) · minMaq/minHom = minutos por batch de referencia (kgRef de fruta) · minPorKg = minutos por kg que ENTRA (despulpado)
// cite = tarifa CITE por kg que ENTRA a la etapa (solo donde el CITE cobra). Mano de obra, equipos, energía y EPP van DENTRO de esa tarifa a todo costo.
const PRODUCTOS = {
  bebida: {
    id: 'bebida', prefijo: 'Beb', nombre: 'Bebida azucarada', titulo: 'Base de cocona azucarada', archivo: 'index.html',
    kgRef: 14, kgDef: 600, kgMesDef: 1400,
    formula: { pulpa: 0.5742, azucar: 0.4256, goma: 0.0001, sorbato: 0.0001 },     // proporción en peso del producto final
    insumos: [{ k: 'azucar', n: 'Azúcar (S/·kg)', v: 4 }, { k: 'goma', n: 'Goma xantana (S/·kg)', v: 75 }, { k: 'sorbato', n: 'Sorbato de potasio (S/·kg)', v: 20 }],
    fijos: [{ n: 'Jefe de planta (S/·mes)', v: 2000 }, { n: 'Marketing y redes (S/·mes)', v: 200 }, { n: 'Contabilidad y administración (S/·mes)', v: 100 }],
    etapas: [
      { id: 'rec', n: '1. Recepción',                  sub: 'Balanza',                    merma: 0,      minMaq: 5,  minHom: 5 },
      { id: 'sel', n: '2. Selección',                  sub: 'Mesa de selección',          merma: 0.0064, minMaq: 5,  minHom: 5 },
      { id: 'lav', n: '3. Lavado y acondicionamiento', sub: 'Lavadora',                   merma: 0.0654, minMaq: 20, minHom: 20 },
      { id: 'esc', n: '4. Escaldado',                  sub: 'Cocina y olla',              merma: 0,      minMaq: 15, minHom: 15 },
      { id: 'dsp', n: '5. Despulpado',                 sub: 'Despulpadora · +agua',       merma: 0.231,  minPorKg: 2, cite: 1.10 },
      { id: 'for', n: '6. Formulación y mezclado',     sub: 'Pulpa + azúcar + aditivos',  formula: true,   minMaq: 5,  minHom: 5 },
      { id: 'tra', n: '7. Tratamiento térmico',        sub: 'Olla',                       merma: 0.0077, minMaq: 10, minHom: 10 },
      { id: 'env', n: '8. Envasado y enfriamiento',    sub: 'Envasado',                   merma: 0.0346, minMaq: 15, minHom: 15, cite: 0.50 },
      { id: 'alm', n: '9. Almacenamiento',             sub: 'Almacén',                    merma: 0,      minMaq: 5,  minHom: 5 },
    ],
  },
  concentrado: {
    id: 'concentrado', prefijo: 'Con', nombre: 'Concentrado de cocona', titulo: 'Concentrado de cocona', archivo: 'concentrado.html',
    kgRef: 65.4, kgDef: 1400, kgMesDef: 1400,
    formula: null, insumos: [],
    // Proyecto a mediano plazo: solo carga marketing. Sin jefe de planta ni contabilidad.
    fijos: [{ n: 'Marketing y redes (S/·mes)', v: 200 }],
    etapas: [
      { id: 'rec', n: '1. Recepción',                  sub: 'Balanza',             merma: 0,      minMaq: 5,   minHom: 5 },
      { id: 'sel', n: '2. Selección',                  sub: 'Mesa de selección',   merma: 0.005,  minMaq: 5,   minHom: 5 },
      { id: 'lav', n: '3. Lavado y acondicionamiento', sub: 'Lavadora',            merma: 0.04,   minMaq: 20,  minHom: 20 },
      { id: 'esc', n: '4. Escaldado',                  sub: 'Cocina y olla',       merma: 0,      minMaq: 15,  minHom: 15 },
      { id: 'dsp', n: '5. Despulpado',                 sub: 'Despulpadora · +agua', merma: 0.231, minPorKg: 2, cite: 1.10 },
      { id: 'con', n: '6. Concentración',              sub: 'Concentradora · 6 h por batch', merma: 0.65, minMaq: 360, minHom: 20, cite: 1.10 },
      { id: 'env', n: '7. Envasado y enfriamiento',    sub: 'Envasado',            merma: 0.0077, minMaq: 10,  minHom: 10, cite: 0.50 },
      { id: 'alm', n: '8. Almacenamiento',             sub: 'Almacén',             merma: 0.0346, minMaq: 15,  minHom: 15 },
    ],
  },
};
const NOMBRE_ETAPA = {};
Object.values(PRODUCTOS).forEach(pr => pr.etapas.forEach(e => { NOMBRE_ETAPA[pr.id + ':' + e.id] = e.n.replace(/^\d+\.\s*/, ''); }));

// ───────── MOTOR DE COSTOS ABC (función pura) ─────────
function balance(pr, kg) {
  const f = pr.formula; let k = kg;
  return pr.etapas.map(e => {
    const kin = k, kout = e.formula ? kin * (1 + (f.azucar + f.goma + f.sorbato) / f.pulpa) : kin * (1 - e.merma);
    k = kout; return { kin, kout };
  });
}
Object.values(PRODUCTOS).forEach(pr => { pr.ref = balance(pr, pr.kgRef); });

// p = {kg, precio, pres, cliente, kgMes, util, imp, flete, agua, ins:{k:precio}, cite:{etapa:tarifa}, fijos:[S/mes]}
function calcularLote(pr, p) {
  const pp = PRESENTACIONES[p.pres] || PRESENTACIONES[PRES_DEFECTO];
  const fijoMes = p.fijos.reduce((s, v) => s + v, 0);
  const kgMes = p.kgMes > 0 ? p.kgMes : p.kg;
  const fracMes = p.kg / kgMes;                       // proporcional a los kg del lote (el mes se compone de varios lotes); sin tope
  const igvPct = p.cliente === 'fuera' ? IGV : 0;
  const bal = balance(pr, p.kg);
  const kgProd = bal[bal.length - 1].kout;
  const unidades = Math.floor(kgProd / pp.l + 1e-9);

  const etapas = pr.etapas.map((e, i) => {
    const { kin, kout } = bal[i];
    const mMaq = e.minPorKg ? e.minPorKg * kin : e.minMaq * kin / pr.ref[i].kin;
    const mHom = e.minPorKg ? e.minPorKg * kin : e.minHom * kin / pr.ref[i].kin;
    return { ...e, kin, kout, hm: mMaq / 60, hh: mHom / 60 };
  });
  const horasMaq = etapas.reduce((s, f) => s + f.hm, 0), horasHom = etapas.reduce((s, f) => s + f.hh, 0);
  const dias = Math.max(Math.ceil(Math.round(horasMaq * 100) / 100 / HORAS_DIA - 1e-9), 1);   // el cuello de botella manda: horas-máquina

  // directos por etapa: cada insumo y la tarifa CITE se cargan donde se usan
  const kgPulpa = bal[pr.etapas.findIndex(e => e.id === 'dsp')].kout, f = pr.formula;
  const costo_mp = p.kg * p.precio, costo_flete = p.kg * p.flete, costo_agua = p.kg * AGUA_L_X_KG * p.agua;
  const costo_form = f ? kgPulpa * (f.azucar / f.pulpa * p.ins.azucar + f.goma / f.pulpa * p.ins.goma + f.sorbato / f.pulpa * p.ins.sorbato) : 0;
  const costo_insumos = costo_agua + costo_form, costo_emp = unidades * pp.p, costo_admin = fijoMes * fracMes;
  let costo_cite = 0;
  etapas.forEach(e => {
    e.citeS = e.cite ? (p.cite[e.id] ?? e.cite) * e.kin : 0; costo_cite += e.citeS;
    e.ins = e.id === 'rec' ? costo_mp + costo_flete : e.id === 'dsp' ? costo_agua : e.formula ? costo_form : e.id === 'env' ? costo_emp : 0;
    e.adm = horasMaq > 0 ? costo_admin * e.hm / horasMaq : 0;          // driver de la administración: horas-máquina
    e.total = e.ins + e.citeS + e.adm;
  });
  const variable = costo_mp + costo_flete + costo_insumos + costo_emp + costo_cite, fijo = costo_admin, capital = variable + fijo;
  const costo_und = unidades > 0 ? capital / unidades : 0;
  const precio_venta = costo_und * (1 + p.util / 100) * (1 + p.imp / 100), precio_final = precio_venta * (1 + igvPct);
  const cv = unidades > 0 ? variable / unidades : 0, margen = precio_venta - cv, qe = margen > 0 && unidades > 0 ? fijo / margen : null;
  return { entradas: p, pres: p.pres, litros: pp.l, p_envase: pp.p, kg: p.kg, kgMes, fracMes, fijoMes, igvPct, util: p.util,
    kgProd, rendimiento: p.kg > 0 ? kgProd / p.kg * 100 : 0, unidades, etapas, horasMaq, horasHom, dias,
    costo_mp, costo_flete, costo_insumos, costo_emp, costo_cite, costo_admin, variable, fijo, capital, costo_und,
    precio_venta, precio_final, precio_litro: precio_venta / pp.l, utilidad: capital * p.util / 100, qe, ingreso_eq: qe === null ? null : qe * precio_venta };
}

// Texto explicativo del prorrateo de fijos (la regla vive aquí; app.js solo lo muestra)
function notaFijos(kg, kgMes, fm) {
  if (!(kg > 0 && kgMes > 0)) return '';
  return `Este lote es el ${N(kg / kgMes * 100)}% de la base mensual: fijos ${S(fm)} × ${N(kg / kgMes, 3)} = ${S(fm * kg / kgMes)}.`;
}

// ───────── FORMATO ─────────
const $ = id => document.getElementById(id);
const S = v => 'S/ ' + (+v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const N = (v, n = 1) => (+v || 0).toLocaleString('es-PE', { maximumFractionDigits: n });
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fila = (c, cls = '') => `<tr class="${cls}">${c.map(x => `<td>${x}</td>`).join('')}</tr>`;
const cab = c => `<tr>${c.map(x => `<th>${x}</th>`).join('')}</tr>`;
const suma = (a, k) => a.reduce((s, l) => s + (+l[k] || 0), 0);
const barra = (t, v, pct) => `<div class="linea"><span>${t}</span><b>${v}</b></div><div class="pista"><div class="barra" style="width:${Math.min(100, pct)}%"></div></div>`;
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const nombreMes = m => MESES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const pick = (r, ...names) => { const ks = Object.keys(r); for (const n of names) { const k = ks.find(x => x.toLowerCase() === n.toLowerCase()); if (k !== undefined) return r[k]; } };
const fechaHoy = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };

// ───────── HISTORIAL LOCAL ─────────
function leerHist() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch (e) { return []; } }
function guardarHist(h) { localStorage.setItem(STORAGE_KEY, JSON.stringify(h)); }
function generarLoteId(pr, reservar = false) {
  const hoy = new Date(), pref = `${pr.prefijo}_${String(hoy.getDate()).padStart(2, '0')}${String(hoy.getMonth() + 1).padStart(2, '0')}${hoy.getFullYear()}`;
  let cont = {}; try { cont = JSON.parse(localStorage.getItem(STORAGE_KEY + '_seq')) || {}; } catch (e) {}
  const mayor = leerHist().filter(r => r.lote && r.lote.startsWith(pref)).reduce((m, r) => Math.max(m, parseInt(r.lote.slice(pref.length)) || 0), 0);
  const n = Math.max(cont[pref] || 0, mayor) + 1;
  if (reservar) { cont[pref] = n; localStorage.setItem(STORAGE_KEY + '_seq', JSON.stringify(cont)); }
  return pref + String(n).padStart(2, '0');
}
// Claves = encabezados de la hoja de Google Sheets (ver apps_script.gs)
function registroDe(pr, c, lote, fecha, ts) {
  const r = (x, d = 2) => +Number(x).toFixed(d);
  return {
    lote, fecha_proceso: fecha, producto: pr.id, materia_prima_kg: c.kg, precio_materia_prima: c.entradas.precio,
    presentacion: c.pres, presentacion_litros: c.litros, producto_terminado: r(c.kgProd), unidades_producidas: c.unidades,
    costo_und_prod: r(c.costo_und, 4), capital_trabajo: r(c.capital), costo_fijo: r(c.fijo),
    precio_venta_und: r(c.precio_venta, 4), precio_final_und: r(c.precio_final, 4), utilidad_soles: r(c.utilidad),
    horas_maquinas: r(c.horasMaq), horas_hombre: r(c.horasHom), dias_trabajo: c.dias,
    costo_mp: r(c.costo_mp), costo_flete: r(c.costo_flete), costo_insumos: r(c.costo_insumos), costo_emp: r(c.costo_emp), costo_cite: r(c.costo_cite), costo_admin: r(c.costo_admin),
    ingreso_soles: r(c.unidades * c.precio_venta), rendimiento_pct: r(c.rendimiento), utilidad_pct: c.util,
    kg_mes_base: c.kgMes, fijo_mes: r(c.fijoMes), cliente: c.entradas.cliente, igv_pct: c.igvPct * 100,
    abc_etapas: JSON.stringify(c.etapas.map(e => [e.id, r(e.ins), r(e.citeS), r(e.adm)])),
    sincronizado: false, timestamp: ts,
  };
}

// ───────── SINCRONIZACIÓN CON GOOGLE SHEETS ─────────
let syncEnCurso = false;
const sheetsConfigurado = () => !!URL_SHEETS && !URL_SHEETS.includes('PEGAR');
async function leerDatosRemotos() {
  const j = await (await fetch(URL_SHEETS + '?action=datos')).json();
  if (j.status !== 'ok') throw new Error(j.mensaje || 'Error desconocido');
  return j.datos;
}
async function enviarRegistro(reg) {
  const { sincronizado, ...d } = reg;
  return fetch(URL_SHEETS + '?action=guardar&data=' + encodeURIComponent(JSON.stringify(d)), { mode: 'no-cors' });
}
function estadoSync() {
  const el = $('sync'); if (!el) return;
  if (!sheetsConfigurado()) { el.textContent = 'Google Sheets no está conectado: los lotes quedan solo en este equipo.'; return; }
  const pend = leerHist().filter(r => !r.sincronizado).length;
  el.textContent = pend ? `${pend} lote(s) sin enviar a Google Sheets.` : 'Todo enviado a Google Sheets.';
}
async function intentarSync() {
  const pend = leerHist().filter(r => !r.sincronizado);
  if (!sheetsConfigurado() || !pend.length || syncEnCurso) return estadoSync();
  if (!navigator.onLine) { $('sync') && ($('sync').textContent = `${pend.length} lote(s) pendientes: sin internet.`); return; }
  syncEnCurso = true; $('sync') && ($('sync').textContent = 'Enviando…');
  try {
    for (const reg of pend) await enviarRegistro(reg);
    const enHoja = new Set((await leerDatosRemotos()).map(r => String(pick(r, 'lote')))), h = leerHist();
    h.forEach(r => { if (enHoja.has(r.lote)) r.sincronizado = true; }); guardarHist(h);
  } catch (e) { $('sync') && ($('sync').textContent = `Error de red o de Google: ${pend.length} lote(s) pendientes.`); }
  finally { syncEnCurso = false; if (typeof pintarHistorial === 'function') pintarHistorial(); estadoSync(); }
}
window.addEventListener('online', intentarSync);
