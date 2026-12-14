# datos/ — tus datos publicables

Acá van tus datos, ya **agregados y publicables** — sin claves, sin datos de
personas. Ver [`SECURITY.md`](../SECURITY.md) antes de poner nada acá.

## Archivos de este tablero

- **`barrios.geojson`** — límites de los 61 barrios y zonas sin denominación (S/D) de
  Río Cuarto. Fuente: capa `2026_barrios_estandarizados` (shapefile, POSGAR 98 /
  Argentina 4, EPSG:22174), convertida a GeoJSON en WGS84. Se quitó el prefijo
  "Bo. " de los nombres y se unieron los dos polígonos de San Eduardo. Propiedad `nombre`.
- **`arbolado-2026.json`** — árboles plantados en 2026, ya agregados:
  `filas: [{ barrio, especie, instalacion, cantidad }]`.
  - **Origen:** planilla del programa Forestando, hoja «2026». Se usan **solo** las
    columnas Coordenadas, Especie, Cantidad e Instalación. Las demás columnas de la
    planilla (nombre, DNI, teléfono, dirección…) **no se leen ni se publican**, y
    tampoco se publican las coordenadas: cada coordenada se usa para saber en qué
    barrio cae y se descarta.
  - **Barrio:** el polígono de `barrios.geojson` que contiene la coordenada. Si la
    fila no tiene coordenada → `"Sin coordenadas"`; si la coordenada no cae en
    ningún barrio → `"Fuera de los barrios"`.
  - **Especie:** nombre unificado (mayúsculas, tildes y erratas: "crespom" →
    "Crespón"). Si una celda nombra varias especies con una sola cantidad, no se
    puede repartir → `"Varias especies"`. Vacía o "N/E" → `"No especificada"`.
  - **Se descartan** las filas vacías y las que no tienen cantidad.
  - El `barrio` tiene que escribirse **igual** que el `nombre` de `barrios.geojson`.

- **`arboles-2026.geojson`** — un punto por lugar de plantación (coordenada redondeada a
  5 decimales, ~1 m), con `barrio` y la lista `plantaciones: [{ especie, instalacion, cantidad }]`.
  Sale de la misma planilla y las mismas cuatro columnas; no lleva dirección ni ningún otro
  dato de la fila. Solo incluye las coordenadas que caen en la zona del mapa base: las que
  caen fuera (coordenadas erróneas) se cuentan en los totales pero no se dibujan.
  Quien es responsable del tablero decidió (dic. 2026) que estos puntos no son datos personales;
  el revisor igual muestra el aviso "Hay puntos en el mapa".

Los datos crudos (el Excel, el export del sistema) van en
[`datos-fuente/`](../datos-fuente/LEEME.md), que no se sube al repositorio.
