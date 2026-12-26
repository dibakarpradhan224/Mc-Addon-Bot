'use strict';

/**
 * Smoke test: spins up a fake Minecraft server (minecraft-protocol createServer)
 * and checks that the bot resolves versions and reaches the login stage.
 * Run: node test/smoke.js
 */

const mc = require('minecraft-protocol');
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function testResolve(fakeName, fakeProtocol) {
  return new Promise((resolve) => {
    let server;
    try {
      server = mc.createServer({
        'online-mode': false,
        port: 0,
        host: '127.0.0.1',
        version: '26.1',
        motd: 'fake',
        beforePing: () => ({
          version: { name: fakeName, protocol: fakeProtocol },
          players: { max: 20, online: 0, sample: [] },
          description: { text: 'fake' },
        }),
      });
    } catch (e) {
      return resolve({ error: e.message });
    }

    server.on('listening', async () => {
      const port = server.socketServer.address().port;
      const env = { ...process.env, MC_HOST: '127.0.0.1', MC_PORT: String(port), MC_VERSION: 'auto' };
      delete env.PORT; // don't start health server in test
      const child = spawn(process.execPath, ['scripts/check.js'], { cwd: ROOT, env });
      let out = '';
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.stderr.on('data', (d) => { out += d.toString(); });
      child.on('close', () => {
        try { server.close(); } catch (e) {}
        resolve({ out });
      });
    });
    server.on('error', (e) => resolve({ error: e.message }));
  });
}

async function testLogin() {
  return new Promise((resolve) => {
    let gotLogin = false;
    const server = mc.createServer({
      'online-mode': false,
      port: 0,
      host: '127.0.0.1',
      version: '26.1',
      motd: 'fake',
    });
    server.on('login', (client) => {
      gotLogin = client.username;
      client.end('bye');
    });
    server.on('listening', async () => {
      const port = server.socketServer.address().port;
      const env = {
        ...process.env,
        MC_HOST: '127.0.0.1',
        MC_PORT: String(port),
        MC_USERNAME: 'TestBot',
        MC_VERSION: 'auto',
        PORT: '',
        HEALTH_PORT: '0',
      };
      const child = spawn(process.execPath, ['src/index.js'], { cwd: ROOT, env });
      let out = '';
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.stderr.on('data', (d) => { out += d.toString(); });
      await wait(4000);
      try { child.kill('SIGTERM'); } catch (e) {}
      await wait(500);
      try { server.close(); } catch (e) {}
      resolve({ gotLogin, out });
    });
    server.on('error', (e) => resolve({ error: e.message, gotLogin: false }));
  });
}

(async () => {
  console.log('--- test 1: server reports 26.1 (supported) ---');
  console.log(JSON.stringify(await testResolve('26.1', 775)));

  console.log('--- test 2: server reports 26.4 with unknown protocol ---');
  console.log(JSON.stringify(await testResolve('26.4', 999)));

  console.log('--- test 3: bot connects and reaches login + reconnect loop ---');
  const r = await testLogin();
  console.log('gotLogin:', r.gotLogin);
  console.log(r.out.split('\n').slice(0, 30).join('\n'));
})();
