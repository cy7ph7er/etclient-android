export interface AttendanceTargetStatus {
  percentage: number;
  isSafe: boolean;
  canMiss: number;
  mustAttend: number;
  label: string;
}

export function calculateAttendancePercent(attended: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const pct = (attended / total) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

export function calculateTargetStatus(
  attended: number,
  total: number,
  targetPercent = 75
): AttendanceTargetStatus {
  const safeTarget = Math.min(99, Math.max(1, targetPercent)) / 100;
  if (total <= 0) {
    return {
      percentage: 0,
      isSafe: true,
      canMiss: 0,
      mustAttend: 0,
      label: 'No classes recorded yet',
    };
  }
  const percentage = calculateAttendancePercent(attended, total);
  if (attended / total >= safeTarget) {
    // attended / (total + x) >= safeTarget => x <= (attended - safeTarget * total) / safeTarget
    const canMiss = Math.max(0, Math.floor((attended - safeTarget * total) / safeTarget));
    return {
      percentage,
      isSafe: true,
      canMiss,
      mustAttend: 0,
      label:
        canMiss === 0
          ? `On the ${targetPercent}% edge — avoid missing the next class`
          : `Safe — you can miss ${canMiss} ${canMiss === 1 ? 'class' : 'classes'}`,
    };
  }
  // (attended + x) / (total + x) >= safeTarget => x >= (safeTarget * total - attended) / (1 - safeTarget)
  const mustAttend = Math.max(
    1,
    Math.ceil((safeTarget * total - attended) / (1 - safeTarget))
  );
  return {
    percentage,
    isSafe: false,
    canMiss: 0,
    mustAttend,
    label: `Shortage — attend next ${mustAttend} ${mustAttend === 1 ? 'class' : 'classes'} for ${targetPercent}%`,
  };
}

export function applyWhatIf(
  attended: number,
  total: number,
  extraAttend: number,
  extraMiss: number,
  targetPercent = 75
): AttendanceTargetStatus {
  const nextAttended = Math.max(0, attended + Math.max(0, extraAttend));
  const nextTotal = Math.max(nextAttended, total + Math.max(0, extraAttend) + Math.max(0, extraMiss));
  return calculateTargetStatus(nextAttended, nextTotal, targetPercent);
}
