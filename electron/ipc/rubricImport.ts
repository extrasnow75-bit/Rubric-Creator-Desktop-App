/**
 * Canvas rubrics, turned into the shape the rest of this app works with.
 *
 * Canvas returns each rubric with its criteria and each criterion's rating levels in whatever
 * order and number its author chose. This app's rubric has exactly four slots per criterion,
 * Exemplary to Unsatisfactory, so two things have to be decided here rather than at the edges:
 *
 *   - **Order.** Ratings are put in order of points, highest first. Canvas itself sorts them that
 *     way, so a rubric read back out of Canvas is already in that order on screen.
 *   - **Count.** Four levels fill the slots. One to three levels leave the unused slots as a
 *     placeholder (text "N/A", no points) that the CSV builder skips, so a three-level rubric goes
 *     back to Canvas as a three-level rubric. More than four cannot be held, so such a rubric is
 *     listed but not offered, with the reason.
 *
 * The level names Canvas gives ("Met", "Partially Met") have no place in the app's model, which
 * names its slots itself, so only each level's description is kept.
 */
import type { RubricData, RubricCriterion, RubricRating } from './geminiTypes'

/** One criterion's rating level, as Canvas sends it. Canvas sends null, not nothing. */
export interface CanvasRating {
  description?: string | null
  long_description?: string | null
  points?: number | null
}

export interface CanvasCriterion {
  description?: string | null
  long_description?: string | null
  points?: number | null
  criterion_use_range?: boolean | null
  ratings?: CanvasRating[] | null
}

export interface CanvasRubric {
  id: string | number
  title?: string | null
  points_possible?: number | null
  data?: CanvasCriterion[] | null
}

/** What the extract screen lists for one Canvas rubric. */
export interface ExtractedRubric {
  id: string
  title: string
  criteriaCount: number
  points: number
  /** At least one criterion has five rating levels, the most the app can hold. */
  fiveLevels?: boolean
  /** Every criterion scores as a band ("4 to >3") rather than a fixed value. */
  usesRange: boolean
  /** Why this rubric cannot be brought in. Absent when it can. */
  problem?: string
  /** The rubric in the app's own shape. Absent when `problem` is set. */
  rubric?: RubricData
}

/** The marker for a level the rubric does not have. See the file comment. */
const ABSENT: RubricRating = { text: 'N/A', points: '' }

const ENTITIES: Record<string, string> = { nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }

/**
 * Canvas stores some descriptions as HTML. Tags are dropped, with block ends and line breaks
 * turned into spaces so words do not run together, and the entities Canvas emits are decoded in
 * a single pass (chained replaces would decode `&#38;lt;` twice).
 */
export function plainText(value: string | null | undefined): string {
  const withBreaks = String(value ?? '').replace(/<\s*br\s*\/?>|<\/(?:p|div|li|h[1-6])\s*>/gi, ' ')
  const stripped = withBreaks.replace(/<[^>]*>/g, '')
  const decoded = stripped.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|(nbsp|lt|gt|quot|apos|amp));/g,
    (match, dec: string, hex: string, name: string) => {
      if (name) return ENTITIES[name.toLowerCase()]
      const code = dec ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16)
      if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return match
      if (code >= 0xd800 && code <= 0xdfff) return match
      return String.fromCodePoint(code)
    },
  )
  return decoded.replace(/\s+/g, ' ').trim()
}

/** Which of the four standard slots a criterion's levels occupy, top to bottom. */
function slotsFor(count: number): number[] {
  switch (count) {
    case 1:
      return [0]
    case 2:
      return [0, 3]
    case 3:
      return [0, 2, 3]
    default:
      return [0, 1, 2, 3]
  }
}

const numberText = (n: number): string => String(Number.isFinite(n) ? n : 0)

