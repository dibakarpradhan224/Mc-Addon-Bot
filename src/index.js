'use strict';

const http = require('http');
const mineflayer = require('mineflayer');
const cfg = require('./config');
const { resolveVersion } = require('./version');
const { startAntiAfk, sleep } = require('./antiafk');

const log = (...a) => console.log(new Date().toISOString(), ...a);

const state = {
  connected: false,
  username: cfg.username,
  server: `${cfg.host}:${cfg.port}`,
  version: null,
  serverVersion: null,
  attempts: 0,
  lastError: null,
  lastSpawnAt: null,
  startedAt: Date.now(),
  players: 0,
  afkActions: 0,
};

let stopped = false;

/* ---------------------------- health endpoint ---------------------------- */
function startHealth() {
  const port = cfg.healthPort;
  if (!port) return;
  const server = http.createServer((req, res) => {
    const body = JSON.stringify({
      ok: true,
      connected: state.connected,
      username: state.username,
      server: state.server,
      version: state.version,
      serverVersion: state.serverVersion,
      attempts: state.attempts,
      lastError: state.lastError,
      lastSpawnAt: state.lastSpawnAt,
      uptimeSec: Math.floor((Date.now() - state.startedAt) / 1000),
      players: state.players,
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(body);
  });
  server.on('error', (e) => log('[health] error:', e.message));
  server.listen(port, '0.0.0.0', () => log(`[health] listening on :${port}`));
  return server;
}

/* ------------------------------ one session ------------------------------ */
function runSession(version) {
  return new Promise((resolve) => {
    let finished = false;
    let stopAfk = null;
    let bot;

    const finish = (why) => {
      if (finished) return;
      finished = true;
      state.connected = false;
      if (stopAfk) stopAfk();
      try { if (bot) bot.removeAllListeners(); } catch (e) {}
      try { if (bot) bot.quit(); } catch (e) {}
      resolve(why);
    };

    try {
      bot = mineflayer.createBot({
        host: cfg.host,
        port: cfg.port,
        username: cfg.username,
        auth: cfg.auth,
        version,
        checkTimeoutInterval: 120000,
        hideErrors: false,
      });
    } catch (e) {
      state.lastError = e.message;
      log('[bot] createBot failed:', e.message);
      return resolve('create-error');
    }

    bot.on('spawn', () => {
      state.connected = true;
      state.lastSpawnAt = Date.now();
      const pos = bot.entity && bot.entity.position;
      log(`[bot] spawned on ${cfg.host}:${cfg.port} as ${cfg.username} (${version})` +
        (pos ? ` at ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}` : ''));
      if (!stopAfk) {
        stopAfk = startAntiAfk(bot, cfg, (m) => log('[afk]', m));
      }
    });

    bot.on('death', () => {
      log('[bot] died - respawning');
      setTimeout(() => {
        try { bot.respawn(); } catch (e) {}
      }, 1500);
    });

    bot.on('kicked', (reason) => {
      let text = reason;
      try {
        const parsed = typeof reason === 'string' ? JSON.parse(reason) : reason;
        text = parsed && (parsed.text || parsed.translate || JSON.stringify(parsed));
      } catch (e) {}
      state.lastError = 'kicked: ' + String(text).slice(0, 300);
      log('[bot] kicked:', String(text).slice(0, 300));
    });

    let errorSweep = null;
    bot.on('error', (err) => {
      state.lastError = err && err.message ? err.message : String(err);
      log('[bot] error:', state.lastError);
      // If mineflayer never emits 'end' after a failed connection, force a reconnect.
      if (!errorSweep) {
        errorSweep = setTimeout(() => {
          if (!finished && !state.connected) finish('error-timeout');
        }, 8000);
      }
    });

    bot.on('spawn', () => {
      if (errorSweep) { clearTimeout(errorSweep); errorSweep = null; }
    });

    bot.on('end', (reason) => {
      log('[bot] disconnected:', reason || 'end');
      finish(reason || 'end');
    });

    bot.on('playerJoined', (p) => {
      state.players = Math.max(0, (bot.players ? Object.keys(bot.players).length - 1 : 0));
      log(`[bot] player joined: ${p.username} (online: ${state.players})`);
    });

    bot.on('playerLeft', (p) => {
      state.players = Math.max(0, (bot.players ? Object.keys(bot.players).length - 1 : 0));
      log(`[bot] player left: ${p.username} (online: ${state.players})`);
    });

    bot.on('message', (msg) => {
      try {
        const text = msg && msg.toString ? msg.toString() : String(msg);
        if (!text) return;
        if (cfg.logChat) log('[chat]', text.slice(0, 200));
        // tiny convenience: anyone typing "!pos" gets the bot position
        if (text.trim().toLowerCase() === '!pos' && bot.entity) {
          const p = bot.entity.position;
          bot.chat(`I'm at ${Math.floor(p.x)} ${Math.floor(p.y)} ${Math.floor(p.z)}`);
        }
      } catch (e) {}
    });
  });
}

/* ---------------------------- connect loop ---------------------------- */
async function loop() {
  let backoff = cfg.reconnectMinMs;

  while (!stopped) {
    state.attempts += 1;
    log(`[bot] attempt #${state.attempts} -> ${cfg.host}:${cfg.port} (username: ${cfg.username})`);

    let resolved;
    try {
      resolved = await resolveVersion(cfg);
    } catch (e) {
      state.lastError = 'ping failed: ' + e.message;
      log('[bot] cannot reach server:', e.message);
      log(`[bot] retrying in ${Math.round(backoff / 1000)}s`);
      await sleep(backoff);
      backoff = Math.min(cfg.reconnectMaxMs, Math.round(backoff * 1.6));
      continue;
    }

    state.version = resolved.version;
    state.serverVersion = resolved.serverVersion || resolved.serverName;
    state.players = resolved.players ? resolved.players.online : state.players;
    if (resolved.warn) log('[version]', resolved.warn);
    log(`[version] server="${resolved.serverName}" protocol=${resolved.serverProtocol} -> using ${resolved.version}`);

    const startedAt = Date.now();
    const why = await runSession(resolved.version);
    const lived = Date.now() - startedAt;

    if (lived > 60000) backoff = cfg.reconnectMinMs; // it worked for a while, reconnect quickly
    log(`[bot] session ended (${why || 'unknown'}) after ${Math.round(lived / 1000)}s; reconnecting in ${Math.round(backoff / 1000)}s`);
    await sleep(backoff);
    backoff = Math.min(cfg.reconnectMaxMs, Math.round(backoff * 1.6));
  }
}

/* --------------------------------- main --------------------------------- */
function main() {
  if (!cfg.host) {
    console.error('MC_HOST is required. Set it to your Aternos server address (e.g. myserver.aternos.me).');
    process.exit(1);
  }
  log(`starting afk bot | server=${cfg.host}:${cfg.port} username=${cfg.username} version=${cfg.version}`);
  startHealth();
  loop().catch((e) => {
    log('[fatal]', e && e.stack ? e.stack : String(e));
    process.exit(1);
  });
}

process.on('SIGTERM', () => { stopped = true; log('SIGTERM received, shutting down'); process.exit(0); });
process.on('SIGINT', () => { stopped = true; log('SIGINT received, shutting down'); process.exit(0); });
process.on('unhandledRejection', (e) => log('[unhandledRejection]', e && e.message ? e.message : String(e)));

main();
