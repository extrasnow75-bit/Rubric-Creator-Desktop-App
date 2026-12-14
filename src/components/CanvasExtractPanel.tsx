import React, { useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useSession } from '../contexts/SessionContext';
import { CoursePicker } from './CoursePicker';
import { DEFAULT_SITE, courseRefOf, siteOf } from './courseFilter';
import type { ExtractedRubric, RubricData } from '../types';

/** What the screen hands back once someone has chosen what to bring in. */
export interface ExtractedSet {
  rubrics: RubricData[];
  scoringMethod: 'ranges' | 'fixed';
  courseName: string | null;
  courseUrl: string;
}

interface Props {
  onExtracted: (set: ExtractedSet) => void;
}

const pointsWord = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

/**
 * First screen of "Extract rubrics from Canvas": choose a course, tick the rubrics, bring them in.
 *
 * Read-only against Canvas. What comes back is already in the app's own rubric shape, so handing
 * it to the review screen is all that is left; there is no AI step and nothing is written
 * anywhere until the person opens or downloads the document there.
 */
export const CanvasExtractPanel: React.FC<Props> = ({ onExtracted }) => {
  const { state } = useSession();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{
    courseUrl: string;
    courseName: string | null;
    rubrics: ExtractedRubric[];
    scoringMethod: 'ranges' | 'fixed';
  } | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const latest = useRef(0);

  const load = async (courseUrl: string) => {
    if (!courseRefOf(courseUrl)) {
      setError('Choose a course from the list, or paste a course address that includes /courses/ and a number.');
      return;
    }
    const mine = ++latest.current;
    setLoading(true);
    setError(null);
    setFound(null);
    try {
      const res = await window.api.canvas.listRubrics({ courseUrl });
      if (mine !== latest.current) return;
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setFound({ courseUrl, courseName: res.courseName, rubrics: res.rubrics, scoringMethod: res.scoringMethod });
      // Everything that can be brought in starts ticked, because "every rubric in the course" is
      // the usual wish and un-ticking one is quicker than ticking forty.
      // A rubric with five levels starts unticked: it does not fit the standard layout, so
      // bringing it in is something the person chooses.
      setTicked(new Set(res.rubrics.filter((r) => !r.problem && !r.fiveLevels).map((r) => r.id)));
    } catch (err) {
      if (mine === latest.current) {
        setError(err instanceof Error ? err.message : 'Could not read the rubrics from Canvas.');
      }
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  };

  const choose = (courseUrl: string) => {
    setUrl(courseUrl);
    void load(courseUrl);
  };

  const usable = found?.rubrics.filter((r) => !r.problem) ?? [];
  const chosen = usable.filter((r) => ticked.has(r.id));

  const toggle = (id: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bringIn = () => {
    if (!found || chosen.length === 0) return;
    onExtracted({
      rubrics: chosen.map((r) => r.rubric as RubricData),
      scoringMethod: found.scoringMethod,
      courseName: found.courseName,
      courseUrl: found.courseUrl,
    });
  };

  return (
    <div>
      <h2 className="text-2xl font-black text-gray-900 mb-2">Extract Rubrics from Canvas</h2>
      <p className="text-gray-600 font-medium mb-6">Choose the Canvas course the rubrics are in.</p>

      <CoursePicker defaultSite={siteOf(state.courseUrl || DEFAULT_SITE)} onChoose={choose} />

      <div className="flex items-center gap-3 my-3 text-xs text-gray-600" aria-hidden="true">
        <span className="flex-1 border-t border-gray-200" />
        or paste a course address
        <span className="flex-1 border-t border-gray-200" />
      </div>
      <div className="flex gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void load(url);
          }}
          placeholder={`${DEFAULT_SITE}/courses/12345`}
          aria-label="Canvas course address"
          className="flex-1 min-w-0 px-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1"
        />
        <button
          type="button"
          onClick={() => void load(url)}
          disabled={loading}
          className="px-4 py-3 rounded-xl bg-gray-100 text-gray-900 text-sm font-bold hover:bg-gray-200 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Find rubrics
        </button>
      </div>

      {/* Always mounted so what is found, or why nothing was, is announced and not only drawn. */}
      <div role="status" aria-live="polite" className={loading || error || found ? 'mt-4' : 'sr-only'}>
        {loading && (
          <p className="flex items-center gap-2 text-sm text-gray-700">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Reading the rubrics in this course…
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" /> {error}
          </p>
        )}
        {found && found.rubrics.length === 0 && (
          <p className="text-sm text-gray-800">
            {found.courseName ? `${found.courseName} has` : 'That course has'} no rubrics.
          </p>
        )}
      </div>

      {found && found.rubrics.length > 0 && (
        <div className="mt-2">
          <h3 className="text-sm font-black text-gray-900">
            {found.rubrics.length} {found.rubrics.length === 1 ? 'rubric' : 'rubrics'}
            {found.courseName ? ` in ${found.courseName}` : ''}
          </h3>
          <div className="mt-1 mb-2 flex gap-3 text-xs">
            <button type="button" onClick={() => setTicked(new Set(usable.map((r) => r.id)))} className="font-bold text-brand underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              Select all
            </button>
            <button type="button" onClick={() => setTicked(new Set())} className="font-bold text-brand underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              Select none
            </button>
          </div>
          <ul className="border border-gray-200 rounded-xl divide-y divide-gray-200 overflow-hidden">
            {found.rubrics.map((r) => (
              <li key={r.id} className="p-3">
                <label className={`flex items-start gap-3 ${r.problem ? 'opacity-70' : 'cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    checked={ticked.has(r.id)}
                    disabled={!!r.problem}
                    onChange={() => toggle(r.id)}
                    aria-describedby={r.fiveLevels ? `five-levels-${r.id}` : undefined}
                    className="mt-1 h-4 w-4"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-gray-900">{r.title}</span>
                    <span className="block text-xs text-gray-700">
                      {r.criteriaCount} {r.criteriaCount === 1 ? 'criterion' : 'criteria'} · {pointsWord(r.points)}
                      {r.fiveLevels ? ' · 5 rating levels' : ''}
                    </span>
                    {r.fiveLevels && (
                      <span
                        id={`five-levels-${r.id}`}
                        className="block mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
                      >
                        <span className="block font-bold">This rubric has 5 rating levels.</span>
                        The standard format uses 4. You can still bring it in, but the Google Doc
                        table will be wider and its formatting may not look right. The AI editing
                        tools will be switched off for this rubric.
                        {ticked.has(r.id) && (
                          <span className="block mt-1 font-bold">It will be brought in with all 5 levels.</span>
                        )}
                      </span>
                    )}
                    {r.problem && <span className="block text-xs text-amber-900 mt-0.5">Cannot be brought in. {r.problem}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={bringIn}
            aria-disabled={chosen.length === 0}
            className="w-full mt-4 py-4 bg-brand text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:bg-brand-dark transition-all aria-disabled:bg-gray-200 aria-disabled:text-gray-700 aria-disabled:shadow-none active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            {chosen.length === 0
              ? 'Tick at least one rubric'
              : `Extract ${chosen.length} ${chosen.length === 1 ? 'rubric' : 'rubrics'}`}
          </button>
        </div>
      )}
    </div>
  );
};
