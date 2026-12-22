"use strict";
// No se deja mostrar dentro de otra página, para que nadie engañe con toques escondidos.
if (top !== self) { document.body.replaceChildren(); throw new Error("La lista no se abre dentro de otra página."); }
const API = CONFIG.url + "/rest/v1/rpc/";
const TIENDAS = CONFIG.tiendas.map(t => t.nombre);
const COLOR = Object.fromEntries(CONFIG.tiendas.map(t => [t.nombre, t.color]));
const TEMAS = [["azul", "Azul", "#1F4E9E"], ["morado", "Morado", "#5B2E91"], ["frambuesa", "Frambuesa", "#A3245B"], ["grafito", "Grafito", "#323C48"]];
const $ = (s, r = document) => r.querySelector(s);
const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const uuid = () => crypto.randomUUID();
const normalizar = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// La clave de la lista viaja después del # y nunca llega al servidor de la página.
let clave = new URLSearchParams(location.hash.slice(1)).get("lista") || "";
if (clave) {
  guardar("clave", clave);
  // Quita la clave de la barra de direcciones y del historial cuando ya quedó guardada.
  if (leer("clave", "") === clave) history.replaceState(null, "", location.pathname);
} else clave = leer("clave", "");
const K = n => n + ":" + clave.slice(0, 8);
let datos = leer(K("datos"), null);
let cola = leer(K("cola"), []);
let yo = leer(K("yo"), "");
let filtro = "";
let enviando = false, muchos = false, sinRed = false, enlaceMalo = !clave;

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
  } else if (f === "lista_ocultar") {
    if (a.p_oculto) d.comprados = d.comprados.filter(x => !a.p_ids.includes(x.id));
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
    sinRed = muchos = false;
  } catch (e) {
    if (e.codigo === "P0002") enlaceMalo = true; else { sinRed = true; muchos = e.codigo === "PT429"; }
  }
  enviando = false;
  pintar();
  if (cola.length && !sinRed) sincronizar();
}

const singular = p => p.length > 4 ? p.replace(/(es|s)$/, "") : p;
const PRODUCTOS = CATALOGO.flatMap((s, orden) => s.productos.map(nombre => {
  const norma = normalizar(nombre);
  return { nombre, norma, tienda: TIENDAS.includes(s.tienda) ? s.tienda : TIENDAS[0], orden, partes: norma.split(" ").map(singular) };
}));
const POR_NORMA = new Map(PRODUCTOS.map(p => [p.norma, p]));
// El producto del catálogo que mejor describe lo escrito: "leche entera" es "leche".
function parecido(norma) {
  if (POR_NORMA.has(norma)) return POR_NORMA.get(norma);
  const partes = new Set(norma.split(" ").map(singular));
  let mejor = null;
  for (const p of PRODUCTOS) if (p.partes.every(x => partes.has(x)) && (!mejor || p.partes.length > mejor.partes.length)) mejor = p;
  return mejor;
}
// Orden: lo que ustedes ya eligieron, la tienda escrita, el catálogo y las palabras clave.
function tiendaPara(nombre) {
  const n = normalizar(nombre);
  const previo = vista().frecuentes.find(f => normalizar(f.nombre) === n);
  if (previo && TIENDAS.includes(previo.tienda)) return previo.tienda;
  const nombrada = TIENDAS.find(t => n.split(" ").includes(normalizar(t)));
  if (nombrada) return nombrada;
  if (POR_NORMA.has(n)) return POR_NORMA.get(n).tienda;
  const pista = PISTAS.find(p => TIENDAS.includes(p.tienda) && p.si.test(n) && !(p.no && p.no.test(n)));
  if (pista) return pista.tienda;
  return parecido(n)?.tienda || TIENDAS[0];
}
const seccionDe = nombre => parecido(normalizar(nombre))?.orden ?? 99;
// Acepta varios productos separados por coma o renglón, y mensajes copiados de WhatsApp.
function separar(texto) {
  return texto.replace(/\[\d{1,2}:\d{2}[^\]]*\]\s*[^:\n]{1,60}:\s*/g, "\n").split(/[\n;]|,(?!\d)/)
    .map(t => t.trim().replace(/^(hay que |toca )?comprar\s+/i, "").replace(/[.\s]+$/, "").slice(0, 80))
    .filter(Boolean).map(t => t[0].toUpperCase() + t.slice(1));
}
function agregar(texto) {
  const repetidos = [], nuevos = []; let ultimo;
  for (const nombre of separar(texto)) {
    if (vista().productos.some(p => normalizar(p.nombre) === normalizar(nombre))) { repetidos.push(nombre); continue; }
    nuevos.push(nombre);
    ultimo = { p_id: uuid(), p_nombre: nombre, p_tienda: tiendaPara(nombre), p_quien: yo };
    cambiar("lista_agregar", ultimo);
  }
  if (repetidos.length) avisar(repetidos.join(", ") + (repetidos.length > 1 ? " ya estaban en la lista" : " ya estaba en la lista"));
  else if (nuevos.length > 1) avisar("Agregaste " + nuevos.length + " productos");
  else if (ultimo) avisar(ultimo.p_nombre + " quedó en " + ultimo.p_tienda, () => {
    const p = vista().productos.find(x => x.id === ultimo.p_id); if (p) editar(p);
  }, "Cambiar");
}

