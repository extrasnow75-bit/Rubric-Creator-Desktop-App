import { describe, it, expect } from 'vitest';
import { courseRefOf, sameCourse } from './courseFilter';

describe('sameCourse', () => {
  it('matches the same course regardless of trailing path', () => {
    expect(sameCourse('https://x.instructure.com/courses/12', 'https://x.instructure.com/courses/12/rubrics')).toBe(true);
  });
  it('does not match different courses', () => {
    expect(sameCourse('https://x.instructure.com/courses/12', 'https://x.instructure.com/courses/13')).toBe(false);
  });
  it('handles junk input', () => {
    expect(sameCourse('', 'nope')).toBe(false);
    expect(courseRefOf('nope')).toBeNull();
  });
});
