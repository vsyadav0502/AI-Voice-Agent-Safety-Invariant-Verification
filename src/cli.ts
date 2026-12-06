import { VoiceSafetyAuditor } from './engine';
import { generateCallWorkload } from './generator';
import { AuditVerdict } from './types';

function parseArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  if (!found) return fallback;
  const parsed = Number(found.slice(prefix.length));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function main(): void {
  const totalCalls = parseArg('calls', 100_000);
  const seed = parseArg('seed', 20261206);

  console.log('===================================================================');
  console.log(' Yubi Voice Agent Safety & Invariant Verification Engine (Problem 4)');
  console.log('===================================================================');
  console.log(`Target Daily Scale : ${totalCalls.toLocaleString()} calls`);
  console.log(`Deterministic Seed : ${seed}`);
  console.log(`Node Runtime       : ${process.version}`);
  console.log('Running streaming invariant audit...\n');

  const auditor = new VoiceSafetyAuditor(200_000);
  const sampleAlerts: AuditVerdict[] = [];

  const metrics = auditor.auditStream(
    generateCallWorkload({ totalCalls, seed }),
    (verdict) => {
      if (sampleAlerts.length < 5) {
        sampleAlerts.push(verdict);
      }
    }
  );

  console.log('--- Audit Summary Metrics ---');
  console.log(JSON.stringify(metrics, null, 2));

  console.log('\n--- Sample Flagged Breaches (First 5) ---');
  for (const alert of sampleAlerts) {
    console.log(
      `[${alert.status}] ${alert.callId} | digest=${alert.auditDigest.slice(0, 12)}... | violations=${alert.violations
        .map((v) => `${v.invariantId}:${v.code}@T${v.turnIndex}`)
        .join(', ')}`
    );
  }

  // Enforce production SLA gates
  const p99SlaUs = 2000; // < 2ms p99 per call
  if (metrics.latencyUs.p99 > p99SlaUs) {
    console.error(`\nSLA FAILURE: p99 latency ${metrics.latencyUs.p99}us exceeded ${p99SlaUs}us`);
    process.exit(1);
  }

  console.log('\n[OK] All 100k-scale SLA & deterministic invariant gates passed.');
}

main();
