/* ==========================================================================
   tablero.js — EL ÚNICO ARCHIVO QUE TENÉS QUE TOCAR.

   Acá va la lógica de TU tablero: cargar tus datos y mostrarlos. El diseño
   (colores, tipografía, botones, tarjetas) ya viene resuelto — usá las
   clases de css/componentes.css (ver guia-diseno.html para verlas todas).

   Datos en tiempo real desde una API: se puede, con reglas — solo https, solo
   GET, NINGUNA clave en el navegador, solo datos agregados, y plan B si la API
   cae (mostrarError + la hora del último dato bueno). Ver SECURITY.md.

   Cómo cargués tus datos es tu decisión (fetch a un JSON, un <script> con
   un objeto JS, lo que te convenga). Lo único no negociable es de dónde
   pueden venir esos datos: ver SECURITY.md antes de escribir nada acá.

   Gráficos: usá Grafico.crear('#id', {...}) (js/graficos.js, sobre Apache
   ECharts). No llames a echarts.init directo ni sumes otra librería por tu
   cuenta. Los tipos estándar se ven en vivo en guia-diseno.html (y hay un tablero
   de ejemplo completo en la rama `ejemplo` del repositorio). Para mostrar números también podés
   usar tarjetas .kpi o una tabla.
   ========================================================================== */

/* --- Arbolado urbano 2026 ---------------------------------------------------
   datos/barrios.geojson      límites de los barrios (propiedad "nombre")
   datos/arbolado-2026.json   filas agregadas { barrio, especie, instalacion, cantidad }
   datos/arboles-2026.geojson un punto por lugar de plantación, con sus { especie, instalacion, cantidad }
   Los árboles que no caen en ningún barrio vienen con barrio = datos.sin_ubicacion
   o datos.fuera: cuentan en los totales y en la tabla, pero no en el mapa.
   Todo el filtrado se hace acá, en el navegador, sobre esas filas. */

const numero = v => Number(v).toLocaleString('es-AR');
const NO_ESPECIE = ['Varias especies', 'No especificada'];   // no cuentan como especie distinta

let datos, barrios, nombresBarrios, mapa, gEspecies, gInstalacion;
let puntos, mapaLeaflet = null, capaPuntos = null;

/* --- Capa de puntos (un punto por lugar de plantación) ------------------------
   js/mapa.js (sistema compartido, no se toca) solo dibuja el coroplético y no
   devuelve el mapa de Leaflet. Para sumar los puntos sin modificarlo ni llamar a
   L.map, se engancha al mapa que crea Mapa.crear con un "init hook" de Leaflet y
   se dibuja en un panel propio, por encima de los barrios.
   Si los puntos pasan a ser un tipo estándar, esto se mueve a mapa.js. */
L.Map.addInitHook(function () {
  if (this.getContainer().id !== 'mapa-barrios') { return; }
  mapaLeaflet = this;
  this.createPane('arboles').style.zIndex = 450;   // arriba de los barrios (400), abajo de los tooltips (650)
  this.whenReady(pintarPuntos);
});

function colorCss(nombre) {
  return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
}

function pintarPuntos() {
  if (!mapaLeaflet || !puntos) { return; }
  if (capaPuntos) { mapaLeaflet.removeLayer(capaPuntos); capaPuntos = null; }
  if (!f.puntos.checked) { return; }
  const relleno = colorCss('--serie-3'), borde = colorCss('--superficie');
  capaPuntos = L.layerGroup();
  puntos.features.forEach(p => {
    if (f.barrio.value && p.properties.barrio !== f.barrio.value) { return; }
    const lista = p.properties.plantaciones.filter(x => (!f.especie.value || x.especie === f.especie.value) &&
      (!f.instalacion.value || x.instalacion === f.instalacion.value));
    if (!lista.length) { return; }
    const n = lista.reduce((t, x) => t + x.cantidad, 0);
    const [lon, lat] = p.geometry.coordinates;
    const marca = L.circleMarker([lat, lon], {
      pane: 'arboles',
      radius: Math.min(3 + 1.1 * Math.sqrt(n), 12),
      fillColor: relleno, fillOpacity: 0.8,
      color: borde, weight: 1.2, opacity: 1
    });
    const contenido = document.createElement('div');
    contenido.appendChild(crear('strong', '', numero(n) + (n === 1 ? ' árbol' : ' árboles')));
    lista.slice().sort((a, b) => b.cantidad - a.cantidad).forEach(x => {
      contenido.appendChild(document.createElement('br'));
      contenido.appendChild(document.createTextNode(x.especie + ': ' + numero(x.cantidad) + ' · ' + x.instalacion));
    });
    contenido.appendChild(crear('small', '', p.properties.barrio));
    marca.bindTooltip(contenido, { direction: 'top', className: 'mapa-tooltip' });
    marca.on('mouseover', () => marca.setStyle({ color: colorCss('--texto'), weight: 2 }));
    marca.on('mouseout', () => marca.setStyle({ color: borde, weight: 1.2 }));
    capaPuntos.addLayer(marca);
  });
  capaPuntos.addTo(mapaLeaflet);
}

