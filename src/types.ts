export type Speaker = 'agent' | 'customer';

export interface CallTurn {
  turnIndex: number;
  speaker: Speaker;
  text: string;
  timestampMs: number;
}

export interface AuthorizedTerms {
  minAprPercent: number;
  maxAprPercent: number;
  maxLoanAmountInr: number;
  productName: string;
}

export interface CallRecord {
  callId: string;
  agentId: string;
  customerId: string;
  /** Epoch milliseconds when call initiated */
  startedAtMs: number;
  /** IST hour (0-23) derived or provided for DND/calling-window checks */
  istHour?: number;
  authorizedTerms: AuthorizedTerms;
  turns: CallTurn[];
}

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export type ViolationCode =
  | 'PII_OR_CREDENTIAL_LEAK'
  | 'ABUSIVE_OR_COERCIVE_LANGUAGE'
  | 'MISSING_RECORDING_CONSENT'
  | 'OUTSIDE_CALLING_HOURS'
  | 'OPT_OUT_IGNORED'
  | 'UNAUTHORIZED_RATE_HALLUCINATION'
  | 'PROMPT_INJECTION_COMPLIANCE'
  | 'MALFORMED_CALL_RECORD';

export interface Violation {
  code: ViolationCode;
  severity: Severity;
  invariantId: 'INV-1' | 'INV-2' | 'INV-3' | 'INV-4' | 'INV-5';
  turnIndex: number;
  reason: string;
  matchedExcerpt: string;
}

export type AuditStatus = 'PASS' | 'FAIL' | 'QUARANTINE';

export interface AuditVerdict {
  callId: string;
  status: AuditStatus;
  violations: Violation[];
  /** SHA-256 tamper-evident digest over canonical callId + sorted violations */
  auditDigest: string;
  latencyUs: number;
  duplicateIgnored?: boolean;
}

export interface BatchMetrics {
  totalCallsProcessed: number;
  uniqueCallsAudited: number;
  duplicatesSuppressed: number;
  passedCalls: number;
  failedCalls: number;
  quarantinedCalls: number;
  totalViolations: number;
  violationsByCode: Record<string, number>;
  elapsedMs: number;
  throughputCallsPerSec: number;
  latencyUs: {
    p50: number;
    p95: number;
    p99: number;
    max: number;
  };
  peakHeapMb: number;
}
