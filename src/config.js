'use strict';

function str(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === null) return fallback;
  const t = String(v).trim();
  return t === '' ? fallback : t;
}

function num(name, fallback) {
  const v = str(name, '');
  if (v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function list(name, fallback) {
  const v = str(name, '');
  if (v === '') return fallback;
  return v.split('|').map((s) => s.trim()).filter(Boolean);
}

const config = {
  // --- Where to connect (from the Aternos panel: "Server address" + "Port") ---
  host: str('MC_HOST', ''),
  port: num('MC_PORT', 25565),
  username: str('MC_USERNAME', 'AFK_Bot'),

  // 'auto' = read the version from the server ping, else e.g. '26.1'
  version: str('MC_VERSION', 'auto'),

  // Aternos "Cracked" servers must use offline auth.
  auth: 'offline',

  // --- Reconnect / backoff ---
  reconnectMinMs: num('RECONNECT_MIN_MS', 5000),
  reconnectMaxMs: num('RECONNECT_MAX_MS', 60000),
  pingTimeoutMs: num('PING_TIMEOUT_MS', 12000),

  // --- Anti-AFK ---
  afkMinMs: num('AFK_MIN_MS', 30000),
  afkMaxMs: num('AFK_MAX_MS', 75000),
  // Optional chat lines the bot says occasionally (separated by |). Empty = never chats.
  chatMessages: list('CHAT_MESSAGES', []),
  chatMinMs: num('CHAT_MIN_MS', 15 * 60 * 1000),
  chatMaxMs: num('CHAT_MAX_MS', 35 * 60 * 1000),

  // --- Health endpoint (Railway sets PORT) ---
  healthPort: num('PORT', num('HEALTH_PORT', 8080)),

  // Quiet mode: don't print every chat line
  logChat: str('LOG_CHAT', '1') !== '0',
};

module.exports = config;