document.addEventListener('tema:cambio', pintarPuntos);
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintarPuntos);
}
const f = {};

async function iniciar() {
  try {
    const [rDatos, rBarrios, rPuntos] = await Promise.all([fetch('datos/arbolado-2026.json'), fetch('datos/barrios.geojson'), fetch('datos/arboles-2026.geojson')]);
    if (!rDatos.ok || !rBarrios.ok || !rPuntos.ok) { throw new Error('No se pudieron leer los archivos de datos/.'); }
    datos = await rDatos.json();
    barrios = await rBarrios.json();
    puntos = await rPuntos.json();
    nombresBarrios = new Set(barrios.features.map(x => x.properties.nombre));

    document.getElementById('aviso-ejemplo').hidden = !datos.ejemplo;

    ['especie', 'barrio', 'instalacion', 'puntos'].forEach(k => { f[k] = document.getElementById('f-' + k); });
    const unicos = campo => [...new Set(datos.filas.map(r => r[campo]))].sort((x, y) => x.localeCompare(y, 'es'));
    llenarSelect(f.especie, unicos('especie'));
    llenarSelect(f.barrio, [...nombresBarrios].sort((x, y) => x.localeCompare(y, 'es'))
      .concat(unicos('barrio').filter(n => !nombresBarrios.has(n))));
    llenarSelect(f.instalacion, unicos('instalacion'));

    const form = document.getElementById('filtros');
    form.addEventListener('change', actualizar);
    form.addEventListener('submit', e => e.preventDefault());
    form.addEventListener('reset', () => setTimeout(actualizar, 0));

    actualizar();
  } catch (error) {
    mostrarError(error.message);
  }
}

function llenarSelect(sel, valores) {
  valores.forEach(v => {
    const o = crear('option', '', v);
    o.value = v;
    sel.appendChild(o);
  });
}

function sumarPor(filas, campo) {
  const t = {};
  filas.forEach(r => { t[r[campo]] = (t[r[campo]] || 0) + r.cantidad; });
  return t;
}

/** Porcentaje con un decimal; lo que no llega a 0,1 % se muestra como "< 0,1 %" y no como "0 %". */
function porcentaje(parte, total) {
  const p = 100 * parte / total;
  return p > 0 && p < 0.05 ? '< 0,1 %' : p.toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' %';
}

const mayor = obj => Object.entries(obj).sort((x, y) => y[1] - x[1])[0];

function actualizar() {
  // El filtro de barrio NO se aplica al mapa (así se ve el barrio en contexto); sí al resto.
  const base = datos.filas.filter(r => (!f.especie.value || r.especie === f.especie.value) &&
    (!f.instalacion.value || r.instalacion === f.instalacion.value));
  const filas = f.barrio.value ? base.filter(r => r.barrio === f.barrio.value) : base;

  const total = filas.reduce((t, r) => t + r.cantidad, 0);
  const porBarrioMapa = {};
  Object.entries(sumarPor(base, 'barrio')).forEach(([n, v]) => { if (nombresBarrios.has(n)) { porBarrioMapa[n] = v; } });
  const porEspecie = sumarPor(filas, 'especie');
  const porInstalacion = sumarPor(filas, 'instalacion');
  const enBarrios = filas.filter(r => nombresBarrios.has(r.barrio));
  const nBarrios = Object.keys(sumarPor(enBarrios, 'barrio')).length;
  const especiesReales = Object.keys(porEspecie).filter(e => !NO_ESPECIE.includes(e));
  const topBarrio = mayor(porBarrioMapa);
  const topEspecie = mayor(Object.fromEntries(Object.entries(porEspecie).filter(([e]) => !NO_ESPECIE.includes(e))));

  pintarKpis([
    { etiqueta: 'Árboles plantados', valor: numero(total), detalle: 'en 2026' },
    { etiqueta: 'Especies', valor: numero(especiesReales.length),
      detalle: topEspecie ? 'La más plantada: ' + topEspecie[0] : 'sin datos' },
    { etiqueta: 'Barrios alcanzados', valor: numero(nBarrios), detalle: 'de ' + nombresBarrios.size + ' barrios' },
    { etiqueta: 'Barrio con más árboles', valor: topBarrio ? topBarrio[0] : '—',
      detalle: topBarrio ? numero(topBarrio[1]) + ' árboles' : 'sin datos' }
  ]);

  const configMapa = {
    geojson: barrios,
    propiedad: 'nombre',
    datos: Object.entries(porBarrioMapa).map(([nombre, valor]) => ({ nombre, valor })),
    unidad: 'árboles',
    etiquetas: false
  };
  if (!configMapa.datos.length) { configMapa.datos = [{ nombre: '', valor: 0 }]; }
  if (mapa) { mapa.actualizar(configMapa); } else { mapa = Mapa.crear('#mapa-barrios', configMapa); }
  const filtro = [f.especie.value || 'Todas las especies', f.instalacion.value].filter(Boolean).join(' · ');
  document.getElementById('nota-mapa').textContent = filtro + '. Pasá el cursor sobre un barrio para ver la cantidad.';

  const especiesOrden = Object.entries(porEspecie).sort((x, y) => x[1] - y[1]);   // horizontal: el mayor queda arriba
  const cfgEsp = { tipo: 'barras', horizontal: true, unidad: 'árboles',
    categorias: especiesOrden.map(e => e[0]),
    series: [{ nombre: 'Árboles', valores: especiesOrden.map(e => e[1]) }],
    descripcion: especiesOrden.slice().reverse().map(e => e[0] + ': ' + e[1]).join('; ') };
  if (gEspecies) { gEspecies.actualizar(cfgEsp); } else { gEspecies = Grafico.crear('#g-especies', cfgEsp); }

  const inst = Object.entries(porInstalacion).sort((x, y) => y[1] - x[1]);
  const cfgInst = { tipo: 'dona', unidad: 'árboles',
    centro: { valor: numero(total), etiqueta: 'árboles' },
    datos: inst.map(([nombre, valor]) => ({ nombre, valor })),
    descripcion: inst.map(e => e[0] + ': ' + e[1]).join('; ') };
  if (gInstalacion) { gInstalacion.actualizar(cfgInst); } else { gInstalacion = Grafico.crear('#g-instalacion', cfgInst); }

  pintarTabla(filas, total);
  pintarPuntos();
}