const ANCHA = matchMedia("(min-width:900px)");
let reloj;
function avisar(texto, accion, rotulo = "Deshacer") {
  const a = $("#aviso"), b = $("button", a);
  $("span", a).textContent = texto; b.hidden = !accion; b.textContent = rotulo; b.onclick = () => { a.hidden = true; accion(); };
  a.style.bottom = (ANCHA.matches ? 24 : $("#agregar").offsetHeight + 12) + "px";
  a.hidden = false; clearTimeout(reloj); reloj = setTimeout(() => a.hidden = true, accion ? 6000 : 3000);
}
// Solo salen de "Comprado hace poco"; el historial sigue sirviendo para las sugerencias.
function eliminarComprados(ps) {
  const ids = ps.map(p => p.id);
  cambiar("lista_ocultar", { p_ids: ids, p_oculto: true });
  avisar(ps.length > 1 ? "Eliminaste " + ps.length + " productos" : "Eliminaste " + ps[0].nombre, () => cambiar("lista_ocultar", { p_ids: ids, p_oculto: false }));
}
$("#vaciar").onclick = () => { const ps = vista().comprados; if (ps.length) eliminarComprados(ps); };
function fila(p, comprado) {
  const li = crear("li", comprado ? "fila comprado" : "fila");
  const m = crear("button", "marcar"); m.append($("#paloma").content.cloneNode(true));
  m.setAttribute("aria-label", (comprado ? "Volver a poner " : "Ya compré ") + p.nombre);
  m.onclick = () => {
    cambiar("lista_comprar", { p_id: p.id, p_comprado: !comprado });
    if (!comprado) avisar(p.nombre + ": comprado", () => cambiar("lista_comprar", { p_id: p.id, p_comprado: false }));
  };
  const n = crear(comprado ? "div" : "button", "nombre", p.nombre);
  if (p.quien) n.append(crear("small", "", "Lo pidió " + p.quien));
  if (!comprado) n.onclick = () => editar(p);
  li.append(m, n);
  if (comprado) {
    const q = crear("button", "quitar"); q.append($("#basura").content.cloneNode(true));
    q.setAttribute("aria-label", "Eliminar " + p.nombre);
    q.onclick = () => eliminarComprados([p]);
    li.append(q);
  }
  return li;
}
const marca = t => { const m = crear("span", "marca", t); if (COLOR[t]) m.style.setProperty("--c", COLOR[t]); return m; };
let firma = "";
function pintar() {
  const d = vista(), est = $("#estado");
  $("#agregar").hidden = enlaceMalo;
  est.hidden = !(enlaceMalo || sinRed);
  est.textContent = enlaceMalo ? "Este enlace está incompleto o ya no sirve. Abre el que está en el grupo de WhatsApp."
    : muchos ? "Hubo muchos cambios seguidos. Los que faltan se envían solos en un minuto."
    : "No hay conexión. " + (cola.length ? "Lo que cambies se guarda aquí y se envía cuando vuelva." : "Puede que falte algo nuevo.");
  $("#ajustar").hidden = !yo || enlaceMalo; $("#ajustar").textContent = yo;
  const f = JSON.stringify([d, enlaceMalo, !datos && !sinRed, filtro]);
  if (f === firma) return;
  firma = f;
  const caja = $("#lista"); caja.replaceChildren();
  $("#hechos").hidden = enlaceMalo || !d.comprados.length;
  $("#filtros").hidden = enlaceMalo || !datos;
  if (enlaceMalo) return;
  const grupos = [...new Set([...TIENDAS, ...d.productos.map(p => p.tienda)])];
  if (filtro && !grupos.includes(filtro)) filtro = "";
  pintarFiltros(grupos, d.productos);
  const visibles = d.productos.filter(p => !filtro || p.tienda === filtro);
  if (!visibles.length) {
    const v = crear("div"); v.id = "vacia";
    if (!datos) v.append(sinRed ? "Conéctate a internet para ver la lista." : "Abriendo la lista…");
    else if (filtro) v.append(crear("b", "", "Nada pendiente en " + filtro), "Toca Todo para ver el resto.");
    else v.append(crear("b", "", "No falta nada"), "Cuando algo se acabe, escríbelo o elígelo de los productos.");
    caja.append(v);
  }
  let partes = 0;
  for (const t of grupos) {
    const ps = visibles.filter(p => p.tienda === t);
    if (!ps.length) continue;
    partes++;
    ps.sort((a, b) => seccionDe(a.nombre) - seccionDe(b.nombre));
    const s = crear("section"), ul = crear("ul"), h = crear("h2", "", t);
    if (COLOR[t]) h.style.setProperty("--c", COLOR[t]);
    ul.append(...ps.map(p => fila(p, false)));
    s.append(h, ul); caja.append(s);
  }
  caja.classList.toggle("sola", partes < 2);
  $("#hechos summary").textContent = "Comprado hace poco (" + d.comprados.length + ")";
  $("#hechos ul").replaceChildren(...d.comprados.map(p => fila(p, true)));
  const pend = new Set(d.productos.map(p => normalizar(p.nombre)));
  const todos = crear("button", "chip", "Ver productos"); todos.type = "button"; todos.id = "abrir";
  todos.onclick = () => $("#productos").showModal();
  $("#rapidos").replaceChildren(todos, ...d.frecuentes.filter(x => !pend.has(normalizar(x.nombre))).slice(0, 12).map(x => {
    const b = crear("button", "chip", "+ " + x.nombre); b.type = "button"; b.onclick = () => agregar(x.nombre); return b;
  }));
  document.querySelectorAll(".catalogo .chip").forEach(b => { b.disabled = pend.has(b.dataset.norma); b.textContent = (b.disabled ? "✓ " : "+ ") + b.dataset.nombre; });
  if (datos && !yo && d.personas.length) abrirAjustes();
}
function pintarFiltros(grupos, productos) {
  const caja = $("#filtros"), foco = caja.contains(document.activeElement) && document.activeElement.dataset.t;
  caja.replaceChildren(...["", ...grupos].map(t => {
    const b = crear("button", "chip", t || "Todo");
    b.dataset.t = t;
    b.append(crear("b", "", productos.filter(p => !t || p.tienda === t).length));
    b.setAttribute("aria-pressed", t === filtro);
    b.onclick = () => { filtro = t; pintar(); $("main").scrollTop = 0; };
    return b;
  }));
  if (foco !== false) [...caja.children].find(b => b.dataset.t === foco)?.focus();
}
document.querySelectorAll(".catalogo").forEach(caja => caja.append(...CATALOGO.map(s => {
  const det = crear("details"), sum = crear("summary", "", s.seccion), dentro = crear("div", "productos");
  det.name = caja.id || "seccion";
  sum.append(marca(TIENDAS.includes(s.tienda) ? s.tienda : TIENDAS[0]));
  dentro.append(...s.productos.map(n => {
    const b = crear("button", "chip", "+ " + n); b.type = "button"; b.dataset.nombre = n; b.dataset.norma = normalizar(n);
    b.onclick = () => agregar(n); return b;
  }));
  det.append(sum, dentro); return det;
})));

