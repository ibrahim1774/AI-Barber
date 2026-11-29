// The V2 topics, one file each (lib/render/guideLibraryV2/<id>.ts). A file whose default export is null means the topic is not written yet and is not offered.
// Imports are explicit (no glob) so the server, the tests and the vendored app copy all see the same set. Order = GUIDE_ALL_IDS.
import type { GuideDefV2 } from '../guideLibraryV2.js';
import type { GuidePageId } from '../guideIds.js';
import t0 from './ask-for-the-cut.js';
import t1 from './hairstyle-ideas.js';
import t2 from './fade-and-taper.js';
import t3 from './barber-matters.js';
import t4 from './gap-between-haircuts.js';
import t5 from './prepare-your-visit.js';
import t6 from './child-first-haircut.js';
import t7 from './face-shape.js';
import t8 from './hair-types.js';
import t9 from './hair-care-basics.js';
import t10 from './beard-care-basics.js';
import t11 from './shave-guide.js';
import t12 from './barber-words.js';
import t13 from './choosing-a-length.js';
import t14 from './styling-basics.js';
import t15 from './between-visits.js';
import t16 from './new-barber.js';
import t17 from './beard-trim-prep.js';
import t18 from './event-haircut.js';
import t19 from './wavy-and-curly.js';
import t20 from './long-hair-shape.js';
import t21 from './after-a-long-break.js';
import t22 from './active-routine.js';
import t23 from './first-visit-in-place.js';
import t24 from './haircut-tutorial-asking.js';
import t25 from './beard-trim-tutorial.js';
import t26 from './fade-aftercare.js';
import t27 from './cut-aftercare.js';
import t28 from './warm-weather-cuts.js';
import t29 from './cold-weather-cuts.js';
import t30 from './kids-first-visit-in-place.js';
import t31 from './styles-by-hair-type.js';
import t32 from './line-up-upkeep.js';
import t33 from './shave-aftercare.js';
import t34 from './area-guide.js';
import t35 from './clipper-cut-tutorial.js';
import t36 from './line-up-tutorial.js';
import t37 from './kids-haircut-aftercare.js';
import t38 from './styles-for-events.js';
import t39 from './styles-for-thick-hair.js';

export const WRITTEN_TOPICS: Partial<Record<GuidePageId, GuideDefV2>> = {};
const all: [GuidePageId, GuideDefV2 | null][] = [
  ['ask-for-the-cut', t0],
  ['hairstyle-ideas', t1],
  ['fade-and-taper', t2],
  ['barber-matters', t3],
  ['gap-between-haircuts', t4],
  ['prepare-your-visit', t5],
  ['child-first-haircut', t6],
  ['face-shape', t7],
  ['hair-types', t8],
  ['hair-care-basics', t9],
  ['beard-care-basics', t10],
  ['shave-guide', t11],
  ['barber-words', t12],
  ['choosing-a-length', t13],
  ['styling-basics', t14],
  ['between-visits', t15],
  ['new-barber', t16],
  ['beard-trim-prep', t17],
  ['event-haircut', t18],
  ['wavy-and-curly', t19],
  ['long-hair-shape', t20],
  ['after-a-long-break', t21],
  ['active-routine', t22],
  ['first-visit-in-place', t23],
  ['haircut-tutorial-asking', t24],
  ['beard-trim-tutorial', t25],
  ['fade-aftercare', t26],
  ['cut-aftercare', t27],
  ['warm-weather-cuts', t28],
  ['cold-weather-cuts', t29],
  ['kids-first-visit-in-place', t30],
  ['styles-by-hair-type', t31],
  ['line-up-upkeep', t32],
  ['shave-aftercare', t33],
  ['area-guide', t34],
  ['clipper-cut-tutorial', t35],
  ['line-up-tutorial', t36],
  ['kids-haircut-aftercare', t37],
  ['styles-for-events', t38],
  ['styles-for-thick-hair', t39],
];
for (const [id, def] of all) if (def) WRITTEN_TOPICS[id] = def;
