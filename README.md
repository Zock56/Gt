# Gt

## Reinos de Dawn

Un simulador de construcción y defensa de reino en 2D, jugable desde el navegador.

- Los aldeanos recorren el mapa y recolectan madera, comida y piedra automáticamente.
- Selecciona un edificio y colócalo en un terreno libre. Los recursos se descuentan al colocarlo.
- Las chozas añaden 4 plazas; las granjas producen comida y las canteras producen piedra y oro cada 8 segundos.
- Recluta aldeanos y guardias. Las atalayas disparan dentro de su alcance y los guardias interceptan invasores.
- Cada día dura 30 segundos: se consume comida y se reciben impuestos en oro. El hambre y los invasores reducen la integridad del reino.
- Repara las defensas y resiste oleadas cada vez mayores. La partida termina cuando la integridad llega a cero.
- Guardado automático local cada 15 segundos y después de construir, reclutar o reparar. Se recupera al volver a abrir el juego en el mismo navegador y dirección.
- Usa pausa y zoom para controlar el mapa completo. El tiempo se detiene con la pestaña oculta o un diálogo abierto.

Abre `index.html` en un navegador o sirve esta carpeta con cualquier servidor estático.

### Controles

- **Ratón o táctil:** pulsa aldeanos, recursos, edificios o enemigos para ver órdenes contextuales. Selecciona un edificio y pulsa el mapa para construir; cancelar no cuesta recursos.
- **Teclado:** espacio para pausar; flechas y Enter para colocar el edificio seleccionado; Esc para cancelar.
- **Guardar:** guarda inmediatamente. **Nuevo reino:** solicita confirmación antes de reemplazar la partida.
- **♫:** activa o silencia los efectos de sonido.
- **⛶:** activa la pantalla completa (o usa F11 en el navegador).

### Desarrollo

Sin dependencias de instalación ni compilación. `kingdom.js` contiene la simulación; `game.js`, el dibujo y los controles. `gameplay.css` amplía el diseño original de `style.css`.

```sh
python3 -m http.server 3002
node --test tests/kingdom.test.js
```

Las pruebas cubren construcción, producción, población, pausa durante combates, defensas, derrota y recuperación de partidas.

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Remixed using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/Zock56/Gt)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/Zock56/Gt)

- 🎮 [Open the project](https://go.ondev.store/Zock56/Gt).
- ✨ [Remix this project](https://go.ondev.store/Zock56/Gt?remix=1).
- 💻 [Explore the source](https://github.com/Zock56/Gt).
- 🛠️ [Check build runs](https://github.com/Zock56/Gt/actions).
- 🐛 [Report an issue](https://github.com/Zock56/Gt/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/Zock56).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
- 🧬 [Explore the remix source](https://github.com/Zock56/Gt).
<!-- omgithub:readme:end -->
