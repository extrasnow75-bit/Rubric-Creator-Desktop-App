import type { RubricCriterion, RubricData, RubricRating } from '../types';

/**
 * The rating slots a criterion can hold, top to bottom. Almost every rubric uses the four
 * standard ones; a rubric brought in from Canvas with five levels also uses `satisfactory`.
 */
export const FOUR_LEVEL_KEYS = ['exemplary', 'proficient', 'developing', 'unsatisfactory'] as const;
export const FIVE_LEVEL_KEYS = [
  'exemplary',
  'proficient',
  'satisfactory',
  'developing',
  'unsatisfactory',
] as const;
export type LevelKey = (typeof FIVE_LEVEL_KEYS)[number];

export const LEVEL_LABELS: Record<LevelKey, string> = {
  exemplary: 'Exemplary',
  proficient: 'Proficient',
  satisfactory: 'Satisfactory',
  developing: 'Developing',
  unsatisfactory: 'Unsatisfactory',
};

/**
 * A level the rubric does not have: no points and the placeholder text "N/A". The CSV builder
 * leaves these out, so a rubric with fewer levels goes back to Canvas with fewer levels.
 */
export function isAbsentRating(rating: RubricRating | undefined): boolean {
  return (rating?.points ?? '').trim() === '' && /^n\/?a$/i.test((rating?.text ?? '').trim());
}

/** The slot keys one criterion uses: the fifth is included only when the criterion has it. */
export function keysFor(criterion: RubricCriterion): readonly LevelKey[] {
  return criterion.satisfactory === undefined ? FOUR_LEVEL_KEYS : FIVE_LEVEL_KEYS;
}

/** Whether any criterion in the rubric uses the fifth level. */
export function hasFiveLevels(rubric: Pick<RubricData, 'criteria'> | null | undefined): boolean {
  return (rubric?.criteria ?? []).some(
    (c) => c.satisfactory !== undefined && !isAbsentRating(c.satisfactory),
  );
}

/** The slot keys this rubric uses: five when it has a fifth level, otherwise four. */
export function levelKeysOf(rubric: Pick<RubricData, 'criteria'> | null | undefined): readonly LevelKey[] {
  return hasFiveLevels(rubric) ? FIVE_LEVEL_KEYS : FOUR_LEVEL_KEYS;
}

/** One criterion's ratings in slot order, for the slots the rubric uses. */
export function ratingsOf(
  criterion: RubricCriterion,
  keys: readonly LevelKey[] = FOUR_LEVEL_KEYS,
): RubricRating[] {
  return keys.map((key) => criterion[key] ?? { text: '', points: '' });
}
