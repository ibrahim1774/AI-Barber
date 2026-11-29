// V2 guide topic `first-visit-in-place`: the MODEL topic for the writers (docs/guide-writer-brief.md). Check it with
//   npx tsx scripts/check-guide-topic.ts first-visit-in-place
// Why it reads like this: every sentence is advice for the reader, in an approved shape, with no claim about the shop beyond what a token resolves to. The six wordings of a block are
// six different ANGLES on the same job (not six rewrites of one text): different order, different lead sentence, different sentence shapes, different details.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'What to expect on a first visit',
    'Your first visit in {place}',
    'A first haircut visit in {place}',
    'How to plan a first haircut visit',
    'A first visit guide for {place}',
    'Planning a first visit to {shop}',
  ],
  blurbs: [
    'Learn what to plan before a first visit.',
    'Learn how to plan a first visit in {place}.',
    'Plan a first visit to {shop} in {place}.',
    'See what to plan before a first haircut.',
    'Read how to prepare for a first visit.',
    'Read what to say and what to bring on a first visit.',
  ],
  descriptions: [
    'Plan a first visit to {shop} in {place} with a photo of the cut you want and a clear idea of the length.',
    'Read a short guide to a first visit in {place}.',
    'Learn how to plan a first visit to {shop} in {place}.',
    'Read what to plan before a first visit in {place}.',
    'Plan a first haircut in {place} with a clear idea of the cut.',
    'Read what to say and what to bring on a first visit.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: starts from the cut
        [
          'Plan your first visit to {shop} in {place} with a photo of the cut you want.',
          'A first visit is simple when you know the cut you want.',
          'Start with the cut you want, then move on to the details.',
        ],
        // 1: starts from the unknown
        [
          'A first visit means a new chair, a new barber and a few questions you may not have thought about yet.',
          'Decide on the cut you want before you sit down.',
          'Think about the sides, the back and the length you want to keep, and note what you like about your current cut.',
          'Plan the trip to {shop} in {place} when the cut is settled.',
        ],
        // 2: a short definition, then the reader's part
        [
          'This page is a short guide to a first visit in {place}.',
          'A first visit is a conversation between you and your barber.',
          'Describe the cut you want, and ask your barber the questions you have.',
        ],
        // 3: starts from what to bring
        [
          'Bring a photo of the cut you like and a clear idea of the length.',
          'Note how you style your hair, and mention it when you sit down.',
          'These details are what a new barber needs to know first.',
          'Plan the trip to {shop} before the visit.',
        ],
        // 4: starts from the nerves
        [
          'Describe what you see in a photo or in the mirror, in plain words.',
          'Say what you would change, and ask your barber to explain the terms you do not know.',
          'Ask questions at any point, and say so early if something is not what you pictured.',
        ],
        // 5: starts from the place
        [
          'Choose a barber in {place} by reading the page, checking the details and planning ahead.',
          'Check the {link:hours} page and the {link:location} page before you set out.',
          'Decide on the cut you want, so the chair time goes to the details.',
        ],
      ],
    },
    points: {
      h: 'Things to say and bring',
      variants: [
        // 0: what to say
        [
          'Say how short you want the sides and the back.',
          'Tell your barber which cut you want and how you style your hair.',
          'Mention any spot where the hair sits oddly.',
          'Confirm the plan with your barber before the cutting starts.',
        ],
        // 1: photos
        [
          'Bring a photo of the cut you have in mind.',
          'Show a photo if you can, and say which part of it you like.',
          'Point out any part of the photo that does not suit your hair type.',
          'Keep another photo ready in case you want to show a different angle.',
        ],
        // 2: ask the barber
        [
          'Ask your barber to explain any term you do not know.',
          'Ask which length your barber suggests for your hair type.',
          'Ask how to care for the cut at home.',
          'Ask for a change before you stand up if something needs adjusting.',
        ],
        // 3: before you sit down
        [
          'Decide on the length for the sides, the back and the upper hair.',
          'Think about the neckline and the finish around the ears.',
          'Wear a collar that sits low, so the neck stays clear for the cut.',
          'Choose a cut that suits your hair type, and ask for advice if you are unsure.',
        ],
        // 4: during the cut
        [
          'Speak up during the cut if something is not what you pictured.',
          'Sit still around the ears and the neckline.',
          'Say if the plan changes, so the cut still matches what you want.',
          'Ask questions at any point.',
        ],
        // 5: at the end
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Ask about any part you want to adjust before you stand up.',
          'Ask how to style the cut yourself.',
          'Say if you want the same cut next time, and ask for the details to be noted.',
        ],
      ],
    },
    steps: {
      h: 'How the visit goes',
      variants: [
        [
          'Choose the cut you want before you set out.',
          'Check the {link:hours} page, then pick a time that suits you.',
          'Find the way to {shop} on the {link:location} page.',
          'Sit down and describe the cut you have in mind.',
          'Look at the cut in the mirror and say what to adjust.',
        ],
        [
          'Save a photo of the cut where you can find it.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Tell your barber that this is your first visit.',
          'Show the photo and describe the length you want.',
          'Confirm the plan before the cutting starts.',
        ],
        [
          'Think about how you style your hair, and note it down.',
          'Plan the trip to {shop} in {place} with a little room to spare.',
          'Take a seat and explain the cut, one part at a time.',
          'Check the cut in the mirror as the work goes on.',
        ],
        [
          'Pick the cut, then write down the details you want to mention.',
          'Look at the {link:location} page for the way to {shop}.',
          'Tell your barber what you like about your current cut.',
          'Ask questions while the cut is under way.',
          'Ask how to care for the cut before you stand up.',
        ],
        [
          'Start with the sides and the back, and decide how short you want them.',
          'Decide how much length to keep for the upper hair.',
          'Choose the finish for the neckline and around the ears.',
          'Bring those choices to the chair and say them in that order.',
        ],
        [
          'Arrive with the cut in mind and a photo if you have one.',
          'Describe the cut in your own words before your barber starts.',
          'Look at the sides and the back in the mirror when the cut is done.',
          'Say what you would like to change, and ask for the same cut next time if the cut suits you.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Plan the trip to {shop} in {place} before the visit.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Choose the cut, then plan the trip.',
        ],
        [
          'Look at the {link:hours} page before you choose a time.',
          'Use {phone} if you have a question about the visit.',
          'Plan the trip to {shop} in {place} with a little room to spare.',
        ],
        [
          'Check the {link:location} page, then plan the trip.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Think about the visit before you set out.',
        ],
        [
          'Read the {link:contact} page if you have a question before the visit.',
          'Look for {shop} at {address}.',
          'Plan the way there, so the visit starts without a rush.',
        ],
        [
          'Read about {svc:fade} on its own page if you want that cut.',
          'Look at the {link:hours} page, then plan the trip to {shop}.',
          'Keep the {link:location} page handy for the way there.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep the plan simple and speak up during the cut.',
          'Confirm the plan with your barber before the cutting starts.',
          'Ask how to care for the cut at home.',
        ],
        [
          'Decide on the cut you want before you sit down.',
          'Say how short you want the sides and the back.',
          'A first visit is also a chance to ask questions.',
        ],
        [
          'Show a photo if you can, and say which part of it you like.',
          'Tell your barber how you style your hair.',
          'Ask for a change at any point if something is not right.',
        ],
        [
          'Bring a photo of the cut you have in mind.',
          'Use plain words for length, such as short, medium or long.',
          'Ask your barber to explain any term you do not know.',
        ],
        [
          'Think of the first visit as the start of a routine.',
          'Say if you want the same cut next time, and ask for the details to be noted.',
          'Ask which length suits your hair type before you decide.',
        ],
        [
          'Describe the cut in a few plain sentences.',
          'Mention the sides, the back, the upper hair and the neckline.',
          'Speak up early, because small changes are simple to make at the start.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you bring to a first visit?',
      variants: [
        ['Bring a photo of the cut you have in mind.', 'Bring a clear idea of the length for the sides, the back and the upper hair.', 'Bring a note about how you style your hair.'],
        ['A photo is a useful thing to bring, because it shows the shape and the length at a glance.', 'If you have no photo, describe the cut in plain words.', 'Describe what you like about your current cut.'],
        ['Bring yourself and a clear idea of the cut.', 'Note the finish you want around the neckline.', 'Bring any question you want to ask.'],
        ['Think about the cut, the length and your styling routine.', 'Bring a photo that shows the cut, and say which part of it you like.', 'Keep another photo ready for a different angle.'],
        ['Start with a photo of a cut you like.', 'Describe the length you want in a few words.', 'Ask your barber what else would help for next time.'],
        ['The short answer is a photo and a plan.', 'Bring a photo of a cut you like.', 'Plan the sides, the back and the upper hair, and bring any question to ask.'],
      ],
    },
    {
      q: 'How should you describe the cut you want?',
      variants: [
        ['Describe the sides, the back and the upper hair, one at a time.', 'Use plain words for length, such as short, medium or long.', 'Say how you want the neckline finished.'],
        ['Start with a photo, then add words.', 'Say which part of the photo you like and which part you would change.', 'Ask your barber to repeat the plan back to you.'],
        ['Say what you like about your current cut.', 'Say what you would change, and why.', 'Ask your barber to explain any term you do not know.'],
        ['The clearest description is short and specific.', 'Say the length for each part, and mention how you style your hair.', 'Confirm the plan before the cutting starts.'],
        ['Show the length with your fingers if that helps.', 'Point to the part of the photo you mean.', 'Say so early if the cut is going somewhere you did not expect.'],
        ['Use the mirror to describe what you see.', 'Say what you want to keep and what you want to change.', 'Check the sides and the back at the end, and ask for any adjustment.'],
      ],
    },
    {
      q: 'What should you ask on a first visit?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut yourself.', 'Ask how to care for the cut at home.'],
        ['Ask your barber to explain any term you do not know.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask what to say next time to get the same cut.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests for your hair type, then check it against the photo you brought.', 'Ask if any part of the cut needs a change before you stand up.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters to you.', 'Ask it before you sit down, so the answer shapes the plan.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

export default def;
