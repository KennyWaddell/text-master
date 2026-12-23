# Text Master

Editor y limpiador de texto **100 % local** en el navegador. Transforma, limpia, reemplaza, aplica expresiones regulares, procesa archivos por lotes y guarda recetas reproducibles sin subir nada a ningún servidor.

> Todo el procesamiento ocurre en tu navegador. No hay backend, cuentas ni telemetría.

## Características

- **Transformaciones de texto:** MAYÚSCULAS, minúsculas, Capitalizar, Tipo oración, Invertir caso, AlTeRnAr y Recortar bordes.
- **Limpieza granular:**
  - Signos individuales: `¿ ? ¡ ! . , ; :` (con botones Marcar todos / Desmarcar).
  - Tildes / acentos (respeta `ñ` / `Ñ`) y opción aparte para convertir `ñ` → `n`.
  - Números, URLs, enlaces Markdown, sintaxis Markdown, etiquetas HTML.
  - Guiones, asteriscos, barras, paréntesis/corchetes, comillas, símbolos especiales, todo lo no alfanumérico, emojis.
  - Caracteres invisibles, NBSP → espacio, tabulaciones → espacios, saltos de línea → espacio, espacios duplicados, líneas vacías extra, todas las líneas vacías, líneas duplicadas, recortar cada línea.
- **Quitar solo X caracteres:** modo carácter (cada carácter escrito es un objetivo) o modo bloque (cadenas separadas por comas), con distinción de mayúsculas/minúsculas y botones de inserción rápida.
- **Buscar y reemplazar:** literal, con opción de distinguir mayúsculas/minúsculas y preservación automática de mayúsculas/minúsculas al reemplazar.
- **Modo RegExp avanzado:** banderas `i`, `g`, `m`, `s`, `u`, validación en vivo, contador de coincidencias, 5 ejemplos, vista previa antes/después con coincidencias resaltadas y favoritos guardables.
- **Archivos:** abrir `.txt`, `.md`, etc. (botón o arrastrar y soltar, máximo 2 MB) y descargar el resultado conservando nombre y extensión (o eligiendo `.txt` / `.md` si el texto se pegó a mano).
- **Estadísticas:** caracteres, caracteres sin espacios, palabras y líneas.
- **Deshacer / Rehacer:** hasta 100 pasos, incluidas ediciones manuales.
- **Diff antes / después:** compara el texto original con el actual por tokens (palabras/espacios).
- **Contador de cambios:** desglose de caracteres eliminados por categoría tras cada operación.
- **Historial y recetas reproducibles:** registra las operaciones aplicadas, permite reproducirlas sobre el texto actual o desde el original, copiarlas e importarlas como JSON.
- **Presets:** 7 presets integrados (Texto plano, Limpiar Markdown, URLs + signos, Subtítulos/SRT, Limpiar código copiado, Invisibles/espacios, WhatsApp/Chat) y presets personalizados guardados desde la receta actual.
- **Modo por lotes:** carga varios archivos, aplica la receta actual (o la limpieza seleccionada), muestra el estado de cada archivo y descarga el resultado en un `.zip` generado en el navegador (sin librerías externas) o como archivos individuales.
- **Tema claro / oscuro:** cambia con un clic o con `Ctrl+D`; se guarda en `localStorage`.
- **Persistencia local:** texto, opciones, receta, tema, presets y favoritos se conservan en `localStorage` (clave `text-master-dark-v4`, mantenida por compatibilidad).
- **Privacidad:** funciona 100 % sin conexión (CSS y JS nativos, sin CDNs ni dependencias externas); no envía datos a ningún lado.

## Atajos de teclado

| Atajo | Acción |
| :--- | :--- |
| `Ctrl` + `Z` | Deshacer (fuera del editor) |
| `Ctrl` + `Y` / `Ctrl` + `Shift` + `Z` | Rehacer (fuera del editor) |
| `Ctrl` + `S` | Descargar texto |
| `Ctrl` + `O` | Abrir archivo |
| `Ctrl` + `D` | Alternar tema claro/oscuro |
| `Ctrl` + `Enter` | Aplicar limpieza seleccionada |
| `Ctrl` + `/` | Mostrar panel de atajos |
| `Enter` (en Buscar / Reemplazar / Regex) | Ejecutar la acción |
| `Esc` | Cerrar modal |

> Dentro del editor de texto, `Ctrl+Z` / `Ctrl+Y` usan el deshacer/rehacer nativo del navegador.

## Uso

1. Abre `index.html` directamente en tu navegador (doble clic), o sírvelo en local:
   ```bash
   python3 -m http.server 8000
   # http://localhost:8000
   ```
2. Pega o carga tu texto, elige la operación y descarga o copia el resultado.

## Estructura del proyecto

```text
text-master/
├── index.html                  # Estructura HTML y política CSP
├── favicon.svg                 # Icono de la aplicación
├── css/
│   └── styles.css              # Estilos nativos (Mobile-First, tema claro/oscuro)
├── js/
│   ├── operations.js           # Motor de operaciones puras (sin DOM)
│   ├── zip.js                  # Generador ZIP (store) en el navegador
│   └── app.js                  # Interfaz, estado local, lotes, presets y eventos
├── LICENSE                     # GNU General Public License v3.0
├── README.md
└── tests/
    └── smoke-test.mjs          # Pruebas automáticas (Node + DOM simulado)
```

## Pruebas

Requiere Node.js (sin dependencias externas):

```bash
node tests/smoke-test.mjs
```

## Autor

Creado por **Kenny Waddell** ([GitHub](https://github.com/KennyWaddell)).

## Licencia

Copyright (C) 2026 Kenny Waddell.

Este proyecto se distribuye bajo la **GNU General Public License v3.0**. Consulta el archivo [`LICENSE`](LICENSE) para el texto completo.
