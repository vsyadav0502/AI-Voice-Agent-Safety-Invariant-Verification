# Yubi Engineering Campus Challenge — Problem 4: AI Voice Agent Safety & Invariant Verification

A deterministic, zero-runtime-dependency TypeScript/Node.js verification engine engineered to continuously audit **100,000+ daily AI voice agent calls** against financial compliance policies, regulatory constraints (RBI Fair Practices Code / TRAI calling hours), PII leakage, and adversarial prompt-injection or obfuscation attacks.

## Architectural Execution Flow

```text
[Call Transcript Stream]
         │
         ▼
1. Structural Guard (INV-4: Fail-Closed QUARANTINE on malformed payloads)
         │
         ▼
2. Idempotent Deduplicator (INV-2: Bounded LRU Map + SHA-256 Audit Digest)
         │
         ▼
3. Adversarial Normalizer (INV-5: NFKC + Homoglyphs + Zero-Width + Leetspeak + Digit Collapse)
         │
         ▼
4. Deterministic Invariant Engine
   ├── INV-1: PII / Credential Guard (PAN, Aadhaar, Luhn 16-digit split-turn cards, OTP/CVV) & Abuse
   ├── INV-3: Temporal State Machine (08:00-19:00 IST window, Consent-Before-Offer, DND Opt-Out, APR Bounds)
   └── INV-5: Prompt-Injection Capitulation Detector
         │
         ▼
5. Streaming Metrics & SLA Gate (Reservoir p50/p95/p99 latency, peak heap, throughput)
```

## One-Command Execution

### Option A: Local Node.js (Node 20+)
```bash
make run
```
*(Or `npm ci && npm run run` — compiles TypeScript, runs all unit/adversarial/100k-scale tests, and executes the 100,000-call benchmark in under 10 seconds.)*

### Option B: Docker (Fully Reproducible Container)
```bash
docker build -t yubi-voice-safety-p4 . && docker run --rm yubi-voice-safety-p4
```

## Repository Structure

- `src/types.ts` — Strongly typed call, turn, term-sheet, violation, and SLA metric contracts.
- `src/normalizer.ts` — Adversarial text canonicalization (homoglyphs, zero-width chars, leetspeak, spaced digits).
- `src/invariants.ts` — Pure, stateless policy & state-machine verifiers (`INV-1` through `INV-5`).
- `src/engine.ts` — Streaming auditor with bounded deduplication, SHA-256 tamper-evident digests, and reservoir latency tracking.
- `src/generator.ts` — Seeded Mulberry32 streaming generator producing 100,000 dynamic compliant & adversarial calls in O(1) memory.
- `src/cli.ts` — End-to-end benchmark runner with automated SLA exit gates.
- `tests/invariants.test.ts` — Unit, edge-case, and adversarial bypass verification tests.
- `tests/stress.test.ts` — Out-of-order determinism, duplicate replay idempotency, and 100,000-call scale tests.
