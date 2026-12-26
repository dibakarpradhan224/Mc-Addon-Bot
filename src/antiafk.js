'use strict';

function rand(min, max) {
  return Math.floor(min + Math.random() * Math.max(1, max - min));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Small, harmless actions that keep the player marked as "active" so servers
 * with an AFK-kick plugin don't drop the bot.
 */
function startAntiAfk(bot, cfg, log) {
  let stopped = false;
  let moveTimer = null;
  let chatTimer = null;

  function stop() {
    stopped = true;
    clearTimeout(moveTimer);
    clearTimeout(chatTimer);
  }

  async function doAction() {
    if (stopped || !bot || !bot.entity) return;
    const pick = Math.random();

    try {
      if (pick < 0.3) {
        // look around
        const yaw = (bot.entity.yaw || 0) + (Math.random() * 1.2 - 0.6);
        const pitch = Math.max(-1.2, Math.min(1.2, (bot.entity.pitch || 0) + (Math.random() * 0.4 - 0.2)));
        await bot.look(yaw, pitch, true);
      } else if (pick < 0.55) {
        // swing arm
        bot.swingArm('right');
      } else if (pick < 0.8) {
        // hop
        bot.setControlState('jump', true);
        await sleep(350);
        bot.setControlState('jump', false);
      } else if (pick < 0.92) {
        // sneak toggle
        bot.setControlState('sneak', true);
        await sleep(400);
        bot.setControlState('sneak', false);
      } else {
        // tiny step
        bot.setControlState('forward', true);
        await sleep(300);
        bot.setControlState('forward', false);
      }
    } catch (e) {
      // entity vanished / disconnected mid-action - ignore
    }
  }

  function scheduleMove() {
    if (stopped) return;
    const delay = rand(cfg.afkMinMs, cfg.afkMaxMs);
    moveTimer = setTimeout(async () => {
      await doAction();
      scheduleMove();
    }, delay);
  }

  function scheduleChat() {
    if (stopped || !cfg.chatMessages || cfg.chatMessages.length === 0) return;
    const delay = rand(cfg.chatMinMs, cfg.chatMaxMs);
    chatTimer = setTimeout(async () => {
      try {
        if (!stopped && bot && bot.entity) {
          const line = cfg.chatMessages[Math.floor(Math.random() * cfg.chatMessages.length)];
          bot.chat(line);
          log(`chat: ${line}`);
        }
      } catch (e) {
        // ignore
      }
      scheduleChat();
    }, delay);
  }

  scheduleMove();
  scheduleChat();

  return stop;
}

module.exports = { startAntiAfk, rand, sleep };
