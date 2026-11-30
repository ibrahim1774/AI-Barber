// V2 guide topic `prepare-your-visit`: what to do before a visit so it goes smoothly (the cut, the photo, the plan for the trip).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Preparing for your visit',
    'Get ready for your visit in {place}',
    'Before you visit {shop}',
    'A checklist for before your haircut',
    'Plan your next haircut in {place}',
    'What to do before you sit down',
  ],
  blurbs: [
    'Read a short checklist to use before you arrive.',
    'Read what to prepare before a visit in {place}.',
    'Get ready for a visit to {shop} with a short list.',
    'Learn what to decide before you sit in the chair.',
    'See which details to settle before you set out.',
    'Plan the cut and the trip before you sit down.',
  ],
  descriptions: [
    'Read a short checklist to use before you arrive: the cut, a photo, a few notes and a plan for the trip.',
    'Get ready for a visit to {shop} in {place} with a clear idea of the cut and a plan for the trip.',
    'Learn what to decide and what to bring before a haircut in {place}.',
    'Use this checklist before your visit to {shop}: pick the cut, save a photo and plan the way there.',
    'Read what to prepare before you sit down: the cut you want, how you style it and what to ask.',
    'Plan a visit in {place} by settling the cut, the photo and the trip beforehand.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'Most of a good haircut is decided before you sit down.',
          'Pick the cut, find a photo and sort out the trip, and the time in the chair goes on the details.',
          'None of it takes long, and your barber will thank you for it.',
        ],
        [
          'Think of the visit as three small jobs: the cut, the photo and the trip to {shop} in {place}.',
          'Do them at home, and you will not be making decisions on the spot.',
          'Tick each one off before you head out.',
        ],
        [
          'If you wonder where to start, start at the mirror.',
          'Look at your hair and decide what to keep and what to change.',
          'Then find a photo, and plan the trip.',
        ],
        [
          'A short list beats a good memory when you are in the chair.',
          'Write down the cut, the length, how you style it and any question you have.',
          'Keep the list with your photo, so both are ready when you sit down.',
        ],
        [
          'Before a visit, stand in front of the mirror and take a proper look.',
          'Check the sides, the back, the top and the neckline of your current cut.',
          'Note what you like and what bugs you, and bring those notes along.',
        ],
        [
          'The visit starts at home, with a plan.',
          'Write down the cut you want, save a photo and think about how you style your hair.',
          'Once the cut is settled, plan the trip to {shop}.',
        ],
      ],
    },
    points: {
      h: 'What to prepare',
      variants: [
        [
          'Decide on the cut you want, and name it in plain words.',
          'Save a photo of it on your phone.',
          'Write down how short you want the sides, the back and the top.',
          'Think of a question to ask when you sit down.',
        ],
        [
          'Look at your hair in the mirror from the front, the sides and the back.',
          'Make a note of the parts you want to keep.',
          'Make another note of the parts you want to change.',
          'Mention both when you sit down.',
        ],
        [
          'Wear a collar that sits low, so the neck is clear for the cut.',
          'Dress in something you can sit in comfortably for a while.',
          'Pack only what you need.',
          'Bring your photo and your notes.',
        ],
        [
          'Think about how you style your hair on a normal morning.',
          'Tell your barber about that routine, because the cut should suit it.',
          'Mention any spot where the hair sits oddly.',
          'If you are unsure about the length, ask for advice.',
        ],
        [
          'Decide how much change you want, a small tidy-up or a whole new shape.',
          'Say so plainly when you sit down.',
          'For a new shape, bring a photo.',
          'For a tidy-up, your current cut works as the reference.',
        ],
        [
          'Leave a little extra time, so you arrive without a rush.',
          'Check the details of the trip the day before.',
          'Keep a photo ready on your phone.',
          'Walk in with the plan in mind and your questions ready.',
        ],
      ],
    },
    steps: {
      h: 'Before you set out',
      variants: [
        [
          'Look at your hair in the mirror, and decide what to keep.',
          'Choose the cut you want, and save a photo of it.',
          'Write down the length for each part.',
          'Plan the trip to {shop}.',
          'Take the photo and the notes with you.',
        ],
        [
          'Pick the cut, then pick the details: the sides, the back, the top and the neckline.',
          'Make a note of how you style your hair.',
          'Check the {link:hours} page, and plan the trip.',
          'Leave a little room to spare.',
        ],
        [
          'Start with the question that matters most to you.',
          'Write it down so you do not forget it in the chair.',
          'Keep the cut, the photo and the notes in one place.',
          'Plan the trip after that.',
        ],
        [
          'Save a few photos of cuts you like.',
          'Pick the one that looks right for your hair type.',
          'Decide what you would change about it.',
          'Pack the photo and a note, and set out with time in hand.',
        ],
        [
          'Ask yourself what you want from the cut.',
          'Put it into a few plain words.',
          'Check those words against a photo.',
          'Take both with you when you sit down.',
        ],
        [
          'Settle the cut at home before the visit.',
          'Then plan the trip to {shop} in {place}.',
          'Take one more look at your hair in the mirror before you go.',
          'Bring the photo, the notes and a question.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page before you set out.',
          'Look for {shop} at {address} when you plan the trip.',
          'Leave a little room to spare.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
        ],
        [
          'If you want to ask something before you arrive, read the {link:contact} page.',
          'Look at the {link:hours} page, then pick a time to go.',
          'Keep your photo handy on the way there.',
        ],
        [
          'Look for {shop} at {address}.',
          'If you want that cut, read about {svc:fade} on its own page.',
          'Use the trip to think about what you want to say.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'Check the {link:hours} page before you choose a time.',
          'Plan the way there, so the visit starts without a rush.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep the plan short: the cut, the photo and the trip.',
          'Write your notes in plain words.',
          'Before the cutting starts, ask your barber to repeat the plan back.',
        ],
        [
          'Decide on the cut before the visit, not in the chair.',
          'Say how short you want the sides and the back.',
          'If you are unsure, ask for advice.',
        ],
        [
          'A photo and a few notes are usually all the request you need.',
          'If you have a doubt, say it early.',
          'Confirm the plan before the cutting starts.',
        ],
        [
          'Treat the visit as a chat, not a test.',
          'Bring the questions you want answered, and ask them at the start.',
          'If the cut suits you, ask for the same one next time.',
        ],
        [
          'Give yourself time to arrive without a rush.',
          'Take a last look at your hair in the mirror before you go.',
          'Keep your photo handy.',
        ],
        [
          'Sort out the small things at home, like the photo and the notes.',
          'Leave the finer details for the chair, where you have a mirror.',
          'Say what you see, and adjust as you go.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do before a haircut visit?',
      variants: [
        ['Decide on the cut, and save a photo of it.', 'Write down how short you want the sides, the back and the top.', 'Plan the trip so you arrive without a rush.'],
        ['Look at your hair in the mirror and note what you want to change.', 'Think about how you style it.', 'Bring a question or a note along.'],
        ['Start with the cut, then the photo, then the trip.', 'Keep the plan short and in plain words.', 'Check the details of the visit the day before.'],
        ['A short list is enough: the cut you want, a photo and a question.', 'Mention how you style your hair.', 'When you sit down, confirm the plan with your barber.'],
        ['Settle the cut at home, where you can think.', 'Save a photo and write a few words.', 'Then arrive with time to talk.'],
        ['Think about what to keep, what to change and what to ask.', 'Jot each one down on a short note.', 'Show the note when you sit down.'],
      ],
    },
    {
      q: 'What should you bring to a haircut?',
      variants: [
        ['Bring a photo of the cut you have in mind.', 'Bring a note with the length for each part.', 'If you have a question, bring that too.'],
        ['A photo and a note are the most useful things to bring.', 'Keep both on your phone, where you can find them.', 'Add a clear idea of how you style your hair.'],
        ['Bring yourself and a plan.', 'A photo of the cut and a few words about it will do.', 'If something is on your mind, bring that along as well.'],
        ['Think about the cut, the length and your routine.', 'A photo that shows the cut from the front and the side helps a lot.', 'Keep another photo ready for the back.'],
        ['Start with a photo of a cut you like.', 'Describe the length you want in a few words.', 'Ask your barber what else would help next time.'],
        ['Bring the photo, the notes and a low collar.', 'Pack only what you need.', 'Look over the list once more before you go.'],
      ],
    },
    {
      q: 'How do you choose the cut before a visit?',
      variants: [
        ['Look at photos of cuts you like, and pick the one you keep coming back to.', 'Check that it suits your hair type.', 'Ask your barber for advice when you sit down.'],
        ['Start with your current cut, and decide what to keep.', 'Then decide what to change.', 'Pick a photo that shows the change.'],
        ['Think about how you style your hair.', 'Choose a cut that fits that routine.', 'Ask your barber whether it does.'],
        ['A cut is easy to choose once you know the length you want.', 'Decide on the sides, the back and the top.', 'Then choose the finish for the neckline.'],
        ['Look at a few photos, and note what the cuts you like have in common.', 'Describe that shape in plain words.', 'Bring the photos along as a reference.'],
        ['If you are undecided, say so in the chair.', 'Ask for advice on the length and the shape.', 'Choose a cut, then confirm the plan before the cutting starts.'],
      ],
    },
  ],
};

export default def;
