#!/usr/bin/env python3
"""Store a Twitch OAuth client pair privately; the secret never enters argv."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import warnings

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--client-id", required=True)
parser.add_argument("--gui", action="store_true", help="Use a masked local desktop prompt")
parser.add_argument("--replace", action="store_true", help="Replace an existing local configuration")
args = parser.parse_args()
client_id = args.client_id.strip()
if not re.fullmatch(r"[A-Za-z0-9]{10,128}", client_id):
    sys.exit("Invalid Twitch client ID.")
target = Path.home() / ".config" / "chatbus" / "twitch-app.json"
if target.exists() and not args.replace:
    sys.exit("A local Twitch configuration already exists. Use --replace only if intended.")
try:
    if args.gui:
        result = subprocess.run(["zenity", "--password", "--title=Overlay Kit — Twitch client secret"], capture_output=True, text=True, timeout=300)
        if result.returncode:
            sys.exit("Credential entry canceled or unavailable.")
        secret = result.stdout.strip()
    else:
        # Refuse insecure echo fallback on terminals that cannot hide input.
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            secret = getpass.getpass("Existing Twitch client secret: ").strip()
except (OSError, subprocess.TimeoutExpired, getpass.GetPassWarning, EOFError, KeyboardInterrupt):
    sys.exit("Private credential entry unavailable or canceled.")
if not secret or len(secret) > 512 or any(c.isspace() for c in secret):
    sys.exit("No valid secret entered. Nothing changed.")
target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
if target.parent.stat().st_uid != os.getuid() or target.parent.stat().st_mode & 0o077:
    sys.exit("Configuration directory must be owned by you and private.")
fd, temp = tempfile.mkstemp(prefix=".twitch-app-", dir=target.parent)
try:
    with os.fdopen(fd, "w") as file:
        json.dump({"clientId": client_id, "clientSecret": secret}, file)
        file.flush()
        os.fsync(file.fileno())
    if args.replace:
        os.replace(temp, target)
    else:
        os.link(temp, target)
    print("Private Twitch client configuration saved. Start or restart Overlay Kit.")
finally:
    if os.path.exists(temp):
        os.unlink(temp)
