// V2 guide topic `first-visit-in-place`: the MODEL topic for the writers (docs/guide-writer-brief.md). Check it with
//   npx tsx scripts/check-guide-topic.ts first-visit-in-place
// Why it reads like this: a friendly barber talking to a new customer. Every sentence is advice, with no claim about the shop beyond what a token resolves to. The six wordings of a
// block are six different ANGLES on the same job (not six rewrites of one text): a different first idea, a different order, different sentence shapes, different details.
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
          'A first visit is simple when you know what you are after.',
          'Start with the cut, then sort out the details: how short on the sides, how much to keep on top, and how you like to style it.',
        ],
        // 1: starts from the unknown
        [
          'A first visit means a new chair, a new barber and a few questions you might not have thought about yet.',
          'Decide on the cut before you sit down, and think about what you like and do not like about your current one.',
          'Then plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        // 2: a short chat
        [
          'This page is a short guide to a first visit in {place}.',
          'A haircut is a conversation between you and your barber, and most of the work happens in the first minute.',
          'Describe the cut you want, mention anything that bothers you about your hair, and ask whatever comes to mind.',
        ],
        // 3: starts from what to bring
        [
          'Bring a photo of a cut you like and a rough idea of the length.',
          'Add a note about how you style your hair, and mention it when you sit down.',
          'Those details tell a new barber where to start, and the rest is easy to sort out in the chair.',
          'Plan the trip to {shop} before the visit.',
        ],
        // 4: starts from the nerves
        [
          'Nobody expects you to know the names of every cut.',
          'Describe what you see in a photo or in the mirror, in plain words, and say what you would change.',
          'If a term is new to you, ask your barber to explain it, and speak up early if the cut is heading somewhere you did not expect.',
        ],
        // 5: starts from the place
        [
          'Choosing a barber in {place} is easier when you read the page, check the details and plan ahead.',
          'Look at the {link:hours} page and the {link:location} page before you set out.',
          'Then decide on the cut, so the time in the chair goes on the details instead of the basics.',
        ],
      ],
    },
    points: {
      h: 'Things to say and bring',
      variants: [
        // 0: what to say
        [
          'Say how short you want the sides and the back.',
          'Tell your barber what you want to keep on top, and how you style it.',
          'Mention any spot where the hair sits oddly, like a cowlick or a double crown.',
          'Confirm the plan before the cutting starts.',
        ],
        // 1: photos
        [
          'Bring a photo of the cut you have in mind.',
          'Point out the part of the photo you like, and the part you do not.',
          'Keep a second photo ready in case you want to show another angle.',
          'Remember that hair is different from head to head, so treat a photo as a starting point.',
        ],
        // 2: ask the barber
        [
          'Ask your barber to explain any term you do not know.',
          'Ask which length suits your hair type, and why.',
          'Ask how to style the cut at home.',
          'Before you stand up, ask for any change you want.',
        ],
        // 3: before you sit down
        [
          'Decide how much to take off the sides, the back and the top.',
          'Think about the neckline and the finish around the ears.',
          'Wear a collar that sits low, so the neck stays clear for the cut.',
          'If you are not sure about a style, say so and ask for advice.',
        ],
        // 4: during the cut
        [
          'Speak up during the cut if something is not what you pictured.',
          'Sit still around the ears and the neckline.',
          'If your plans change halfway, say so, and your barber can adjust the rest of the cut.',
          'Ask questions at any point.',
        ],
        // 5: at the end
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Ask about anything you want adjusted before you stand up.',
          'Ask how to style it yourself, and what to say next time to get the same cut.',
          'If you like it, say so, and a barber will often note the details for your next visit.',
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
          'Think about how you style your hair, and make a note of it.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
          'Take a seat and explain the cut, one part at a time.',
          'Keep an eye on the mirror as the cut takes shape, and speak up if you want a change.',
        ],
        [
          'Pick the cut, then jot down the details you want to mention.',
          'Look at the {link:location} page for the way to {shop}.',
          'Tell your barber what you like about your current cut and what bugs you about it.',
          'Ask questions while the cut is under way.',
          'Ask how to look after the cut before you stand up.',
        ],
        [
          'Start with the sides and the back, and decide how short to go.',
          'Move on to the top, and decide how much length to keep.',
          'Choose the finish for the neckline and around the ears.',
          'Bring those choices to the chair and say them in that order.',
        ],
        [
          'Arrive with the cut in mind and a photo if you have one.',
          'Describe the cut in your own words before your barber starts.',
          'When the cut is done, look at the sides and the back in the mirror.',
          'Say what you would change, and ask for the same cut next time if you like it.',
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
          'Choose the cut first, then plan the trip.',
        ],
        [
          'Look at the {link:hours} page before you choose a time.',
          'Use {phone} if you have a question about the visit.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Check the {link:location} page, then plan the trip.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Think about the whole visit before you set out, from the way there to the cut you want.',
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
          'Decide on the cut before you sit down.',
          'Say how short you want the sides and the back.',
          'A first visit is also a chance to ask questions, so use it.',
        ],
        [
          'Show a photo if you can, and say which part of it you like.',
          'Tell your barber how you style your hair.',
          'Ask for a change at any point if something is not right.',
        ],
        [
          'Bring a photo of the cut you have in mind.',
          'Plain words for length work fine: short, medium or long.',
          'Ask your barber to explain any term you do not know.',
        ],
        [
          'Think of the first visit as the start of a routine.',
          'Say if you want the same cut next time, and ask for the details to be noted.',
          'Ask which length suits your hair type before you decide.',
        ],
        [
          'Be ready to describe the cut in a few plain sentences.',
          'Mention the sides, the back, the top and the neckline.',
          'Speak up early, because small changes are easy to make at the start.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you bring to a first visit?',
      variants: [
        ['Bring a photo of the cut you have in mind.', 'Bring a clear idea of the length for the sides, the back and the top.', 'Bring a note about how you style your hair.'],
        ['A photo is the most useful thing to bring, because it shows the shape and the length at a glance.', 'If you have no photo, describe the cut in plain words.', 'Add what you like about your current cut.'],
        ['Bring yourself and a clear idea of the cut.', 'A photo helps, and so does a short note about the finish you want around the neckline.', 'Bring any question you want to ask.'],
        ['Think about the cut, the length and your styling routine.', 'Bring a photo that shows the cut, and say which part of it you like.', 'Keep another photo ready for a different angle.'],
        ['Start with a photo of a cut you like.', 'Add a few words about the length you want.', 'Ask your barber what else would help next time.'],
        ['The short answer is a photo and a plan.', 'The photo shows the cut, and the plan covers the sides, the back and the top.', 'Anything else you want to ask can wait until you sit down.'],
      ],
    },
    {
      q: 'How should you describe the cut you want?',
      variants: [
        ['Describe the sides, the back and the top, one at a time.', 'Use plain words for length, such as short, medium or long.', 'Say how you want the neckline finished.'],
        ['Start with a photo, then add words.', 'Say which part of the photo you like and which part you would change.', 'Ask your barber to repeat the plan back to you.'],
        ['Say what you like about your current cut.', 'Say what you would change, and why.', 'Ask your barber to explain any term you do not know.'],
        ['The clearest description is short and specific.', 'Name the length for each part, and mention how you style your hair.', 'Confirm the plan before the cutting starts.'],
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
