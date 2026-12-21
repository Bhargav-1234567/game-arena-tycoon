// Restore the server room, providers and service requirements together.
export const NETWORK_ENABLED = false;

export function utilityEnabled(kind: string): boolean {
  return NETWORK_ENABLED || !['server', 'network', 'internet'].includes(kind);
}
