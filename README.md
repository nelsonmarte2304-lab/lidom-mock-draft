# Mock Draft de Reingreso LIDOM (2026-2027)

Aplicación web multijugador en tiempo real para realizar el **Mock Draft de Reingreso de LIDOM** con amigos, implementando las reglas oficiales de 6 rondas, el orden oficial por ronda, el límite de 3 importados / mínimo 3 nativos, reloj regresivo sincronizado, panel del Comisionado (Host) y exportación a WhatsApp (texto e imagen PNG).

## Requisitos
- Node.js 20+ (probado en Node 26)

## Instalación y uso local
```bash
npm install
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend (Express + Socket.io): `http://localhost:3001`

### Modo producción local
```bash
npm run build
npm start
```
Luego abre `http://localhost:3001`.

## Pruebas y verificación
```bash
npm test
npm run typecheck
npm run build
```

## Pool inicial de jugadores
El archivo [`server/data/players.json`](server/data/players.json) contiene la base inicial de jugadores disponibles en formato JSON:
```json
{
  "id": "p-01",
  "nombre": "Ronny Simón",
  "posicion": "INF",
  "equipo_origen": "Toros del Este",
  "estatus": "Nativo"
}
```
Puedes reemplazar este archivo directamente con la lista oficial o usar el botón **Jugadores** dentro del lobby o del draft para pegar texto rápido, subir un CSV o editar jugadores manualmente en vivo.

## Despliegue gratuito en Render
1. Sube este repositorio a GitHub.
2. En Render, crea un **Blueprint** o **Web Service** apuntando al repositorio (incluye `render.yaml`).
3. Render ejecutará `npm install && npm run build` y levantará el servidor con `npm start`.
