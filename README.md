<p align="center"><img src="assets/braves-studio.png" alt="Braves Studio" width="300" /></p>

# Braves Studio

Editor visual local sin dependencias para proyectos **HyperFrames** (vídeos, Reels, Shorts, carruseles y portadas).

Selecciona cualquier texto, subtítulo, imagen, foto full-bleed o render 3D directamente sobre el lienzo: muévelo, gíralo, escálalo, céntralo horizontal/verticalmente, cambia tipografía y color o reordena capas. Todo se guarda en `assets/overrides.json` y se aplica exactamente igual al ejecutar `hyperframes render`.

- **Cero dependencias:** solo necesitas Node.js 18+. Sin `install`, sin build.
- **Edición conjunta humano + IA:** tú ajustas posiciones y estética a mano (ahorrando tokens en micro-cambios) mientras tu agente de IA edita el código; el lienzo se recarga automáticamente vía SSE.
- **Vídeos, carruseles y portadas:** cambia el tamaño del lienzo (`9:16`, `4:5`, `1:1`, `16:9`, OG `1200×630` o personalizado) y exporta cualquier fotograma o diapositiva a PNG/JPG en alta calidad.
- **Multi-audio sincronizado:** reproduce todas las pistas `<audio>` del proyecto respetando `data-start`, `data-duration` y `data-volume`.
- **100 % local:** escucha únicamente en `127.0.0.1` y rechaza peticiones externas.

---

## Inicio rápido

```bash
git clone https://github.com/Carlos-Vera/braves-studio.git
node braves-studio/server.mjs ./ruta/a/tu/proyecto-hyperframes
```

Abre `http://localhost:4325` en tu navegador (o `http://localhost:4325/?embed=1` dentro del visor integrado de tu IDE).

Opciones CLI:
- `node braves-studio/server.mjs` — autodetecta proyectos HyperFrames hasta 4 niveles de profundidad desde el directorio actual.
- `node braves-studio/server.mjs ./mi-video --port 4400` — abre un proyecto concreto en un puerto personalizado.

> Si además buscas la línea completa de producción de Reels con IA, guía interactiva de marca y generadores de subtítulos editoriales, mira **[braves-reels-pipeline](https://github.com/Carlos-Vera/braves-reels-pipeline)**.

---

## Instrucciones para agentes de IA

Si eres un agente (Antigravity, Claude Code, Gemini CLI, Cursor…) y el usuario te pide abrir Braves Studio:

1. Clona este repositorio (o usa la carpeta `braves-studio/` existente en el workspace).
2. Arranca el servidor en segundo plano desde la raíz del workspace:
   ```bash
   node braves-studio/server.mjs
   ```
3. Comparte la URL `http://localhost:4325` (o `http://localhost:4325/?embed=1` si el IDE soporta vista embebida).
4. Al abrir un proyecto por primera vez, el editor añade `assets/apply-overrides.js`, `assets/overrides.json` y `<script src="assets/apply-overrides.js"></script>` al `index.html` para que `hyperframes render` aplique los cambios visuales.
5. Para conocer el contexto exacto que está mirando el usuario (segundo actual, escena activa y elemento seleccionado), lee `assets/studio-state.json` dentro del proyecto activo.

---

## Atajos y controles

| Acción | Atajo / Control |
|---|---|
| Seleccionar y mover | Clic y arrastrar en el lienzo |
| Selección múltiple por área | Clic fuera del lienzo y arrastrar rectángulo (*marquee*) |
| Selección múltiple puntual | `Shift + Clic` (o `Shift/Cmd + Clic` en **Capas**) |
| Centrar horizontal / vertical | Botones de alineación en el Inspector |
| Mover 1 px / 10 px | Flechas / `Shift + Flechas` |
| Rotar | Tirador circular o campo **Rotación** (`Shift` = pasos de 15°) |
| Reordenar capas | Arrastrar `⋮⋮` en **Capas** o `Alt + ↑ / ↓` |
| Desvincular palabra de subtítulo | Botón **Desvincular** (o clic directo sobre la palabra ya editada) |
| Eliminar / Ocultar | `Del` / `Backspace` o botones del Inspector |
| Guías magnéticas y zona segura Reels | Botones **Guías auto** y **Zona IG** (`Alt` para mover libre) |
| Reproducir / Pausar | `Espacio` o `▶` |
| Exportar fotograma o diapositiva | Botón **Exportar imagen** (PNG o JPG) |
| Deshacer / Rehacer | `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z` |
| Guardar | `Cmd/Ctrl + S` (autoguarda a los 0,7 s) |

---

## Convenciones opcionales en tu HTML

| Atributo o clase | Efecto |
|---|---|
| `data-studio-ignore` | Ese elemento y su contenido nunca se seleccionan |
| `data-studio-group="Nombre"` | Se selecciona y mueve como una sola pieza |
| `backdrop-host` o `data-track-kind="background"` | Pista de fondo: visible pero no seleccionable |
| `captions` o `data-track-kind="captions"` | Pista de subtítulos: `.cap-row` es una línea y `.cap-w` una palabra individual |

---

## Chat con IA integrado

El panel lateral detecta automáticamente los CLIs instalados (`agy`, `claude`, `gemini`) y les envía el proyecto activo, segundo, escena y elemento seleccionado. Si el proyecto tiene `AGENTS.md`, `GEMINI.md` o `CLAUDE.md`, el agente sigue sus reglas.

---

## Estructura

```text
braves-studio/
├── server.mjs            # servidor HTTP local, SSE live-reload y rutas API
├── lib/                  # config, http, proyectos, player, export-image, agentes
├── player/               # runtime.js y player.css dentro del iframe del lienzo
├── studio.html/.css/.js  # interfaz del editor visual
├── apply-overrides.js    # puente que aplica overrides.json en hyperframes render
└── assets/               # logo e iconos
```

## Licencia

[MIT](LICENSE)
