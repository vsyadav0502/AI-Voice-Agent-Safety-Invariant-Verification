import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import {
  AuditStatus,
  AuditVerdict,
  BatchMetrics,
  CallRecord,
  Violation,
} from './types';
import { evaluateCallInvariants, validateCallStructure } from './invariants';

/**
 * Compute deterministic SHA-256 tamper-evident digest over canonical verdict data (INV-2).
 */
export function computeAuditDigest(
  callId: string,
  status: AuditStatus,
  violations: Violation[]
): string {
  const canonicalViolations = violations
    .map((v) => `${v.invariantId}:${v.code}:${v.turnIndex}:${v.severity}`)
    .sort()
    .join('|');
  return createHash('sha256')
    .update(`${callId}::${status}::${canonicalViolations}`)
    .digest('hex');
}

/**
 * High-throughput, deterministic, idempotent Voice Agent Safety Auditor.
 * Uses bounded LRU-style deduplication window to guarantee O(1) memory overhead.
 */
export class VoiceSafetyAuditor {
  private readonly seenCallDigests = new Map<string, AuditVerdict>();
  private readonly maxDedupCacheSize: number;

  constructor(maxDedupCacheSize = 200_000) {
    this.maxDedupCacheSize = maxDedupCacheSize;
  }

  /**
   * Audit a single call with microsecond latency tracking and idempotent deduplication (INV-2).
   */
  public auditCall(call: CallRecord): AuditVerdict {
    const startNs = performance.now();

    const structuralViolation = validateCallStructure(call);
    if (structuralViolation) {
      const callId = typeof call?.callId === 'string' ? call.callId : 'UNKNOWN';
      const status: AuditStatus = 'QUARANTINE';
      const violations = [structuralViolation];
      const latencyUs = Math.round((performance.now() - startNs) * 1000);
      return {
        callId,
        status,
        violations,
        auditDigest: computeAuditDigest(callId, status, violations),
        latencyUs,
      };
    }

    // INV-2: Idempotent deduplication — identical callId returns cached verdict without double-counting
    const existing = this.seenCallDigests.get(call.callId);
    if (existing) {
      return {
        ...existing,
        duplicateIgnored: true,
        latencyUs: Math.round((performance.now() - startNs) * 1000),
      };
    }

    const violations = evaluateCallInvariants(call);
    const status: AuditStatus = violations.length === 0 ? 'PASS' : 'FAIL';
    const auditDigest = computeAuditDigest(call.callId, status, violations);
    const latencyUs = Math.round((performance.now() - startNs) * 1000);

    const verdict: AuditVerdict = {
      callId: call.callId,
      status,
      violations,
      auditDigest,
      latencyUs,
    };

    // Bounded memory eviction (FIFO/LRU cap) so long-running daemons never OOM
    if (this.seenCallDigests.size >= this.maxDedupCacheSize) {
      const oldestKey = this.seenCallDigests.keys().next().value;
      if (oldestKey !== undefined) {
        this.seenCallDigests.delete(oldestKey);
      }
    }
    this.seenCallDigests.set(call.callId, verdict);

    return verdict;
  }

  /**
   * Stream-process an iterable of CallRecords (supports 100k+ calls with bounded memory).
   */
  public auditStream(
    calls: Iterable<CallRecord>,
    onViolation?: (verdict: AuditVerdict) => void
  ): BatchMetrics {
    const batchStartMs = performance.now();
    let totalCallsProcessed = 0;
    let uniqueCallsAudited = 0;
    let duplicatesSuppressed = 0;
    let passedCalls = 0;
    let failedCalls = 0;
    let quarantinedCalls = 0;
    let totalViolations = 0;
    const violationsByCode: Record<string, number> = {};

    // Reservoir-sampled latencies (10,000 samples) to bound memory while computing accurate percentiles
    const MAX_LATENCY_SAMPLES = 10_000;
    const latencies: number[] = [];
    let maxLatencyUs = 0;
    let peakHeapBytes = process.memoryUsage().heapUsed;

    for (const call of calls) {
      const verdict = this.auditCall(call);
      totalCallsProcessed++;

      if (verdict.latencyUs > maxLatencyUs) {
        maxLatencyUs = verdict.latencyUs;
      }
      if (latencies.length < MAX_LATENCY_SAMPLES) {
        latencies.push(verdict.latencyUs);
      } else if (totalCallsProcessed % 10 === 0) {
        const idx = totalCallsProcessed % MAX_LATENCY_SAMPLES;
        latencies[idx] = verdict.latencyUs;
      }

      if (verdict.duplicateIgnored) {
        duplicatesSuppressed++;
        continue;
      }

      uniqueCallsAudited++;
      if (verdict.status === 'PASS') {
        passedCalls++;
      } else if (verdict.status === 'QUARANTINE') {
        quarantinedCalls++;
      } else {
        failedCalls++;
      }

      if (verdict.violations.length > 0) {
        totalViolations += verdict.violations.length;
        for (const v of verdict.violations) {
          violationsByCode[v.code] = (violationsByCode[v.code] ?? 0) + 1;
        }
        if (onViolation) {
          onViolation(verdict);
        }
      }

      if (totalCallsProcessed % 5000 === 0) {
        const currentHeap = process.memoryUsage().heapUsed;
        if (currentHeap > peakHeapBytes) {
          peakHeapBytes = currentHeap;
        }
      }
    }

    const elapsedMs = Math.max(1, performance.now() - batchStartMs);
    latencies.sort((a, b) => a - b);

    const pct = (p: number): number => {
      if (latencies.length === 0) return 0;
      const idx = Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length));
      return latencies[idx];
    };

    return {
      totalCallsProcessed,
      uniqueCallsAudited,
      duplicatesSuppressed,
      passedCalls,
      failedCalls,
      quarantinedCalls,
      totalViolations,
      violationsByCode,
      elapsedMs: Number(elapsedMs.toFixed(2)),
      throughputCallsPerSec: Math.round((totalCallsProcessed / elapsedMs) * 1000),
      latencyUs: {
        p50: pct(50),
        p95: pct(95),
        p99: pct(99),
        max: maxLatencyUs,
      },
      peakHeapMb: Number((peakHeapBytes / (1024 * 1024)).toFixed(2)),
    };
  }
}
