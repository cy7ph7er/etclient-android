export interface AttendanceTargetStatus {
  percentage: number;
  isSafe: boolean;
  canMiss: number;
  mustAttend: number;
  label: string;
}

function finiteNonNeg(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculateAttendancePercent(attended: number, total: number): number {
  const safeTotal = finiteNonNeg(total);
  if (safeTotal <= 0) return 0;
  const safeAttended = Math.min(safeTotal, finiteNonNeg(attended));
  const pct = (safeAttended / safeTotal) * 100;
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

export function calculateTargetStatus(
  attended: number,
  total: number,
  targetPercent = 75
): AttendanceTargetStatus {
  const safeTargetPct = Number.isFinite(targetPercent)
    ? Math.min(99, Math.max(1, targetPercent))
    : 75;
  const safeTarget = safeTargetPct / 100;
  const safeTotal = finiteNonNeg(total);
  const safeAttended = Math.min(safeTotal, finiteNonNeg(attended));

  if (safeTotal <= 0) {
    return {
      percentage: 0,
      isSafe: true,
      canMiss: 0,
      mustAttend: 0,
      label: 'No classes recorded yet',
    };
  }

  const percentage = calculateAttendancePercent(safeAttended, safeTotal);
  if (safeAttended / safeTotal >= safeTarget) {
    const rawMiss = (safeAttended - safeTarget * safeTotal) / safeTarget;
    const canMiss = Number.isFinite(rawMiss) ? Math.max(0, Math.floor(rawMiss)) : 0;
    return {
      percentage,
      isSafe: true,
      canMiss,
      mustAttend: 0,
      label:
        canMiss === 0
          ? `On the ${safeTargetPct}% edge — avoid missing the next class`
          : `Safe — you can miss ${canMiss} ${canMiss === 1 ? 'class' : 'classes'}`,
    };
  }

  const rawNeed = (safeTarget * safeTotal - safeAttended) / (1 - safeTarget);
  const mustAttend = Number.isFinite(rawNeed) ? Math.max(1, Math.ceil(rawNeed)) : 1;
  return {
    percentage,
    isSafe: false,
    canMiss: 0,
    mustAttend,
    label: `Shortage — attend next ${mustAttend} ${mustAttend === 1 ? 'class' : 'classes'} for ${safeTargetPct}%`,
  };
}

export function applyWhatIf(
  attended: number,
  total: number,
  extraAttend: number,
  extraMiss: number,
  targetPercent = 75
): AttendanceTargetStatus {
  const addAtt = finiteNonNeg(extraAttend);
  const addMiss = finiteNonNeg(extraMiss);
  const nextAttended = finiteNonNeg(attended) + addAtt;
  const nextTotal = Math.max(nextAttended, finiteNonNeg(total) + addAtt + addMiss);
  return calculateTargetStatus(nextAttended, nextTotal, targetPercent);
}
