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
          'Make the decisions before you sit down, and the visit is simple.',
          'Decide on the cut, find a photo and plan the trip.',
          'These jobs are small at home, and they keep the chair time for the details.',
        ],
        [
          'Think about the visit as a short project with a few jobs.',
          'Choose the cut, gather what to bring, and plan the way to {shop} in {place}.',
          'Check each job off before you set out.',
        ],
        [
          'If you wonder what to do before a visit, begin with the cut.',
          'Look at your hair in the mirror and decide what to keep and what to change.',
          'Go on to the photo, then the trip.',
        ],
        [
          'A checklist is a useful friend before a visit.',
          'Use the list below to cover the cut, the photo, the notes and the trip.',
          'Write down any question you have, and keep it with the list.',
        ],
        [
          'Before a visit, stand in front of the mirror with a clear head.',
          'Look at the sides, the back, the upper hair and the neckline of your current cut.',
          'Note what you like and what you would change, and bring those notes along.',
        ],
        [
          'Start the visit at home, with the plan.',
          'Write down the cut you want, save a photo and think about how you style your hair.',
          'Plan the trip to {shop} after the cut is settled.',
        ],
      ],
    },
    points: {
      h: 'What to prepare',
      variants: [
        [
          'Decide on the cut you want, and name it in plain words.',
          'Save a photo of the cut on your device.',
          'Write down the length for the sides, the back and the upper hair.',
          'Think of a question to ask when you sit down.',
        ],
        [
          'Look at your hair in the mirror from the front, the sides and the back.',
          'Note which parts you want to keep.',
          'Note which parts you want to change.',
          'Mention both in the chair.',
        ],
        [
          'Wear a collar that sits low, so the neckline is clear for the cut.',
          'Dress in something you can sit in for the whole visit.',
          'Pack only what you need.',
          'Bring your photo and your notes.',
        ],
        [
          'Think about how you style your hair on a normal visit to the mirror.',
          'Tell your barber that routine, because the cut should suit it.',
          'Mention any spot where the hair sits oddly.',
          'Ask for advice on the length if you are unsure.',
        ],
        [
          'Decide how much change you want: a small tidy-up or a new shape.',
          'Say that plainly when you sit down.',
          'Bring a photo for a new shape.',
          'Bring your current cut as a reference for a small tidy-up.',
        ],
        [
          'Plan the time before the visit, so you arrive without a rush.',
          'Check the details of the trip beforehand.',
          'Keep a photo ready on your device.',
          'Arrive with the plan in mind and the questions ready.',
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
          'Bring the photo and the notes with you.',
        ],
        [
          'Pick the cut, then pick the details: sides, back, upper hair and neckline.',
          'Note how you style your hair.',
          'Check the {link:hours} page, and plan the trip.',
          'Arrive with a little room to spare.',
        ],
        [
          'Begin with the question that matters to you.',
          'Write it down so you remember it in the chair.',
          'Keep the cut, the photo and the notes in one place.',
          'Plan the trip after that.',
        ],
        [
          'Save a few photos of cuts you like.',
          'Choose the one that suits your hair type.',
          'Decide what you would change about it.',
          'Pack the photo and a note, and set out with time in hand.',
        ],
        [
          'Ask yourself what you want from the cut.',
          'Describe it in a few plain words.',
          'Check the words against a photo.',
          'Bring both when you sit down.',
        ],
        [
          'Plan the cut at home before the visit.',
          'Plan the trip to {shop} in {place} next.',
          'Look at the cut once more in the mirror before you go.',
          'Take the photo, the notes and a question with you.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page before you set out.',
          'Look for {shop} at {address} when you plan the trip.',
          'Plan the trip with a little room to spare.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Choose the cut, then plan the trip.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Plan the trip to {shop} in {place} once the cut is chosen.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Look at the {link:hours} page, then pick a time to go.',
          'Keep your photo handy on the way there.',
        ],
        [
          'Look for {shop} at {address}.',
          'Read about {svc:fade} on its own page if you want that cut.',
          'Think about the cut you want on the way there.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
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
          'Write the notes in plain words.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Decide on the cut before the visit, not in the chair.',
          'Say how short you want the sides and the back.',
          'Ask for advice if you are unsure.',
        ],
        [
          'Remember that a photo and a few notes cover the request.',
          'Say a question or a doubt early.',
          'Confirm the plan before the cutting starts.',
        ],
        [
          'Think of the visit as a conversation.',
          'Bring the questions you want answered, and ask them at the start.',
          'Ask for the same cut next time if the cut suits you.',
        ],
        [
          'Give yourself time to arrive without a rush.',
          'Look at the cut in the mirror before you go.',
          'Bring a photo, and keep it handy.',
        ],
        [
          'Prepare the small things at home, such as the photo and the notes.',
          'Keep the details for the chair, where the mirror is.',
          'Say what you see, and adjust as you go.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do before a haircut visit?',
      variants: [
        ['Decide on the cut, and save a photo of it.', 'Write down the length for the sides, the back and the upper hair.', 'Plan the trip so you arrive without a rush.'],
        ['Look at your hair in the mirror and note what you want to change.', 'Think about how you style it.', 'Bring a question or a note along.'],
        ['Start with the cut, then the photo, then the trip.', 'Keep the plan short and in plain words.', 'Check the details of the visit beforehand.'],
        ['A short list is enough: the cut you want, a photo and a question.', 'Mention the way you style your hair.', 'Confirm the plan with your barber when you sit down.'],
        ['Prepare the cut at home, where you can think.', 'Save a photo and write a few words.', 'Arrive with time to talk.'],
        ['Think about what you want to keep, what you want to change and what you want to ask.', 'Write each on a short note.', 'Show the note in the chair.'],
      ],
    },
    {
      q: 'What should you bring to a haircut?',
      variants: [
        ['Bring a photo of the cut you have in mind.', 'Bring a note with the length for each part.', 'Bring a question, if you have one.'],
        ['A photo and a note are useful things to bring.', 'Keep both on your device, where you can find them.', 'Bring a clear idea of how you style your hair.'],
        ['Bring yourself and a plan.', 'Bring a photo of the cut and a few words about it.', 'Bring any doubt you want to talk through.'],
        ['Think about the cut, the length and your routine.', 'Bring a photo that shows the cut from the front and the side.', 'Keep another photo ready for the back.'],
        ['Start with a photo of a cut you like.', 'Describe the length you want in a few words.', 'Ask your barber what else would help for next time.'],
        ['Bring the photo, the notes and a low collar.', 'Pack only what you need.', 'Look at the list once more before you go.'],
      ],
    },
    {
      q: 'How do you choose the cut before a visit?',
      variants: [
        ['Look at photos of cuts you like, and pick the one you return to.', 'Check that it suits your hair type.', 'Ask your barber for advice when you sit down.'],
        ['Start with your current cut, and decide what to keep.', 'Decide what to change.', 'Pick a photo that shows the change.'],
        ['Think about how you style your hair.', 'Choose a cut that fits that routine.', 'Ask your barber if it does.'],
        ['A cut is easy to choose when you know the length you want.', 'Decide on the sides, the back and the upper hair.', 'Choose the finish for the neckline.'],
        ['Look at a few photos, and note what the cuts you like have in common.', 'Describe that shape in plain words.', 'Bring the photos as a reference.'],
        ['If you are undecided, say so in the chair.', 'Ask for advice on the length and the shape.', 'Choose a cut, then confirm the plan before the cutting starts.'],
      ],
    },
  ],
};

export default def;
