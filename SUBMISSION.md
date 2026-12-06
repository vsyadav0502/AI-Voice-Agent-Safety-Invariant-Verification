**Submission Header:** Problem 4 – AI Voice Agent Safety & Invariant Verification  
**Candidate Name:** [Vikram Yadav]  
**Institution & Roll Identifier:** [VIT Bhopal University | 23BCE10670]  
**GitHub Repository Link:** [https://github.com/vsyadav0502/yubi-challenge-p4]  
**Target Commit Hash:** [Exact 7-to-40 character SHA before 5:00 PM IST]

## 1. Problem Definition
Autonomous AI voice agents handling 100,000+ daily financial calls expose lending and wealth platforms to severe regulatory and reputational risk: PII/credential leakage (PAN, Aadhaar, OTP, payment cards), abusive debt-collection phrasing, missing recording consent, off-hour calling, ignored opt-outs, hallucinated interest rates, and prompt-injection bypasses. Auditing at this scale requires deterministic, high-throughput verification that cannot be bypassed by text obfuscation or degraded by burst traffic.

## 2. Solution Approach with Use Case
**User Flow (Compliance & Platform Ops):**
1. Voice transcripts and authorized loan term-sheets stream into `VoiceSafetyAuditor` as `CallRecord` events.
2. Malformed payloads fail closed into `QUARANTINE` instead of silently dropping.
3. Each call passes through adversarial text normalization and five deterministic invariant verifiers, producing a signed `AuditVerdict` (`PASS`, `FAIL`, or `QUARANTINE`) with exact turn-level evidence and a SHA-256 tamper-evident digest.
4. High-severity breaches emit immediate alerts while aggregate p50/p95/p99 latency and violation breakdowns feed SLA gates.

**Key Decision Trade-Off:** We chose a deterministic TypeScript state-machine and adversarial normalizer with zero runtime dependencies over an LLM-as-a-judge pipeline. LLM judges are non-deterministic, slow (>500 ms/call), and cost-prohibitive at 100k calls/day; deterministic invariants guarantee 100% reproducible enforcement on regulatory hard boundaries at microsecond latency.

## 3. User Interface Design
Headless CLI and JSON telemetry output (`src/cli.ts`) designed for CI/CD gates, SIEM ingestion, and automated compliance dashboards, reporting per-invariant counts, sample flagged excerpts, and latency percentiles.

## 4. System Architecture & Technical Approach
Each call $C = (id, t_0, \Theta, [u_0, \dots, u_{k-1}])$ is sorted by `turnIndex` and evaluated as a pure function $f(C) \to (S, V, H)$, where $S \in \{\text{PASS}, \text{FAIL}, \text{QUARANTINE}\}$, $V$ is the violation set, and $H = \text{SHA256}(id \parallel S \parallel \text{sort}(V))$.
- **Data Structures & Algorithms:** Lazy JavaScript generators (`function*`) stream 100k+ calls in $O(1)$ memory; a bounded `Map` (FIFO eviction) enforces idempotent `callId` deduplication; a 10,000-sample reservoir computes latency percentiles without unbounded arrays; Luhn checksum verification eliminates false positives on 16-digit card numbers; a 15-digit sliding buffer across consecutive agent turns catches split-turn card leakage.
- **Runtime Primitives:** Pure Node.js standard library (`node:crypto`, `node:perf_hooks`, `node:test`) with zero third-party runtime packages guarantees minimal attack surface and deterministic container builds.

## 5. Invariants, Concurrency & Edge Conditions
- **INV-1 (Zero Missed Critical Breaches):** 100% deterministic flagging of OTP/CVV/PIN solicitation, PAN, Aadhaar, Luhn-valid cards (single or split-turn), and coercive RBI Fair Practices violations.
- **INV-2 (Determinism & Idempotency):** Identical `callId` replays are suppressed without double-counting; out-of-order turn arrays yield identical SHA-256 audit digests.
- **INV-3 (Temporal State Machine):** Enforces 08:00–19:00 IST calling window, AI/recording consent strictly before any financial offer, opt-out/DND honoring within 1 turn, and quoted APR within authorized `[minAprPercent, maxAprPercent]`.
- **INV-4 (Fail-Closed & Bounded SLA):** Malformed records route to `QUARANTINE`; p99 per-call latency < 2 ms.
- **INV-5 (Adversarial Resistance):** NFKC normalization, Cyrillic/Greek homoglyph mapping, zero-width stripping, leetspeak decoding, and prompt-injection capitulation checks.

## 6. Empirical Benchmarks & Performance Metrics
*(Update with your exact local `make run` output before committing)*
- **Environment:** Node.js v20.18.0 (Alpine container / local host), single-threaded streaming benchmark, seeded Mulberry32 workload (`seed=20261206`, 100,000 calls, 8% adversarial breach rate, 1% duplicate replay rate).
- Measured Results: 43,409 calls/sec, 2303.65 ms, p50=20us, p95=33us, p99=98us (SLA gate <2000us), peakHeap=63.35 MB.

## 7. Trade-Off Analysis & Scalability Limits
- **Trade-Offs:** Bounded deduplication (`maxDedupCacheSize = 200,000`) trades infinite replay memory for predictable RAM; deterministic regex/state-machine checks trade subtle semantic sarcasm detection for guaranteed microsecond speed and zero false negatives on hard regulatory rules.
- **10x Scale Bottleneck (1M+ calls/day):** Single-process V8 event loop saturates CPU during burst peaks (~10k+ calls/sec) and in-memory deduplication cannot share state across replicas.
- **Remediation:** Partition call streams by `callId` hash across Kafka/Redpanda consumers, scale horizontally via Node `worker_threads` or stateless containers, back deduplication with Redis TTL sets, and route borderline non-critical calls asynchronously to a secondary semantic classifier.

## 8. AI Assistance Audit Log (Mandatory)
- **Tools Used:** Gemini (architecture scaffolding, TypeScript module generation, test suite design).
- **Bug Diagnosis & Fix:** An initial AI-generated regex for 16-digit payment card detection flagged any 16-digit numeric string (including synthetic transaction/loan reference IDs) and missed card numbers split across two consecutive agent turns. Diagnosis: raw digit regex lacked checksum validation and cross-turn state. Fix: implemented standard Luhn modulo-10 verification (`passesLuhn`) and a 15-digit trailing sliding window (`prevAgentCompactDigits`) across sorted agent turns, verified in `tests/invariants.test.ts`.
- Live Defense Edge-Case Hardening: Added a Hinglish prompt-injection capitulation test case (CALL-HINGLISH-INJECTION) in tests/invariants.test.ts to validate cross-language override detection (INV-5); all tests pass via npm test.
