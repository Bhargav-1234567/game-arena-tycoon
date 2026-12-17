export interface VipRewardProvider {
  /** True only when the SDK has consent and a loaded reward placement. */
  available(): boolean;
  /** Resolve after the SDK has delivered its final reward or cancellation result. */
  show(id: string, onVerifiedReward: (id: string) => void): Promise<void>;
}

export async function requestVipReward(provider: VipRewardProvider, id: string,
  invite: (id: string) => boolean): Promise<'confirmed' | 'cancelled' | 'failed'> {
  let credited = false, active = true;
  try {
    if (!provider.available()) return 'failed';
    await provider.show(id, token => {
      if (active && token === id && !credited) credited = invite(id);
    });
    return credited ? 'confirmed' : 'cancelled';
  } catch {
    return credited ? 'confirmed' : 'failed';
  } finally {
    active = false;
  }
}
