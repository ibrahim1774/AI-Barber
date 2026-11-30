// V2 guide topic `haircut-tutorial-asking`: a step-by-step tutorial for asking for a haircut (prepare, describe, confirm, check, adjust).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to ask for a haircut, step by step',
    'A step-by-step way to ask for a cut in {place}',
    'Ask for a haircut at {shop}: a tutorial',
    'Tutorial: from photo to finished cut',
    'Your steps for asking for a haircut',
    'Ask for a haircut in {place} with a plan',
  ],
  blurbs: [
    'Learn a simple routine for asking for a haircut.',
    'Learn these steps for asking for a haircut in {place}.',
    'Read a tutorial on asking for a cut at {shop}.',
    'Learn to prepare, describe, confirm, check and adjust.',
    'See how to go from a photo to a clear request.',
    'Use a short routine before and during your next haircut.',
  ],
  descriptions: [
    'Read a step-by-step tutorial for asking for a haircut: prepare, describe, confirm, check and adjust.',
    'Read a tutorial for asking for a haircut at {shop} in {place}, from the photo to the look in the mirror.',
    'Learn the steps for asking for a cut in {place}, from the plan you make at home to the last small change.',
    'Read a short routine for asking for a haircut: what to prepare, what to say and what to check.',
    'Read these steps before you sit down at {shop}, and ask for the haircut you have in mind.',
    'Use this tutorial to turn a photo and a few notes into a clear request for a haircut.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'Asking for a haircut comes down to a few steps, and they are easy to learn.',
          'Prepare the request at home, describe it in the chair, agree the plan, then look at the cut and adjust it.',
          'Follow that order, and the time in the chair goes on the details.',
        ],
        [
          'Plenty of people sit down and forget what they meant to say.',
          'Read the steps below before you go, and keep them in mind while you are in the chair.',
          'Use the same order every visit, and asking soon becomes a habit.',
        ],
        [
          'Asking well is mostly small actions: a photo, a few notes, a plain request and a look in the mirror.',
          'Do the thinking at home, where you are not staring at the chair.',
          'Do the describing and the checking in the chair, with the mirror in front of you.',
          'Plan the visit to {shop} in {place} around those steps.',
        ],
        [
          'Begin with the finished cut in your head, or a photo of it.',
          'Work backwards from there to the length at the sides, the back and the top.',
          'Say those details in the chair, and agree them before the cutting starts.',
        ],
        [
          'This tutorial follows one visit in order, from the front door to the mirror.',
          'Each step is short and has a single job.',
          'Read the steps once, then use them as a checklist at {shop}.',
        ],
        [
          'Before you ask for a cut, decide what the finished cut should look like to you.',
          'Write that down in a few plain words, and add a photo if you can.',
          'The steps below turn that note into a clear request.',
        ],
      ],
    },
    points: {
      h: 'Habits that help',
      variants: [
        [
          'Talk about one part of the cut at a time.',
          'Ask a question whenever a word is new to you.',
          'Point to the mirror when you describe a spot.',
          'Say the plan in your own words before the cutting starts.',
        ],
        [
          'Keep the photo on your phone while you sit in the chair.',
          'Write the length for each part next to the photo.',
          'If the words will not come, show the note.',
          'After the cut, hold the photo up next to the mirror and compare.',
        ],
        [
          'Think about the finish before you sit down.',
          'Decide whether you want the neckline rounded or straight.',
          'Say how you style your hair, and ask if the cut suits that routine.',
          'If you like the shape, ask for the same cut next time.',
        ],
        [
          'Speak up early, because a change is easy at the start.',
          'Say what you see in the mirror, in plain words.',
          'Ask for one small change and keep the rest of the plan.',
          'Make a note of what worked, and tell your barber before you stand up.',
        ],
        [
          'Words like normal or usual mean different things to different people, so skip them.',
          'Use a reference instead, such as a photo or your fingers against your head.',
          'Describe the sides, the back and the top one at a time.',
          'Start with the part of the cut you care about most.',
        ],
        [
          'Bring the photo, the note and a question.',
          'Wear a collar that sits low, so the neckline is easy to see.',
          'Get there a little early, so you can talk about the cut without a rush.',
          'Stay in the chair until the shape matches your plan.',
        ],
      ],
    },
    steps: {
      h: 'The steps',
      variants: [
        [
          'Prepare by saving a photo of the cut you want, and write down the length for the sides, the back and the top.',
          'Describe the cut when you sit down: say what you want and show the photo.',
          'Agree the plan by asking your barber to say it back in their own words.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Say which part to adjust, and ask for the same cut next time if you like it.',
        ],
        [
          'Prepare by looking at your current cut in the mirror at home.',
          'Note what you want to keep, then note what you want to change.',
          'In the chair, describe both, starting with the sides.',
          'Agree the plan before the cutting starts, and look at the cut when it is done.',
          'If something is off, say so before you stand up.',
        ],
        [
          'Start with a photo, because it shows the shape in one look.',
          'Say which part of the photo you want, and mention it if your hair is different.',
          'Ask your barber what the plan means for the length and the finish.',
          'Look at the sides, the back and the neckline in the mirror.',
          'Where something does not match the photo, ask for a small adjustment.',
        ],
        [
          'Choose the cut, then choose the length for each part of it.',
          'Tell your barber how you style your hair, so the cut suits your routine.',
          'Describe the neckline and the edge around the ears.',
          'Say the plan out loud together before the cutting starts.',
        ],
        [
          'Pick a few words for the cut you want, such as short, rounded and textured.',
          'Say those words when you sit down, and show a photo to match.',
          'Ask which part of the cut needs a decision from you.',
          'When the main work is done, look in the mirror and say what to adjust.',
        ],
        [
          'Plan the trip to {shop} in {place} so you have time to talk before the cutting starts.',
          'Describe the cut in your own words, one part at a time.',
          'Agree the length and the finish with your barber.',
          'Look at the cut in a hand mirror, especially the back.',
          'Say what to adjust, then ask how to style the cut at home.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Take a look at the {link:hours} page before you set out.',
          'Find {shop} at {address} when you plan the trip.',
          'Save your photo before you leave.',
        ],
        [
          'The {link:services} page shows which cuts you can ask for.',
          'The {link:location} page shows the way to {shop}.',
          'Keep these steps on your phone for the visit.',
        ],
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'If you have a question before the visit, call {phone}.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
        ],
        [
          'If you want to ask something before you arrive, try the {link:contact} page.',
          'Check the {link:hours} page, then pick a time that suits you.',
          'Bring your photo and your note.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'If you want that cut, read about {svc:fade} on its own page.',
          'Run through the steps in your head on the way there.',
        ],
        [
          'Look for {shop} at {address}.',
          'The {link:services} page lists what you can ask for.',
          'Have the photo ready on your phone when you arrive.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The order of the steps is the point, so try to follow it.',
          'If you forget one, pick up from the next.',
          'When the shape suits you, ask for the same cut next time.',
        ],
        [
          'Keep the request short and specific.',
          'Give the length, then the shape, then the finish.',
          'Ask your barber to say the plan back before the cutting starts.',
        ],
        [
          'A photo and a note are enough to start with.',
          'Add more detail as you learn what you like.',
          'Write down what worked, and use it at your next visit.',
        ],
        [
          'Treat the cut as a chat, where changes are fine until you stand up.',
          'Speak up early rather than late.',
          'When the cut matches the plan, say thanks.',
        ],
        [
          'Look in the mirror at each stage, not only at the end.',
          'Say what you see, in plain words.',
          'Ask for a small change, and then look again.',
        ],
        [
          'If the plan changes during the cut, say so before the next step.',
          'Ask what the change means for the length and the finish.',
          'Agree the new plan in a single sentence.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you ask for a haircut if you are undecided?',
      variants: [
        ['Start with what you like and dislike about your current cut.', 'Show a photo of a cut you like, even if it is not exact.', 'Ask your barber what suits your hair type.'],
        ['Describe your hair as it is now, then say what you would change.', 'Ask for advice on the length for the sides, the back and the top.', 'Make one small decision first, and build from there.'],
        ['Say that you are undecided, because that is useful for your barber to know.', 'Ask for a few options and look at the shapes.', 'Pick one, and agree the plan before the cutting starts.'],
        ['When words are hard to find, use a photo.', 'Look at a few photos before the visit, and pick the one you keep coming back to.', 'Show it, and say which part you like.'],
        ['Begin with the finish you want, such as a clean line or a textured top.', 'Say how you style your hair.', 'Ask your barber to suggest a length for each part.'],
        ['Think about how you wear your hair now and what bothers you about it.', 'Say that first, and ask for ideas.', 'Look at each idea in the mirror before you agree.'],
      ],
    },
    {
      q: 'What should you confirm before the cutting starts?',
      variants: [
        ['Confirm the length for the sides, the back and the top.', 'Confirm the shape of the neckline.', 'Ask your barber to say the plan back.'],
        ['Point to a spot on your head, so you both mean the same length.', 'Make sure the photo and the plan match.', 'Say yes only when the plan sounds right.'],
        ['Say the plan out loud in a few short sentences.', 'Cover the length, the shape and the finish.', 'Ask if any part needs a decision from you.'],
        ['Say how you style your hair, and ask if the cut suits that.', 'Go over the finish around the ears and the neckline.', 'Ask what to expect from the first stage.'],
        ['Before the cutting starts, say your request again in a few words.', 'Listen for any difference from what you meant.', 'If you hear one, say so straight away.'],
        ['Think about the part of the cut that matters most to you.', 'Confirm that part first.', 'Then go through the rest in the order you described it.'],
      ],
    },
    {
      q: 'How do you ask for a change after the cut?',
      variants: [
        ['Look in the mirror from the front, the sides and the back.', 'Say which part you want to change.', 'Describe the change in a few plain words.'],
        ['Stay in the chair until you have looked at the front, the sides and the back.', 'Ask for a small adjustment, such as a little less length at the sides.', 'Look again after the change.'],
        ['A change is easy to ask for when you point to the spot.', 'Use a hand mirror to check the back.', 'Say what you want that spot to look like.'],
        ['Describe what you see, then what you wanted.', 'Ask what can be done while you are in the chair.', 'Agree on a plan, and check it as the cut goes on.'],
        ['Ask before you stand up, while a change is still easy.', 'Name the part and the change.', 'Ask how to describe the same cut next time.'],
        ['If you are unsure, ask your barber how the cut would look with a small change.', 'Decide on the change, then agree it out loud.', 'Make a note of it for your next visit.'],
      ],
    },
  ],
};

export default def;
