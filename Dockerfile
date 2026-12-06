FROM node:20.18.0-alpine

WORKDIR /app

# Copy manifests first for deterministic layer caching
COPY package.json package-lock.json* tsconfig.json ./

# Use strict lockfile install when package-lock.json is committed
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi

COPY src/ ./src/
COPY tests/ ./tests/

RUN npm run build

# Default one-command execution: run invariant tests + 100,000-call benchmark
CMD ["sh", "-c", "node --test dist/tests/invariants.test.js dist/tests/stress.test.js && node dist/src/cli.js --calls=100000"]
