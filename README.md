# Minecraft AFK Bot (Aternos / cracked servers) — Railway ready

A small mineflayer bot that joins your Aternos server using offline ("cracked") auth and never leaves, so the server stays online while the bot process runs.

What it does:

- pings the server first, reads the real version + protocol number, and speaks the matching protocol
- connects with `auth: 'offline'` (works with Aternos "Cracked" mode)
- anti-AFK: looks around / hops / swings / sneaks / short steps every 30–75 s (randomised)
- auto-respawn on death
- auto-reconnect with backoff (5 s → 60 s) when kicked, timed out, or when the server is offline
- tiny HTTP health endpoint on `PORT` (Railway sets it) — open it to see status JSON
- optional scheduled chat lines (off by default)

## 1. Local test

```bash
npm install
MC_HOST=yourname.aternos.me MC_PORT=12345 MC_USERNAME=AFK_Bot node scripts/check.js
```

`check.js` prints what the server reports and which protocol the bot will use.

Then run the bot itself:

```bash
MC_HOST=yourname.aternos.me MC_PORT=12345 MC_USERNAME=AFK_Bot node src/index.js
```

## 2. Deploy on Railway

**Option A — from GitHub (recommended)**

1. Push this folder to a GitHub repo.
2. Railway → **New Project** → **Deploy from GitHub repo** → pick the repo (Railway reads `railway.json` + `Dockerfile` automatically).
3. Open the service → **Variables** → add:

| Variable | Value |
|---|---|
| `MC_HOST` | your Aternos address, e.g. `myserver.aternos.me` |
| `MC_PORT` | the **Port** shown in the Aternos panel (not always 25565) |
| `MC_USERNAME` | any name, e.g. `AFK_Bot` (cracked server = offline name) |
| `MC_VERSION` | `auto` (default) or force e.g. `26.1` |

4. Deploy. In the logs you should see `[bot] spawned on ...`.

**Option B — Railway CLI**

```bash
npm i -g @railway/cli
railway login
railway init
railway variables --set MC_HOST=yourname.aternos.me --set MC_PORT=12345 --set MC_USERNAME=AFK_Bot
railway up
```

## 3. Settings (env vars)

| Variable | Default | Meaning |
|---|---|---|
| `MC_HOST` | — (required) | server address |
| `MC_PORT` | `25565` | server port from Aternos |
| `MC_USERNAME` | `AFK_Bot` | in-game name (cracked: any) |
| `MC_VERSION` | `auto` | `auto` or a forced version like `26.1` |
| `RECONNECT_MIN_MS` / `RECONNECT_MAX_MS` | `5000` / `60000` | reconnect backoff |
| `AFK_MIN_MS` / `AFK_MAX_MS` | `30000` / `75000` | anti-AFK action interval |
| `CHAT_MESSAGES` | empty | e.g. `hi|still here`, separated by `|`; empty = never chats |
| `CHAT_MIN_MS` / `CHAT_MAX_MS` | `900000` / `2100000` | chat interval |
| `PORT` | `8080` | health endpoint port (Railway injects it) |
| `HEALTH_PORT` | `8080` | health endpoint when `PORT` isn't set |
| `LOG_CHAT` | `1` | `0` to stop printing chat lines |

Health endpoint: `GET /` returns JSON → `{ "ok": true, "connected": true, "version": "26.1", ... }`.

## 4. Important notes about Aternos

- **The bot cannot start a stopped server.** On the free plan a stopped Aternos server refuses connections. Start the server once from the Aternos panel (or with the owner's "Start" button), then the bot joins and keeps it alive — Aternos only shuts a free server down when **0 players** are online.
- **Cracked mode**: Aternos panel → **Options** → **Cracked** → ON (this is what makes `auth: 'offline'` work). If it is OFF, the bot is kicked with "Invalid session".
- **Address and port** are on the Aternos panel main page. The port can change if the server is re-created; update `MC_PORT` if connections start failing.
- Aternos free servers can be stopped by Aternos itself for inactivity at their own discretion; if the bot is kicked, it reconnects every 5–60 s.
- Paper/Spigot plugins with an AFK kick still see small movements from the bot; if the server kicks with "AFK" text, lower `AFK_MIN_MS`/`AFK_MAX_MS` (e.g. 10000/20000).

## 5. Version note (26.4)

As of this build the protocol library (`minecraft-protocol` 1.68.0 / `minecraft-data` 3.120.0) knows Minecraft **up to 26.1** (protocol 775).

The bot pings the server first and reads the real protocol number:

- if the server's protocol is known → it uses that exact version;
- if the server reports something newer (e.g. `26.4`) that the library does not know yet → it logs a warning and tries `26.1`. That works only if the protocol happened to stay the same; if the server kicks with "Outdated client"/"protocol error" the protocol really did change and the libraries need an update (`npm i minecraft-protocol@latest minecraft-data@latest mineflayer@latest`).
- Workaround if the libraries are behind: put a **ViaVersion / ViaBackwards** plugin on the server so older clients (26.1) can join the 26.4 server.

Check what your server says with:

```bash
node scripts/check.js
```

## 6. Files

```
src/index.js      main loop: ping → version → connect → reconnect, health server
src/version.js    pings the server and picks the right protocol version
src/antiafk.js    anti-AFK actions
src/config.js     env vars
scripts/check.js  quick "what version is the server" probe
test/smoke.js     local smoke test with a fake server (node test/smoke.js)
Dockerfile        Railway container
railway.json      Railway build/deploy config
```
