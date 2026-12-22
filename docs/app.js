"use strict";
const API = CONFIG.url + "/rest/v1/rpc/";
const TIENDAS = CONFIG.tiendas;
const $ = (s, r = document) => r.querySelector(s);
const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const uuid = () => crypto.randomUUID();
const normalizar = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// La clave de la lista viaja después del # y nunca llega al servidor de la página.
let clave = new URLSearchParams(location.hash.slice(1)).get("lista") || "";
if (clave) guardar("clave", clave); else clave = leer("clave", "");
const K = n => n + ":" + clave.slice(0, 8);
let datos = leer(K("datos"), null);
let cola = leer(K("cola"), []);
let yo = leer(K("yo"), "");
let enviando = false, sinRed = false, enlaceMalo = !clave;

async function rpc(nombre, cuerpo) {
  const r = await fetch(API + nombre, {
    method: "POST",
    headers: { apikey: CONFIG.llavePublica, "Content-Type": "application/json" },
    body: JSON.stringify({ p_clave: clave, ...cuerpo }),
    signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
  });
  const t = await r.text();
  const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw Object.assign(new Error("rpc"), { codigo: j && j.code || "" });
  return j;
}

// Los cambios se ven de inmediato y quedan en cola hasta que haya señal.
function aplicar(d, { f, a }) {
  const busca = l => l.findIndex(x => x.id === a.p_id);
  if (f === "lista_agregar") {
    if (busca(d.productos) < 0 && busca(d.comprados) < 0 && !d.productos.some(x => normalizar(x.nombre) === normalizar(a.p_nombre)))
      d.productos.push({ id: a.p_id, nombre: a.p_nombre, tienda: a.p_tienda, quien: a.p_quien });
  } else if (f === "lista_comprar") {
    const [de, a2] = a.p_comprado ? [d.productos, d.comprados] : [d.comprados, d.productos];
    const i = busca(de);
    if (i >= 0) a2.unshift(...de.splice(i, 1));
  } else if (f === "lista_editar") {
    const p = d.productos.find(x => x.id === a.p_id);
    if (p) { p.nombre = a.p_nombre; p.tienda = a.p_tienda; }
  } else if (f === "lista_borrar") {
    for (const l of [d.productos, d.comprados]) { const i = busca(l); if (i >= 0) l.splice(i, 1); }
  }
}
function vista() {
  const d = structuredClone(datos || { personas: [], productos: [], comprados: [], frecuentes: [] });
  cola.forEach(c => aplicar(d, c));
  return d;
}
function cambiar(f, a) {
  cola.push({ f, a }); guardar(K("cola"), cola); pintar(); sincronizar();
}
async function sincronizar() {
  if (enviando || enlaceMalo) return;
  enviando = true;
  try {
    while (cola.length) {
      try { await rpc(cola[0].f, cola[0].a); }
      catch (e) {
        if (!/^(P0|22|23)/.test(e.codigo || "")) throw e;
        avisar(e.codigo === "P0001" ? "La lista está llena. Marca lo que ya compraron." : "Ese cambio no se pudo guardar.");
      }
      cola.shift(); guardar(K("cola"), cola);
    }
    const nuevo = await rpc("lista_ver", {});
    if (!cola.length) { datos = nuevo; guardar(K("datos"), datos); }
    sinRed = false;
  } catch (e) {
    if (e.codigo === "P0002") enlaceMalo = true; else sinRed = true;
  }
  enviando = false;
  pintar();
  if (cola.length && !sinRed) sincronizar();
}

