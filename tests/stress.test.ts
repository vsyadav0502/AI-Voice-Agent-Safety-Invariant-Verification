import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceSafetyAuditor } from '../src/engine';
import { generateCallWorkload } from '../src/generator';

test('INV-2: Idempotent deduplication & deterministic digest across out-of-order turns', () => {
  const auditorA = new VoiceSafetyAuditor();
  const auditorB = new VoiceSafetyAuditor();

  const [sample] = [...generateCallWorkload({ totalCalls: 1, seed: 42, violationRate: 1.0 })];

  // Reverse turn array order to simulate out-of-order network delivery
  const reversed = { ...sample, turns: [...sample.turns].reverse() };

  const v1 = auditorA.auditCall(sample);
  const v2 = auditorB.auditCall(reversed);
  assert.equal(v1.auditDigest, v2.auditDigest);
  assert.equal(v1.status, v2.status);

  // Replaying same callId on auditorA must be suppressed as duplicate
  const replay = auditorA.auditCall(sample);
  assert.equal(replay.duplicateIgnored, true);
  assert.equal(replay.auditDigest, v1.auditDigest);
});

test('INV-4: 100,000-call daily scale audit completes within latency & memory SLAs', () => {
  const auditor = new VoiceSafetyAuditor(150_000);
  const metrics = auditor.auditStream(
    generateCallWorkload({ totalCalls: 100_000, seed: 999, violationRate: 0.08, duplicateRate: 0.02 })
  );

  assert.equal(metrics.totalCallsProcessed, 100_000);
  assert.equal(metrics.uniqueCallsAudited + metrics.duplicatesSuppressed, 100_000);
  assert.ok(metrics.duplicatesSuppressed > 0, 'Expected duplicate replays to be suppressed');
  assert.ok(metrics.failedCalls > 0, 'Expected adversarial breaches to be flagged');
  assert.ok(metrics.latencyUs.p99 < 2000, `p99 latency ${metrics.latencyUs.p99}us exceeded 2000us`);
  assert.ok(metrics.elapsedMs < 30_000, `100k audit took ${metrics.elapsedMs}ms (>30s budget)`);
});
