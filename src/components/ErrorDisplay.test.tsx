import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ErrorDisplay from './ErrorDisplay';

const busy =
  "Google's AI service is busy and turned the request away. This one is at Google's end: your Gemini key is fine. Wrote 6 of 7.";

describe('ErrorDisplay', () => {
  it("leads with the app's own plain sentence when nothing more specific matched", () => {
    const html = renderToStaticMarkup(<ErrorDisplay error={busy} />);
    expect(html).toContain('turned the request away');
    expect(html).not.toContain('Something went wrong');
    expect(html).not.toContain('technical details');
  });

  it('keeps the generic message, with details, for machine output', () => {
    const html = renderToStaticMarkup(<ErrorDisplay error={'{"error":{"message":"boom"}}'} />);
    expect(html).toContain('Something went wrong');
    expect(html).toContain('technical details');
  });
});