function tiendaPara(nombre) {
  const n = normalizar(nombre);
  const nombrada = TIENDAS.find(t => n.includes(normalizar(t)));
  if (nombrada) return nombrada;
  const previo = vista().frecuentes.find(f => normalizar(f.nombre) === n);
  if (previo && TIENDAS.includes(previo.tienda)) return previo.tienda;
  const t = /\b(gat[oa]s?|perr[oa]s?|mascotas?)\b/.test(n) ? "Mascotas"
    : /\bpastas? para\b|pastilla|medicament|acetaminofen|ibuprofeno|jarabe|curitas|alcohol antiseptico|drogueria/.test(n) ? "Droguería"
    : /\bregalo|\bcarro\b/.test(n) ? "Otros" : "";
  return TIENDAS.includes(t) ? t : TIENDAS[0];
}
// Acepta varios productos separados por coma o renglón, y mensajes copiados de WhatsApp.
function separar(texto) {
  return texto.replace(/\[\d{1,2}:\d{2}[^\]]*\]\s*[^:\n]{1,60}:\s*/g, "\n").split(/[\n;]|,(?!\d)/)
    .map(t => t.trim().replace(/^(hay que |toca )?comprar\s+/i, "").replace(/[.\s]+$/, "").slice(0, 80))
    .filter(Boolean).map(t => t[0].toUpperCase() + t.slice(1));
}
function agregar(texto) {
  const repetidos = [], nuevos = [];
  for (const nombre of separar(texto)) {
    if (vista().productos.some(p => normalizar(p.nombre) === normalizar(nombre))) { repetidos.push(nombre); continue; }
    nuevos.push(nombre);
    cambiar("lista_agregar", { p_id: uuid(), p_nombre: nombre, p_tienda: tiendaPara(nombre), p_quien: yo });
  }
  if (repetidos.length) avisar(repetidos.join(", ") + (repetidos.length > 1 ? " ya estaban en la lista" : " ya estaba en la lista"));
  else if (nuevos.length) avisar(nuevos.length > 1 ? "Agregaste " + nuevos.length + " productos" : "Agregaste " + nuevos[0]);
}

