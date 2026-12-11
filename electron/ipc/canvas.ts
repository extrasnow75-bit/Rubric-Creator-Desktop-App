/**
 * Canvas API calls, made from the main process.
 *
 * In the web app these ran in the browser, which meant every request had to be bounced through a
 * proxy — a Vite dev-server plugin in development, a Vercel serverless function in production —
 * because Canvas sends no CORS headers. That proxy layer is gone: a main-process `fetch` is not
 * subject to CORS at all, so the requests go straight to Canvas. The README used to instruct
 * users to install a CORS-bypassing browser extension; that instruction is gone too.
 *
 * The token never travels through the renderer. Handlers here take the CSV and the course URL,
 * and load the token from the keychain themselves at the moment they build the request.
 */
import { getCanvasToken } from './credentials'
import { fetchWithRetry, RequestTimeoutError } from './httpRetry'
import { readSettings } from './settings'
import { buildRubricPayload, parseCourseUrl, type CourseRef } from './canvasUtils'
import { chooseCourses, nextPageUrl, type CourseChoice, type RawCourse } from './courseList'
import { convertRubrics, type CanvasRubric, type ExtractedRubric } from './rubricImport'

export interface CanvasResult {
  success: boolean
  message: string
}

const BAD_URL_MESSAGE =
  'That is not a recognised Canvas course URL. It should look like ' +
  'https://yourschool.instructure.com/courses/12345 — paste a link from inside your course.'

const NO_TOKEN_MESSAGE =
  'No Canvas token is saved. Open Initial Setup from the home screen and add one, so the app can reach your courses.'

const NO_COURSE_MESSAGE =
  'No Canvas course is saved yet. Add your course URL in Initial Setup first.'

const HOST_MISMATCH_MESSAGE =
  'That course is on a different Canvas site than the one saved in Initial Setup. ' +
  'Change the saved course URL first if you meant to switch institutions.'

/**
 * Resolve the course this request is for, refusing any host but the saved one.
 *
 * This is the actual host pinning, and it lives here because this is the only place that matters:
 * the function that attaches the token. An earlier version validated the renderer's URL —
 * requiring HTTPS, rejecting loopback and private ranges — and then used it. That is not pinning.
 * `https://attacker.example/courses/1` passes every one of those checks, so a single IPC call was
 * enough to send an instructor's Canvas token, and with it every student record it can read, to
 * any host on the internet. CSP does not help: this fetch happens in the main process.
 *
 * The renderer may still name a course, because the UI legitimately looks one up while the user
 * is typing — but only on the host already saved. Switching hosts goes through
 * `canvas:setCourseUrl`, which asks the user natively (see main.ts); a compromised renderer
 * cannot click that dialog.
 */
function resolveCourse(requested?: string): { ref: CourseRef } | { error: string } {
  const savedUrl = readSettings().canvasCourseUrl
  const pinned = savedUrl ? parseCourseUrl(savedUrl) : null
  if (!pinned) return { error: NO_COURSE_MESSAGE }

  if (!requested) return { ref: pinned }

  const ref = parseCourseUrl(requested)
  if (!ref) return { error: BAD_URL_MESSAGE }
  if (ref.host !== pinned.host) return { error: HOST_MISMATCH_MESSAGE }
  return { ref }
}

/**
 * Build the headers for a Canvas request.
 *
 * This is the only place the token is attached to anything, and it is reached only via
 * `parseCourseUrl`, which has already established that the destination is an HTTPS host that is
 * not loopback, private or link-local. The endpoint path is assembled here from a numeric course
 * id — never from rubric text, a filename, or anything else that passed through Gemini or a
 * user-supplied document — so there is no route by which generated content can redirect where
 * this token is sent.
 */
function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
}

/** Canvas prefixes some JSON responses with `while(1);` as an anti-hijacking measure. */
function stripJsonGuard(text: string): string {
  return text.replace(/^while\(1\);/, '')
}

async function readError(response: Response): Promise<string> {
  const text = await response.text().catch(() => '')
  try {
    const body = JSON.parse(stripJsonGuard(text)) as {
      errors?: Array<{ message?: string }>
      message?: string
    }
    return body.errors?.[0]?.message ?? body.message ?? response.statusText
  } catch {
    return response.statusText
  }
}

/**
 * Check that the saved token works, and say who it belongs to.
 *
 * Worth doing before an upload rather than after: a 401 at the end of a long workflow reads as
 * "the app is broken", whereas the same failure in the setup panel reads as "my token expired",
 * which is both true and actionable.
 */