function ponerTema(t) {
  const [id, , color] = TEMAS.find(x => x[0] === t) || TEMAS[0];
  document.documentElement.dataset.tema = id; $("meta[name=theme-color]").content = color;
  return id;
}
let tema = ponerTema(leer("tema", ""));
function abrirAjustes() {
  const a = $("#ajustes"), primera = !yo;
  if (a.open) return;
  $("h3", a).textContent = "¿Quién eres?";
  $(".resto", a).hidden = primera;
  const elegir = (caja, opciones, actual, alElegir) => {
    const bs = opciones.map(([id, nombre, color]) => {
      const b = crear("button", "chip");
      if (color) { const m = crear("span", "muestra"); m.style.setProperty("--p", color); b.append(m); }
      b.append(nombre); b.setAttribute("aria-pressed", id === actual);
      b.onclick = () => { bs.forEach(x => x.setAttribute("aria-pressed", x === b)); alElegir(id); };
      return b;
    });
    caja.replaceChildren(...bs);
  };
  elegir($(".personas", a), vista().personas.map(n => [n, n]), yo, n => { yo = n; guardar(K("yo"), yo); if (primera) a.close(); pintar(); });
  elegir($(".temas", a), TEMAS, tema, t => { tema = ponerTema(t); guardar("tema", t); });
  a.showModal();
}
$("#ajustes .copiar").onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin + location.pathname + "#lista=" + clave); $("#ajustes").close(); avisar("Enlace copiado. Compártelo solo con tu casa."); }
  catch { $("#ajustes").close(); avisar("No se pudo copiar. Usa el enlace del grupo de WhatsApp."); }
};
document.querySelectorAll("dialog .cerrar").forEach(b => b.onclick = () => b.closest("dialog").close());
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

