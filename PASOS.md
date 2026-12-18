# SUCHY · Costos de cocona — v2 (bebida azucarada + concentrado)

## Archivos (súbalos todos a GitHub, misma carpeta)
| Archivo | Para qué |
|---|---|
| `index.html` | Módulo **bebida azucarada** |
| `concentrado.html` | Módulo **concentrado de cocona** |
| `dashboard.html` | Dashboard (filtra por producto, mes, presentación, periodo) |
| `comun.js` | Motor de costos ABC, productos, envases, sincronización (un solo lugar) |
| `app.js` | Interfaz de los módulos |
| `estilos.css` | Colores y diseño |
| `config.js` | **Solo la URL de Google Sheets** |
| `apps_script.gs` | Se pega en Google Apps Script (no va a GitHub Pages) |

## ⚠ Si ya publicó una versión
**No suba de nuevo `config.js`** (ahí está su URL). Suba/reemplace los demás archivos.

## Google Sheets
1. Hoja nueva ▸ Extensiones ▸ Apps Script ▸ pegar `apps_script.gs` ▸ Guardar.
2. Ejecutar `testGuardar` una vez (autorizar permisos) y borrar la fila de prueba.
3. Implementar ▸ Aplicación web ▸ Ejecutar como: Yo · Acceso: Cualquier persona ▸ copiar la URL `/exec`.
4. Pegarla en `config.js`: `const URL_SHEETS = 'https://script.google.com/.../exec';`
5. Si cambia el script, **Implementar ▸ Gestionar implementaciones ▸ Nueva versión** (misma URL).

## Reglas de costeo
- Solo **Despulpado** y **Envasado** llevan tarifa CITE (S/ 1.10 y 0.50 por kg que entra); en el concentrado también **Concentración** (S/ 1.10). Esa tarifa incluye mano de obra, equipos, energía y EPP.
- **Flete** S/ 0.10 por kg de fruta (ambos).
- **Fijos**: bebida = jefe 2 000 + marketing 200 + contabilidad 100; concentrado = solo marketing 200. Se prorratean en proporción: kg del lote ÷ base mensual (1 400 kg), sin tope (el mes se compone de varios lotes).
- IGV 18% solo si el cliente está fuera de la Amazonía. Litros = kg. Unidades = parte entera.
- Días de trabajo = horas-máquina ÷ 8 (redondeo arriba). La administración se reparte por etapa según horas-máquina.

## Supuestos a confirmar
- Envase 2.5 L: no está en el Tablero; se usa S/ 2.00 (hoja Datos).
- 1.8 L Bolsa = S/ 1.00 (en el Excel «1.8 Galonera» estaba repetida).
- Base mensual 1 400 kg de fruta (editable en cada módulo).
