import { describe, expect, it, vi } from 'vitest';

import { scrapeCourseData } from '../src/fetchCourseData.js';
import { getIndexPageLink } from '../src/links.js';
import { parseAbsenceCount } from '../src/parseAbsenceCount.js';

const INDEX = getIndexPageLink('1');
const html = (body: string) => new DOMParser().parseFromString(`<html><body>${body}</body></html>`, 'text/html');
const box = (absent: string) =>
  `<div class="user_attendance course_box"><div class="user_attendance_table">
    <ul class="attendance"><li class="attendance_section"><p class="sname">1</p>B</li></ul>
    <div class="att_count"><p class="count01">A<span> 4</span></p><p class="count02">B<span>${absent}</span></p>
    <p class="count03">C<span> 0</span></p></div></div></div>`;

describe('parseAbsenceCount', () => {
  it.each([
    [' 12', 12],
    [' 0', 0],
  ])('reads "%s"', (text, count) => {
    expect(parseAbsenceCount(html(box(text)))).toBe(count);
  });

  it.each(['', ' ', '-', '-1', '1.5', '2회', '1e3'])('is null for "%s"', (text) => {
    expect(parseAbsenceCount(html(box(text)))).toBeNull();
  });

  it('is null on a page without the attendance box', () => {
    expect(parseAbsenceCount(html('<div class="att_count"><p class="count02"><span>3</span></p></div>'))).toBeNull();
  });
});

describe('scrapeCourseData absenceCount', () => {
  it('reads it from the course page without another request', async () => {
    const fetchHtml = vi.fn(async (url: string) => {
      if (url !== INDEX) throw new Error('HTTP 404');
      return html(box(' 3'));
    });
    expect((await scrapeCourseData(fetchHtml, '1')).absenceCount).toBe(3);
    expect(fetchHtml.mock.calls.filter(([url]) => url === INDEX)).toHaveLength(1);
  });

  it('is null when the course page fails', async () => {
    const data = await scrapeCourseData(async (url) => {
      if (url === INDEX) throw new Error('HTTP 500');
      return html('');
    }, '1');
    expect(data.absenceCount).toBeNull();
  });
});
