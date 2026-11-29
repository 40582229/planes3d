/** Categories with a model. Each loads public/data/models/ac_<lowercase>.glb. */
export const modelled = [
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'B1',
  'B2',
  'B3',
  'B4',
  'B6',
  'B7',
] as const;

/** Drawn when an aircraft has no category, or one without a model (A0): an airliner. */
export const fallbackCategory = 'A3' satisfies (typeof modelled)[number];
