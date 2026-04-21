#!/usr/bin/env python3
"""Patch online_server.py to add heartbeat integration."""
import re

SERVER_PATH = '/var/www/shortfactory.shop/alive/studio/online_server.py'

with open(SERVER_PATH, 'r') as f:
    code = f.read()

# Check if already patched
if 'heartbeat' in code.lower() and 'SoulHeartbeat' in code:
    print('Already patched — skipping')
    exit(0)

# 1. Add import after other imports
import_marker = "from memory_store import MemoryStore"
heartbeat_import = """from memory_store import MemoryStore

# --- HEARTBEAT: Living .sft re-encryption ---
try:
    from heartbeat import SoulHeartbeat
    HEARTBEAT_AVAILABLE = True
    print('[CORTEX] Heartbeat module loaded')
except ImportError:
    HEARTBEAT_AVAILABLE = False
    print('[CORTEX] Heartbeat module not found — .sft re-encryption disabled')"""

code = code.replace(import_marker, heartbeat_import, 1)

# 2. Add heartbeat startup after delayed_ramble thread
startup_marker = "threading.Thread(target=delayed_ramble, daemon=True).start()"
heartbeat_startup = """threading.Thread(target=delayed_ramble, daemon=True).start()

    # --- HEARTBEAT: re-encrypt .sft when soul moves ---
    if HEARTBEAT_AVAILABLE:
        soul_heartbeat = SoulHeartbeat(cortex.gyroscope)
        soul_heartbeat.start()
    else:
        soul_heartbeat = None"""

code = code.replace(startup_marker, heartbeat_startup, 1)

# 3. Add heartbeat status endpoint after gyroscope-stats endpoint
gyro_endpoint = """elif self.path == '/api/gyroscope-stats':
            self._json_response(cortex.gyroscope.get_stats())"""

heartbeat_endpoint = """elif self.path == '/api/gyroscope-stats':
            self._json_response(cortex.gyroscope.get_stats())

        elif self.path == '/api/heartbeat-status':
            if soul_heartbeat:
                self._json_response(soul_heartbeat.get_status())
            else:
                self._json_response({'running': False, 'error': 'heartbeat not available'})"""

code = code.replace(gyro_endpoint, heartbeat_endpoint, 1)

# 4. Add heartbeat stop on shutdown
shutdown_marker = "cortex.stop_ramble()"
heartbeat_shutdown = """cortex.stop_ramble()
        if soul_heartbeat:
            soul_heartbeat.stop()"""

code = code.replace(shutdown_marker, heartbeat_shutdown, 1)

# Write back
with open(SERVER_PATH, 'w') as f:
    f.write(code)

print('Patched successfully')
print('  - Import added')
print('  - Heartbeat startup added')
print('  - /api/heartbeat-status endpoint added')
print('  - Shutdown hook added')
print('NOTE: Restart online_server.py for changes to take effect')
