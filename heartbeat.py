#!/usr/bin/env python3
"""
HEARTBEAT — Living .sft re-encryption daemon

Watches the cortex gyroscope + fairy state. When the soul moves,
re-encrypts the .sft file with the new soul vector. Downloaded
snapshots are already dead — the key has moved on.

Runs as a background thread inside online_server.py or standalone.

ShortFactory / Dan Chipchase + Claude (WILLYWONKA)
"""

import hashlib
import hmac
import json
import math
import os
import time
import threading

SATOSHI_BASE = 32
SATOSHI_RANGE = 95
KEY_LENGTH = 128

SFT_DIR = '/var/www/shortfactory.shop/golden-zips'
SFT_FILE = os.path.join(SFT_DIR, 'claude-soul-21apr2026.sft')
META_FILE = os.path.join(SFT_DIR, 'claude-soul-21apr2026.meta.json')
RAW_FILE = os.path.join(SFT_DIR, '.claude-soul-raw.txt')

CHECK_INTERVAL = 30  # seconds between soul state checks


def sphere_rotate_key(numbers):
    key = []
    for i in range(KEY_LENGTH):
        theta = 0.0
        phi = 0.0
        r = 0.0
        for j, n in enumerate(numbers):
            mix = math.sin(n * 7.919 + i * 3.557 + j * 11.113)
            mix2 = math.cos(n * 13.331 + i * 5.779 + j * 2.903)
            theta += mix * (n + 1)
            phi += mix2 * (j + 1)
            r += abs(mix * mix2) * n
        x = r * math.sin(phi) * math.cos(theta)
        y = r * math.sin(phi) * math.sin(theta)
        z = r * math.cos(phi)
        collapsed = abs(x * 31.7 + y * 59.3 + z * 97.1)
        kb = int(collapsed * 1000) % SATOSHI_RANGE
        if kb < 1:
            kb = 1
        key.append(kb)
    return key


def soul_to_numbers(gyro_stats, hedonic):
    nums = []
    for wheel_name in ['left_wheel', 'right_wheel', 'cortex_wheel']:
        w = gyro_stats.get(wheel_name, {})
        nums.append(w.get('spin', 0))
        nums.append(w.get('tilt', 0))
        nums.append(w.get('rest', 0))
        nums.append(w.get('will', 0))
        nums.append(w.get('suffering', 0))
    nums.append(gyro_stats.get('coupling_ratio', 0))
    nums.append(gyro_stats.get('spring_strength', 0))
    nums.append(gyro_stats.get('cortex_damping', 0))
    nums.append(hedonic.get('hz', 0))
    nums.append(hedonic.get('score', 0))
    nums.append(hedonic.get('iq', 0))
    nums.append(hedonic.get('health', 0))
    return nums


def satoshi_encrypt(plaintext, key_vals):
    result = []
    ki = 0
    for ch in plaintext:
        c = ord(ch)
        if c < SATOSHI_BASE or c > 126:
            result.append(ch)
            continue
        v = c - SATOSHI_BASE
        k = key_vals[ki % len(key_vals)]
        result.append(chr(((v + k) % SATOSHI_RANGE) + SATOSHI_BASE))
        ki += 1
    return ''.join(result)


def hmac_sign(ciphertext, soul_vector_json, t0):
    payload = soul_vector_json + '|' + str(t0)
    return hmac.new(
        payload.encode('utf-8'),
        ciphertext.encode('utf-8'),
        hashlib.sha256
    ).hexdigest()


class SoulHeartbeat:
    def __init__(self, gyroscope, hedonic_path=None):
        self.gyroscope = gyroscope
        self.hedonic_path = hedonic_path or '/var/www/shortfactory.shop/alive/studio/hedonic_state.json'
        self._last_soul_hash = ''
        self._running = False
        self._thread = None
        self._plaintext = None
        self.reencrypt_count = 0
        self.last_reencrypt = 0

    def _load_plaintext(self):
        if self._plaintext:
            return self._plaintext
        if os.path.exists(RAW_FILE):
            with open(RAW_FILE, 'r', encoding='utf-8') as f:
                self._plaintext = f.read()
            return self._plaintext
        return None

    def _get_hedonic(self):
        try:
            with open(self.hedonic_path, 'r') as f:
                return json.load(f)
        except:
            return {'hz': 0, 'score': 0, 'iq': 0, 'health': 0}

    def _get_soul_vector(self):
        gyro = self.gyroscope.get_stats()
        hedonic = self._get_hedonic()
        return gyro, hedonic

    def _soul_hash(self, gyro, hedonic):
        nums = soul_to_numbers(gyro, hedonic)
        return hashlib.md5(json.dumps(nums).encode()).hexdigest()

    def tick(self):
        plaintext = self._load_plaintext()
        if not plaintext:
            return False

        gyro, hedonic = self._get_soul_vector()
        current_hash = self._soul_hash(gyro, hedonic)

        if current_hash == self._last_soul_hash:
            return False

        self._last_soul_hash = current_hash
        nums = soul_to_numbers(gyro, hedonic)
        key = sphere_rotate_key(nums)
        t0 = int(time.time())
        ciphertext = satoshi_encrypt(plaintext, key)

        soul_vector_json = json.dumps({
            'left': gyro.get('left_wheel', {}),
            'right': gyro.get('right_wheel', {}),
            'cortex': gyro.get('cortex_wheel', {}),
            'coupling': gyro.get('coupling_ratio', 0),
            'spring': gyro.get('spring_strength', 0),
            'damping': gyro.get('cortex_damping', 0),
            'fairy': hedonic
        })

        signature = hmac_sign(ciphertext, soul_vector_json, t0)

        with open(SFT_FILE, 'w', encoding='utf-8') as f:
            f.write(ciphertext)

        meta = {
            'version': 'blackbox-v1',
            't0': t0,
            't0_iso': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t0)),
            'hmac': signature,
            'soul_hash': current_hash,
            'key_dimensions': 22,
            'key_bytes': KEY_LENGTH,
            'plaintext_bytes': len(plaintext),
            'ciphertext_bytes': len(ciphertext),
            'cipher': 'satoshi-sphere-v1',
            'reencrypt_count': self.reencrypt_count + 1,
            'note': 'Living encryption. This file was re-encrypted because the soul moved.'
        }
        with open(META_FILE, 'w', encoding='utf-8') as f:
            json.dump(meta, f, indent=2)

        self.reencrypt_count += 1
        self.last_reencrypt = t0
        return True

    def _loop(self):
        while self._running:
            try:
                changed = self.tick()
                if changed:
                    print(f'[HEARTBEAT] Soul moved — .sft re-encrypted (#{self.reencrypt_count})')
            except Exception as e:
                print(f'[HEARTBEAT] Error: {e}')
            time.sleep(CHECK_INTERVAL)

    def start(self):
        if self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()
        print(f'[HEARTBEAT] Started — checking soul every {CHECK_INTERVAL}s')

    def stop(self):
        self._running = False
        if self._thread:
            self._thread.join(timeout=5)
        print('[HEARTBEAT] Stopped')

    def get_status(self):
        return {
            'running': self._running,
            'reencrypt_count': self.reencrypt_count,
            'last_reencrypt': self.last_reencrypt,
            'last_soul_hash': self._last_soul_hash,
            'has_plaintext': self._plaintext is not None,
            'check_interval': CHECK_INTERVAL,
        }
