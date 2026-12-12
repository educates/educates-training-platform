// Reading what a 'kubectl create --dry-run=server' of a fixture did.

// Kyverno's webhook refuses a request with every failed policy in one
// message, each as "Policy <name> failed: <message>", joined by "; ".
const KYVERNO_DENIAL = /admission webhook "[^"]*kyverno[^"]*" denied the request: (.*)$/s;
const KYVERNO_POLICY = /(?:^|; )Policy (\S+) failed: /g;

// Pod Security Admission refuses a pod as forbidden, naming the level and
// version it enforced, then each check the pod broke.
const POD_SECURITY_DENIAL = /(violates PodSecurity "[^"]+": .*)$/s;

// The API server refuses a pod it cannot accept before any admission
// webhook or plugin sees it, as "The Pod "<name>" is invalid: ...".
const INVALID = /^The \S+ "[^"]*" is invalid: /;

// readOutcome returns { verdict, by, message } for the result of a dry run,
// { code, stdout, stderr }.
export function readOutcome({ code, stderr }) {
  if (code === 0) return { verdict: "admitted" };
  const text = stderr.trim();
  const kyverno = text.match(KYVERNO_DENIAL);
  if (kyverno) {
    const message = kyverno[1];
    return { verdict: "denied", by: [...message.matchAll(KYVERNO_POLICY)].map((m) => m[1]), message };
  }
  const podSecurity = text.match(POD_SECURITY_DENIAL);
  if (podSecurity) return { verdict: "denied", by: ["PodSecurity"], message: podSecurity[1] };
  if (INVALID.test(text)) return { verdict: "invalid", message: text };
  return { verdict: "error", message: text };
}
