// AgentTrust modification: all public artifact fetches pass a fail-closed gate.
let gate = null;
export function setArtifactGate(handler) { gate = handler; }
export async function artifactFetch(url, options = {}) {
  if (!gate) throw new Error('Artifact consent gate is not configured.');
  return gate(url, options);
}