export async function verifyToken(args?: {
  courseUrl?: string
}): Promise<{ ok: boolean; name?: string; message?: string }> {
  const resolved = resolveCourse(args?.courseUrl)
  if ('error' in resolved) return { ok: false, message: resolved.error }
  const { ref } = resolved

  const token = getCanvasToken()
  if (!token) return { ok: false, message: NO_TOKEN_MESSAGE }

  try {
    const response = await fetchWithRetry(
      `${ref.origin}/api/v1/users/self/profile`,
      { headers: authHeaders(token) },
      { idempotent: true },
    )
    if (response.status === 401) {
      return {
        ok: false,
        message:
          'Canvas rejected that token. It may have expired or been deleted — ' +
          'generate a new one in Canvas under Account → Settings → Approved Integrations.',
      }
    }
    if (!response.ok) {
      return { ok: false, message: `Canvas responded with ${response.status}.` }
    }
    const profile = JSON.parse(stripJsonGuard(await response.text())) as { name?: string }
    return { ok: true, name: profile.name }
  } catch (e) {
    return {
      ok: false,
      message: unreachableMessage(e),
    }
  }
}

/** Look up the course name, so the UI can confirm the user is pointed at the right course. */
export async function getCourseName(args?: {
  courseUrl?: string
}): Promise<{ ok: boolean; name?: string; message?: string }> {
  const resolved = resolveCourse(args?.courseUrl)
  if ('error' in resolved) return { ok: false, message: resolved.error }
  const { ref } = resolved

  const token = getCanvasToken()
  if (!token) return { ok: false, message: NO_TOKEN_MESSAGE }

  try {
    const response = await fetchWithRetry(
      `${ref.origin}/api/v1/courses/${ref.courseId}`,
      { headers: authHeaders(token) },
      { idempotent: true },
    )
    if (!response.ok) return { ok: false, message: await readError(response) }
    const course = JSON.parse(stripJsonGuard(await response.text())) as { name?: string }
    return { ok: true, name: course.name }
  } catch (e) {
    return {
      ok: false,
      message: unreachableMessage(e),
    }
  }
}

const COURSE_QUERY = 'include[]=term&state[]=available&state[]=unpublished'
/** A person with thousands of courses would still fit; this only stops a server that never ends. */
const MAX_COURSE_PAGES = 50

/** Every page of one course listing, following Canvas's Link headers. */
async function fetchCoursePages(origin: string, query: string, token: string): Promise<RawCourse[]> {
  const all: RawCourse[] = []
  let url: string | null = `${origin}/api/v1/courses?${query}&per_page=100`
  for (let page = 0; url && page < MAX_COURSE_PAGES; page++) {
    const response: Response = await fetchWithRetry(url, { headers: authHeaders(token) }, { idempotent: true })
    if (response.status === 401) throw new CourseListError(EXPIRED_TOKEN_MESSAGE)
    if (!response.ok) throw new CourseListError(`Canvas error (${response.status}): ${await readError(response)}`)
    const data: unknown = JSON.parse(stripJsonGuard(await response.text()))
    if (Array.isArray(data)) all.push(...(data as RawCourse[]))
    url = nextPageUrl(response.headers.get('link'), origin)
  }
  return all
}

const EXPIRED_TOKEN_MESSAGE =
  'Canvas rejected that token. It may have expired or been deleted — ' +
  'generate a new one in Canvas under Account → Settings → Approved Integrations.'

/** A failure whose text is already fit to show the user. */
class CourseListError extends Error {}

/**
 * The courses the saved token's owner teaches, assists in or designs, on one Canvas site.
 *
 * `origin` must already have been checked by the caller (see the `canvas:listCourses` handler in
 * main.ts): this function attaches the token to whatever origin it is handed.
 */
export async function listCourses(
  origin: string,
): Promise<{ ok: true; site: string; courses: CourseChoice[] } | { ok: false; message: string }> {
  const token = getCanvasToken()
  if (!token) return { ok: false, message: NO_TOKEN_MESSAGE }

  try {
    // The two listings do not depend on each other, so they are asked for together: the wait is
    // the longer of the two, not the sum. A failure of the past listing is swallowed (the current
    // list is still useful); a failure of the current one is reported.
    const [current, past] = await Promise.all([
      fetchCoursePages(origin, COURSE_QUERY, token),
      fetchCoursePages(origin, `${COURSE_QUERY}&state[]=completed&enrollment_state=completed`, token).catch(
        () => [] as RawCourse[],
      ),
    ])
    return { ok: true, site: origin, courses: chooseCourses([...current, ...past]) }
  } catch (e) {
    if (e instanceof CourseListError) return { ok: false, message: e.message }
    return { ok: false, message: unreachableMessage(e) }
  }
}

/** Rubric pages are walked the same way course pages are, and for the same reason. */
const MAX_RUBRIC_PAGES = 20

/**
 * The rubrics in one course, read out of Canvas and put in the app's shape.
 *
 * Read-only: nothing here creates or changes anything in Canvas. `ref` must already have been
 * checked by the caller (see the `canvas:listRubrics` handler in main.ts): this function attaches
 * the token to the origin it is handed, exactly as `listCourses` does.
 */
export async function listCourseRubrics(ref: CourseRef): Promise<
  | {
      ok: true
      courseName: string | null
      rubrics: ExtractedRubric[]
      scoringMethod: 'ranges' | 'fixed'
    }
  | { ok: false; message: string }
