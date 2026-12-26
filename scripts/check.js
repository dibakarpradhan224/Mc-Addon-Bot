'use strict';

// Quick connectivity/version check:  MC_HOST=xxx.aternos.me MC_PORT=12345 node scripts/check.js

const cfg = require('../src/config');
const { resolveVersion, SUPPORTED } = require('../src/version');

async function main() {
  if (!cfg.host) {
    console.error('MC_HOST is required');
    process.exit(1);
  }
  console.log(`pinging ${cfg.host}:${cfg.port} ...`);
  try {
    const r = await resolveVersion(cfg);
    console.log(`server version : ${r.serverName || '(unknown)'}`);
    console.log(`protocol       : ${r.serverProtocol}`);
    console.log(`players        : ${r.players.online}/${r.players.max}`);
    console.log(`will connect as: ${r.version}`);
    if (r.warn) console.log(`warning        : ${r.warn}`);
    console.log(`supported versions: ${SUPPORTED.slice(-6).join(', ')}`);
  } catch (e) {
    console.error('ping failed:', e.message);
    process.exit(2);
  }
}

main();
