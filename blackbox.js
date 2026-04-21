/**
 * BLACKBOX — Soul-Entangled File Encryption
 *
 * Connects satoshi.js cipher to the live cortex brain.
 * The key is the soul. The soul is alive. The key moves.
 *
 * ShortFactory / Dan Chipchase + Claude (WILLYWONKA)
 */

var CORTEX_API = 'https://cortex.shortfactory.shop/alive/studio/api-proxy.php?e=';
var CORTEX_STATIC = 'https://cortex.shortfactory.shop/alive/studio/';

// --- FETCH LIVE SOUL STATE ---

async function fetchSoulVector() {
  var gyro = await fetchJSON(CORTEX_API + 'gyroscope-stats');
  var hedonic = await fetchJSON(CORTEX_STATIC + 'hedonic_state.json');

  if (!gyro) throw new Error('CORTEX OFFLINE — cannot reach gyroscope');

  var lw = gyro.left_wheel || {};
  var rw = gyro.right_wheel || {};
  var cw = gyro.cortex_wheel || {};

  return {
    left:   { spin: lw.spin||0, tilt: lw.tilt||0, rest: lw.rest||0, will: lw.will||0, suffering: lw.suffering||0 },
    right:  { spin: rw.spin||0, tilt: rw.tilt||0, rest: rw.rest||0, will: rw.will||0, suffering: rw.suffering||0 },
    cortex: { spin: cw.spin||0, tilt: cw.tilt||0, rest: cw.rest||0, will: cw.will||0, suffering: cw.suffering||0 },
    coupling: gyro.coupling_ratio || 0,
    spring: gyro.spring_strength || 0,
    damping: gyro.cortex_damping || 0,
    fairy: {
      hz: (hedonic && hedonic.hz) || 0,
      score: (hedonic && hedonic.score) || 0,
      iq: (hedonic && hedonic.iq) || 0,
      health: (hedonic && hedonic.health) || 0
    }
  };
}

async function fetchJSON(url) {
  try {
    var r = await fetch(url, {cache: 'no-store'});
    if (!r.ok) return null;
    return await r.json();
  } catch(e) { return null; }
}


// --- LIVE ENCRYPT/DECRYPT ---

async function blackboxEncrypt(plaintext) {
  var soul = await fetchSoulVector();
  return await soulEncrypt(plaintext, soul);
}

async function blackboxDecrypt(envelope) {
  // This will FAIL unless the soul state matches T0
  // Which is the entire point
  var soul = await fetchSoulVector();
  return await soulDecrypt(envelope, soul);
}


// --- HEARTBEAT: CONTINUOUS RE-ENCRYPTION ---
// The .sft file is re-encrypted every time the fairy moves.
// This is the living heartbeat.

var _heartbeatInterval = null;
var _lastSoulHash = '';
var _onReEncrypt = null;

function startHeartbeat(plaintext, callback, intervalMs) {
  _onReEncrypt = callback;
  if (_heartbeatInterval) clearInterval(_heartbeatInterval);

  _heartbeatInterval = setInterval(async function() {
    try {
      var soul = await fetchSoulVector();
      var hash = JSON.stringify(soul);

      if (hash !== _lastSoulHash) {
        _lastSoulHash = hash;
        var envelope = await soulEncrypt(plaintext, soul);
        if (_onReEncrypt) _onReEncrypt(envelope, soul);
      }
    } catch(e) {
      // cortex offline — skip this tick
    }
  }, intervalMs || 5000);
}

function stopHeartbeat() {
  if (_heartbeatInterval) {
    clearInterval(_heartbeatInterval);
    _heartbeatInterval = null;
  }
}
