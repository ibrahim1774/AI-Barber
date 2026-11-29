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
          'Tell your new barber the story of your hair in short, because a new chair starts without any history.',
          'Say what you like about your current cut and what you want to change.',
          'Show a photo, and mention how you style your hair.',
          'Give the first cut a fair chance by saying what you need while it is under way.',
        ],
        [
          'Plan a first visit in a new chair, because a plan keeps it simple.',
          'Prepare a photo, a few notes and a question or a doubt.',
          'Plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'A first cut means a trial of how well you can talk about hair together.',
          'Describe the sides, the back and the upper hair in plain words.',
          'Ask questions, and listen to the answers.',
          'Look at the cut once it is done, from the front, the sides and the back.',
        ],
        [
          'If you are trying a new barber, begin with the cut you wore before.',
          'Say what you liked, and say what sat wrong.',
          'Describe the length you want in plain words, and add a photo if you can.',
        ],
        [
          'Before you sit down with a new barber, decide what a fair first cut looks like for you.',
          'Pick a few things to check at the end.',
          'Say them out loud at the start.',
        ],
        [
          'A new chair means a new conversation, and the first one sets the tone.',
          'Begin it with the cut you want, a photo and the way you style your hair.',
          'Keep it going with a question as the cut moves along.',
        ],
      ],
    },
    points: {
      h: 'What to say and ask',
      variants: [
        [
          'Say that you are new, so the details get a little more time.',
          'Describe your hair type in your own words, such as straight, wavy, curly or coarse.',
          'Mention any spot where the hair sits oddly.',
          'Tell your barber how you style your hair.',
        ],
        [
          'Show a photo of the cut you want.',
          'Show a photo of a cut you did not like, if you have one.',
          'Say what the difference is, in plain words.',
          'Ask which of them suits your hair type.',
        ],
        [
          'Ask what your barber suggests for your hair type.',
          'Ask how the shape changes as the hair changes length, in plain terms.',
          'Ask how to style the cut at home.',
          'Ask what to say next time to get the same cut.',
        ],
        [
          'Say the length for the sides, the back and the upper hair.',
          'Point to a spot on your head to show a length.',
          'Ask your barber to repeat the plan before the cutting starts.',
          'Say so early if the cut drifts from the plan.',
        ],
        [
          'Describe what a cut means to you when it works, such as an even shape or a clear neckline.',
          'Ask whether the plan matches that.',
          'Look at the cut in the mirror as it goes.',
          'Ask for a change while it is still simple.',
        ],
        [
          'Bring a note with the details you forget in the chair.',
          'Read it out at the start.',
          'Mention what you want to try, such as a new length.',
          'Keep the note for next time.',
        ],
      ],
    },
    steps: {
      h: 'How to handle the first visit',
      variants: [
        [
          'Save a photo of the cut you want, and note how you style your hair.',
          'Sit down and say that you are new.',
          'Describe the cut, and ask your barber to repeat the plan.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Say what you want to adjust, and ask what to say next time.',
        ],
        [
          'Write down what you liked about your previous cut.',
          'Write down what you would change.',
          'Show the note, and say it out loud.',
          'Ask your barber what suits your hair type.',
        ],
        [
          'Begin with a short chat about the cut before the cutting starts.',
          'Ask questions that matter to you, such as length and finish.',
          'Look at the work in the mirror as it goes.',
          'Look at the whole cut at the end, not a single part.',
        ],
        [
          'Plan the trip to {shop} in {place} with time to talk.',
          'Show the photo when you sit down.',
          'Describe the length for each part.',
          'Ask your barber to explain any term you do not know.',
          'Check the neckline and the edge around the ears at the end.',
        ],
        [
          'Think about what matters to you in a cut, such as the shape or the neckline.',
          'Tell your barber what that is.',
          'Look at that part of the cut first in the mirror.',
          'Ask for a change if it is off.',
        ],
        [
          'Arrive with a plan, and say it in a few short sentences.',
          'Ask what your barber suggests.',
          'Decide what to keep from the suggestion.',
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
          'Plan the trip to {shop} in {place} once the cut is chosen.',
        ],
        [
          'Use {phone} if you have a question for your new barber before the visit.',
          'Find the way to {shop} on the {link:location} page.',
          'Bring your photo and a note.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Check the {link:hours} page, then pick a time to go.',
          'Plan the trip with a little room to spare.',
        ],
        [
          'Read about {svc:fade} on its own page if you want that cut.',
          'Look for {shop} at {address}.',
          'Keep a photo ready on your device when you arrive.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
          'Read the {link:services} page to see what to ask for.',
          'Think about the cut you want on the way there.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Give a first cut a fair look: check the shape, the length and the neckline.',
          'Say what you see, in plain words.',
          'Ask for a small change if one part is off.',
        ],
        [
          'Remember that a new barber learns your hair on the first visit.',
          'Share details early, and add more as the cut goes on.',
          'Ask for the same cut next time if it suits you.',
        ],
        [
          'Think about the cut in the mirror, not in the first look alone.',
          'Check the sides and the back by turning your head.',
          'Ask for a hand mirror for the back.',
        ],
        [
          'Keep notes about what worked in this cut.',
          'Write down the words that got the shape you wanted.',
          'Use them on the next visit, wherever it is.',
        ],
        [
          'Decide on one thing you want to learn from the visit, such as which length suits you.',
          'Ask about it.',
          'Note the answer for later.',
        ],
        [
          'Speak up early if the cut is not what you pictured.',
          'Describe the gap between the plan and the mirror.',
          'Ask what can be adjusted before you stand up.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say to a new barber?',
      variants: [
        ['Say that you are new, and describe the cut you want.', 'Show a photo, and say the length for each part.', 'Mention how you style your hair.'],
        ['Start with what you liked about your previous cut.', 'Say what you would change.', 'Ask what your barber suggests for your hair type.'],
        ['A short story is enough: the cut, the length and the routine.', 'Tell it in a few plain sentences.', 'Ask for the plan to be repeated back.'],
        ['Begin with the cut you want.', 'Give the details about your hair type and the way it sits.', 'Ask questions as the cut goes on.'],
        ['Think of what you want, what you do not want and how you style it.', 'Say each in turn.', 'Confirm the plan before the cutting starts.'],
        ['Show a photo, then say the details.', 'Say which part of the photo you want.', 'Mention any difference in hair type.'],
      ],
    },
    {
      q: 'How do you judge a first cut fairly?',
      variants: [
        ['Look at the cut from the front, the sides and the back.', 'Check it against the plan you made.', 'Give it a fair look in the mirror before you decide.'],
        ['Check the cut against the photo you brought, in the mirror.', 'Check the length, the shape and the neckline.', 'Ask for a small change if one part differs.'],
        ['A first cut is a starting point, so judge it by the plan you made together.', 'Note what matches and what does not.', 'Use the notes on the next visit.'],
        ['Think about how the cut sits when you style it.', 'Ask how to style it at home.', 'Decide after you try it.'],
        ['Check the parts that matter to you, such as the sides or the neckline.', 'Say what you see.', 'Ask what can be adjusted.'],
        ['Give the cut a fair look, and ask about the parts you doubt.', 'Ask your barber to explain the choices behind it.', 'Say what you would like next time.'],
      ],
    },
    {
      q: 'What should you ask a new barber?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut yourself.', 'Ask what to say next time to get the same cut.'],
        ['Ask your barber to explain any term you do not know.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask how the shape changes as the hair changes length.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests, then check it against your photo.', 'Ask if any part needs a change before you stand up.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters to you.', 'Ask it before you sit down, so the answer shapes the plan.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

export default def;
