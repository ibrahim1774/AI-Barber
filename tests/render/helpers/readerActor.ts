import { stylingOnly } from '../../../lib/render/guideV2Rules';
// The reader-as-actor net, shared by the library-wide test and the reviewers' scripts (see tests/render/guideReaderActor.test.ts).
export const READER_ACT = [
  /\b(?:go|going) (?:a step |one step |much |a little |a bit |slightly )?(?:shorter|tighter|lighter|further)\b(?!\s+between)/i,
  /\bstart (?:one size |one setting |a little |a bit |slightly |a touch )?(?:longer|shorter)\b/i,
  /\bbegin (?:with )?(?:a )?(?:longer|shorter) guard\b/i,
  /\btak(?:e|ing) (?:a lot of |the )?(?:weight|more|a lot|a little|a bit|some|too much)(?: (?!time\b)\w+)? (?:out|off)\b/i,
  /\badjust (?:it|them|as you go|the (?:cut|length|shape|sides|top))\b/i,
  /(?:^|\b(?:to|and|then|can|should|will|you)\s)tidy (?:the|your|up)\b/i,
  /\bleave\b[^.?]*\balone (?:for|until|at first)\b/i,
  /\bfor (?:a|the) (?:first )?(?:few|couple of) days\b[^.?]*\b(?:leave|alone|untouched)\b|\b(?:leave|alone|untouched)\b[^.?]*\bfor (?:a|the) (?:first )?(?:few|couple of) days\b/i,
  /^(?:trim|shave|cut|clip|snip|neaten|blend) (?:the|your|it|them|a|any|more|some|off|down|back|stray)\b/i,
  /^(?:buzz|crop|clear|knock|mow|freshen|square off|shape up|line up|fade|taper|get rid of|run over|even out)\s+(?:the|your|it|them|any|a|up|down|back|off|out|stray|all|each|every|over|along|around|across)\b/i,
  /\band (?:trim|snip|shave|buzz|crop|neaten|tidy|cut|blend) (?:the|your|any|it|them|stray)\b/i,
  /\b(?:trimming|shaving|snipping|squaring off|buzzing|cropping|freshening) (?:the|your|any)\b/i,
  /\byou (?:then |can |could |should |may |will )?(?:trim|shave|clip|blend|shorten|snip)\b/i,
  /\bwork (?:up|down)\b/i,
  /\b(?:in (?:small |a few )?(?:steps|stages)|a little at a time)\b/i,
];
const BARBER = /\b(?:barbers?|stylists?)\b/i;
const ASKS = /^(?:ask|tell|say|request|mention)\b/i;

/** The clauses of `text` that do something for the reader, with no barber named in them. */
export function readerActorHits(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[;:,]|\b(?:then|but|while|so)\b/i)) {
    const c = raw.trim().replace(/^(?:and|then|so)\s+/i, '');
    if (!c || BARBER.test(c) || stylingOnly(c)) continue;
    if (/\b(?:start|go)\b/i.test(c) && ((/,\s*(?:and\s+)?(?:ask|tell|say)\b[^.?]*\bbarber\b/i.test(text.slice(text.indexOf(raw) + raw.length))) || (/^\s*(?:if|when)\b/i.test(text) && /,\s*(?:and\s+)?(?:ask|tell|say)\b/i.test(text.slice(text.indexOf(raw) + raw.length))))) continue;
    if (ASKS.test(c) && !/\band (?:go|start|take|trim|shave|cut|adjust|tidy)\b/i.test(c)) continue;
    if (/\?$/.test(text.trim())) continue; // a question about doing it yourself is answered by its answers, which are scanned
    for (const re of READER_ACT) { const m = re.exec(c); if (m) { out.push(`${m[0]} :: ${text}`); break; } }
  }
  return out;
}