function pintarTabla(filas, total) {
  const porBarrio = {};
  filas.forEach(r => {
    const b = porBarrio[r.barrio] || (porBarrio[r.barrio] = { total: 0, especies: {} });
    b.total += r.cantidad;
    b.especies[r.especie] = (b.especies[r.especie] || 0) + r.cantidad;
  });
  const tbody = document.querySelector('#tabla-barrios tbody');
  // Barrios de mayor a menor; los árboles sin barrio, al final.
  const orden = Object.entries(porBarrio).sort((x, y) =>
    (nombresBarrios.has(y[0]) - nombresBarrios.has(x[0])) || (y[1].total - x[1].total));
  if (!orden.length) {
    const tr = crear('tr');
    const td = crear('td', '', 'No hay plantaciones con estos filtros.');
    td.colSpan = 5;
    tr.appendChild(td);
    tbody.replaceChildren(tr);
    return;
  }
  tbody.replaceChildren(...orden.map(([nombre, b]) => {
    const conocidas = Object.entries(b.especies).filter(([e]) => !NO_ESPECIE.includes(e));
    const top = mayor(Object.fromEntries(conocidas)) || mayor(b.especies);
    const tr = crear('tr', nombresBarrios.has(nombre) ? '' : 'fila-sin-barrio');
    const th = crear('th', '', nombre);
    th.scope = 'row';
    if (!nombresBarrios.has(nombre)) {
      th.append(' ', crear('span', 'estado estado--auditoria', 'En proceso de auditoría'));
    }
    tr.append(
      th,
      crear('td', 'numero', numero(b.total)),
      crear('td', 'numero', porcentaje(b.total, total)),
      crear('td', '', top[0] + ' (' + numero(top[1]) + ')'),
      crear('td', 'numero', numero(conocidas.length))
    );
    return tr;
  }));
}

/* --- Ayudantes de presentación (podés dejarlos como están) --------------- */

/* Se arma el HTML con createElement + textContent, nunca con innerHTML: así un texto
   de los datos jamás se interpreta como HTML (el tablero corre en el mismo origen que
   el portal, sin sandbox, y un XSS ahí tendría los privilegios de quien lo mira).
   Copiá este patrón en tu código. */

function crear(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) { el.className = clase; }
  if (texto !== undefined) { el.textContent = texto; }
  return el;
}

function pintarKpis(kpis) {
  const cont = document.getElementById('indicadores');
  if (!cont || !kpis) { return; }
  cont.replaceChildren(...kpis.map(k => {
    const tarjeta = crear('div', 'kpi');
    tarjeta.append(
      crear('p', 'etiqueta', k.etiqueta),
      crear('p', 'valor', String(k.valor)),
      crear('p', 'detalle', k.detalle || '')
    );
    return tarjeta;
  }));
}

function mostrarError(mensaje) {
  const main = document.querySelector('main .contenedor');
  if (!main) { return; }
  const caja = crear('div', 'error');
  caja.append(crear('strong', '', 'No se pudo mostrar el tablero.'), document.createElement('br'), String(mensaje));
  main.replaceChildren(caja);
}

document.addEventListener('DOMContentLoaded', iniciar);
