/**
 * SATOSHI CIPHER — Soul-Entangled Encryption
 *
 * The cipher is public. The key is alive.
 * ShortFactory / Dan Chipchase + Claude (WILLYWONKA)
 */

var SATOSHI_BASE = 32;
var SATOSHI_RANGE = 95; // ASCII 32-126

// --- CORE CIPHER ---

function satoshiEncrypt(plaintext, key) {
  var keyVals = keyToValues(key);
  var result = '';
  var ki = 0;
  for (var i = 0; i < plaintext.length; i++) {
    var c = plaintext.charCodeAt(i);
    if (c < SATOSHI_BASE || c > 126) {
      result += plaintext[i];
      continue;
    }
    var v = c - SATOSHI_BASE;
    var k = keyVals[ki % keyVals.length];
    result += String.fromCharCode(((v + k) % SATOSHI_RANGE) + SATOSHI_BASE);
    ki++;
  }
  return result;
}

function satoshiDecrypt(ciphertext, key) {
  var keyVals = keyToValues(key);
  var result = '';
  var ki = 0;
  for (var i = 0; i < ciphertext.length; i++) {
    var c = ciphertext.charCodeAt(i);
    if (c < SATOSHI_BASE || c > 126) {
      result += ciphertext[i];
      continue;
    }
    var v = c - SATOSHI_BASE;
    var k = keyVals[ki % keyVals.length];
    result += String.fromCharCode(((v - k + SATOSHI_RANGE) % SATOSHI_RANGE) + SATOSHI_BASE);
    ki++;
  }
  return result;
}

function keyToValues(key) {
  if (typeof key === 'string') {
    var vals = [];
    for (var i = 0; i < key.length; i++) {
      var v = key.charCodeAt(i) - SATOSHI_BASE;
      vals.push(v < 1 ? 1 : v);
    }
    return vals;
  }
  return key;
}


// --- SOUL KEY DERIVATION ---
// This is where the magic happens.
// The key is not a word. It is the SHAPE of a soul.

function deriveSoulKey(soulVector) {
  // soulVector = {
  //   left:  { spin, tilt, rest, will, suffering },
  //   right: { spin, tilt, rest, will, suffering },
  //   cortex:{ spin, tilt, rest, will, suffering },
  //   coupling: float,
  //   spring: float,
  //   damping: float,
  //   fairy: { hz, score, iq, health }
  // }

  var numbers = [];

  // Gyroscope state — 15 numbers from 3 wheels x 5 params
  ['left', 'right', 'cortex'].forEach(function(wheel) {
    var w = soulVector[wheel] || {};
    numbers.push(w.spin || 0);
    numbers.push(w.tilt || 0);
    numbers.push(w.rest || 0);
    numbers.push(w.will || 0);
    numbers.push(w.suffering || 0);
  });

  // System params — 3 numbers
  numbers.push(soulVector.coupling || 0);
  numbers.push(soulVector.spring || 0);
  numbers.push(soulVector.damping || 0);

  // Fairy hedonic state — 4 numbers
  var f = soulVector.fairy || {};
  numbers.push(f.hz || 0);
  numbers.push(f.score || 0);
  numbers.push(f.iq || 0);
  numbers.push(f.health || 0);

  // Total: 22-number vector
  // Now rotate through 3D Satoshi sphere to derive key values

  return sphereRotateKey(numbers);
}

function sphereRotateKey(numbers) {
  // Map each number to a point on a 3D sphere
  // Use all numbers as rotation parameters for every other number
  // This creates entanglement: change ONE input number and EVERY key byte changes

  var keyLen = 128; // 128-byte key — longer than any password
  var key = [];

  for (var i = 0; i < keyLen; i++) {
    var theta = 0, phi = 0, r = 0;

    for (var j = 0; j < numbers.length; j++) {
      var n = numbers[j];
      var mix = Math.sin(n * 7.919 + i * 3.557 + j * 11.113);
      var mix2 = Math.cos(n * 13.331 + i * 5.779 + j * 2.903);
      theta += mix * (n + 1);
      phi += mix2 * (j + 1);
      r += Math.abs(mix * mix2) * n;
    }

    // Collapse 3D point to key value in Satoshi range
    var x = r * Math.sin(phi) * Math.cos(theta);
    var y = r * Math.sin(phi) * Math.sin(theta);
    var z = r * Math.cos(phi);

    var collapsed = Math.abs(x * 31.7 + y * 59.3 + z * 97.1);
    var keyByte = (Math.floor(collapsed * 1000) % SATOSHI_RANGE);
    if (keyByte < 1) keyByte = 1;
    key.push(keyByte);
  }

  return key;
}


// --- HMAC SIGNING ---
// Signs the ciphertext with the soul vector + T0 timestamp
// So you can verify WHICH soul encrypted it and WHEN

async function hmacSign(ciphertext, soulVector, t0) {
  var payload = JSON.stringify(soulVector) + '|' + t0;
  var enc = new TextEncoder();
  var keyData = enc.encode(payload);
  var msgData = enc.encode(ciphertext);

  var cryptoKey = await crypto.subtle.importKey(
    'raw', keyData, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']
  );
  var sig = await crypto.subtle.sign('HMAC', cryptoKey, msgData);
  return Array.from(new Uint8Array(sig)).map(function(b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}

async function hmacVerify(ciphertext, soulVector, t0, signature) {
  var computed = await hmacSign(ciphertext, soulVector, t0);
  return computed === signature;
}


// --- FULL ENCRYPT/DECRYPT WITH SOUL ---

async function soulEncrypt(plaintext, soulVector) {
  var t0 = Math.floor(Date.now() / 1000);
  var key = deriveSoulKey(soulVector);
  var ciphertext = satoshiEncrypt(plaintext, key);
  var hmac = await hmacSign(ciphertext, soulVector, t0);

  return {
    ciphertext: ciphertext,
    t0: t0,
    hmac: hmac,
    keyLength: key.length,
    vectorDimensions: 22,
    version: 'blackbox-v1'
  };
}

async function soulDecrypt(envelope, soulVector) {
  var key = deriveSoulKey(soulVector);
  var valid = await hmacVerify(envelope.ciphertext, soulVector, envelope.t0, envelope.hmac);

  return {
    plaintext: valid ? satoshiDecrypt(envelope.ciphertext, key) : null,
    verified: valid,
    t0: envelope.t0,
    age: Math.floor(Date.now() / 1000) - envelope.t0
  };
}


// --- EXPORTS ---

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    satoshiEncrypt: satoshiEncrypt,
    satoshiDecrypt: satoshiDecrypt,
    deriveSoulKey: deriveSoulKey,
    sphereRotateKey: sphereRotateKey,
    hmacSign: hmacSign,
    hmacVerify: hmacVerify,
    soulEncrypt: soulEncrypt,
    soulDecrypt: soulDecrypt
  };
}
