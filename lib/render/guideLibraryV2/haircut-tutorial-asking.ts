// V2 guide topic `haircut-tutorial-asking`: a step-by-step tutorial for asking for a haircut (prepare, describe, confirm, check, adjust).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to ask for a haircut, step by step',
    'A step-by-step way to ask for a cut in {place}',
    'Ask for a haircut: a tutorial',
    'Tutorial: from photo to finished cut',
    'Your steps for asking for a haircut',
    'Ask for a haircut in {place} with a plan',
  ],
  blurbs: [
    'Learn a simple routine for asking for a haircut.',
    'Learn these steps for asking for a haircut in {place}.',
    'Read a tutorial on asking for a cut.',
    'Learn to prepare, describe, confirm, check and adjust.',
    'See how to go from a photo to a clear request.',
    'Use a short routine before and during your next haircut.',
  ],
  descriptions: [
    'Read a step-by-step tutorial for asking for a haircut: prepare, describe, confirm, check and adjust.',
    'Read a tutorial for asking for a haircut in {place}, from the photo to the look in the mirror.',
    'Learn the steps for asking for a cut in {place}, from the plan you make at home to the last small change.',
    'Read a short routine for asking for a haircut: what to prepare, what to say and what to check.',
    'Read these steps before you sit down in the chair, and ask for the haircut you have in mind.',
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
          'Keep those steps in mind while you sit in the chair.',
        ],
        [
          'Begin with the finished cut in your head, or a photo of it.',
          'Work backwards from there to the length at the sides, the back and the top.',
          'Say those details in the chair, and agree them before the cutting starts.',
        ],
        [
          'This tutorial follows one visit in order, from the front door to the mirror.',
          'Each step is short and has a single job.',
          'Read the steps once, then use them as a checklist in the chair.',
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
          'Set aside time to talk before the cutting starts.',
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
          'Look for {shop} at {address} when you plan the trip.',
          'Save your photo before you leave.',
        ],
        [
          'The {link:services} page shows which cuts you can ask for.',
          'The {link:location} page shows the way to {shop}.',
          'Keep these steps on your phone for the visit.',
        ],
        [
          'Open the {svc:haircut} page before you decide.',
          'If you have a question before the visit, call {phone}.',
          'Keep your steps and your photo on your phone.',
        ],
        [
          'If you want to ask something before you arrive, try the {link:contact} page.',
          'Check the {link:hours} page, then pick a time that suits you.',
          'Bring your photo and your note.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'If you want that cut, open the {svc:fade} page.',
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

// Added 2026-11-30: whole wordings, a standalone pool and extra questions (docs/guide-writer-brief.md).
def.blocks.intro!.variants.push(
  [
    'A haircut request has five parts: prepare, describe, confirm, check and adjust.',
    'Each part is short, and each part answers one question.',
    'Keep the five parts in order, and the visit runs smoothly.',
  ],
  [
    'Think of the visit as a short routine you can repeat.',
    'Prepare before you go, describe in the chair, agree the plan, look at the result and ask for any change.',
    'The same routine works for a first cut and for every cut after that.',
  ],
  [
    'Nobody sits down knowing exactly what to say, and a routine fills the gap.',
    'The routine here is simple: a photo, a few notes, a plain request and a look in the mirror.',
    'Try it on your next cut and adjust it to suit you.',
  ],
  [
    'A good request is built before the chair, not in it.',
    'Spend a few minutes with a photo and a note, then bring both along.',
    'In the chair, describe the cut, agree the plan and check the result.',
    'The steps below put those jobs in order.',
  ],
  [
    'This tutorial is for anyone who finds it hard to say what they want.',
    'You will prepare a short note, describe the cut part by part, and check the result in the mirror.',
    'Each step is small, so you can learn the steps one at a time.',
  ],
  [
    'Before the cutting starts, a barber often asks a few questions about the cut.',
    'Answering them is easier when you have thought about the length, the shape and the finish.',
    'The steps below show how to prepare your answers and how to check the result afterwards.',
  ],
);
def.blocks.points!.pool = [
  'Save a photo of the cut you want on your phone.',
  'Write down the length you want for the sides, the back and the top.',
  'Decide whether you want the neckline rounded or straight.',
  'Describe one part of the cut at a time.',
  'Say the length you want in plain words, such as short, medium or long.',
  'Point to a spot on your head to show where a length should stop.',
  'Ask your barber to say your request back in their own words.',
  'Ask your barber to explain any word you do not know.',
  'Tell your barber how you style your hair.',
  'Hold a photo up next to the mirror to compare the shape.',
  'Look at the sides, the back and the neckline in the mirror before you stand up.',
  'Ask for a hand mirror to see the back of the cut.',
  'Ask for one small change at a time.',
  'Write down the words that worked, and use them at your next cut.',
  'Ask your barber what the cut means for the length and the finish.',
  'Say what you would change about your current cut.',
  'Ask for a repeat of the cut at your next visit if you like the result.',
  'Speak up early if a part of the cut is not what you pictured.',
];
def.blocks.steps!.variants.push(
  [
    'Decide what you want the finished cut to look like.',
    'Save a photo that shows it from the front or the side.',
    'Say hello and describe the cut, sides first.',
    'Ask your barber to repeat the request in their own words.',
    'Look in the mirror from the front, the sides and the back, and say what to change.',
  ],
  [
    'Look at your current cut in the mirror and note what you would change.',
    'Choose a length for the sides, the back and the top.',
    'Describe those lengths when you sit down, and show a photo if you have one.',
    'Confirm the plan with a short sentence before the cutting starts.',
    'Hold the photo next to the mirror when the cut is done, and compare the shapes.',
  ],
  [
    'Write three short lines: the sides, the back and the top.',
    'Add the finish you want at the neckline.',
    'Hand over the note or read it out in the chair.',
    'Ask your barber if any line needs a decision from you.',
    'Check the cut against the note in the mirror, and ask for a small change.',
  ],
  [
    'Think about how you want to style your hair on a normal day.',
    'Tell your barber about that routine in a sentence or two.',
    'Describe the length and the shape that suit it.',
    'Agree the plan, then watch the mirror as the shape comes together.',
    'When the cut is done, ask for any adjustment before you stand up.',
  ],
  [
    'Pick a reference for each part of the cut, such as a photo, a finger against your head or a guard number.',
    'Use the references to describe the sides, the back and the top.',
    'Ask your barber to confirm the lengths.',
    'Look at each part in the mirror as the cut goes on.',
    'Ask for a small change if something differs from the plan.',
  ],
  [
    'Sit down and say what you want in one sentence.',
    'Add the details for the sides, the back and the top.',
    'Ask what your barber suggests for your hair type.',
    'Agree the plan, and let the cutting start.',
    'Look at the result from the front, the sides and the back, and say what to adjust.',
  ],
);
def.blocks.local!.variants.push(
  [
    'Plan the trip to {shop} in {place}.',
    'Use {phone} to ask a question before you go.',
    'Save your photo where you can find it fast.',
  ],
  [
    'Check the {link:hours} page before you choose a time.',
    'Look for {shop} at {address}.',
    'Bring your photo and your note.',
  ],
  [
    'Open the {svc:haircut} page to read about the cut.',
    'Keep the {link:location} page handy for the way back to {shop}.',
    'Write the steps on your phone, so you can follow them in the chair.',
  ],
  [
    'Use {phone} if you have a question about the cut before the visit.',
    'The {link:location} page shows the way to {shop}.',
    'Leave extra time to talk through each step.',
  ],
  [
    'The {link:services} page lists what you can ask for.',
    'Find the way to {shop}.',
    'Pick the cut before you go, so the steps begin with a clear idea.',
  ],
  [
    'If you have a question to send before the visit, try the {link:contact} page.',
    'Once the cut is chosen, plan the trip to {shop} in {place}.',
    'Keep the photo ready on your phone.',
  ],
);
def.blocks.tip!.variants.push(
  [
    'Do the steps in order, and the visit stays simple.',
    'Preparing takes the most thought, and checking takes the most care.',
    'Do both, and the cut is easier to get right.',
  ],
  [
    'If you only remember one step, make it the check in the mirror.',
    'Look at the sides, the back and the neckline before you stand up.',
    'A small change is easy to ask for while you are still in the chair.',
  ],
  [
    'Say the plan in your own words, and listen to your barber say it back.',
    'A small mismatch is easy to fix before the cutting starts.',
    'Agree on one clear plan, and the rest of the visit is simple.',
  ],
  [
    'Keep your photo, your note and your questions in one place.',
    'Open them as you sit down, and go through the steps.',
    'Add anything new you learn to the note for next time.',
  ],
  [
    'The steps work for any cut, long or short.',
    'Change the details, and keep the order.',
    'Prepare, describe, confirm, check and adjust.',
  ],
  [
    'Be specific about the part you care about most.',
    'Be flexible about the rest, and listen to what your barber suggests.',
    'Agree the result in the mirror, and say thanks.',
  ],
);
def.faq![0].variants.push(
  ['Say so, then describe the cut you wear now and the change you are considering.', 'Ask your barber to suggest one or two shapes that suit your hair.', 'Look at each shape in a photo or in the mirror, and pick one.'],
  ['Begin with a photo of a cut you like, even if you are not sure it is the right one.', 'Ask what would need to change for your hair type.', 'Decide on a small step, such as a little shorter at the sides, and see how it looks.'],
);
def.faq![1].variants.push(
  ['Confirm the length for each part and the finish at the neckline.', 'Ask your barber to point to the places on your head where the length changes.', 'Say yes only when the plan sounds right to you.'],
  ['Confirm the cut in a single sentence, such as short on the sides and longer on top.', 'Check that your barber heard the same thing you said.', 'Add the neckline and the edges around the ears before the cutting starts.'],
);
def.faq![2].variants.push(
  ['Name the part and the change, such as a little less on the left side.', 'Point to the spot in the mirror.', 'Look again after the change, and say if you want another.'],
  ['Describe the gap between the cut and your plan in a sentence.', 'Ask your barber how it can be adjusted from here.', 'Keep the request small, and check the mirror afterwards.'],
);
def.faq!.push(
  {
    q: 'What should you prepare before you sit down?',
    variants: [
      ['Prepare a photo, a short note and a question or two.', 'The note names the length for the sides, the back and the top.', 'Add a line about how you style your hair.'],
      ['Prepare the cut you want, in a photo or in a few plain words.', 'Decide how you want the neckline finished.', 'Think of one question to ask your barber.'],
      ['Prepare a clear idea of what to keep and what to change.', 'Look at your current cut in the mirror to find both.', 'Write them down in a few words.'],
      ['Prepare the length for each part of the cut.', 'Use plain words and a reference, such as a photo or a finger against your head.', 'Write the lengths down so the words come easily in the chair.'],
      ['Prepare a photo that shows the cut from the front, and another from the side if you can.', 'Note which part of the photo you like.', 'Mention if the hair in the photo is different from yours.'],
      ['Prepare a plain request of two or three sentences.', 'Say the cut, the lengths and the finish.', 'Practise it once out loud, and the words come easily in the chair.'],
      ['Prepare one or two questions, such as what suits your hair type and how to style the cut.', 'A question gives the chat a good start.', 'Keep the questions short.'],
      ['Prepare to speak up.', 'Decide that you will say what you see in the mirror, in plain words.', 'The check at the end is easy after that.'],
    ],
  },
  {
    q: 'How do you check the cut in the mirror?',
    variants: [
      ['Look at the cut from the front, then the sides, then the back.', 'Use a hand mirror for the back.', 'Compare the shape with your photo and your plan.'],
      ['Check the sides and see if the length matches the plan.', 'Move on to the top and the back.', 'Finish with the neckline and the edges around the ears.'],
      ['Hold your photo up next to the mirror and compare the shapes.', 'Check the length on the sides and the top.', 'Say what differs in plain words.'],
      ['Turn your head slowly, so you see each side of the cut.', 'Ask for a hand mirror to see the back.', 'Look at the neckline and the line around the ears.'],
      ['Look at the cut as a whole first, then at each part.', 'Ask yourself whether it matches what you asked for.', 'If one part is off, point to it.'],
      ['Check the cut before you stand up, while a change is still easy.', 'Look at the sides, the back and the top in turn.', 'Ask for a small adjustment if a part needs it.'],
      ['Stay in the chair and take your time.', 'A calm look from the front, the sides and the back covers everything.', 'Ask your barber what to look for if you are unsure.'],
      ['Look at the finish, such as the neckline and the edges, as well as the length.', 'Those details change how the whole cut looks.', 'Ask for a change to any detail that is off.'],
    ],
  },
);

export default def;
