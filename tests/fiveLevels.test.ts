import { describe, expect, it } from 'vitest'
import { convertRubric } from '../electron/ipc/rubricImport'
import { buildRubricTable } from '../electron/ipc/rubricHtml'
import { parseRubricsFromHtml } from '../electron/ipc/rubricHtmlParse'
import { generateCsvFromRubricObject } from '../src/utils/rubricCsv'
import { checkRubricPoints } from '../src/utils/rubricPoints'
import { hasFiveLevels } from '../src/utils/ratingLevels'

const r = (description: string, points: number) => ({ description, long_description: description, points })
const extracted = convertRubric(
  {
    id: 1,
    title: 'Journal',
    points_possible: 5,
    data: [{ description: 'Reflection', points: 5, ratings: [r('Five', 5), r('Four', 4), r('Three', 3), r('Two', 2), r('Zero', 0)] }],
  },
  false,
).rubric!

describe('a five-level rubric', () => {
  it('is recognised', () => {
    expect(hasFiveLevels(extracted)).toBe(true)
  })

  it('writes a Doc with a Satisfactory column and reads it back unchanged', () => {
    const html = buildRubricTable(extracted)
    expect(html).toContain('>Satisfactory<')
    const back = parseRubricsFromHtml(`<h1>Journal</h1>${html}`)[0]
    expect(back.criteria[0].satisfactory?.text).toBe('Three')
    expect(back.criteria[0].developing.text).toBe('Two')
    expect(back.criteria[0].unsatisfactory.text).toBe('Zero')
  })

  it('writes five rating groups to the Canvas CSV', () => {
    const [header, row] = generateCsvFromRubricObject(extracted, 'fixed').split('\n')
    expect(header.match(/Rating Name/g)).toHaveLength(5)
    expect(row).toContain('Satisfactory')
  })

  it('has no points problem', () => {
    expect(checkRubricPoints(extracted).orderProblems).toHaveLength(0)
  })
})
