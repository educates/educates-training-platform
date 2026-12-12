// Judging a fixture's dry runs at one Pod Security level: what Kyverno did
// in a namespace the bundled cluster policies select, and what Pod Security
// Admission did in a namespace that enforces the level.

// judgeCase returns { status, detail } for fixture at level, status being
// "pass", "fail" or "skip". observed holds the outcome of each dry run, each
// { verdict, by, message } as readOutcome returns it, and serverVersion is
// the API server's gitVersion, such as "v1.36.4".
export function judgeCase(fixture, level, observed, serverVersion) {
  const expected = fixture.expect[level];
  const { kyverno, podSecurity } = observed;
  // A fixture the API server refuses never reaches admission, so neither
  // engine judged it, and an error says nothing about either.
  for (const [engine, outcome] of [["Kyverno", kyverno], ["Pod Security", podSecurity]]) {
    if (outcome?.verdict === "invalid") return { status: "fail", detail: `the API server refused the fixture: ${outcome.message}` };
    if (outcome?.verdict === "error") return { status: "fail", detail: `the ${engine} dry run failed: ${outcome.message}` };
  }
  // Pod Security Admission only warns about a workload, so a workload has no
  // Pod Security outcome and is judged against the fixture alone.
  if (!podSecurity) {
    if (kyverno.verdict === expected) return { status: "pass", detail: `Kyverno ${describe(kyverno)}` };
    return { status: "fail", detail: `Kyverno ${describe(kyverno)}, the fixture expects ${expected}` };
  }
  if (kyverno.verdict === expected && podSecurity.verdict === expected) {
    return { status: "pass", detail: `both ${expected}` };
  }
  // The bundled policies follow the newest Pod Security Standards, while Pod
  // Security Admission follows the server's release, so a case the standards
  // changed is judged only on a release that has the change.
  if (fixture.podSecuritySince && !atLeast(serverVersion, fixture.podSecuritySince)) {
    const verb = expected === "admitted" ? "admits" : "denies";
    return {
      status: "skip",
      detail: `Pod Security ${verb} this from Kubernetes ${fixture.podSecuritySince}, and the server runs ${serverVersion}: Kyverno ${describe(kyverno)}, Pod Security ${podSecurity.verdict}`,
    };
  }
  // Pod Security Admission is the reference, so a fixture it disagrees with
  // proves nothing about Kyverno: the fixture is wrong, or Kubernetes changed
  // the profile.
  if (podSecurity.verdict !== expected) {
    return { status: "fail", detail: `the fixture expects ${expected}, but Pod Security ${podSecurity.verdict}: ${podSecurity.message}` };
  }
  return { status: "fail", detail: `Kyverno ${describe(kyverno)}, Pod Security ${podSecurity.verdict}` };
}

// atLeast reports whether a server version such as "v1.36.4" is the release
// "1.35" or later.
function atLeast(serverVersion, release) {
  const [major, minor] = serverVersion.replace(/^v/, "").split(".").map(Number);
  const [wantMajor, wantMinor] = release.split(".").map(Number);
  return major > wantMajor || (major === wantMajor && minor >= wantMinor);
}

// describe names a Kyverno outcome, with the policies that denied it.
function describe(outcome) {
  if (outcome.verdict === "denied" && outcome.by?.length) return `denied (${outcome.by.join(", ")})`;
  return outcome.verdict;
}
