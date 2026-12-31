# @dotboogi/parser

A TypeScript library that reads lectures, attendance, assignments, quizzes and announcements from the Hansung University LMS (learn.hansung.ac.kr).

The LMS has no public API, so this library reads the HTML pages. It started as part of the [Dotboogi](https://github.com/hs-shell/dotboogi) Chrome extension. It is not an official Hansung University project.

## Install

```bash
npm install @dotboogi/parser
```

You need Node 22 or later. The package is ESM only. If you use TypeScript, add `"DOM"` to `lib` in your `tsconfig.json`.

## Usage

You write the function that loads a page. It takes a URL and returns a `Document`.

### Browser

Run this on an LMS page while logged in, and the browser sends your login cookie.

```ts
import { scrapeCourseData, type FetchHtml } from '@dotboogi/parser';

const fetchHtml: FetchHtml = async (url) => {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return new DOMParser().parseFromString(await res.text(), 'text/html');
};

const data = await scrapeCourseData(fetchHtml, '12345');
```

### Node

Node has no `DOMParser`, so you need a library such as [linkedom](https://github.com/WebReflection/linkedom). Log in with the `MoodleSession` cookie.

```bash
npm install linkedom
```

```ts
import { DOMParser } from 'linkedom';
import { BASE_LINK, parseCoursesFromDOM, scrapeCourseData, type FetchHtml } from '@dotboogi/parser';

const moodleSession = process.env.MOODLE_SESSION!;

const fetchHtml: FetchHtml = async (url) => {
  // Never send the session cookie to another host
  const target = new URL(url, BASE_LINK);
  if (target.origin !== BASE_LINK) throw new Error('Not an LMS URL');
  const res = await fetch(target, { headers: { Cookie: `MoodleSession=${moodleSession}` }, redirect: 'manual' });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${target}`);
  return new DOMParser().parseFromString(await res.text(), 'text/html') as unknown as Document;
};

const courses = parseCoursesFromDOM(await fetchHtml(BASE_LINK));

for (const course of courses) {
  const data = await scrapeCourseData(fetchHtml, course.courseId, { isCommunity: course.isCommunity });
}
```

When the session expires, the LMS redirects to the login page. The code above then throws an error such as `HTTP 303`.

## scrapeCourseData

`scrapeCourseData(fetchHtml, courseId, options?)` loads everything for one course.

| Result               | Content                                            |
| -------------------- | -------------------------------------------------- |
| `vodDataArray`       | Video lectures                                     |
| `vodAttendanceArray` | Attendance and watch time of each lecture          |
| `assignDataArray`    | Assignments, and whether you submitted them        |
| `quizDataArray`      | Quizzes, and whether you submitted them            |
| `announcementArray`  | Recent announcements                               |
| `absenceCount`       | Number of absences, or `null` if it can't be read  |
| `failed`             | What could not be loaded                           |
| `reports`            | How many rows were read and skipped, for debugging |

| Option          | Content                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `isCommunity`   | `true` for community (extracurricular) courses                                                 |
| `cachedQuizzes` | Quizzes from an earlier call. Closed quizzes use the saved submit status and are not requested |
| `onError`       | Called for each failed request                                                                 |

If some requests fail, you still get the rest, and the failed parts are empty arrays. Check `failed` to tell a failure from a course that has nothing. Its values are `vod`, `assign`, `quiz` and `announcement`. If every request fails, the function throws.

If the quiz list loads but the submit status of a quiz does not, `failed` stays empty. Only `onError` tells you.

`reports` has no page content such as assignment titles, but its `error` field can contain URLs. Keep that in mind before you share logs.

## Other functions

| Function                             | Reads                                                       |
| ------------------------------------ | ----------------------------------------------------------- |
| `parseCoursesFromDOM(root)`          | Your courses, from the LMS main page                        |
| `fetchVodList(fetchHtml, url)`       | Video lectures, from the course page                        |
| `parseAnnouncements(doc, url)`       | Recent announcements, from the course page                  |
| `parseAbsenceCount(doc)`             | Number of absences, from the course page                    |
| `fetchVodAttendance(fetchHtml, url)` | Online attendance page                                      |
| `parseAttendanceTable(doc)`          | Online attendance page that you already loaded              |
| `fetchVodProgress(fetchHtml, url)`   | Progress page, used for the attendance of community courses |
| `fetchAssign(fetchHtml, url)`        | Assignments                                                 |
| `fetchQuiz(fetchHtml, url)`          | Quizzes                                                     |

Functions such as `getIndexPageLink(courseId)` and `getAssignPageLink(courseId)` return the page URLs. See [src/links.ts](https://github.com/hs-shell/dotboogi-parser/blob/main/src/links.ts) for all of them.

## Development

```bash
npm run build
npm test
npm run lint
```

The tests run twice, once with jsdom and once with linkedom.

Merging the release PR stages a new version on npm. It goes public after a maintainer approves it.

```bash
npm stage list @dotboogi/parser
npm stage approve <stage-id>
```

## License

Apache-2.0
