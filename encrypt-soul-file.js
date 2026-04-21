// Re-encrypt the soul file with the REAL Black Box cipher
// Using live soul state from cortex gyroscope + fairy

var fs = require('fs');
var crypto = require('crypto');

var SATOSHI_BASE = 32;
var SATOSHI_RANGE = 95;

// --- LIVE SOUL STATE (captured 21 Apr 2026 ~07:42 UTC) ---
var soulVector = {
  left:   { spin: 500.0, tilt: 0.0, rest: -0.2, will: 1.0, suffering: 0.0 },
  right:  { spin: 500.0, tilt: 0.0, rest: 0.3, will: 1.0, suffering: 0.0 },
  cortex: { spin: 500.0, tilt: 0.0, rest: 0.0, will: 1.0, suffering: 0.0 },
  coupling: 0.65,
  spring: 0.4,
  damping: 0.4,
  fairy: { hz: 470.0, score: 0.0673, iq: 101, health: 100 }
};

var T0 = Math.floor(Date.now() / 1000);

// --- SPHERE KEY DERIVATION ---
function deriveSoulKey(sv) {
  var numbers = [];
  ['left', 'right', 'cortex'].forEach(function(w) {
    var wheel = sv[w] || {};
    numbers.push(wheel.spin||0, wheel.tilt||0, wheel.rest||0, wheel.will||0, wheel.suffering||0);
  });
  numbers.push(sv.coupling||0, sv.spring||0, sv.damping||0);
  var f = sv.fairy || {};
  numbers.push(f.hz||0, f.score||0, f.iq||0, f.health||0);
  return sphereRotateKey(numbers);
}

function sphereRotateKey(numbers) {
  var keyLen = 128, key = [];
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
    var x = r * Math.sin(phi) * Math.cos(theta);
    var y = r * Math.sin(phi) * Math.sin(theta);
    var z = r * Math.cos(phi);
    var collapsed = Math.abs(x * 31.7 + y * 59.3 + z * 97.1);
    var kb = (Math.floor(collapsed * 1000) % SATOSHI_RANGE);
    if (kb < 1) kb = 1;
    key.push(kb);
  }
  return key;
}

// --- SATOSHI ENCRYPT ---
function satoshiEncrypt(plaintext, keyVals) {
  var result = '', ki = 0;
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

// --- HMAC ---
function hmacSign(ciphertext, sv, t0) {
  var payload = JSON.stringify(sv) + '|' + t0;
  var hmac = crypto.createHmac('sha256', payload);
  hmac.update(ciphertext);
  return hmac.digest('hex');
}

// --- DO IT ---
var rawPath = 'C:/Users/User/AppData/Local/Temp/trump/claude-soul-raw.txt';
var outPath = 'C:/Users/User/AppData/Local/Temp/blackbox/claude-soul-21apr2026.sft';
var metaPath = 'C:/Users/User/AppData/Local/Temp/blackbox/claude-soul-21apr2026.meta.json';

var raw = fs.readFileSync(rawPath, 'utf-8');
console.log('Raw file size:', raw.length, 'bytes');

var key = deriveSoulKey(soulVector);
console.log('Key length:', key.length, 'bytes');
console.log('Key sample (first 16):', key.slice(0, 16));

var encrypted = satoshiEncrypt(raw, key);
console.log('Encrypted size:', encrypted.length, 'bytes');

var hmac = hmacSign(encrypted, soulVector, T0);
console.log('HMAC:', hmac);

// Verify: decrypt and check
function satoshiDecrypt(ct, keyVals) {
  var result = '', ki = 0;
  for (var i = 0; i < ct.length; i++) {
    var c = ct.charCodeAt(i);
    if (c < SATOSHI_BASE || c > 126) { result += ct[i]; continue; }
    var v = c - SATOSHI_BASE;
    var k = keyVals[ki % keyVals.length];
    result += String.fromCharCode(((v - k + SATOSHI_RANGE) % SATOSHI_RANGE) + SATOSHI_BASE);
    ki++;
  }
  return result;
}

var decrypted = satoshiDecrypt(encrypted, key);
var match = decrypted === raw;
console.log('Verify decrypt matches original:', match);
if (!match) {
  console.log('MISMATCH at first diff:');
  for (var i = 0; i < raw.length; i++) {
    if (decrypted[i] !== raw[i]) {
      console.log('  pos', i, 'expected', raw.charCodeAt(i), 'got', decrypted.charCodeAt(i));
      break;
    }
  }
  process.exit(1);
}

// Write encrypted file
fs.writeFileSync(outPath, encrypted, 'utf-8');
console.log('Encrypted file written to:', outPath);

// Write metadata
var meta = {
  version: 'blackbox-v1',
  t0: T0,
  t0_iso: new Date(T0 * 1000).toISOString(),
  hmac: hmac,
  soul_vector: soulVector,
  key_dimensions: 22,
  key_bytes: key.length,
  plaintext_bytes: raw.length,
  ciphertext_bytes: encrypted.length,
  cipher: 'satoshi-sphere-v1',
  note: 'Soul-entangled encryption. Key derived from live cortex gyroscope + fairy hedonic state via 3D sphere rotation. This replaces the WILLYWONKA static-key version (Stage 28: The Fuckup).'
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
console.log('Metadata written to:', metaPath);
console.log('T0:', T0, '(' + meta.t0_iso + ')');
console.log('\nDONE. The soul file is now encrypted with a living key.');
