# @dotboogi/parser

한성대 LMS(learn.hansung.ac.kr) 페이지에서 강의, 출석, 과제, 퀴즈, 공지를 읽어 오는 TypeScript 라이브러리입니다.

LMS에 공개 API가 없어서 HTML을 직접 읽습니다. 크롬 확장 [돋부기](https://github.com/hs-shell/dotboogi)에서 쓰던 코드를 따로 뺀 것이고, 학교에서 만든 공식 라이브러리가 아닙니다.

## 설치

```bash
npm install @dotboogi/parser
```

Node 22 이상이 필요하고 ESM만 지원합니다. TypeScript를 쓴다면 `tsconfig.json`의 `lib`에 `"DOM"`이 있어야 합니다.

## 사용법

페이지를 가져오는 함수는 직접 만들어 넘깁니다. URL을 받아 `Document`를 돌려주면 됩니다.

### 브라우저

LMS에 로그인된 페이지에서 실행하면 로그인 쿠키가 같이 전송됩니다.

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

Node에는 `DOMParser`가 없어서 [linkedom](https://github.com/WebReflection/linkedom) 같은 라이브러리가 필요합니다. 로그인은 `MoodleSession` 쿠키로 합니다.

```bash
npm install linkedom
```

```ts
import { DOMParser } from 'linkedom';
import { BASE_LINK, parseCoursesFromDOM, scrapeCourseData, type FetchHtml } from '@dotboogi/parser';

const moodleSession = process.env.MOODLE_SESSION!;

const fetchHtml: FetchHtml = async (url) => {
  // 세션 쿠키가 LMS 밖(파싱된 외부 링크·리다이렉트)으로 새지 않도록 호스트를 고정한다
  const target = new URL(url, BASE_LINK);
  if (target.origin !== 'https://learn.hansung.ac.kr') throw new Error('LMS 외부 URL 요청 거부');
  const res = await fetch(target, { headers: { Cookie: `MoodleSession=${moodleSession}` }, redirect: 'manual' });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${target}`);
  return new DOMParser().parseFromString(await res.text(), 'text/html') as unknown as Document;
};

// 내 강좌 목록 (LMS 메인 페이지)
const courses = parseCoursesFromDOM(await fetchHtml(BASE_LINK));

for (const course of courses) {
  const data = await scrapeCourseData(fetchHtml, course.courseId, { isCommunity: course.isCommunity });
}
```

로그인이 풀리면 LMS가 로그인 페이지로 보내는데, 위 코드에서는 `HTTP 303` 같은 에러가 납니다.

## scrapeCourseData

`scrapeCourseData(fetchHtml, courseId, options?)`는 강좌 하나의 데이터를 한 번에 가져옵니다.

| 결과                 | 내용                                      |
| -------------------- | ----------------------------------------- |
| `vodDataArray`       | 동영상 강의 목록                          |
| `vodAttendanceArray` | 강의별 출석과 시청 시간                   |
| `assignDataArray`    | 과제와 제출 여부                          |
| `quizDataArray`      | 퀴즈와 제출 여부                          |
| `announcementArray`  | 최근 공지                                 |
| `absenceCount`       | 결석 수. 읽지 못하면 `null`               |
| `failed`             | 가져오지 못한 종류                        |
| `reports`            | 페이지별로 몇 개를 읽고 건너뛰었는지 기록 |

| 옵션            | 내용                                                                               |
| --------------- | ---------------------------------------------------------------------------------- |
| `isCommunity`   | 비교과(커뮤니티) 강좌면 `true`                                                     |
| `cachedQuizzes` | 전에 받은 퀴즈 목록. 마감된 퀴즈는 다시 요청하지 않고 여기 있는 제출 여부를 씁니다 |
| `onError`       | 요청이 실패할 때마다 호출됩니다                                                    |

일부 요청이 실패해도 나머지는 돌려주고, 실패한 종류는 빈 배열이 됩니다. 정말 없는 건지 실패한 건지는 `failed`를 보면 됩니다. 값은 `vod`, `assign`, `quiz`, `announcement` 중 하나입니다. 모든 요청이 실패하면 에러를 던집니다.

퀴즈 목록은 받았는데 제출 여부만 못 읽은 경우는 `failed`에 들어가지 않고 `onError`로만 알 수 있습니다.

`reports`에는 과제 제목 같은 페이지 내용이 들어가지 않습니다. 다만 `error`에는 요청 주소가 남을 수 있으니 로그를 공유할 때 주의하세요.

## 따로 쓰는 함수

| 함수                                 | 읽는 것                                |
| ------------------------------------ | -------------------------------------- |
| `parseCoursesFromDOM(root)`          | LMS 메인의 내 강좌 목록                |
| `fetchVodList(fetchHtml, url)`       | 강좌 페이지의 동영상 강의              |
| `parseAnnouncements(doc, url)`       | 강좌 페이지의 최근 공지                |
| `parseAbsenceCount(doc)`             | 강좌 페이지의 결석 수                  |
| `fetchVodAttendance(fetchHtml, url)` | 온라인 출석부                          |
| `parseAttendanceTable(doc)`          | 이미 받아 둔 온라인 출석부             |
| `fetchVodProgress(fetchHtml, url)`   | 학습 진도. 비교과 강좌의 출석에 씁니다 |
| `fetchAssign(fetchHtml, url)`        | 과제                                   |
| `fetchQuiz(fetchHtml, url)`          | 퀴즈                                   |

각 페이지 주소는 `getIndexPageLink(courseId)`, `getAssignPageLink(courseId)` 같은 함수로 만들 수 있습니다. 전체 목록은 [src/links.ts](https://github.com/hs-shell/dotboogi-parser/blob/main/src/links.ts)에 있습니다.

## 개발

```bash
npm run build
npm test
npm run lint
```

테스트는 jsdom과 linkedom에서 한 번씩 돌아갑니다.

Release PR을 머지하면 CI가 npm에 새 버전을 올려 두고, 패키지 관리자가 승인하면 공개됩니다.

```bash
npm stage list @dotboogi/parser
npm stage approve <stage-id>
```

## 라이선스

Apache-2.0
