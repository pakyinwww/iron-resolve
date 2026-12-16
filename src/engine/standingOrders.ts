import { Base, CargoResourceKey, StandingOrder } from '../types/game';

export const ALL_CARGO_RESOURCES: CargoResourceKey[] = ['steel', 'oil', 'aluminum', 'fuel', 'ammo', 'food'];

export function getBaseResourceAmount(base: Base, key: CargoResourceKey): number {
  if (key === 'fuel') return base.fuel;
  if (key === 'ammo') return base.ammo;
  if (key === 'food') return base.food ?? 0;
  return base.stockpile?.[key] ?? 0;
}

export function getBaseResourceCap(base: Base, key: CargoResourceKey): number {
  if (key === 'fuel') return base.maxFuel;
  if (key === 'ammo') return base.maxAmmo;
  if (key === 'food') return base.maxFood ?? 0;
  return base.maxStockpile?.[key] ?? 0;
}

/**
 * Mutates a cloned Base's local inventory by `delta` (clamped to 0..cap).
 * Returns the actual signed amount added/removed.
 */
export function adjustBaseResource(base: Base, key: CargoResourceKey, delta: number): number {
  const before = getBaseResourceAmount(base, key);
  const cap = getBaseResourceCap(base, key);
  const after = Math.max(0, Math.min(cap, Math.round(before + delta)));
  const actual = after - before;

  if (key === 'fuel') {
    base.fuel = after;
  } else if (key === 'ammo') {
    base.ammo = after;
  } else if (key === 'food') {
    base.food = after;
  } else {
    base.stockpile = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
    base.stockpile[key] = after;
  }
  return actual;
}

/**
 * Evaluates whether a standing order's threshold trigger is currently satisfied.
 */
export function shouldTriggerStandingOrder(
  order: StandingOrder,
  origin: Base,
  dest: Base
): boolean {
  if (!order.enabled || order.cargoFilter.length === 0) return false;
  const keysToCheck: CargoResourceKey[] =
    order.triggerResource === 'ANY' ? order.cargoFilter : [order.triggerResource];

  if (order.mode === 'EXPORT_EXCESS') {
    return keysToCheck.some((k) => {
      const available = getBaseResourceAmount(origin, k) - order.reserveAtOrigin;
      const destSpace = getBaseResourceCap(dest, k) - getBaseResourceAmount(dest, k);
      return available >= order.triggerThreshold && destSpace > 0;
    });
  }

  // SUPPLY_DEFICIT: trigger when destination drops below threshold and origin has spare stock
  return keysToCheck.some((k) => {
    const destAmt = getBaseResourceAmount(dest, k);
    const spare = getBaseResourceAmount(origin, k) - order.reserveAtOrigin;
    return destAmt < order.triggerThreshold && spare > 0;
  });
}

/**
 * Loads cargo from `fromBase` destined for `toBase` up to `capacity`.
 * Mutates `fromBase` directly (caller must pass a cloned Base).
 */
export function loadCargoForOrder(
  fromBase: Base,
  toBase: Base,
  filter: CargoResourceKey[],
  reserveAtOrigin: number,
  capacity: number
): Partial<Record<CargoResourceKey, number>> {
  const cargo: Partial<Record<CargoResourceKey, number>> = {};
  if (capacity <= 0 || filter.length === 0) return cargo;

  let remaining = capacity;
  for (const key of filter) {
    if (remaining <= 0) break;
    const spare = Math.max(0, getBaseResourceAmount(fromBase, key) - reserveAtOrigin);
    const destSpace = Math.max(0, getBaseResourceCap(toBase, key) - getBaseResourceAmount(toBase, key));
    const take = Math.min(remaining, spare, destSpace);
    if (take > 0) {
      const removed = -adjustBaseResource(fromBase, key, -take);
      if (removed > 0) {
        cargo[key] = removed;
        remaining -= removed;
      }
    }
  }
  return cargo;
}

/**
 * Unloads cargo into `destBase`, returning delivered and leftover maps.
 * Mutates `destBase` directly (caller must pass a cloned Base).
 */
export function unloadCargoAtBase(
  destBase: Base,
  cargo: Partial<Record<CargoResourceKey, number>> | undefined
): {
  delivered: Partial<Record<CargoResourceKey, number>>;
  leftover: Partial<Record<CargoResourceKey, number>>;
  totalDelivered: number;
} {
  const delivered: Partial<Record<CargoResourceKey, number>> = {};
  const leftover: Partial<Record<CargoResourceKey, number>> = {};
  let totalDelivered = 0;

  if (!cargo) return { delivered, leftover, totalDelivered };

  for (const key of ALL_CARGO_RESOURCES) {
    const amt = cargo[key] ?? 0;
    if (amt <= 0) continue;
    const added = adjustBaseResource(destBase, key, amt);
    if (added > 0) {
      delivered[key] = added;
      totalDelivered += added;
    }
    const rem = amt - added;
    if (rem > 0) {
      leftover[key] = rem;
    }
  }

  return { delivered, leftover, totalDelivered };
}

export function getTotalCargoAmount(cargo: Partial<Record<CargoResourceKey, number>> | undefined): number {
  if (!cargo) return 0;
  return ALL_CARGO_RESOURCES.reduce((sum, k) => sum + (cargo[k] ?? 0), 0);
}
