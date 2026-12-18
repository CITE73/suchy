// app.js — interfaz del módulo de costos. Sirve a index.html (bebida) y concentrado.html: el producto viene de <body data-producto>.
const PR = PRODUCTOS[document.body.dataset.producto];
let calc = null, histPag = 0;
const POR_PAG = 5;
const num = (id, d) => { const v = parseFloat($(id).value); return isNaN(v) ? d : v; };
const campo = (id, t, v, paso = 'any') => `<label>${t}<input type="number" id="${id}" value="${v}" step="${paso}" min="0"></label>`;

function montar() {
  const otro = PR.id === 'bebida' ? PRODUCTOS.concentrado : PRODUCTOS.bebida;
  $('titulo').textContent = `${EMPRESA} · ${PR.nombre}`;
  $('enlaces').innerHTML = `Costos de ${esc(PR.nombre.toLowerCase())} · <a href="${otro.archivo}">${esc(otro.nombre)}</a> · <a href="dashboard.html">Dashboard</a>`;
  document.title = `Costos ${PR.nombre} · ${EMPRESA}`;
  const cites = PR.etapas.filter(e => e.cite);
  $('app').innerHTML = `
  <div class="caja"><h2>Datos del lote</h2><div class="campos">
    ${campo('kg', 'Cocona fresca (kg)', PR.kgDef, 1)}${campo('precio', 'Precio de la cocona (S/·kg)', 3, 0.1)}
    <label>Presentación<select id="pres">${Object.keys(PRESENTACIONES).map(k => `<option${k === PRES_DEFECTO ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
    <label>Cliente<select id="cliente"><option value="amazonia">Dentro de la Amazonía (sin IGV)</option><option value="fuera">Fuera de la Amazonía (IGV 18%)</option></select></label>
    ${campo('kgMes', 'Base mensual de fijos (kg de fruta)', PR.kgMesDef, 50)}${campo('util', 'Utilidad deseada (%)', 30, 1)}
  </div>
  <details><summary>Más datos que puede cambiar</summary>
    <h3>Precios de insumos</h3><div class="campos">
      ${PR.insumos.map(i => campo('i_' + i.k, i.n, i.v)).join('')}${campo('agua', 'Agua (S/·litro)', 0.4, 0.05)}${campo('flete', 'Flete (S/·kg de fruta)', FLETE_KG, 0.01)}</div>
    <h3>Tarifa CITE (por kg que entra a la etapa)</h3><div class="campos">
      ${cites.map(e => campo('t_' + e.id, `${e.n.replace(/^\d+\.\s*/, '')} (S/·kg)`, e.cite, 0.05)).join('')}</div>
    <h3>Gastos fijos del mes</h3><div class="campos">${PR.fijos.map((f, i) => campo('f_' + i, f.n, f.v, 10)).join('')}</div>
    <h3>Impuesto</h3><div class="campos">${campo('imp', 'Impuesto / Renta (%)', 1.5, 0.5)}</div>
  </details><p class="nota" id="nota_fijo"></p></div>
  <nav id="nav"><button data-t="costos" class="activo">Costos</button><button data-t="precio">Precio</button><button data-t="escala">Escala</button><button data-t="registro">Registro</button></nav>
  <section id="tab_costos"><div class="kpis" id="k_costos"></div>
    <div class="caja"><h2>¿En qué se gasta?</h2><table id="t_costos"></table><p class="nota">Mano de obra, equipos, energía y EPP están dentro de la tarifa a todo costo del CITE.</p></div>
    <div class="caja"><h2>¿Qué etapa cuesta más? (ABC)</h2><table id="t_abc"></table><p class="nota">Insumos y tarifa CITE se cargan donde se usan; la administración se reparte por horas-máquina.</p></div>
    <div class="caja"><h2>Rendimiento del proceso</h2><table id="t_flujo"></table></div></section>
  <section id="tab_precio" hidden><div class="kpis" id="k_precio"></div>
    <div class="caja"><h2>¿Cómo se forma el precio por unidad?</h2><table id="t_precio"></table><p class="nota" id="n_precio"></p></div>
    <div class="caja"><h2>Punto de equilibrio del lote</h2><div id="equilibrio"></div></div></section>
  <section id="tab_escala" hidden><div class="caja"><h2>Economías de escala (misma presentación)</h2><table id="t_escala"></table>
    <p class="nota">Los gastos fijos se reparten en proporción a los kg del lote sobre la base mensual.</p></div></section>
  <section id="tab_registro" hidden><div class="caja"><button class="principal" id="guardar">Guardar lote</button><p class="aviso" id="msg"></p>
    <p class="nota" id="sync"></p></div><div class="caja"><h2>Últimos lotes</h2><div id="hist"></div></div></section>`;
  $('app').addEventListener('input', recalcular);
  $('nav').addEventListener('click', e => { const t = e.target.dataset.t; if (!t) return;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('activo', b === e.target));
    ['costos', 'precio', 'escala', 'registro'].forEach(s => $('tab_' + s).hidden = s !== t); });
  $('guardar').onclick = guardarLote;
}

function leerEntradas() {
  const ins = {}; PR.insumos.forEach(i => ins[i.k] = num('i_' + i.k, i.v));
  const cite = {}; PR.etapas.filter(e => e.cite).forEach(e => cite[e.id] = num('t_' + e.id, e.cite));
  return { kg: num('kg', 0), precio: num('precio', 0), pres: $('pres').value, cliente: $('cliente').value, kgMes: num('kgMes', PR.kgMesDef),
    util: num('util', 30), imp: num('imp', 1.5), flete: num('flete', FLETE_KG), agua: num('agua', 0.4), ins, cite, fijos: PR.fijos.map((f, i) => num('f_' + i, f.v)) };
}

function recalcular() {
  const p = leerEntradas(), fm = p.fijos.reduce((s, v) => s + v, 0);
  $('nota_fijo').textContent = notaFijos(p.kg, p.kgMes, fm);
  if (p.kg <= 0) { calc = null; return; }
  calc = calcularLote(PR, p); pintar();
}
const kpis = a => a.map(x => `<div class="kpi"><span>${x[0]}</span><b>${x[1]}</b></div>`).join('');

function pintar() {
  const c = calc, tot = c.capital, pct = v => tot > 0 ? N(v / tot * 100) + '%' : '—', fuera = c.igvPct > 0;
  $('k_costos').innerHTML = kpis([[`Costo por unidad (${esc(c.pres)})`, S(c.costo_und)], ['Capital de trabajo', S(c.capital)], ['Tarifa CITE', S(c.costo_cite)], ['Días de trabajo', `${c.dias} (${N(c.horasMaq)} h máq.)`]]);
  const comp = [['Cocona fresca', c.costo_mp, 'Variable'], ['Flete', c.costo_flete, 'Variable'], [PR.formula ? 'Azúcar, aditivos y agua' : 'Agua', c.costo_insumos, 'Variable'],
    [`Envases (${esc(c.pres)})`, c.costo_emp, 'Variable'], ['Tarifa CITE', c.costo_cite, 'Variable'], ['Gastos administrativos (prorrateados)', c.costo_admin, 'Fijo']];
  $('t_costos').innerHTML = cab(['Componente', 'Tipo', 'S/', '%']) + comp.map(x => fila([x[0], x[2], S(x[1]), pct(x[1])])).join('') +
    fila(['Total', '', S(tot), '100%'], 'total') + fila(['Variable', '', S(c.variable), pct(c.variable)]) + fila(['Fijo', '', S(c.fijo), pct(c.fijo)]);
  const mx = Math.max(...c.etapas.map(e => e.total));
  $('t_abc').innerHTML = cab(['Etapa', 'Insumos', 'CITE', 'Admin.', 'Total', '%']) +
    c.etapas.map(e => fila([e.n, N(e.ins, 0), N(e.citeS, 0), N(e.adm, 0), '<b>' + N(e.total, 0) + '</b>', pct(e.total)], e.total === mx ? 'marca' : '')).join('');
  $('t_flujo').innerHTML = cab(['Etapa', 'Entra kg', 'Sale kg', 'H. máq.', 'H. hombre']) +
    c.etapas.map(e => fila([e.n, N(e.kin), N(e.kout), N(e.hm), N(e.hh)])).join('') +
    fila(['Producto final', '', N(c.kgProd) + ' kg', N(c.horasMaq), N(c.horasHom)], 'total') + fila([`Unidades de ${esc(c.pres)}`, '', N(c.unidades, 0), '', ''], 'marca') +
    fila(['Rendimiento', '', N(c.rendimiento) + '%', '', '']);
  $('k_precio').innerHTML = kpis([['Precio de venta (x mayor)', S(c.precio_venta)], [fuera ? 'Precio con IGV (18%)' : 'Precio final (sin IGV)', S(c.precio_final)],
    ['Utilidad del lote', S(c.utilidad)], ['Precio por litro', S(c.precio_litro)]]);
  const cu = c.costo_und, ut = cu * c.util / 100, base = cu + ut, im = base * c.entradas.imp / 100, igv = c.precio_venta * c.igvPct;
  $('t_precio').innerHTML = cab(['Concepto', `Por unidad (${esc(c.pres)})`, 'Lote']) +
    fila(['Costo de producción (ABC)', S(cu), S(c.capital)]) + fila([`Utilidad (${N(c.util)}%)`, S(ut), S(ut * c.unidades)]) +
    fila([`Impuesto / Renta (${N(c.entradas.imp, 2)}%)`, S(im), S(im * c.unidades)]) +
    fila(['Precio de venta (sin IGV)', S(c.precio_venta), S(c.precio_venta * c.unidades)], 'total') +
    fila([fuera ? 'IGV (18%)' : 'IGV (no aplica en la Amazonía)', S(igv), S(igv * c.unidades)]) +
    fila(['Precio final al cliente', S(c.precio_final), S(c.precio_final * c.unidades)], 'marca') +
    fila(['Precio por litro (sin IGV)', S(c.precio_litro), '']);
  $('n_precio').textContent = `El lote produce ${N(c.unidades, 0)} unidades de ${c.pres}. Los fijos del lote son proporcionales a ${N(c.kg, 0)} kg de ${N(c.kgMes, 0)} kg de base mensual.`;
  $('equilibrio').innerHTML = c.qe === null ? '<p class="nota">El precio no cubre el costo variable.</p>'
    : barra('Unidades de equilibrio', `${N(Math.ceil(c.qe), 0)} de ${N(c.unidades, 0)}`, c.qe / c.unidades * 100) + `<p class="nota">Ingreso de equilibrio: ${S(c.ingreso_eq)} (sin IGV).</p>`;
  const esc_ = [200, 600, 1000, 1400].map(k => [k, calcularLote(PR, { ...c.entradas, kg: k })]);
  esc_.push(['Este lote (' + N(c.kg, 0) + ')', c]);
  $('t_escala').innerHTML = cab(['Kg fruta', 'Unidades', 'Costo x und.', 'Precio venta']) +
    esc_.map(([k, r], i) => fila([typeof k === 'number' ? N(k, 0) : k, N(r.unidades, 0), S(r.costo_und), S(r.precio_venta)], i === 4 ? 'marca' : '')).join('');
}

function guardarLote() {
  recalcular();
  if (!calc) { $('msg').textContent = 'Ingrese los datos antes de guardar.'; return; }
  const lote = generarLoteId(PR, true), h = leerHist();
  h.unshift(registroDe(PR, calc, lote, fechaHoy(), new Date().toISOString())); guardarHist(h);
  $('msg').textContent = `Lote ${lote} guardado.`; pintarHistorial(); intentarSync();
}
function histIr(d) { histPag = Math.max(0, histPag + d); pintarHistorial(); }
function pintarHistorial() {
  const h = leerHist().filter(r => r.producto === PR.id), el = $('hist'); if (!el) return;
  if (!h.length) { el.innerHTML = '<p class="nota">Aún no hay lotes guardados.</p>'; estadoSync(); return; }
  const pags = Math.ceil(h.length / POR_PAG); histPag = Math.min(histPag, pags - 1);
  el.innerHTML = '<table>' + cab(['Lote', 'Kg', 'Unid.', 'Costo/und', 'Envío', '']) +
    h.slice(histPag * POR_PAG, (histPag + 1) * POR_PAG).map(r => fila([esc(r.lote), N(r.materia_prima_kg, 0), N(r.unidades_producidas, 0), S(r.costo_und_prod),
      r.sincronizado ? '<span class="ok">✓ Sheets</span>' : '<span class="pend">Pendiente</span>',
      r.sincronizado ? `<button class="mini" data-borrar="${esc(r.lote)}">Quitar</button>` : ''])).join('') + '</table>' +
    (pags > 1 ? `<p class="nota">${histPag * POR_PAG + 1}–${Math.min(h.length, (histPag + 1) * POR_PAG)} de ${h.length} · <button class="mini" onclick="histIr(-1)">‹</button> <button class="mini" onclick="histIr(1)">›</button></p>` : '');
  el.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => {
    if (confirm('¿Quitar este lote de la lista de este equipo? Ya está en Google Sheets.')) { guardarHist(leerHist().filter(r => r.lote !== b.dataset.borrar)); pintarHistorial(); } });
  estadoSync();
}

montar(); recalcular(); pintarHistorial(); intentarSync();
