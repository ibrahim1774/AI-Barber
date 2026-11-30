// V2 guide topic `hair-care-basics`: habits between visits. Advice about the cut and everyday habits only, no health or product claims.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Hair care basics between visits',
    'Everyday hair habits for {place}',
    'Simple hair care habits',
    'Looking after your cut at home',
    'A hair routine between haircuts',
    'Hair care basics from {shop}',
  ],
  blurbs: [
    'Read general ideas for looking after your hair between visits.',
    'Learn simple habits that keep a cut tidy between visits in {place}.',
    'See which small habits help a haircut hold its shape.',
    'Read what to ask your barber at {shop} about everyday care.',
    'Learn a short routine for the days between haircuts.',
    'Read a plain guide to everyday hair habits.',
  ],
  descriptions: [
    'Read general ideas for looking after your hair between visits, with simple habits that help a cut hold its shape.',
    'Simple everyday habits for the days between visits to {shop} in {place}.',
    'Learn small habits that help a haircut hold its shape between visits.',
    'Read a short routine for the days between haircuts.',
    'Ask {shop} in {place} about the habits that suit your cut.',
    'A plain guide to everyday hair habits, with no fuss.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A good cut lasts longer when you give it a little attention at home.',
          'You do not need a long routine, only a few steady habits.',
          'This page covers the basics, so the shape from your last visit holds up until the next one.',
        ],
        [
          'Most hair habits come down to being gentle and keeping it simple.',
          'Wash when it needs it, comb it with care and give it a rest from too much fuss.',
          'Read the ideas below, and ask your barber at {shop} what suits your hair.',
        ],
        [
          'The days between visits are where a cut either settles in or loses its shape.',
          'Small habits make the difference, like how you dry your hair, how you comb it and how you sleep on it.',
          'None of them take long.',
        ],
        [
          'Everybody has a different hair routine, and none of them is wrong if it suits your cut.',
          'Still, a few simple habits help almost every style.',
          'Use this page as a checklist, and keep the habits that fit your day.',
        ],
        [
          'Think of the time between haircuts as part of the haircut.',
          'The shape you leave the chair with is the shape you can look after, so keep it in mind.',
          'The ideas below are easy to follow and easy to adjust.',
          'Ask your barber about anything specific to your hair.',
        ],
        [
          'If your cut gives a clean look on day one and looks tired by the end of the week, a few habits could help.',
          'They are not complicated, and most of them are about being gentle.',
          'Read on, and pick the ones that match your routine.',
        ],
      ],
    },
    points: {
      h: 'Everyday habits',
      variants: [
        [
          'Wash your hair when it needs it, instead of on a fixed schedule.',
          'Comb it gently, and start from the ends if it is long or curly.',
          'Let it dry naturally when you can, and use a dryer on a lower setting when you cannot.',
          'Give it a rest from tight hats or tight bands.',
        ],
        [
          'Keep a comb or a brush handy, and use it every morning.',
          'Pick a comb with wide teeth for curls and waves, and a fine one for short, straight hair.',
          'Replace a worn comb that snags.',
          'Ask your barber which kind suits your hair.',
        ],
        [
          'Pat your hair dry after a wash, because rubbing it can tangle it.',
          'Comb it while it is damp, and set the shape you want.',
          'Let it finish drying before you head out.',
          'Look in the mirror once it is dry, and adjust any spot that stands up.',
        ],
        [
          'Sleep on a smooth pillow case if you can, so your hair moves less overnight.',
          'Comb it into shape in the morning with a little water.',
          'A cowlick or a double crown will need a bit of extra care.',
          'Ask your barber how to handle yours.',
        ],
        [
          'Keep your hands out of your hair during the day, since constant touching can change its shape.',
          'Trim stray hairs at the neckline only when your barber says it is a good idea.',
          'Leave the clippers for the barber if you are not sure what you are doing.',
          'Book the next visit before the cut loses its shape.',
        ],
        [
          'Pay attention to the way your hair changes as it grows out.',
          'Notice which parts get out of shape first, usually the sides, the neckline and the hair near the ears.',
          'Tell your barber at the next visit.',
          'A small change to the cut can make the next stretch easier.',
        ],
      ],
    },
    steps: {
      h: 'A simple weekly routine',
      variants: [
        [
          'Wash your hair when it needs it, and not more often than that.',
          'Comb it gently while it is damp.',
          'Dry it in place, and give it a last comb.',
          'Look at the shape in the mirror and note anything that bothers you.',
        ],
        [
          'Check your cut in the mirror from the front, the sides and the back.',
          'Spot the parts that are growing out of shape first.',
          'Plan the next visit before they look untidy.',
          'Tell your barber what you noticed.',
        ],
        [
          'Keep a comb in the place where you get ready.',
          'Use it every morning, even when you are in a hurry.',
          'Reset any spot that stands up with a little water.',
          'Leave the rest alone.',
        ],
        [
          'Start with a quick look at your hair each morning.',
          'Decide whether it needs a full reset or only a comb.',
          'Do the least that gets the shape back.',
          'Move on with your day.',
        ],
        [
          'Take a photo of the cut on the day you get it.',
          'Compare it with your hair a few days later.',
          'Notice what changed, such as the sides or the neckline.',
          'Show the photo to your barber at the next visit.',
        ],
        [
          'Ask your barber what to do between visits.',
          'Write the answer down or save it on your phone.',
          'Try it for a week and see if it fits.',
          'Say what worked and what did not at the next visit.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Ask your barber about everyday habits when you visit {shop} in {place}.',
          'Look at the {link:hours} page before you choose a time.',
          'Say what you do at home now, and ask what to change.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Ask which cut is easy to look after between visits.',
          'Plan a visit to {shop} in {place} before the shape wears off.',
        ],
        [
          'Find {shop} at {address} when you are ready for the next cut.',
          'Tell your barber how you look after your hair.',
          'Ask for a cut that suits your routine.',
        ],
        [
          'Use {phone} if you have a question about your cut.',
          'Look at the {link:location} page for the way to {shop}.',
          'Bring a photo of your hair as it looks at the end of the week.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Plan the visit around the days your hair looks its least tidy.',
        ],
        [
          'Check the {link:hours} page, then plan a visit to {shop} in {place}.',
          'Ask your barber how often to come back for your style.',
          'Note the answer for next time.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep it simple, because simple habits are the ones people keep.',
          'Pick two or three from this page and stick with them.',
          'Ask your barber if you want to add more.',
        ],
        [
          'Be gentle with your hair, especially when it is wet.',
          'Comb slowly and stop if it snags.',
          'Ask your barber for advice if it tangles often.',
        ],
        [
          'Different hair needs different care, so copy what suits your hair type.',
          'Straight, wavy, curly and coily hair each have their own habits.',
          'Ask your barber what they see in yours.',
        ],
        [
          'A clean cut depends on regular visits as much as on habits at home.',
          'Plan the next visit when the shape starts to soften.',
          'Say what you want to keep and what you want to change.',
        ],
        [
          'If you try something new and do not like the result, stop and tell your barber.',
          'There is usually a simpler way to get the same look.',
          'Bring a photo of what you tried.',
        ],
        [
          'Habits matter more than tools.',
          'A comb, a little water and a steady routine go a long way.',
          'Ask your barber what to add only if you feel the need.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How often should you wash your hair?',
      variants: [
        ['It depends on your hair and your day, so there is no single rule.', 'Wash when your hair feels like it needs it.', 'Ask your barber what suits your hair type.'],
        ['Many people find that washing only when needed keeps the cut easier to manage.', 'Others like a regular schedule.', 'Choose the one that fits your routine.'],
        ['Think about your hair type, because curly and coily hair often differs from straight hair.', 'Ask your barber for their view.', 'Adjust if the shape sits better on some days than on others.'],
        ['Watch how the cut behaves after a wash.', 'If it sits well, keep doing what you do.', 'If not, tell your barber what changes.'],
        ['Start with what feels comfortable, and adjust slowly.', 'Make one change at a time so you can see what helps.', 'Ask your barber for tips on your style.'],
        ['There is no single schedule, and each person settles on their own.', 'Your barber can suggest a starting point.', 'Try it for a few weeks and see how it feels.'],
      ],
    },
    {
      q: 'What should you do if your cut loses its shape?',
      variants: [
        ['Reset it with a little water and a comb.', 'Dry it in place, and leave it alone.', 'If it still looks off, plan the next visit.'],
        ['Look in the mirror and find the part that changed first.', 'It is often the sides, the neckline or the top.', 'Tell your barber when you visit.'],
        ['Do not try to fix a cut with clippers at home if you are unsure.', 'A small mistake is hard to undo.', 'Ask your barber to tidy it at the next visit.'],
        ['Hair grows out unevenly, so the shape you liked on day one softens over time.', 'That is normal.', 'Plan the next visit when it bothers you.'],
        ['Take a photo of how it looks, and show your barber.', 'Say what you liked about the cut at the start.', 'Ask for a change so the shape lasts longer.'],
        ['Think about whether the cut suits your hair.', 'Sometimes a small change in length makes the shape hold better.', 'Ask your barber about it.'],
      ],
    },
    {
      q: 'Do you need to see your barber often?',
      variants: [
        ['A regular visit keeps a clean shape, especially on shorter styles.', 'Longer styles can wait a bit more.', 'Ask your barber how often suits your cut.'],
        ['It depends on the style, and shorter cuts lose their shape sooner.', 'Look at the sides and the neckline in the mirror.', 'Book when they start to look untidy.'],
        ['Think about whether you want a clean look.', 'A clean look needs more frequent visits.', 'A relaxed look can go longer.'],
        ['Your barber can suggest a rhythm after seeing your hair.', 'Ask at the end of your visit.', 'Plan the next one before you leave.'],
        ['Many people book their next visit as they leave, so it is already on the calendar.', 'You can move it if your plans change.', 'Ask your barber what they suggest.'],
        ['There is no single answer, since every cut and every head is different.', 'Notice when you start to feel the cut is off.', 'That is usually the right time to go back.'],
      ],
    },
  ],
};

export default def;
