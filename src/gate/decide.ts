export function decide(x: {
  attackFixed: boolean;
  equivalence: string;
  testsPass: boolean | null;
  gate: 'OK' | 'ERROR' | 'NONE';
}): { decision: 'merged' | 'needs-human' | 'failed'; reasons: string[] } {
  const reasons: string[] = [];

  if (!x.attackFixed) {
    reasons.push('attack not fixed');
  }
  if (x.equivalence !== 'equivalent') {
    if (x.equivalence === 'different') {
      reasons.push('equivalence verdict is different');
    } else if (x.equivalence === 'unprovable') {
      reasons.push('equivalence verdict is unprovable');
    } else {
      reasons.push(`equivalence verdict is ${x.equivalence}`);
    }
  }
  if (x.testsPass !== true) {
    if (x.testsPass === false) {
      reasons.push('tests failed');
    } else {
      reasons.push('tests not passing');
    }
  }
  if (x.gate !== 'OK') {
    if (x.gate === 'ERROR') {
      reasons.push('SonarQube quality gate failed');
    } else {
      reasons.push('SonarQube quality gate missing');
    }
  }

  if (reasons.length === 0) {
    return { decision: 'merged', reasons: [] };
  }

  // "failed" when the fix itself did not work (attack not fixed) or tests failed outright;
  // otherwise it needs human review (equivalence/gate issues) while the fix may be partially good.
  // The spec says "merge only if..." else park labelled needs-human with evidence in PR body.
  // Contract allows decision merged|needs-human|failed. Use "failed" for broken fix/test, "needs-human" for gate/equivalence.
  const hardFailure = !x.attackFixed || x.testsPass === false;
  return { decision: hardFailure ? 'failed' : 'needs-human', reasons };
}
