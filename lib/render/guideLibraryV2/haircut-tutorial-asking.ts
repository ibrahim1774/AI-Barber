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
    'Read a tutorial for asking for a haircut at {shop} in {place}, from the photo to the check in the mirror.',
    'Learn the steps for asking for a cut in {place}, from the plan you make at home to the final adjustment.',
    'Read a short routine for asking for a haircut: what to prepare, what to say and what to check.',
    'Read these steps before you sit down at {shop}, and ask for the haircut you have in mind.',
    'Use this tutorial to turn a photo and a few notes into a clear request for a haircut.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'You can learn the routine for asking for a haircut in a few steps.',
          'Prepare the request at home, describe it in the chair, confirm it, then check the cut and adjust it.',
          'Use the order below, and the chair time goes to the details.',
        ],
        [
          'If you have sat down and forgotten what you wanted to say, a routine helps.',
          'Read the steps below before you go, and keep them in mind while you are in the chair.',
          'Use the same order each visit, and the request becomes a habit.',
        ],
        [
          'A tutorial for asking is a list of small actions: a photo, a few notes, a plain request and a check.',
          'Prepare at home, where you can think without the chair in front of you.',
          'Describe and check in the chair, with the mirror in front of you.',
          'Plan the visit to {shop} in {place} around those steps.',
        ],
        [
          'Begin with the end in mind: a photo or a clear picture of the finished cut.',
          'Go backwards from it to the length at the sides, the back and the upper hair.',
          'Say those details in the chair, then confirm them before the cutting starts.',
        ],
        [
          'This tutorial is one visit in order, from the doorway to the mirror.',
          'The steps are short, and each step has a single job.',
          'Read the steps once, then use them as a checklist at {shop}.',
        ],
        [
          'Before you ask for a cut, decide what the finished cut should look like to you.',
          'Write that down in a few plain words, and add a photo if you can.',
          'Use the steps below to turn that note into a clear request.',
        ],
      ],
    },
    points: {
      h: 'Habits that help',
      variants: [
        [
          'Say one part of the cut at a time.',
          'Ask a question whenever a word is new to you.',
          'Point to the mirror when you describe a spot.',
          'Say the plan in your own words before the cutting starts.',
        ],
        [
          'Keep the photo on your device while you sit in the chair.',
          'Write the length for each part beside the photo.',
          'Show the note if the words do not come.',
          'Look at the photo again after the cut, and hold it next to the mirror.',
        ],
        [
          'Think about the finish before you sit down.',
          'Decide if you want the neckline rounded or straight.',
          'Mention how you style your hair, and ask if the cut suits that routine.',
          'Ask for the same cut next time if you like the shape.',
        ],
        [
          'Speak up early, because a change is simple at the start.',
          'Say what you see in the mirror in plain words.',
          'Ask for a small change, and keep the rest of the plan.',
          'Note what worked for next time, and say it to your barber before you stand up.',
        ],
        [
          'Avoid vague words such as normal or usual, because they mean different things to different heads.',
          'Use a reference, such as a photo or your fingers against your head.',
          'Describe the sides, the back and the upper hair separately.',
          'Share the part of the cut you care about before the rest.',
        ],
        [
          'Bring the photo, the note and a question.',
          'Wear a collar that sits low, so the neckline is clear.',
          'Arrive with a little room to spare, so you can describe the cut without a rush.',
          'Stay in the chair until the shape matches your plan.',
        ],
      ],
    },
    steps: {
      h: 'The steps',
      variants: [
        [
          'Prepare by saving a photo of the cut you want, and write down the length for the sides, the back and the upper hair.',
          'Describe the cut by sitting down, saying what you want, and showing the photo.',
          'Confirm the plan by asking your barber to repeat it in their own words.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Say which part to adjust, and ask for the same cut next time if it suits you.',
        ],
        [
          'Prepare the request by looking at your current cut in the mirror at home.',
          'Note what you want to keep, then note what you want to change.',
          'Describe both parts in the chair, starting with the sides.',
          'Confirm the plan before the cutting starts, then check the cut when it is done.',
          'Say what is off before you stand up.',
        ],
        [
          'Start with a photo, because it carries the shape in one look.',
          'Say which part of the photo you want, and mention any difference in hair type.',
          'Ask your barber what the plan means for the length and the finish.',
          'Check the sides, the back and the neckline in the mirror.',
          'Request a small adjustment where something does not match the photo.',
        ],
        [
          'Choose the cut, then choose the length for each part of it.',
          'Tell your barber how you style your hair, so the cut suits your routine.',
          'Describe the neckline and the edge around the ears.',
          'Confirm the plan out loud before the cutting starts.',
        ],
        [
          'Write a few words for the cut you want, such as short, rounded and textured.',
          'Say those words when you sit down, and show a photo to match.',
          'Ask which part of the cut needs a decision from you.',
          'Look in the mirror once the main work is done, and say what to adjust.',
        ],
        [
          'Plan the trip to {shop} in {place} with time to talk before the cutting starts.',
          'Describe the cut in your own words, one part at a time.',
          'Confirm the length and the finish with your barber.',
          'Check the cut in a hand mirror, especially the back.',
          'Say what to adjust, then ask how to style the cut at home.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page before you set out.',
          'Look for {shop} at {address} when you plan the trip.',
          'Save your photo before you go.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Find the way to {shop} on the {link:location} page.',
          'Keep the steps on your device for the visit.',
        ],
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'Use {phone} if you have a question before the visit.',
          'Plan the trip to {shop} in {place} once the cut is chosen.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Check the {link:hours} page, then pick a time to go.',
          'Bring your photo and your note.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
          'Read about {svc:fade} on its own page if you want that cut.',
          'Think through the steps on the way there.',
        ],
        [
          'Look for {shop} at {address}.',
          'Read the {link:services} page to see what to ask for.',
          'Arrive with the photo ready on your device.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Remember the order of the steps above.',
          'Use the steps in order when you can.',
          'Ask for the same cut next time if the shape suits you.',
        ],
        [
          'Keep the request short and specific.',
          'Say the length, then the shape, then the finish.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'A photo and a note are enough to start with.',
          'Share more details as you learn what you like.',
          'Write down what worked, and use it next visit.',
        ],
        [
          'Think of the cut as a conversation, with changes allowed until you stand up.',
          'Speak up early in the cut.',
          'Say thanks when the cut matches the plan.',
        ],
        [
          'Use the mirror at each stage, not only at the end.',
          'Say what you see, in plain words.',
          'Ask for a small change, and then check it.',
        ],
        [
          'If the plan changes during the cut, say so before the next step.',
          'Ask what a change means for the length and the finish.',
          'Confirm the new plan in a sentence.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you ask for a haircut if you are undecided?',
      variants: [
        ['Start with what you like and dislike about your current cut.', 'Show a photo of a cut you like, even if it is not exact.', 'Ask your barber what suits your hair type.'],
        ['Describe the hair as it is now, then say what you would change.', 'Ask for advice on the length for the sides, the back and the upper hair.', 'Make a small decision first, and add to it.'],
        ['Say that you are undecided, because that is useful to know.', 'Ask for a few options and look at the shapes.', 'Pick one, and confirm the plan before the cutting starts.'],
        ['Use a photo when words are hard to find.', 'Look at a few photos before the visit, and pick the one you return to.', 'Show it, and say which part you like.'],
        ['Begin with the finish you want, such as neat or textured.', 'Say how you style your hair.', 'Ask your barber to suggest a length for each part.'],
        ['Think about how you wear your hair now and what bothers you about it.', 'Say that first, and ask for ideas.', 'Check each idea in the mirror before you agree.'],
      ],
    },
    {
      q: 'What should you confirm before the cutting starts?',
      variants: [
        ['Confirm the length for the sides, the back and the upper hair.', 'Confirm the shape of the neckline.', 'Ask your barber to repeat the plan.'],
        ['Check that you both mean the same length by pointing to a spot on your head.', 'Check that the photo and the plan match.', 'Say yes only when the plan sounds right.'],
        ['Say the plan out loud in a few short sentences.', 'Say the length, the shape and the finish.', 'Ask if the plan needs a decision from you.'],
        ['Confirm how you style your hair, and ask if the cut suits that.', 'Confirm the finish around the ears and the neckline.', 'Ask what to expect from the first stage.'],
        ['Before the cutting starts, repeat your request in a few words.', 'Look for any difference from what you meant.', 'Say so straight away.'],
        ['Think about the part of the cut that matters to you.', 'Confirm that part first.', 'Confirm the rest in the order you described it.'],
      ],
    },
    {
      q: 'How do you ask for a change after the cut?',
      variants: [
        ['Look in the mirror from the front, the sides and the back.', 'Say which part you want to change.', 'Describe the change in a few plain words.'],
        ['Stay in the chair until you have looked at the front, the sides and the back.', 'Ask for a small adjustment, such as a little less length at the sides.', 'Look again after the change.'],
        ['A change is simple to ask for when you point to the spot.', 'Use a hand mirror to check the back.', 'Say what you want the spot to look like.'],
        ['Describe what you see, then what you wanted.', 'Ask what can be done in the chair.', 'Decide on a plan, and check it as the cut goes on.'],
        ['Ask before you stand up, while a change is simple.', 'Say the part and the change.', 'Ask how to describe the same cut next time.'],
        ['If you are unsure, ask your barber how the cut would look with a small change.', 'Decide on the change, then confirm it.', 'Note the change for your next visit.'],
      ],
    },
  ],
};

export default def;
