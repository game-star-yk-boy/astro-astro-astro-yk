/** A mission fails if it ends before completion or earns no science points. */
export function isMissionFailure(completed: boolean, sciencePoints: number): boolean {
  return !completed || sciencePoints === 0;
}