function convertCriterion(
  criterion: CanvasCriterion,
  asRange: boolean,
  fiveLevelRubric: boolean,
): RubricCriterion {
  const levels = (criterion.ratings ?? [])
    .map((rating) => ({
      text: plainText(rating.long_description) || plainText(rating.description),
      points: Number.isFinite(rating.points) ? Number(rating.points) : 0,
    }))
    // Highest points first, and a stable sort so levels that tie keep Canvas's order.
    .map((level, index) => ({ level, index }))
    .sort((a, b) => b.level.points - a.level.points || a.index - b.index)
    .map(({ level }) => level)

  // Five levels use all five slots (the fifth sits between Proficient and Developing); fewer use
  // the four standard ones. `filled` is always in the order Exemplary, Proficient, [Satisfactory],
  // Developing, Unsatisfactory.
  const five = levels.length === 5
  const slots = five ? [0, 1, 2, 3, 4] : slotsFor(levels.length)
  const filled: RubricRating[] = five ? [ABSENT, ABSENT, ABSENT, ABSENT, ABSENT] : [ABSENT, ABSENT, ABSENT, ABSENT]
  levels.forEach((level, i) => {
    const next = levels[i + 1]
    filled[slots[i]] = {
      text: level.text,
      // A band runs from this level's points down to the next level's, and the lowest to zero.
      points: asRange
        ? `${numberText(level.points)}-${numberText(next ? next.points : 0)}`
        : numberText(level.points),
    }
  })

  const top = levels[0]?.points ?? 0
  return {
    category: plainText(criterion.description) || 'Criterion',
    description: plainText(criterion.long_description),
    exemplary: filled[0],
    proficient: filled[1],
    // Present on every criterion of a rubric that has any five-level criterion, so they all line
    // up under the same five columns; a criterion with fewer levels holds the placeholder.
    ...(five ? { satisfactory: filled[2] } : fiveLevelRubric ? { satisfactory: ABSENT } : {}),
    developing: filled[five ? 3 : 2],
    unsatisfactory: filled[five ? 4 : 3],
    totalPoints: Number.isFinite(criterion.points) ? Number(criterion.points) : top,
  }
}

/**
 * One Canvas rubric in the app's shape, or the reason it cannot be.
 *
 * `asRange` is decided by the caller for the whole set, because the app records one point style
 * per run (it decides the Criteria Enable Range column on the way back to Canvas).
 */
export function convertRubric(raw: CanvasRubric, asRange: boolean): ExtractedRubric {
  const criteria = raw.data ?? []
  const title = plainText(raw.title) || 'Untitled rubric'
  const base = {
    id: String(raw.id),
    title,
    criteriaCount: criteria.length,
    points: Number.isFinite(raw.points_possible) ? Number(raw.points_possible) : 0,
    usesRange: criteria.length > 0 && criteria.every((c) => c.criterion_use_range === true),
  }

  if (criteria.length === 0) return { ...base, problem: 'It has no criteria.' }

  const widest = Math.max(...criteria.map((c) => (c.ratings ?? []).length))
  if (widest > 5) {
    return {
      ...base,
      problem: `A criterion has ${widest} rating levels. The app works with up to five.`,
    }
  }
  if (criteria.some((c) => (c.ratings ?? []).length === 0)) {
    return { ...base, problem: 'A criterion has no rating levels.' }
  }

  const fiveLevels = widest === 5
  const converted = criteria.map((c) => convertCriterion(c, asRange, fiveLevels))
  return {
    ...base,
    fiveLevels,
    rubric: {
      title,
      criteria: converted,
      totalPoints: base.points || converted.reduce((sum, c) => sum + c.totalPoints, 0),
    },
  }
}

/**
 * Every rubric in a Canvas response, in the app's shape.
 *
 * The point style is read from the rubrics that can be brought in: ranges only when every one of
 * them scores every criterion as a band, otherwise fixed values.
 */
export function convertRubrics(raw: CanvasRubric[]): {
  rubrics: ExtractedRubric[]
  scoringMethod: 'ranges' | 'fixed'
} {
  const probe = raw.map((r) => convertRubric(r, false))
  const usable = probe.filter((r) => !r.problem)
  const scoringMethod = usable.length > 0 && usable.every((r) => r.usesRange) ? 'ranges' : 'fixed'
  return {
    rubrics: raw.map((r) => convertRubric(r, scoringMethod === 'ranges')),
    scoringMethod,
  }
}
