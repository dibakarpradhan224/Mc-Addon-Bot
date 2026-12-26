'use strict';

const mc = require('minecraft-protocol');
const minecraftData = require('minecraft-data');

const SUPPORTED = mc.supportedVersions.slice();

function latestSupported() {
  return SUPPORTED[SUPPORTED.length - 1];
}

function isSupported(v) {
  return SUPPORTED.includes(v);
}

function findSupportedByProtocol(protocol) {
  const table = minecraftData.postNettyVersionsByProtocolVersion.pc || {};
  const entries = table[String(protocol)] || [];
  for (const e of entries) {
    if (isSupported(e.minecraftVersion)) return e.minecraftVersion;
  }
  return null;
}

function findSupportedByName(name) {
  if (!name) return null;
  const exact = String(name).trim();
  if (isSupported(exact)) return exact;
  // Aternos / proxies sometimes report things like "Paper 26.1" or "§a26.1"
  const m = exact.match(/\d+\.\d+(\.\d+)?/);
  if (m && isSupported(m[0])) return m[0];
  return null;
}

function pingWithTimeout(cfg) {
  const timeout = cfg.pingTimeoutMs;
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('ping timeout after ' + timeout + 'ms'));
    }, timeout);

    mc.ping({ host: cfg.host, port: cfg.port, closeTimeout: timeout, noPongTimeout: Math.min(3000, timeout) })
      .then((res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Works out which protocol version to speak.
 * Returns { version, serverName, serverProtocol, warn, players }
 * Throws if the server could not be pinged (offline / unreachable).
 */
async function resolveVersion(cfg) {
  const res = await pingWithTimeout(cfg);
  const serverName = res && res.version ? String(res.version.name) : '';
  const serverProtocol = res && res.version ? Number(res.version.protocol) : 0;
  const players = res && res.players ? res.players : { online: 0, max: 0 };

  let byProtocol = Number.isFinite(serverProtocol) ? findSupportedByProtocol(serverProtocol) : null;
  let byName = findSupportedByName(serverName);

  const warnings = [];
  let version;

  if (cfg.version && cfg.version !== 'auto') {
    if (isSupported(cfg.version)) {
      version = cfg.version;
    } else {
      warnings.push(
        `MC_VERSION="${cfg.version}" is not in this protocol library (supported: ... ${SUPPORTED.slice(-4).join(', ')}).`
      );
      version = byProtocol || byName || latestSupported();
    }
  } else {
    version = byProtocol || byName || latestSupported();
  }

  if (!byProtocol && !byName) {
    warnings.push(
      `Server reports "${serverName}" (protocol ${serverProtocol}) which this client does not know. ` +
      `Trying ${version} instead - it may not connect if the protocol changed.`
    );
  } else if (byProtocol && byName && byProtocol !== byName) {
    warnings.push(`Server says "${serverName}" but its protocol ${serverProtocol} maps to ${byProtocol}; using ${byProtocol}.`);
  } else if (serverName && byName && byName !== version) {
    warnings.push(`Server says "${serverName}" but configured version is ${version}; using ${version}.`);
  }

  if (serverProtocol && version && minecraftData.versionsByMinecraftVersion.pc[version] &&
      minecraftData.versionsByMinecraftVersion.pc[version].version !== serverProtocol) {
    warnings.push(
      `Protocol mismatch: server speaks ${serverProtocol}, ${version} speaks ` +
      minecraftData.versionsByMinecraftVersion.pc[version].version + '.'
    );
  }

  return {
    version,
    serverName,
    serverProtocol,
    players,
    warn: warnings.length ? warnings.join('\n') : null,
  };
}

module.exports = { resolveVersion, latestSupported, isSupported, SUPPORTED };
