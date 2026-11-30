// V2 guide topic `shave-guide`: what a barber shave involves and how to get ready for one.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Shave guide',
    'What a barber shave involves',
    'Getting ready for a shave in {place}',
    'A straight shave explained',
    'Shave guide from {shop}',
    'How to prepare for a shave',
  ],
  blurbs: [
    'Read what a shave involves and how to get ready for one.',
    'Learn what to expect from a shave in {place}.',
    'See the steps of a shave, from warm towel to final check.',
    'Read what to say before a shave, so the finish matches what you want.',
    'Find out what to ask for when you book a shave at {shop}.',
    'Learn the words around a shave and what each one means.',
  ],
  descriptions: [
    'Learn what a shave involves, how a barber usually works and what to say before you sit down.',
    'Read what to expect from a shave at {shop} in {place}, from the first towel to the final check.',
    'A short guide to the shave: the steps, the words you may hear and how to get ready.',
    'Plan your shave with a clear idea of the finish you want, from a full shave to a tidy neckline.',
    'Read what happens in the chair during a shave in {place} and what to tell your barber first.',
    'Learn how a shave differs from trimming a beard and what to decide before you go.',
  ],
  when: 'shave',
  allow: ['shave', 'beard'],
  svcGuides: ['shave'],
  blocks: {
    intro: {
      variants: [
        [
          'A barber shave is a slow, careful job, and it is usually very different from the quick one at home.',
          'Your barber warms the hair, works in a set order and finishes with a check in the mirror.',
          'Knowing the steps makes the visit easier to relax into.',
        ],
        [
          'There are really two kinds of shave: taking everything off, and shaping the edges of a beard.',
          'Both use the same tools and the same patience.',
          'Decide which one you want before you sit down, and say so.',
        ],
        [
          'If you have never had a barber shave, it helps to know what is coming.',
          'Expect a warm towel, a slow pass with the razor and a lot of checking.',
          'It takes longer than a home shave, and that is the point.',
          'Nothing about it needs preparation beyond a calm head and a clear idea of the finish.',
        ],
        [
          'A shave is about the finish as much as the method.',
          'A close shave leaves nothing behind, while a lighter one leaves a trace of stubble.',
          'Tell your barber which one you are after, and they will adjust the number of passes.',
        ],
        [
          'Think of a shave as a short routine with a few clear stages.',
          'The hair is softened with warmth, covered, shaved in slow strokes and checked.',
          'You only need to talk at the start and at the end.',
        ],
        [
          'People book a shave for a reason: a big day, a fresh start or simply a treat.',
          'Whatever yours is, a quick word at the start helps your barber set the pace.',
          'This page walks through the usual steps and the words you may hear.',
        ],
      ],
    },
    steps: {
      h: 'How a shave usually goes',
      variants: [
        [
          'Your barber starts with a warm towel over the face to soften the hair.',
          'A thick lather goes on next, applied with a brush in small circles.',
          'The razor follows in slow, even strokes, with the grain first.',
          'A final check in the mirror shows whether any spots need a second pass.',
        ],
        [
          'You sit back as the chair tilts, so your barber can get at the jaw and the neck.',
          'The hair is warmed and covered with lather.',
          'The first pass goes with the grain, and a second pass goes across it for a closer finish if you ask.',
          'Your barber looks over the edges, and tidies any last spots.',
          'A cool, damp towel often ends the visit.',
        ],
        [
          'The barber begins by checking your beard and asking what you want.',
          'Warm towels and lather come next, which soften the hair before the razor touches it.',
          'The razor works in short, careful strokes, section by section.',
          'The edges and neckline get the last attention, so the outline gets a clean finish.',
        ],
        [
          'Tell your barber the finish you want, whether it is a full shave or a shaped edge.',
          'The face is warmed and covered with lather, so the razor glides.',
          'The barber works in small sections and wipes the blade often.',
          'You get a mirror check at the end, and a chance to ask for another pass.',
        ],
        [
          'First comes the chat about what you want.',
          'Then a hot towel, a brush and plenty of lather.',
          'Then the razor, in slow strokes that follow the grain.',
          'Then a last look at the whole shape, with a second pass where you ask for one.',
        ],
        [
          'A shave is built in layers: warm, lather, razor, check.',
          'Each layer takes a couple of minutes and none of them is hurried.',
          'Your barber may pause between passes to look at the work in the light.',
          'If you want a closer finish, ask for a second pass and say where.',
        ],
      ],
    },
    points: {
      h: 'Before you sit down',
      variants: [
        [
          'Decide whether you want a full shave or just the edges done.',
          'Say how close you want the finish, and mention any spots you care about most.',
          'Tell your barber if you have shaved at home recently, so the length is clear.',
          'Arrive relaxed, because a calm face and neck make the work easier.',
        ],
        [
          'Leave a day or two of length if you can, because the razor works well on a little stubble.',
          'Avoid trimming the beard right before, since your barber may want to shape it first.',
          'Bring a photo of the finish you like if you have one.',
          'Ask any questions about the steps before the towel goes on.',
        ],
        [
          'Think about the occasion, since a shave before a special day may call for a very careful finish.',
          'Tell your barber how long you want it to look fresh.',
          'Plan a little extra time, so nothing is rushed.',
          'Sit still and breathe normally, and let your barber lead.',
        ],
        [
          'Say what you want in plain words, such as close and smooth, or light and tidy.',
          'Mention if you want the neckline or the cheek line shaved too.',
          'Ask what you can expect to feel with the towel and the lather.',
          'Speak up if anything is uncomfortable, and your barber will adjust.',
        ],
        [
          'Know the difference between a shave and trimming a beard: one removes the hair, the other shapes it.',
          'If you want both, say so, and say which comes first.',
          'Ask for clean lines at the cheeks and neck if you like a sharp outline.',
          'Give a clear answer when your barber offers a second pass.',
        ],
        [
          'Arrive with a clear idea of the result you want to leave with.',
          'Your barber can shave a full beard off, shape it or tidy only the neck.',
          'Say which of those you have in mind.',
          'Ask for a mirror check before you leave the chair.',
        ],
      ],
    },
    local: {
      h: 'Plan your shave',
      variants: [
        [
          'Read about {svc:shave} on its own page to see what the shop offers.',
          'Check the {link:hours} page before you choose a time.',
          'Plan to arrive a few minutes early so you can talk it through.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Plan some extra time for the visit, because a shave is a slow job.',
          'Tell your barber in {place} what finish you want.',
        ],
        [
          'Use {phone} if you have a question about a shave.',
          'Look at the {link:services} page to see what you can ask for.',
          'Decide whether you want a full shave or a shaped edge.',
        ],
        [
          'Look for {shop} at {address} when you head over.',
          'Take a photo of the finish you like, if you have one.',
          'Ask your barber to explain each step before it starts.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
          'Say whether the shave is for a special day, so your barber can plan.',
        ],
        [
          'Look at the {link:hours} page, then plan a time that is not rushed.',
          'Read about {svc:shave} on its own page before you decide what to ask for.',
          'Bring any notes about the finish you want.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A shave takes time, and rushing it is how mistakes happen.',
          'Sit back, relax and let your barber work at their own pace.',
          'Speak up the moment something feels wrong.',
        ],
        [
          'The barber leads, and you can still ask for changes.',
          'If you want a closer finish, say so after the first pass.',
          'It is easier to add a pass than to undo one.',
        ],
        [
          'Warm towels and lather are part of the method, not an optional extra.',
          'They soften the hair so the razor can do its work.',
          'Enjoy that part and let your shoulders drop.',
        ],
        [
          'Mention any spot you are unsure about, such as the neck or under the chin.',
          'Your barber will take extra care there.',
          'It also helps to say if you want a shaped edge instead of a bare one.',
        ],
        [
          'Tell your barber if you have a big day coming up.',
          'They can plan the finish and the timing around it.',
          'Look in the mirror at the end and say if anything needs a second look.',
        ],
        [
          'A shave is one of the few services where taking your time is the whole idea.',
          'Think of it as a break in the day.',
          'Ask what you can do afterwards to keep the finish tidy.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What happens during a barber shave?',
      variants: [
        ['A warm towel softens the hair, then lather goes on.', 'The razor follows in slow strokes, one section at a time.', 'The barber checks the finish in the mirror at the end.'],
        ['The barber starts with a chat about the finish you want.', 'Then comes the warm towel, the lather and the razor.', 'A second pass is possible if you ask for a closer result.'],
        ['It is a slow, step by step job.', 'Each stage prepares the next one, so nothing is rushed.', 'You mostly sit back and relax.'],
        ['Your barber works in sections, usually with the grain first.', 'The edges and neckline get the last attention.', 'You can ask for another pass on any spot.'],
        ['Expect warmth, lather, slow razor work and a final look.', 'Talk at the start and at the end.', 'In between, keep still and breathe.'],
        ['Think of it as a short routine with a few clear stages.', 'Soften, cover, shave, check.', 'Ask if you want to know what comes next.'],
      ],
    },
    {
      q: 'How do you prepare for a shave?',
      variants: [
        ['Decide what finish you want, from a full shave to a shaped edge.', 'Leave a little length if you can.', 'Arrive calm and with time to spare.'],
        ['Avoid trimming right before the visit.', 'Bring a photo if you have one.', 'Say how close you want the finish.'],
        ['Think about the occasion and the timing.', 'A special day may call for extra care.', 'Tell your barber at the start.'],
        ['Ask any questions before the towel goes on.', 'Mention any spot you are unsure about.', 'Speak up if you want a break or a change.'],
        ['Check the {link:hours} page and choose a time that is not rushed.', 'Plan a little extra time.', 'Sit back and let your barber lead.'],
        ['Be clear about whether you want the beard gone or just shaped.', 'That one decision changes the whole visit.', 'Say it in plain words.'],
      ],
    },
    {
      q: 'Is a shave different from trimming a beard?',
      variants: [
        ['Yes, a shave removes the hair, while a trim shapes it.', 'Some visits combine both.', 'Say which one you want when you sit down.'],
        ['A trim uses clippers and trimmers to even out the length.', 'A shave uses a razor to take the hair off completely.', 'They suit different looks.'],
        ['Think of a trim as keeping a shape and a shave as clearing a space.', 'Many people ask for a trim with a shaved neckline.', 'Your barber can explain the options.'],
        ['A shave is slower and more careful than a trim.', 'It also uses warm towels and lather.', 'Plan a little more time for it.'],
        ['You can ask for a shaved cheek line and a trimmed beard.', 'That gives a clean line with some length left.', 'Show a photo to make it clear.'],
        ['Both are useful, and many people use both.', 'A trim keeps the shape between visits, and a shave gives a fresh start.', 'Ask your barber what suits your look.'],
      ],
    },
  ],
};

export default def;
