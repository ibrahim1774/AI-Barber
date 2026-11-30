// V2 guide topic `after-a-long-break`: coming back for a cut after a long gap. Advice about what to say and decide; no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Getting a cut after a long break',
    'Coming back for a cut in {place}',
    'A haircut after a long gap',
    'How to start over with a new cut',
    'What to say after a long break',
    'Planning a return visit to {shop}',
  ],
  blurbs: [
    'Read ideas for a first cut after a long gap.',
    'Learn what to say when you come back after a long break.',
    'See how to plan a cut when your hair has changed a lot.',
    'Read how to start over with a new shape in {place}.',
    'Plan a return visit to {shop} with a photo and a few plain words.',
    'Learn how to describe a cut after a long gap.',
  ],
  descriptions: [
    'Read what to say and what to decide when you return for a cut after a long break.',
    'Learn how to plan a cut after a long gap, from a photo to a plain description of the length you want.',
    'Plan a return visit to {shop} in {place} with a clear idea of what to keep and what to change.',
    'See how to start over with a new shape after a long break, and what to ask your barber.',
    'Read a short guide to coming back for a haircut in {place}, with questions to ask in the chair.',
    'Learn how to describe a cut when your hair has changed, with advice on photos, length and the finish.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A long break between cuts is a common reason to come back.',
          'Tell your barber it has been a long gap, and describe the shape you want.',
          'Start from where your hair is now, not from where it was.',
        ],
        [
          'After a long break, the hair has a lot of length to work with.',
          'Use that room to choose a new shape.',
          'Think about what you want to keep, and what you are ready to change.',
          'Plan the trip to {shop} in {place} once you have an idea.',
        ],
        [
          'If your hair has changed a lot between cuts, a photo is a useful backup to words.',
          'Bring one of the cut you want, and one of your hair as it sits now.',
          'Show both, and ask your barber what is possible.',
        ],
        [
          'Before you sit down, decide whether you want your old cut back or a new one.',
          'Say so early, because the plan is different for each.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
        [
          'Think of the first visit after a long break as a restart for the cut.',
          'Describe what bothers you about your hair now.',
          'Say what you would like instead, in plain words.',
        ],
        [
          'A return visit is a chance to rethink the cut.',
          'Look in the mirror, and note which parts you like and which parts you want to change.',
          'Bring that list, and talk it through in the chair.',
        ],
      ],
    },
    points: {
      h: 'What to say and decide',
      variants: [
        [
          'Say that it has been a long gap, and use plain words for the rest.',
          'Describe the cut you had, and say whether you want it back.',
          'Mention any part of your hair that has changed, such as the length or the way it sits.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Bring a photo of the cut you want.',
          'Bring a photo of your hair as it sits now, from the front and the back.',
          'Point at the parts of the photo that you want to copy.',
          'Say which parts you want to drop.',
        ],
        [
          'Decide how much length you want to keep.',
          'Choose a plan, such as a big change now or a gradual change over a few visits.',
          'Ask your barber which plan suits your hair and the cut you want.',
          'Say if you want to keep the length on the upper hair while the sides change.',
        ],
        [
          'Think about how your hair sits now, because it may sit differently from how it did.',
          'Mention any spot where it falls in a new way.',
          'Ask your barber to explain what the length is doing, and how to work with it.',
        ],
        [
          'Ask for the outline first, such as the neckline and the edges around the ears.',
          'Choose the length for the sides and the back next.',
          'Choose the upper hair after that, once you see the new outline in the mirror.',
          'Say if you want a step-by-step plan.',
        ],
        [
          'Tell your barber how you want to style your hair now.',
          'Ask what the cut needs from you at home.',
          'Ask when to plan a visit, and what signs to watch for.',
          'Note the answers, so the next visit is easy.',
        ],
      ],
    },
    steps: {
      h: 'How a return visit goes',
      variants: [
        [
          'Choose a photo of the cut you want.',
          'Say that it has been a long gap between cuts.',
          'Describe the sides, the back and the upper hair, one at a time.',
          'Confirm the plan with your barber before the cutting starts.',
        ],
        [
          'Sit down and look at your hair in the mirror.',
          'Describe what you like and what you want to change.',
          'Ask your barber to suggest a shape that suits your hair.',
          'Check the cut in the mirror as the work goes on.',
        ],
        [
          'Decide whether you want a big change or a gradual one.',
          'Say so before the cutting starts.',
          'Look at the length in the mirror after the first stage.',
          'Ask for a change if it is not what you pictured.',
        ],
        [
          'Show a photo of the cut you used to have, if you want it back.',
          'Show a photo of the cut you want now, if it is different.',
          'Ask your barber how to get from one to the other.',
          'Confirm the plan, and ask questions as the cut goes on.',
        ],
        [
          'Start with the outline around the ears and the neckline.',
          'Go on to the sides and the back.',
          'Focus on the upper hair once the rest is set.',
          'Look at the whole shape, and ask for any adjustment before you stand up.',
        ],
        [
          'Photograph your hair from the front, the side and the back before the visit.',
          'Point out the parts you want to keep and the parts you want to change.',
          'Show the photos when you sit down, and say the plan in order.',
          'Ask for a check in the mirror before the cut is finished.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page before you plan the trip to {shop}.',
          'Choose a time that allows room for a full cut.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Plan the visit for a point when you are not in a rush.',
          'Keep a photo on your screen as a backup.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for in {place}.',
          'Decide which one matches the cut you have in mind.',
          'Say it in plain words when you sit down.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Describe the length you have now, and the cut you want.',
          'Plan the trip to {shop} once you have an answer.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip with a little room to spare.',
          'Think about the cut on the way, and keep the plan simple.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before you come in.',
          'Read about {svc:haircut} on its own page to see what a full cut covers.',
          'Plan the visit for a point when you have room for a big change.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Say that it has been a long gap, in plain words.',
          'Start with the plan, then the details.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'A big change is simple to start and hard to undo, so describe it with care.',
          'Show a photo, and say which part you like.',
          'Ask for a change at any point.',
        ],
        [
          'Remember that your hair may sit in a new way after a long break.',
          'Ask your barber what the length is doing.',
          'Describe the finish you want, and check it in the mirror.',
        ],
        [
          'Think about the next visit before you stand up from the chair.',
          'Ask what to watch for, and when a tidy would help.',
          'Note the answer, so the gap stays steady from now on.',
        ],
        [
          'Choose a cut that suits the way you live now.',
          'Mention your routine, your work and your style.',
          'Ask whether the cut fits your routine, your work and your style.',
        ],
        [
          'Remember that a gradual change is a fine request.',
          'Say that you want to see the shape take form over a few visits.',
          'Ask your barber how to plan the steps.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say after a long break?',
      variants: [
        [
          'Say that it has been a long gap between cuts.',
          'Describe the cut you want, and show a photo.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Start with the plan, such as a big change or a gradual one.',
          'Mention what bothers you about your hair now.',
          'Confirm the plan before the cutting starts.',
        ],
        [
          'Tell your barber if you want your old cut back or a new one.',
          'Bring a photo of whichever it is.',
          'Ask for a suggestion if you are unsure.',
        ],
        [
          'Describe how your hair sits now, and what you would like to change.',
          'Use plain words for length, such as short, medium or long.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'Mention your routine, such as a cap, a helmet or a simple style.',
          'Say how you want to style the cut at home.',
          'Ask what the cut needs from you.',
        ],
        [
          'Keep it simple, and say the things that matter to you.',
          'Show a photo, and point at the parts you mean.',
          'Ask for the details to be noted, so the next visit is easy.',
        ],
      ],
    },
    {
      q: 'Should you ask for a big change or a gradual one?',
      variants: [
        [
          'Think about how you want the finished cut to sit.',
          'If you are ready for a new shape, ask for a big change.',
          'If you want to adjust bit by bit, ask for a gradual plan.',
        ],
        [
          'If you ask for a big change, the new shape arrives in one visit.',
          'If you ask for a gradual change, you can watch the shape form and adjust as you go.',
          'Ask your barber which suits your hair.',
        ],
        [
          'If your hair has a lot of length, a big change is possible.',
          'Describe the shape you want, and show a photo.',
          'Ask your barber what the length allows.',
        ],
        [
          'If you are unsure, start with a moderate change.',
          'Look at it in the mirror, and ask for more if you want it.',
          'Note what you liked, and use it at the next visit.',
        ],
        [
          'Consider your routine and your events.',
          'If you ask for a big change, plan the visit with a little room for it to settle.',
          'Ask your barber how the cut looks as it settles.',
        ],
        [
          'Say what you picture, and ask your barber how to get there.',
          'Choose one visit or a few, to suit the plan.',
          'Confirm the steps before the cutting starts.',
        ],
      ],
    },
    {
      q: 'What should you bring to a return visit?',
      variants: [
        [
          'Bring a photo of the cut you want.',
          'Bring a photo of your hair as it sits now.',
          'Bring any question you have about the cut.',
        ],
        [
          'If you want your old cut back, bring a photo of it.',
          'If you want a change, bring a photo of the new cut.',
          'Bring both if you are unsure.',
        ],
        [
          'Bring a clear idea of the length you want for the sides, the back and the upper hair.',
          'Note how you style your hair now.',
          'Ask your barber what else would help next time.',
        ],
        [
          'Bring a note of the parts you like and the parts you want to change.',
          'Describe them in plain words when you sit down.',
          'Ask for the plan to be repeated back.',
        ],
        [
          'Think about your routine, and bring a note of it.',
          'Mention any cap, helmet or work rule that shapes the cut.',
          'Ask what suits it.',
        ],
        [
          'The short answer is a photo and a plan.',
          'Bring a photo of a cut you like.',
          'Plan the sides, the back and the upper hair, and bring any question to ask.',
        ],
      ],
    },
  ],
};

export default def;