> {
  const token = getCanvasToken()
  if (!token) return { ok: false, message: NO_TOKEN_MESSAGE }

  try {
    const raw: CanvasRubric[] = []
    let url: string | null = `${ref.origin}/api/v1/courses/${ref.courseId}/rubrics?per_page=100`
    for (let page = 0; url && page < MAX_RUBRIC_PAGES; page++) {
      const response: Response = await fetchWithRetry(
        url,
        { headers: authHeaders(token) },
        { idempotent: true },
      )
      if (response.status === 401) return { ok: false, message: EXPIRED_TOKEN_MESSAGE }
      if (response.status === 403 || response.status === 404) {
        return {
          ok: false,
          message:
            'Canvas would not show the rubrics for that course. Check that the address is right ' +
            'and that you are a teacher, designer or TA there.',
        }
      }
      if (!response.ok) {
        return { ok: false, message: `Canvas error (${response.status}): ${await readError(response)}` }
      }
      const data: unknown = JSON.parse(stripJsonGuard(await response.text()))
      if (Array.isArray(data)) raw.push(...(data as CanvasRubric[]))
      url = nextPageUrl(response.headers.get('link'), ref.origin)
    }

    // The name is a convenience for the screen; a failure to get it is not a failure to extract.
    let courseName: string | null = null
    try {
      const named = await fetchWithRetry(
        `${ref.origin}/api/v1/courses/${ref.courseId}`,
        { headers: authHeaders(token) },
        { idempotent: true },
      )
      if (named.ok) {
        courseName =
          (JSON.parse(stripJsonGuard(await named.text())) as { name?: string }).name ?? null
      }
    } catch {
      courseName = null
    }

    const { rubrics, scoringMethod } = convertRubrics(raw)
    return { ok: true, courseName, rubrics, scoringMethod }
  } catch (e) {
    return { ok: false, message: unreachableMessage(e) }
  }
}

/**
 * What the user is told when the request to Canvas failed before any answer came back.
 *
 * A timeout is different from "cannot connect": the request may have arrived. For an upload that
 * means the rubric might already be in the course, so the message says to look before retrying,
 * rather than inviting a second attempt that would make a duplicate.
 */
function unreachableMessage(e: unknown, creating = false): string {
  if (e instanceof RequestTimeoutError) {
    return creating
      ? 'Canvas did not answer in time. The rubric may or may not have been created, so check the Rubrics page in your course before trying again.'
      : 'Canvas did not answer in time. Please try again.'
  }
  return `Could not reach Canvas: ${e instanceof Error ? e.message : String(e)}`
}

/** Push one rubric CSV to a course's Rubrics list. */
export async function pushRubric(args: {
  csvContent: string
  courseUrl?: string
  /** Cancels the request, and any wait between retries. */
  signal?: AbortSignal
}): Promise<CanvasResult> {
  const resolved = resolveCourse(args.courseUrl)
  if ('error' in resolved) return { success: false, message: resolved.error }
  const { ref } = resolved

  const token = getCanvasToken()
  if (!token) return { success: false, message: NO_TOKEN_MESSAGE }

  const built = buildRubricPayload(args.csvContent, ref.courseId)
  if (!built.ok) return { success: false, message: built.message }

  try {
    // Creating a rubric is not safe to repeat: only a 429 ("not processed, wait") is retried.
    const response = await fetchWithRetry(
      `${ref.origin}/api/v1/courses/${ref.courseId}/rubrics`,
      { method: 'POST', headers: authHeaders(token), body: JSON.stringify(built.payload) },
      { idempotent: false, signal: args.signal },
    )

    if (response.status === 401) {
      return {
        success: false,
        message:
          'Canvas rejected your token. It may have expired — generate a new one under ' +
          'Account → Settings → Approved Integrations, then save it in Initial Setup.',
      }
    }
    if (response.status === 403) {
      return {
        success: false,
        message:
          'Canvas refused the upload. Your account may not have permission to add rubrics to ' +
          'this course — check that you are a teacher or designer there, not a student or observer.',
      }
    }
    if (response.status === 429) {
      return {
        success: false,
        message: 'Canvas is busy and asked the app to slow down. Wait a minute, then try again.',
      }
    }    if (!response.ok) {
      return {
        success: false,
        message: `Canvas error (${response.status}): ${await readError(response)}`,
      }
    }

    return {
      success: true,
      message:
        "Success. The rubric has been uploaded and can now be found in your Canvas 'Rubrics' list.",
    }
  } catch (e) {
    if (args.signal?.aborted) {
      return {
        success: false,
        message:
          'Upload cancelled. If it had already been sent, the rubric may still appear in your course.',
      }
    }
    // No CORS case to explain any more: this request is made from the main process, so a failure
    // here is a real network problem rather than the browser refusing to make the call.
    return {
      success: false,
      message: unreachableMessage(e, true),
    }
  }
}
