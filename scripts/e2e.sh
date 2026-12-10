#!/usr/bin/env bash
# Whole-journey test of the real Firebase mode, against local emulators (needs Java 21+).
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${E2E_PORT:-4321}"

pnpm --filter functions build
node functions/scripts/pack.mjs
# The emulator uses a pretend payment provider; this only satisfies the secret declaration.
echo 'PAYSTACK_SECRET_KEY=not-configured' > functions/.deploy/.secret.local

NEXT_TELEMETRY_DISABLED=1 \
NEXT_PUBLIC_FUNPATH_MODE=firebase \
NEXT_PUBLIC_USE_EMULATORS=true \
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-funpath \
NEXT_PUBLIC_FIREBASE_API_KEY=demo-key \
NEXT_PUBLIC_FIREBASE_APP_ID=1:1:web:1 \
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-funpath.firebaseapp.com \
  pnpm --filter web build

python3 -m http.server "$PORT" --directory apps/web/out >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT

E2E_BASE="http://localhost:$PORT" pnpm exec firebase emulators:exec \
  --only auth,firestore,functions --project demo-funpath \
  "pnpm --filter e2e-tests test"
