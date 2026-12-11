/** Detail levels, most detailed first. 1 is the whole grid. */
export const detailLevels = [1, 2, 3, 4, 6, 8];

export interface GridSize {
  width: number;
  height: number;
  /** Bytes on disk: the manifest measured them, this does not guess. */
  bytes: number;
}

export interface CostProps {
  entry: GridSize;
  divisor: number;
}

/** What building at this level costs at its peak, in bytes. Every term is the
 *  real thing: the payload the manifest measured, and the buffers a grid this
 *  size produces — 12 bytes a position, 12 a normal, 6 a colour, 12 a triangle. */
export const peakBytes = ({ entry, divisor }: CostProps): number => {
  const columns = entry.width / divisor;
  const rows = entry.height / divisor;
  const cells = entry.width * entry.height;
  const vertices = (columns + 1) * rows;
  const triangles = columns * (rows - 1) * 2;

  // The whole grid is decoded before it is reduced, then the reduced copy is
  // made beside it, so both are resident at once.
  let heights = cells * 4;
  if (divisor > 1) heights += (cells / (divisor * divisor)) * 4;

  const payload = entry.bytes;
  const buffers = vertices * 30 + triangles * 12;

  return payload + heights + buffers;
};

export interface DivisorForProps {
  entry: GridSize;
  /** What this device can be asked for, in bytes. */
  budget: number;
}

/** The most detailed level that fits. 1 is the whole grid, 8 the coarsest. */
export const divisorFor = ({ entry, budget }: DivisorForProps): number => {
  for (const divisor of detailLevels) {
    if (peakBytes({ entry, divisor }) <= budget) return divisor;
  }
  return detailLevels[detailLevels.length - 1];
};

/** What this device can be asked for. This one is a judgement, not a calculation:
 *  no browser reports graphics memory, and `deviceMemory` is capped at 8, so an
 *  8 GB phone and an 8 GB laptop give the same answer. Phones are spotted by the
 *  user agent instead, and told to stay small either way. */
export const deviceBudget = (): number => {
  const browser = globalThis.navigator as
    | (Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } })
    | undefined;
  if (browser === undefined) return 700e6;

  let mobile = /Mobi|Android|iPhone|iPad/.test(browser.userAgent);
  const data = browser.userAgentData;
  if (data !== undefined && data.mobile !== undefined) mobile = data.mobile;
  if (mobile) return 700e6;

  let gigabytes = 0;
  if (browser.deviceMemory !== undefined) gigabytes = browser.deviceMemory;

  if (gigabytes >= 8) return 3_600e6;
  if (gigabytes >= 4) return 1_200e6;
  return 700e6;
};
