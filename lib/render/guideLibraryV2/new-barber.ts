// V2 guide topic `new-barber`: trying a new barber: what to say, what to ask, how to judge the first cut fairly.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Trying a new barber',
    'Seeing a new barber in {place}',
    'Your first cut with a new barber',
    'How to start with a new barber at {shop}',
    'A guide to a new barber in {place}',
    'How to judge a first cut fairly',
  ],
  blurbs: [
    'Read ideas for a first visit with a new barber.',
    'Learn what to say to a new barber in {place}.',
    'See how to judge a first cut fairly.',
    'Read what to ask when you sit down at {shop}.',
    'Plan a first visit with a new barber.',
    'Learn how to start a new routine in {place}.',
  ],
  descriptions: [
    'Read ideas for a first visit with a new barber: what to say, what to ask and how to judge the cut fairly.',
    'Read what to say to a new barber at {shop} in {place}, and what to look at once the cut is done.',
    'Learn how to explain your cut to a new barber, and how to judge a first cut with a fair eye.',
    'Read a short guide to sitting down with a new barber in {place}, with questions to ask and photos to bring.',
    'See what a new barber needs to know about your hair, and what to check before you stand up.',
    'Plan a first cut with a new barber at {shop}: the photo, the notes and the questions.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A new barber starts with no history of your hair, so tell the story in a few short lines.',
          'Say what you like about your current cut and what you want to change.',
          'Show a photo, and mention how you style your hair.',
          'Speak up as the cut goes on, and the first one has a fair chance of going well.',
        ],
        [
          'A first visit in a new chair goes smoother with a plan.',
          'Bring a photo, a few notes and any question or doubt you have.',
          'Plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'A first cut is partly a test of how well the two of you talk about hair.',
          'Describe the sides, the back and the top in plain words.',
          'Ask questions, and listen to the answers.',
          'When it is done, look at the cut from the front, the sides and the back.',
        ],
        [
          'If you are trying a new barber, start with the cut you wore before.',
          'Say what you liked, and say what never sat right.',
          'Describe the length you want in plain words, and add a photo if you can.',
        ],
        [
          'Before you sit down with someone new, decide what a fair first cut looks like to you.',
          'Pick two or three things to check at the end.',
          'Say them out loud at the start, so your barber knows what matters.',
        ],
        [
          'A new chair means a new conversation, and the first few minutes set the tone.',
          'Open with the cut you want, a photo and the way you style your hair.',
          'Keep it going with a question or two while the cut takes shape.',
        ],
      ],
    },
    points: {
      h: 'What to say and ask',
      variants: [
        [
          'Say that you are new, so your barber knows to take a little more time.',
          'Describe your hair type in your own words, whether it is straight, wavy, curly or coarse.',
          'Mention any spot where the hair sits oddly.',
          'Tell your barber how you style your hair.',
        ],
        [
          'Show a photo of the cut you want.',
          'If you have a photo of a cut you did not like, show that too.',
          'Say what the difference is, in plain words.',
          'Ask which of the two suits your hair type better.',
        ],
        [
          'Ask what your barber suggests for your hair type.',
          'Ask how the shape will change as the hair grows out.',
          'Ask how to style the cut at home.',
          'Before you leave, ask what to say next time to get the same cut.',
        ],
        [
          'Say how short you want the sides, the back and the top.',
          'If words are hard, point to a spot on your head to show a length.',
          'Ask your barber to repeat the plan before the cutting starts.',
          'If the cut drifts from the plan, say so early.',
        ],
        [
          'Think about what a good cut means to you, like an even shape or a clean neckline.',
          'Ask whether the plan fits that.',
          'Watch the cut in the mirror as it goes.',
          'If you want a change, ask while it is still easy to make.',
        ],
        [
          'Bring a note with the details you tend to forget in the chair.',
          'Read it out at the start.',
          'Mention anything you want to try, like a shorter top.',
          'Keep the note for next time.',
        ],
      ],
    },
    steps: {
      h: 'How to handle the first visit',
      variants: [
        [
          'Save a photo of the cut you want, and make a note of how you style your hair.',
          'Sit down and say that you are new.',
          'Describe the cut, and ask your barber to repeat the plan.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Say what you want to adjust, and ask what to say next time.',
        ],
        [
          'Write down what you liked about your last cut.',
          'Write down what you would change.',
          'Read the note out when you sit down.',
          'Ask your barber what suits your hair type.',
        ],
        [
          'Have a short chat about the cut before the cutting starts.',
          'Ask the questions that matter to you, like how short to go and how to finish the edges.',
          'Watch the work in the mirror as it goes.',
          'At the end, look at the whole cut, not just one part.',
        ],
        [
          'Plan the trip to {shop} in {place} with a little time to talk.',
          'Show the photo when you sit down.',
          'Describe the length you want for each part.',
          'If a term is new to you, ask your barber to explain it.',
          'At the end, check the neckline and the edge around the ears.',
        ],
        [
          'Think about what matters most to you in a cut, like the shape or the neckline.',
          'Tell your barber what that is.',
          'In the mirror, check that part of the cut first.',
          'If it is off, ask for a change.',
        ],
        [
          'Arrive with a plan, and say it in a few short sentences.',
          'Ask what your barber suggests.',
          'Decide which parts of the suggestion to keep.',
          'Confirm the new plan before the cutting starts.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Save your photo and your notes before you go.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
        ],
        [
          'If you have a question for your new barber, use {phone} before the visit.',
          'The {link:location} page shows the way to {shop}.',
          'Bring your photo and a note.',
        ],
        [
          'If you want to ask something before you arrive, read the {link:contact} page.',
          'Check the {link:hours} page, then pick a time to go.',
          'Leave a little room to spare.',
        ],
        [
          'If you want that cut, read about {svc:fade} on its own page.',
          'Look for {shop} at {address}.',
          'Keep a photo ready on your phone when you arrive.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'Read the {link:services} page to see what to ask for.',
          'Use the trip to think about the cut you want.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Give a first cut a fair look: check the shape, the length and the neckline.',
          'Say what you see, in plain words.',
          'If one part is off, ask for a small change.',
        ],
        [
          'A new barber is still learning your hair on the first visit.',
          'Share details early, and add more as the cut goes on.',
          'If the cut suits you, ask for the same one next time.',
        ],
        [
          'Judge the cut in the mirror, not on the first glance.',
          'Turn your head to check the sides and the back.',
          'Ask for a hand mirror to see the back.',
        ],
        [
          'Keep notes on what worked in this cut.',
          'Write down the words that got you the shape you wanted.',
          'Use them on your next visit, wherever it is.',
        ],
        [
          'Pick one thing you want to learn from the visit, like which length suits you.',
          'Ask about it.',
          'Write down the answer for later.',
        ],
        [
          'If the cut is not what you pictured, speak up early.',
          'Describe the gap between the plan and what you see in the mirror.',
          'Ask what can still be adjusted before you stand up.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say to a new barber?',
      variants: [
        ['Say that you are new, and describe the cut you want.', 'Show a photo, and say the length for each part.', 'Mention how you style your hair.'],
        ['Start with what you liked about your last cut.', 'Say what you would change.', 'Ask what your barber suggests for your hair type.'],
        ['A short story is enough: the cut, the length and your routine.', 'Tell it in a few plain sentences.', 'Ask for the plan to be repeated back.'],
        ['Begin with the cut you want.', 'Add a few details about your hair type and the way it sits.', 'Ask questions as the cut goes on.'],
        ['Think about what you want, what you do not want and how you style it.', 'Say each one in turn.', 'Confirm the plan before the cutting starts.'],
        ['Show a photo, then add the details.', 'Say which part of the photo you want.', 'If your hair is different from the one in the photo, mention that.'],
      ],
    },
    {
      q: 'How do you judge a first cut fairly?',
      variants: [
        ['Look at the cut from the front, the sides and the back.', 'Check it against the plan you made.', 'Take a fair look in the mirror before you decide.'],
        ['Check the cut against the photo you brought.', 'Look at the length, the shape and the neckline.', 'If one part differs, ask for a small change.'],
        ['A first cut is a starting point, so judge it by the plan you made together.', 'Note what matches and what does not.', 'Use those notes on the next visit.'],
        ['Think about how the cut sits when you style it.', 'Ask how to style it at home.', 'Decide after you try it.'],
        ['Check the parts that matter most to you, like the sides or the neckline.', 'Say what you see.', 'Ask what can be adjusted.'],
        ['Take a fair look, and ask about the parts you doubt.', 'Ask your barber to explain the choices behind the cut.', 'Say what you would like next time.'],
      ],
    },
    {
      q: 'What should you ask a new barber?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut yourself.', 'Ask what to say next time to get the same cut.'],
        ['If a term is new to you, ask your barber to explain it.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask how the shape changes as it grows out.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests, then check it against your photo.', 'Ask if any part needs a change before you stand up.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters most to you.', 'Ask it before you sit down, so the answer shapes the plan.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

export default def;
