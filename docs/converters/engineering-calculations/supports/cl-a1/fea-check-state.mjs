// Tab mark for an FEA check: a solved result whose solver flags any unresolved state gets a
// warning, not the solved tick. Checks report convergence on result.converged or, for the
// joint check with elastic-pin bearing, on result.pinContact.converged.
export function feaCheckState(result) {
  if (!result) return 'unsolved';
  const flags = [result.converged, result.pinContact?.converged];
  return flags.some((flag) => flag === false) ? 'warning' : 'solved';
}
