# MaloBay Online

Node.js + Express + Socket.IO multiplayer server for the MaloBay HTML game.

## Run

```bash
npm install
npm start
```

The game is served from `public/index.html`. Multiplayer rooms support up to 8 players per room. Players in the same room synchronize position, heading, speed, and vehicle flag; chat is room-scoped.

## Deploy

Deploy as a Render Blueprint using `render.yaml` at the repository root.
