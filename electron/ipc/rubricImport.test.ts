import { describe, expect, it } from 'vitest'
import { convertRubric, convertRubrics, plainText, type CanvasRubric } from './rubricImport'

const rating = (description: string, points: number, long = '') => ({
  description,
  long_description: long,
  points,
})

const fourLevel: CanvasRubric = {
  id: 1,
  title: 'Essay',
  points_possible: 10,
  data: [
    {
      description: 'Thesis',
      long_description: 'A clear claim.',
      points: 10,
      criterion_use_range: false,
      // Deliberately out of order: Canvas does not promise one.
      ratings: [rating('Low', 4, 'Weak.'), rating('High', 10, 'Strong.'), rating('Mid', 7, 'Fair.'), rating('None', 0, 'Absent.')],
    },
  ],
}

describe('plainText', () => {
  it('drops tags, keeps the words apart and decodes entities once', () => {
    expect(plainText('<p>One &amp; two</p><p>three<br>four</p>')).toBe('One & two three four')
    expect(plainText('&#38;lt;')).toBe('&lt;')
  })
  it('copes with null', () => {
    expect(plainText(null)).toBe('')
  })
})

describe('convertRubric', () => {
  it('orders four levels by points, highest first, and keeps their wording', () => {
    const { rubric } = convertRubric(fourLevel, false)
    const c = rubric!.criteria[0]
    expect([c.exemplary, c.proficient, c.developing, c.unsatisfactory].map((r) => r.points)).toEqual(['10', '7', '4', '0'])
    expect(c.exemplary.text).toBe('Strong.')
    expect(c.category).toBe('Thesis')
    expect(c.description).toBe('A clear claim.')
    expect(rubric!.totalPoints).toBe(10)
  })

  it('writes bands that hand off from one level to the next when asked for ranges', () => {
    const { rubric } = convertRubric(fourLevel, true)
    const c = rubric!.criteria[0]
    expect([c.exemplary, c.proficient, c.developing, c.unsatisfactory].map((r) => r.points)).toEqual(['10-7', '7-4', '4-0', '0-0'])
  })

  it('leaves unused slots as a placeholder when a criterion has three levels', () => {
    const three: CanvasRubric = {
      id: 2,
      title: 'Discussion',
      points_possible: 4,
      data: [{ description: 'Post', points: 4, ratings: [rating('Met', 4, 'Yes'), rating('Partly', 3, 'Some'), rating('Not met', 1, 'No')] }],
    }
    const c = convertRubric(three, false).rubric!.criteria[0]
    expect(c.exemplary).toEqual({ text: 'Yes', points: '4' })
    expect(c.proficient).toEqual({ text: 'N/A', points: '' })
    expect(c.developing).toEqual({ text: 'Some', points: '3' })
    expect(c.unsatisfactory).toEqual({ text: 'No', points: '1' })
  })

  it('keeps five levels, with the fifth between Proficient and Developing', () => {
    const five: CanvasRubric = {
      id: 3,
      title: 'Wide',
      data: [
        { description: 'X', points: 5, ratings: [1, 2, 3, 4, 5].map((n) => rating(`L${n}`, n)) },
        { description: 'Y', points: 4, ratings: [0, 4].map((n) => rating(`M${n}`, n)) },
      ],
    }
    const result = convertRubric(five, false)
    expect(result.fiveLevels).toBe(true)
    const [x, y] = result.rubric!.criteria
    expect([x.exemplary.points, x.proficient.points, x.satisfactory!.points, x.developing.points, x.unsatisfactory.points]).toEqual(['5', '4', '3', '2', '1'])
    // A criterion with fewer levels lines up under the same five columns.
    expect(y.satisfactory).toEqual({ text: 'N/A', points: '' })
    expect(y.exemplary.points).toBe('4')
    expect(y.unsatisfactory.points).toBe('0')
  })

  it('refuses a criterion with more than five levels, with the reason', () => {
    const six: CanvasRubric = {
      id: 5,
      title: 'Wider',
      data: [{ description: 'X', points: 6, ratings: [1, 2, 3, 4, 5, 6].map((n) => rating(String(n), n)) }],
    }
    const result = convertRubric(six, false)
    expect(result.rubric).toBeUndefined()
    expect(result.problem).toContain('6 rating levels')
  })

  it('refuses a rubric with no criteria', () => {
    expect(convertRubric({ id: 4, title: 'Empty', data: [] }, false).problem).toBeDefined()
  })

  it('keeps tied levels in the order Canvas gave them', () => {
    const tie: CanvasRubric = {
      id: 5,
      title: 'Tie',
      data: [{ description: 'T', points: 2, ratings: [rating('A', 2, 'first'), rating('B', 2, 'second'), rating('C', 1, 'third'), rating('D', 0, 'fourth')] }],
    }
    const c = convertRubric(tie, false).rubric!.criteria[0]
    expect(c.exemplary.text).toBe('first')
    expect(c.proficient.text).toBe('second')
  })
})

describe('convertRubrics', () => {
  it('uses ranges only when every usable rubric is scored in bands', () => {
    const banded: CanvasRubric = { ...fourLevel, id: 9, data: [{ ...fourLevel.data![0], criterion_use_range: true }] }
    expect(convertRubrics([banded]).scoringMethod).toBe('ranges')
    expect(convertRubrics([banded, fourLevel]).scoringMethod).toBe('fixed')
  })
})
