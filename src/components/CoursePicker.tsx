import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertCircle, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import type { CourseChoice } from '../types'
import { countCourses, NO_TERM_GROUP, siteHost, visibleGroups } from './courseFilter'

const ROLE_LABEL = { teacher: 'Teacher', ta: 'TA', designer: 'Designer' } as const
const ROLE_STYLE = {
  teacher: 'bg-indigo-100 text-indigo-900',
  ta: 'bg-amber-100 text-amber-900',
  designer: 'bg-green-100 text-green-900',
} as const

interface Props {
  /** Where to look first: the site of the course address already typed, else Boise State's. */
  defaultSite: string
  /** Called with the chosen course's address. */
  onChoose(courseUrl: string): void
}

/**
 * "Choose from my courses": a searchable list of the courses the person teaches, assists in
 * or designs, on any Canvas site. Typing the address by hand stays available beside it.
 */
export function CoursePicker({ defaultSite, onChoose }: Props) {
  const [open, setOpen] = useState(false)
  const [site, setSite] = useState(defaultSite)
  const [editingSite, setEditingSite] = useState(false)
  const [siteInput, setSiteInput] = useState('')
  const [courses, setCourses] = useState<CourseChoice[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The person said no to the site prompt: their own choice, not a fault, so it is not shown as one.
  const [declined, setDeclined] = useState(false)
  const [picked, setPicked] = useState('')
  const lastTarget = useRef(defaultSite)
  const [query, setQuery] = useState('')
  const latest = useRef(0)
  const lastDefault = useRef(defaultSite)
  const id = useId()
  // Focus has to be put somewhere deliberate whenever the control the person was on goes away,
  // or it falls back to the top of the window and a keyboard or screen-reader user must start over.
  const toggleRef = useRef<HTMLButtonElement>(null)
  const siteInputRef = useRef<HTMLInputElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const wasEditingSite = useRef(false)
  useEffect(() => {
    if (editingSite) siteInputRef.current?.focus()
    else if (wasEditingSite.current) changeRef.current?.focus()
    wasEditingSite.current = editingSite
  }, [editingSite])

  // The note about the chosen course is for the moment after choosing, not for good: left up, it
  // would still be there after the address has been edited by hand.
  useEffect(() => {
    if (!picked) return
    const t = window.setTimeout(() => setPicked(''), 8000)
    return () => window.clearTimeout(t)
  }, [picked])

  const load = async (target: string) => {
    const mine = ++latest.current
    lastTarget.current = target
    setLoading(true)
    setError(null)
    setDeclined(false)
    setCourses(null)
    try {
      const res = await window.api.canvas.listCourses({ site: target })
      if (mine !== latest.current) return
      if (res.ok) {
        setSite(res.site)
        setCourses(res.courses)
      } else {
        setError(res.message)
        setDeclined(res.cancelled === true)
      }
    } catch (err) {
      if (mine === latest.current) setError(err instanceof Error ? err.message : 'Could not load your courses.')
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) setPicked('')
    else setQuery('')
    // Loaded on first opening, and again if the course address now points at another site. The
    // comparison is with the last address seen, not with the site on screen: a site the person
    // chose with "Change" must survive closing and reopening the list.
    const addressMoved = defaultSite !== lastDefault.current
    lastDefault.current = defaultSite
    if (next && (courses === null || addressMoved) && !loading) {
      setSite(defaultSite)
      void load(defaultSite)
    }
  }

  const groups = useMemo(() => (courses ? visibleGroups(courses, query) : []), [courses, query])
  const shown = useMemo(() => countCourses(groups), [groups])

  const closeList = () => {
    setOpen(false)
    setQuery('')
    toggleRef.current?.focus()
  }

  return (
    <div
      onKeyDown={(e) => {
        // Escape folds the list away, so a keyboard user can leave it without tabbing past
        // every course. The site box handles its own Escape and stops it before it gets here.
        if (e.key === 'Escape' && open) closeList()
      }}
    >
      <button
        ref={toggleRef}
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl border-2 border-brand text-brand hover:bg-blue-50 font-black text-sm px-4 py-2.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        Choose from my courses
        {open ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
      </button>

      {open && (
        <div id={`${id}-list`} className="mt-2.5 rounded-xl border-2 border-gray-200 overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5 bg-gray-50 border-b border-gray-200">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by course name or code"
              aria-label="Search by course name or code"
              disabled={loading || courses === null}
              spellCheck={false}
              className="flex-1 min-w-[10rem] border-2 border-gray-500 rounded-lg px-2.5 py-1.5 text-[13px] focus:outline-none focus:border-brand focus-visible:ring-2 focus-visible:ring-brand disabled:bg-gray-100 disabled:text-gray-600 disabled:cursor-not-allowed"
            />
          </div>

          <div className="px-3 py-2 text-xs text-gray-700 border-b border-gray-200 flex flex-wrap items-center gap-2">
            {editingSite ? (
              <>
                <label htmlFor={`${id}-site`}>Canvas site</label>
                <input
                  ref={siteInputRef}
                  id={`${id}-site`}
                  type="text"
                  value={siteInput}
                  onChange={(e) => setSiteInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setEditingSite(false)
                      void load(siteInput)
                    } else if (e.key === 'Escape') {
                      e.stopPropagation()
                      setEditingSite(false)
                    }
                  }}
                  placeholder="yourschool.instructure.com"
                  spellCheck={false}
                  className="flex-1 min-w-[10rem] border-2 border-gray-500 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-brand focus-visible:ring-2 focus-visible:ring-brand"
                />
                <button
                  onClick={() => {
                    setEditingSite(false)
                    void load(siteInput)
                  }}
                  className="font-black text-brand underline underline-offset-2 py-1.5 px-1"
                >
                  Load courses
                </button>
              </>
            ) : (
              <>
                <span>
                  Showing courses from: <b>{siteHost(site)}</b>
                </span>
                <button
                  ref={changeRef}
                  onClick={() => {
                    setSiteInput(siteHost(site))
                    setEditingSite(true)
                  }}
                  className="font-black text-brand underline underline-offset-2 py-1.5 px-1"
                >
                  Change
                </button>
              </>
            )}
          </div>

          <div ref={regionRef} className="max-h-[290px] overflow-auto scroll-pt-8" role="region" aria-label="Your courses" tabIndex={groups.length === 0 ? 0 : undefined}>
            {loading && (
              <p className="p-3.5 text-[13px] text-gray-700 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Loading your courses…
              </p>
            )}
            {error && (
              <div className={`p-3.5 flex flex-wrap items-start gap-x-2 gap-y-1 text-[13px] ${declined ? 'text-gray-700' : 'text-red-800'}`}>
                {!declined && <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-700" aria-hidden="true" />}
                <p role={declined ? undefined : 'alert'} aria-hidden={declined ? true : undefined} className="min-w-0 flex-1">{error}</p>
                <button
                  onClick={() => {
                    void load(lastTarget.current)
                    // The button goes away while the list loads again, so focus moves to the list.
                    regionRef.current?.focus()
                  }}
                  className="font-black text-brand underline underline-offset-2 py-1.5 px-1"
                >
                  Try again
                </button>
              </div>
            )}
            {courses && shown === 0 && (
              <p className="p-3.5 text-[13px] text-gray-700">
                {courses.length === 0
                  ? 'No courses were found where you are a teacher, TA or designer on this site. Check the site above, or paste a course address.'
                  : 'No courses match. Try fewer words.'}
              </p>
            )}
            {groups.map((g, gi) => (
              <div key={g.term + g.ended} role="group" aria-labelledby={`${id}-term-${gi}`}>
                {/* Pale blue with navy text: 10.8 to 1 contrast, well over the 4.5 to 1 needed. */}
                <div id={`${id}-term-${gi}`} className="sticky top-0 z-10 bg-[#dbe7fb] text-[#0a2a6b] text-[12px] font-black uppercase tracking-wider px-3 py-1.5">
                  {g.term}{' '}
                  <span className="ml-2 font-normal normal-case tracking-normal">
                    {g.term === NO_TERM_GROUP ? 'master and template courses · ' : g.ended ? 'ended · ' : ''}
                    {g.courses.length} {g.courses.length === 1 ? 'course' : 'courses'}
                  </span>
                </div>
                {g.courses.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setPicked(c.name)
                      closeList()
                      onChoose(`${site}/courses/${c.id}`)
                    }}
                    className="w-full flex items-center gap-2.5 text-left border-t border-gray-100 px-3 py-2 hover:bg-blue-50 focus:outline-none focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <span className="flex-1 min-w-0">
                      <b className="block text-[13.5px]">{c.name}</b>
                      {c.code && <small className="text-xs text-gray-600">{c.code}</small>}
                    </span>
                    {c.blueprint && (
                      <span className="text-[11px] font-black rounded-full px-2 py-0.5 bg-gray-100 text-gray-800">Blueprint</span>
                    )}
                    <span className={`text-[11px] font-black rounded-full px-2 py-0.5 ${ROLE_STYLE[c.role]}`}>
                      {c.roleLabel || ROLE_LABEL[c.role]}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* The spoken part is mounted for the life of the picker and only its words change: a live
          region that appears already holding its text is announced unreliably. It says the short
          version (a count, not the whole sentence on every keystroke). The fuller sentence is
          drawn for the eye and hidden from the reader so nothing is said twice. */}
      <p className="sr-only" role="status" aria-live="polite">
        {open && loading
          ? 'Loading your courses…'
          : open && declined && error
            ? error
            : open && courses
              ? `${shown} course${shown === 1 ? '' : 's'} shown.`
              : !open && picked
                ? `Selected ${picked}.`
                : ''}
      </p>
      <p className={`text-xs text-gray-600 ${open || picked ? 'mt-2.5' : ''}`} aria-hidden="true">
        {open && courses
          ? `Showing ${shown} course${shown === 1 ? '' : 's'} where you are a teacher, TA or designer. Student courses are not listed.`
          : !open && picked
            ? `Selected ${picked}.`
            : ''}
      </p>
    </div>
  )
}