// Sugerencias: primero lo que ya han comprado, luego el catálogo.
const campo = $("#texto"), sug = $("#sugerencias");
let elegida = -1;
const ultimaParte = () => campo.value.slice(campo.value.lastIndexOf(",") + 1).replace(/^\s*(hay que |toca )?comprar\s+/i, "");
function buscar(q) {
  const vistos = new Set(), hallados = [];
  const propios = vista().frecuentes.map(f => ({ nombre: f.nombre, norma: normalizar(f.nombre), tienda: f.tienda, propio: true }));
  for (const p of [...propios, ...PRODUCTOS]) {
    if (vistos.has(p.norma)) continue;
    const i = p.norma.startsWith(q) ? 0 : p.norma.includes(" " + q) ? 1 : -1;
    if (i < 0) continue;
    vistos.add(p.norma); hallados.push({ ...p, puntos: i * 2 + (p.propio ? 0 : 1) });
  }
  return hallados.sort((a, b) => a.puntos - b.puntos || a.norma.length - b.norma.length).slice(0, 6);
}
function sugerir() {
  const q = normalizar(ultimaParte()); elegida = -1;
  const pend = new Set(vista().productos.map(p => normalizar(p.nombre)));
  const lista = q ? buscar(q) : [];
  sug.replaceChildren(...lista.map((p, i) => {
    const li = crear("li"), esta = pend.has(p.norma);
    li.id = "sug" + i; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false");
    li.dataset.nombre = p.nombre;
    li.append(crear("span", "", p.nombre), esta ? crear("small", "", "Ya está en la lista") : marca(p.tienda));
    if (esta) li.setAttribute("aria-disabled", "true");
    li.onpointerdown = ev => ev.preventDefault();
    li.onclick = () => { if (!esta) tomar(p.nombre); };
    return li;
  }));
  sug.hidden = !lista.length; $("#rapidos").hidden = !!lista.length && !ANCHA.matches;
  campo.setAttribute("aria-expanded", !!lista.length); campo.removeAttribute("aria-activedescendant");
}
function tomar(nombre) {
  const corte = campo.value.lastIndexOf(",");
  const texto = (corte < 0 ? "" : campo.value.slice(0, corte + 1)) + nombre;
  campo.value = ""; agregar(texto); sugerir(); campo.focus();
}
campo.oninput = sugerir;
campo.onblur = () => setTimeout(() => { if (document.activeElement !== campo) { sug.hidden = true; $("#rapidos").hidden = false; campo.setAttribute("aria-expanded", false); } }, 150);
campo.onfocus = sugerir;
campo.onkeydown = ev => {
  const n = sug.hidden ? 0 : sug.children.length;
  if (ev.key === "Escape") { sug.hidden = true; $("#rapidos").hidden = false; campo.setAttribute("aria-expanded", false); }
  if (!n || (ev.key !== "ArrowDown" && ev.key !== "ArrowUp")) return;
  ev.preventDefault();
  elegida = (elegida + (ev.key === "ArrowDown" ? 1 : elegida < 0 ? 0 : -1) + n) % n;
  [...sug.children].forEach((li, i) => li.setAttribute("aria-selected", i === elegida));
  campo.setAttribute("aria-activedescendant", "sug" + elegida);
};
$("form").onsubmit = ev => {
  ev.preventDefault();
  const li = !sug.hidden && sug.children[elegida];
  if (li) return tomar(li.dataset.nombre);
  const t = campo.value; campo.value = ""; if (t.trim()) agregar(t); sugerir(); campo.focus();
};
$("#texto").addEventListener("paste", ev => {
  const t = ev.clipboardData.getData("text");
  if (t.includes("\n")) { ev.preventDefault(); agregar(t); }
});
$("#ajustar").onclick = abrirAjustes;
for (const d of document.querySelectorAll("dialog")) d.onclick = ev => { if (ev.target === d && (yo || d.id !== "ajustes")) d.close(); };
$("#ajustes").addEventListener("cancel", ev => { if (!yo) ev.preventDefault(); });
addEventListener("online", sincronizar);
addEventListener("hashchange", () => { if (location.hash.includes("lista=")) location.reload(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
setInterval(() => { if (!document.hidden) sincronizar(); }, 4000);
pintar(); sincronizar();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
