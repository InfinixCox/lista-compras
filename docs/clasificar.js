"use strict";
// Decide en qué tienda va cada producto. Usa catalogo.js, diccionario.js y medicamentos.js.
const TIENDAS = CONFIG.tiendas.map(t => t.nombre);
const normalizar = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const singular = p => p.length > 3 ? p.replace(/s$/, "").replace(/e$/, "") : p;
const VACIAS = new Set("de del la las el los un una unos unas para con sin en y a al por mi tu su".split(" "));
const partir = norma => norma.split(/[^a-z0-9]+/).filter(p => p && !VACIAS.has(p));

const PRODUCTOS = [], POR_NORMA = new Map(), PALABRAS = new Map();
function registrar(nombre, tienda, orden) {
  const norma = normalizar(nombre);
  if (!norma || POR_NORMA.has(norma) || !TIENDAS.includes(tienda)) return;
  const p = { nombre, norma, tienda, orden, partes: partir(norma).map(singular) };
  PRODUCTOS.push(p); POR_NORMA.set(norma, p);
  if (p.partes.length === 1 && !PALABRAS.has(p.partes[0])) PALABRAS.set(p.partes[0], p);
}
CATALOGO.forEach((s, i) => s.productos.forEach(n => registrar(n, s.tienda, i)));
for (const [tienda, texto] of Object.entries(DICCIONARIO)) texto.split(",").forEach(n => registrar(n.trim(), tienda, CATALOGO.findLastIndex(s => s.tienda === tienda)));
const MEDICINAS = new Set(MEDICAMENTOS.map(singular));

// Producto conocido cuyas palabras están todas en lo escrito. Gana el más completo y luego el que aparece primero:
// "crema dental para niños" es "crema dental".
function parecido(norma) {
  if (POR_NORMA.has(norma)) return POR_NORMA.get(norma);
  const partes = partir(norma).map(singular);
  let mejor = null, lugar = 0;
  for (const p of PRODUCTOS) {
    if (!p.partes.length || !p.partes.every(x => partes.includes(x))) continue;
    const i = Math.min(...p.partes.map(x => partes.indexOf(x)));
    if (!mejor || p.partes.length > mejor.partes.length || (p.partes.length === mejor.partes.length && i < lugar)) { mejor = p; lugar = i; }
  }
  return mejor;
}

// Cuántas letras hay que cambiar, quitar, poner o intercambiar; se detiene al pasar del máximo.
function distancia(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let antes = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i]; let menor = i;
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, fila[j - 1] + 1, prev[j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, antes[j - 2] + 1);
      fila.push(v); if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    antes = prev; prev = fila;
  }
  return prev[b.length];
}
const erroresPermitidos = n => n < 5 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3;
function corregir(palabra) {
  let max = erroresPermitidos(palabra.length), tienda = "";
  if (!max) return "";
  let mejor = max + 1;
  for (const [p, prod] of PALABRAS) {
    if (p.length < 4) continue;
    const d = distancia(palabra, p, Math.min(max, mejor - 1));
    if (d < mejor) { mejor = d; tienda = prod.tienda; }
  }
  if (TIENDAS.includes("Farmacia") && palabra.length >= 6) for (const p of MEDICINAS) {
    if (p[0] !== palabra[0] || mejor <= 1) continue;
    const d = distancia(palabra, p, Math.min(max, mejor - 1));
    if (d < mejor) { mejor = d; tienda = "Farmacia"; }
  }
  return tienda;
}

const recordadas = new Map();
// Devuelve la tienda, o "" si no reconoce el producto.
function clasificar(nombre) {
  const norma = normalizar(nombre);
  if (recordadas.has(norma)) return recordadas.get(norma);
  const calcular = () => {
    const nombrada = TIENDAS.find(t => norma.split(" ").includes(normalizar(t)));
    if (nombrada) return nombrada;
    if (POR_NORMA.has(norma)) return POR_NORMA.get(norma).tienda;
    const pista = PISTAS.find(p => TIENDAS.includes(p.tienda) && p.si.test(norma) && !(p.no && p.no.test(norma)));
    if (pista) return pista.tienda;
    const partes = partir(norma).map(singular), p = parecido(norma);
    if (p && p.partes.length > 1) return p.tienda;
    if (TIENDAS.includes("Farmacia") && partes.some(x => MEDICINAS.has(x) && !PALABRAS.has(x))) return "Farmacia";
    if (p) return p.tienda;
    for (const x of partir(norma)) { const t = corregir(x) || corregir(singular(x)); if (t) return t; }
    return "";
  };
  const t = calcular();
  if (recordadas.size > 2000) recordadas.clear();
  recordadas.set(norma, t);
  return t;
}
