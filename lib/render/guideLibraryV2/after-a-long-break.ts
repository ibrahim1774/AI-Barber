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
          'Plenty of people come back after a long break, and barbers see it all the time.',
          'Tell your barber it has been a while, and describe the shape you want.',
          'Start from where your hair is now, not from where it was.',
        ],
        [
          'After a long break, your hair has a lot of length to work with.',
          'That gives you room to try a new shape, so think about what you want to keep and what you are ready to change.',
          'Once you have an idea, plan the trip to {shop} in {place}.',
          'It also helps to look at your hair in the mirror before you go.',
        ],
        [
          'If your hair has changed a lot since your last cut, a photo says more than words.',
          'Bring one of the cut you want and one of your hair as it sits now.',
          'Show both, and ask your barber what is possible.',
        ],
        [
          'Before you sit down, decide whether you want your old cut back or something new.',
          'Say so early, because the plan is different for each.',
          'Ask your barber to run through the plan before the cutting starts.',
        ],
        [
          'Treat the first visit after a long break as a fresh start for your cut.',
          'Say what bothers you about your hair right now.',
          'Then say what you would like instead, in plain words.',
        ],
        [
          'A return visit is a good time to rethink the whole cut.',
          'Look in the mirror and note which parts you like and which you want to change.',
          'Bring that list and talk it through in the chair.',
        ],
      ],
    },
    points: {
      h: 'What to say and decide',
      variants: [
        [
          'Say it has been a long gap, then keep the rest in plain words.',
          'Describe the cut you had before, and say whether you want it back.',
          'Mention anything that has changed, like the length or the way it sits.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Bring a photo of the cut you want.',
          'Bring another of your hair as it sits now, from the front and the back.',
          'Point at the parts of the photo you want to copy.',
          'Say which parts you would rather skip.',
        ],
        [
          'Decide how much length you want to keep.',
          'Choose between one big change now or a gradual change over a few visits.',
          'Ask your barber which plan suits your hair and the cut you have in mind.',
          'If you want to keep the top long while the sides come in, say so.',
        ],
        [
          'Your hair may sit differently than it used to, so look at it with fresh eyes.',
          'Point out any spot where it falls in a new way.',
          'Ask your barber what the extra length is doing and how to work with it.',
        ],
        [
          'Start with the outline, like the neckline and the edges around the ears.',
          'Pick the length for the sides and the back next.',
          'Leave the top until last, once you can see the new outline in the mirror.',
          'If you would like to take it step by step, say that too.',
        ],
        [
          'Tell your barber how you plan to style your hair now.',
          'Ask what the cut needs from you at home.',
          'Ask when to book the next visit and what signs to watch for.',
          'Write the answers down, so the next visit is easy.',
        ],
      ],
    },
    steps: {
      h: 'How a return visit goes',
      variants: [
        [
          'Pick a photo of the cut you want.',
          'Tell your barber it has been a long gap between cuts.',
          'Describe the sides, the back and the top, one at a time.',
          'Go over the plan together before the cutting starts.',
        ],
        [
          'Sit down and take a look at your hair in the mirror.',
          'Say what you like and what you want to change.',
          'Ask your barber what shape would suit your hair.',
          'Watch the cut in the mirror as it takes shape.',
        ],
        [
          'Decide whether you want a big change or a gradual one.',
          'Say so before the first cut.',
          'Look at the length in the mirror after the first stage.',
          'Ask for a change if it is not what you pictured.',
        ],
        [
          'If you want your old cut back, show a photo of how it used to look.',
          'If you want something different now, show a photo of that one.',
          'Ask your barber how to get from one to the other.',
          'Ask questions as the cut goes on.',
        ],
        [
          'The outline around the ears and the neckline usually comes first.',
          'After that, a barber works on the sides and the back.',
          'The top is often last, once the rest is set.',
          'Look at the whole shape before you stand up, and ask for any change.',
        ],
        [
          'Take photos of your hair from the front, the side and the back before you go.',
          'Point out what you want to keep and what you want to change.',
          'Show the photos when you sit down and give the plan in order.',
          'Ask for a look in the mirror before the cut is finished.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page before you plan the trip to {shop}.',
          'Pick a time that leaves room for a full cut.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Go on a day when you are not in a rush.',
          'Keep a photo on your phone as a backup.',
        ],
        [
          'Read the {link:services} page to see what you can ask for in {place}.',
          'Decide which one is closest to the cut you have in mind.',
          'Say it in plain words when you sit down.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Describe the length you have now and the cut you want.',
          'Plan the trip to {shop} once you have an answer.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Leave a little time to spare.',
          'Think about the cut on the way, and keep the plan simple.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you come in.',
          'Read about {svc:haircut} on its own page to see what a full cut covers.',
          'Go when you have room for a big change.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Say plainly that it has been a long gap.',
          'Start with the plan, then fill in the details.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'A big change is easy to start and hard to undo, so describe it with care.',
          'Show a photo and say which part you like.',
          'You can ask for a change at any point.',
        ],
        [
          'Your hair may sit differently after a long break.',
          'Ask your barber what the length is doing.',
          'Describe the finish you want and check it in the mirror.',
        ],
        [
          'Think about the next visit before you stand up from the chair.',
          'Ask what to watch for and when a quick edge-up would help.',
          'Write the answer down, so you do not wait so long next time.',
        ],
        [
          'Pick a cut that fits the way you live now.',
          'Mention your routine, your work and your style.',
          'Ask whether the cut suits all three.',
        ],
        [
          'A gradual change is a fine request.',
          'Say you would like to see the shape come together over a few visits.',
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
          'Say it has been a long gap between cuts.',
          'Describe the cut you want and show a photo.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Start with the plan, a big change or a gradual one.',
          'Mention what bothers you about your hair right now.',
          'Go over the plan before the cutting starts.',
        ],
        [
          'Tell your barber if you want your old cut back or something new.',
          'Bring a photo of whichever it is.',
          'If you are unsure, ask for a suggestion.',
        ],
        [
          'Describe how your hair sits now and what you would like to change.',
          'Use plain words for length, like short, medium or long.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'Mention your routine, like a cap, a helmet or a simple style.',
          'Say how you want to style the cut at home.',
          'Ask what the cut needs from you.',
        ],
        [
          'Keep it simple and say the things that matter most to you.',
          'Show a photo and point at the parts you mean.',
          'Ask your barber to note the details, so the next visit is easy.',
        ],
      ],
    },
    {
      q: 'Should you ask for a big change or a gradual one?',
      variants: [
        [
          'Think about how you want the finished cut to sit.',
          'If you are ready for a new shape, ask for a big change.',
          'If you would rather adjust bit by bit, ask for a gradual plan.',
        ],
        [
          'A big change gets you the new shape in one visit.',
          'A gradual change lets you watch the shape form and adjust as you go.',
          'Ask your barber which one suits your hair.',
        ],
        [
          'If your hair has a lot of length, a big change is usually possible.',
          'Describe the shape you want and show a photo.',
          'Ask your barber what the length allows.',
        ],
        [
          'If you are unsure, start with a moderate change.',
          'Look at it in the mirror and ask for more if you want it.',
          'Remember what you liked, and use it next time.',
        ],
        [
          'Think about your routine and any events coming up.',
          'After a big change, it helps to leave a little time for the cut to settle.',
          'Ask your barber how the cut looks as it settles.',
        ],
        [
          'Say what you picture and ask your barber how to get there.',
          'Decide whether it takes one visit or a few.',
          'Go over the steps before the cutting starts.',
        ],
      ],
    },
    {
      q: 'What should you bring to a return visit?',
      variants: [
        [
          'Bring a photo of the cut you want.',
          'Bring another of your hair as it sits now.',
          'Bring any question you have about the cut.',
        ],
        [
          'If you want your old cut back, bring a photo of it.',
          'If you want a change, bring a photo of the new cut.',
          'Bring both if you are unsure.',
        ],
        [
          'Bring a clear idea of the length you want on the sides, the back and the top.',
          'Make a note of how you style your hair now.',
          'Ask your barber what else would help next time.',
        ],
        [
          'Bring a short note of what you like and what you want to change.',
          'Say it in plain words when you sit down.',
          'Ask for the plan to be repeated back.',
        ],
        [
          'Think about your routine and bring a note of it.',
          'Mention any cap, helmet or work rule that shapes the cut.',
          'Ask what suits it.',
        ],
        [
          'The short answer is a photo and a plan.',
          'Bring a photo of a cut you like.',
          'Think through the sides, the back and the top, and bring any question you want to ask.',
        ],
      ],
    },
  ],
};

export default def;
