/**
 * Remember where someone was working when the app sent them away to sign in, and take them back.
 *
 * The sign-in controls live in Initial Setup at the top of the page, so being told to sign in
 * means scrolling up, away from the work. Signing in then left them there, looking at a setup
 * card with nothing saying their rubrics were still waiting further down, which reads as the app
 * having frozen or started over. The app now notes the place when it sends them up and scrolls
 * back when the sign-in lands.
 *
 * Only the page's own scroll box moves (see revealSection.ts for why nothing above it may).
 */

let place: number | null = null;

const scroller = (): HTMLElement | null => document.querySelector('main');

/** Note the current scroll position, before the person is sent to Initial Setup. */
export function rememberPlace(): void {
  const box = scroller();
  place = box ? box.scrollTop : null;
}

/** The remembered position, forgotten as it is handed over. Null when there is none. */
export function takePlace(): number | null {
  const taken = place;
  place = null;
  return taken;
}

/** Scroll the page back to a position from `takePlace`. */
export function scrollBackTo(top: number): void {
  const box = scroller();
  if (!box) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  box.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
}