let reloj;
function avisar(texto, deshacer) {
  const a = $("#aviso"), b = $("button", a);
  $("span", a).textContent = texto; b.hidden = !deshacer; b.onclick = () => { a.hidden = true; deshacer(); };
  a.style.bottom = ($("footer").offsetHeight + 12) + "px";
  a.hidden = false; clearTimeout(reloj); reloj = setTimeout(() => a.hidden = true, deshacer ? 6000 : 3000);
}
const PALOMA = '<i><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg></i>';
function fila(p, comprado) {
  const li = crear("li", comprado ? "comprado" : "");
  const m = crear("button", "marcar"); m.innerHTML = PALOMA;
  m.setAttribute("aria-label", (comprado ? "Volver a poner " : "Ya compré ") + p.nombre);
  m.onclick = () => {
    cambiar("lista_comprar", { p_id: p.id, p_comprado: !comprado });
    if (!comprado) avisar(p.nombre + ": comprado", () => cambiar("lista_comprar", { p_id: p.id, p_comprado: false }));
  };
  const n = crear(comprado ? "div" : "button", "nombre", p.nombre);
  if (p.quien) n.append(crear("small", "", "Lo pidió " + p.quien));
  if (!comprado) n.onclick = () => editar(p);
  li.append(m, n);
  return li;
}
let firma = "";
function pintar() {
  const d = vista(), est = $("#estado");
  $("footer").hidden = enlaceMalo;
  est.hidden = !(enlaceMalo || sinRed);
  est.textContent = enlaceMalo ? "Este enlace está incompleto. Abre el enlace que está en el grupo de WhatsApp."
    : "No hay conexión. " + (cola.length ? "Lo que cambies se guarda aquí y se envía cuando vuelva." : "Puede que falte algo nuevo.");
  $("#yo").hidden = !yo || enlaceMalo; $("#yo").textContent = yo;
  const f = JSON.stringify([d, enlaceMalo, !datos && !sinRed]);
  if (f === firma) return;
  firma = f;
  const caja = $("#lista"); caja.replaceChildren();
  $("#hechos").hidden = enlaceMalo || !d.comprados.length;
  if (enlaceMalo) return;
  if (!d.productos.length) {
    const v = crear("div"); v.id = "vacia";
    if (datos) v.append(crear("b", "", "No falta nada"), "Cuando algo se acabe, escríbelo abajo.");
    else v.append(sinRed ? "Conéctate a internet para ver la lista." : "Abriendo la lista…");
    caja.append(v);
  }
  const grupos = [...TIENDAS, ...new Set(d.productos.map(p => p.tienda).filter(t => !TIENDAS.includes(t)))];
  for (const t of grupos) {
    const ps = d.productos.filter(p => p.tienda === t);
    if (!ps.length) continue;
    const s = crear("section"), ul = crear("ul");
    ul.append(...ps.map(p => fila(p, false)));
    s.append(crear("h2", "", t), ul); caja.append(s);
  }
  $("#hechos summary").textContent = "Comprado hace poco (" + d.comprados.length + ")";
  $("#hechos ul").replaceChildren(...d.comprados.map(p => fila(p, true)));
  const pend = new Set(d.productos.map(p => normalizar(p.nombre)));
  $("#rapidos").replaceChildren(...d.frecuentes.filter(x => !pend.has(normalizar(x.nombre))).slice(0, 14).map(x => {
    const b = crear("button", "chip", "+ " + x.nombre); b.type = "button"; b.onclick = () => agregar(x.nombre); return b;
  }));
  if (datos && !yo && d.personas.length) preguntarQuien();
}
function preguntarQuien() {
  const q = $("#quien"); if (q.open) return;
  $("div", q).replaceChildren(...vista().personas.map(n => {
    const b = crear("button", "boton", n);
    b.onclick = () => { yo = n; guardar(K("yo"), yo); q.close(); pintar(); };
    return b;
  }));
  q.showModal();
}
function editar(p) {
  const e = $("#editar"), campo = $("input", e); let tienda = p.tienda;
  campo.value = p.nombre;
  const chips = [...new Set([...TIENDAS, p.tienda])].map(t => {
    const b = crear("button", "chip", t);
    b.onclick = () => { tienda = t; chips.forEach(c => c.setAttribute("aria-pressed", c === b)); };
    b.setAttribute("aria-pressed", t === tienda); return b;
  });
  $(".opciones", e).replaceChildren(...chips);
  $(".guardar", e).onclick = () => {
    const nombre = campo.value.trim(); if (!nombre) return campo.focus();
    if (vista().productos.some(x => x.id !== p.id && normalizar(x.nombre) === normalizar(nombre))) { e.close(); return avisar(nombre + " ya estaba en la lista"); }
    e.close();
    if (nombre !== p.nombre || tienda !== p.tienda) cambiar("lista_editar", { p_id: p.id, p_nombre: nombre, p_tienda: tienda });
  };
  $(".borrar", e).onclick = () => {
    e.close(); cambiar("lista_borrar", { p_id: p.id });
    avisar("Borraste " + p.nombre, () => cambiar("lista_agregar", { p_id: uuid(), p_nombre: p.nombre, p_tienda: p.tienda, p_quien: p.quien }));
  };
  e.showModal();
}

$("form").onsubmit = ev => { ev.preventDefault(); const c = $("#texto"); if (c.value.trim()) agregar(c.value); c.value = ""; c.focus(); };
$("#texto").addEventListener("paste", ev => {
  const t = ev.clipboardData.getData("text");
  if (t.includes("\n")) { ev.preventDefault(); agregar(t); }
});
$("#yo").onclick = preguntarQuien;
$("#editar").onclick = ev => { if (ev.target === ev.currentTarget) ev.currentTarget.close(); };
$("#quien").addEventListener("cancel", ev => { if (!yo) ev.preventDefault(); });
addEventListener("online", sincronizar);
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
setInterval(() => { if (!document.hidden) sincronizar(); }, 4000);
pintar(); sincronizar();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
