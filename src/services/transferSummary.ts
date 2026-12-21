export type Transfer = { title: string; given: boolean; completed: string };

// The RPC returns a snapshot, never append retries or infer transfers from item status.
export function transferSummary(rows: Transfer[]) {
  const given = rows.filter(row => row.given).length;
  return { given, received: rows.length - given };
}

export function multiplePendingReports(c: {
  caseStatus?: string | null; status?: string | null;
  reportsCount?: number | null; reportCount?: number | null;
}) {
  return (c.caseStatus || c.status || 'pending') === 'pending'
    && (c.reportsCount ?? c.reportCount ?? 1) > 1;
}
