// V2 guide topic `kids-first-visit-in-place`: a child's first haircut visit: preparing the child, what to say, how to keep it settled.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  when: 'kids-cut',
  allow: ['kids-cut'],
  svcGuides: ['kids-cut'],
  titles: [
    'A first haircut visit for your child',
    'Your child\'s first haircut in {place}',
    'Preparing a child for a first haircut',
    'A first haircut at {shop}',
    'A first haircut guide for parents in {place}',
    'How to plan a first haircut for your child',
  ],
  blurbs: [
    'Learn how to prepare a child for a first haircut.',
    'Read how to plan a first haircut in {place}.',
    'See what to say and what to bring for a first haircut at {shop}.',
    'Read how to keep a first haircut simple for a child.',
    'Plan a child\'s first haircut with a few simple steps.',
    'Learn what to tell your child before a first haircut.',
  ],
  descriptions: [
    'Learn how to prepare a child for a first haircut: what to say at home, what to bring and what to ask in the chair.',
    'Read a short guide to a first haircut at {shop} in {place}, with advice for the child and for the parent.',
    'Plan a first haircut in {place}: talk to your child beforehand, bring a photo and tell the barber what your child likes.',
    'Read what to say to your child before a first haircut, and what to ask when you sit down.',
    'Learn how to make a first haircut simple for a child, from the plan at home to the look in the mirror at the end.',
    'Read what to bring, what to say and how to handle a shy child at a first visit to {shop}.',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'Plan a first haircut around your child, not around the cut.',
          'Talk about the visit beforehand, and keep the words short and cheerful.',
          'Bring a photo of the cut you want, and say what your child likes.',
        ],
        [
          'A first haircut is a new chair, a new sound and a new person for a child.',
          'Prepare your child with a few simple words, such as what the chair is and what the cape is for.',
          'Plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'If your child is new to the barber, begin at home.',
          'Let your child watch a short video or look at a photo of a haircut.',
          'Describe each step in plain words, from sitting in the chair to the look in the mirror at the end.',
        ],
        [
          'A first haircut means a short visit with a few jobs: sit, hold still and look at the mirror.',
          'Try those jobs at home with a comb and a towel.',
          'Decide on the cut before you go, so the chair time stays short.',
        ],
        [
          'Think about what your child likes, and plan around it.',
          'Bring a toy your child likes, so the chair is a familiar place.',
          'Ask your barber how to hold the child, and agree on a plan before the cutting starts.',
        ],
        [
          'Choose a cut that suits the way your child sits and moves.',
          'Show a photo, and say the length for the sides, the back and the upper hair.',
          'Keep your voice light, and let your child see you sit in the chair first.',
        ],
      ],
    },
    points: {
      h: 'What to say and bring',
      variants: [
        [
          'Tell your child what happens in the chair, in short sentences.',
          'Say that the barber cuts hair, and that sitting in the chair is a job to do.',
          'Show the chair and the mirror when you arrive.',
          'Describe the sounds, such as a buzz, before they start.',
        ],
        [
          'Bring a photo of the cut you want.',
          'Bring a snack or a small toy for the chair.',
          'Bring a spare shirt in case the cape or the hair is a nuisance.',
          'Bring a note about the sounds or the places that bother your child.',
        ],
        [
          'Tell your barber that this is a first haircut.',
          'Say how your child reacts to new places and to noise.',
          'Ask your barber to start with the part that bothers your child only a little.',
          'Ask for a break if your child needs one.',
        ],
        [
          'Decide on the length for the sides, the back and the upper hair.',
          'Mention any spot where the hair sits oddly or swirls.',
          'Say how you style your child\'s hair at home.',
          'Ask your barber what suits the hair type.',
        ],
        [
          'Sit your child on your lap if that helps, and ask your barber how to hold the head.',
          'Keep a toy your child likes in view.',
          'Use a quiet voice, and say what is coming next.',
          'Give praise for sitting still, even for a short time.',
        ],
        [
          'Look at the cut together in the mirror at the end.',
          'Ask your child what they think, and say something kind.',
          'Ask your barber how to care for the cut at home.',
          'Say if you want the same cut next time.',
        ],
      ],
    },
    steps: {
      h: 'How a first visit can go',
      variants: [
        [
          'Talk to your child about the visit at home, in plain words.',
          'Pack a photo, a small toy and a snack.',
          'Arrive with time to spare, so your child can look around.',
          'Sit down, and describe the cut to your barber while your child settles.',
          'Look at the cut in the mirror together, and say well done.',
        ],
        [
          'Show your child a picture of a haircut.',
          'Try a game of barber at home with a comb and a towel.',
          'Tell your barber that this is a first haircut.',
          'Ask your barber to explain each step to your child.',
        ],
        [
          'Choose the cut, and save a photo of it.',
          'Plan the trip to {shop} in {place}, with room to spare.',
          'Sit with your child in the chair if that helps.',
          'Confirm the plan before the cutting starts.',
          'Check the cut in the mirror when it is done.',
        ],
        [
          'Begin with a plain talk about the haircut before you set out.',
          'Bring the toy that your child likes.',
          'Describe the plan to your barber in a few short sentences.',
          'Give praise during the cut, and ask for a break if needed.',
        ],
        [
          'Start with the part of the cut that bothers your child only a little.',
          'Keep your child occupied with a song or a game.',
          'Ask your barber to tell you when the cut is nearly done.',
          'Look in the mirror together at the end, and give praise.',
        ],
        [
          'Check the {link:hours} page, and pick a time that suits your child.',
          'Tell your child where you are going and why.',
          'Describe the cut to your barber, one part at a time.',
          'Ask how to care for the cut at home.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Plan the trip with room to spare, so your child can look around.',
        ],
        [
          'Read about {svc:kids-cut} on its own page before you decide.',
          'Find the way to {shop} on the {link:location} page.',
          'Choose the cut, then plan the trip.',
        ],
        [
          'Use {phone} if you have a question about the visit.',
          'Check the {link:hours} page, then pick a time that suits your child.',
          'Plan the trip to {shop} in {place} once the cut is chosen.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Bring a photo and a small toy.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
          'Read about {svc:kids-cut} on its own page, and think about the cut your child needs.',
          'Tell your child about the trip on the way.',
        ],
        [
          'Look for {shop} at {address}.',
          'Keep a photo ready on your device when you arrive.',
          'Plan the way there, so the visit starts without a rush.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep the visit short and the words cheerful.',
          'Give praise for each small step.',
          'Ask for a break if the chair is too much.',
        ],
        [
          'Remember that a first visit is mostly about getting used to the chair.',
          'Plan for a rough start, and keep the plan simple.',
          'Ask your barber what to do next time.',
        ],
        [
          'Think of the cut as a short game.',
          'Describe it in simple words, and let your child watch.',
          'Say well done at the end, whatever the shape.',
        ],
        [
          'Bring a photo, and say how you want the sides and the back.',
          'Choose a cut that is simple to keep at home.',
          'Ask for the same cut next time if it suits your child.',
        ],
        [
          'Stay next to your child during the cut.',
          'Use a quiet voice, and name each step before it starts.',
          'Give a hug at the end.',
        ],
        [
          'Speak up if your child needs a change of pace.',
          'Ask for the cutting to pause, and start again when your child is ready.',
          'Say thanks to your barber, and note what worked for next time.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you prepare a child for a first haircut?',
      variants: [
        ['Talk about the visit at home, in plain words.', 'Describe the chair, the cape and the sounds.', 'Bring a toy for the chair.'],
        ['Show your child a photo or a short video of a haircut.', 'Try a game of barber at home with a comb.', 'Say that the haircut is a job to do together.'],
        ['A short talk is enough: where you are going, what happens and who is there.', 'Keep the words light.', 'Give a short answer to each question your child asks.'],
        ['Think about what your child likes, and bring it.', 'Pick a time when your child is rested.', 'Arrive with time to look around.'],
        ['Begin the preparation a little before the visit.', 'Let your child pick the toy to bring.', 'Describe the plan in a few short sentences.'],
        ['Tell your child about each step, one at a time.', 'Say that you are staying in the room.', 'Give praise for each small step.'],
      ],
    },
    {
      q: 'What should you tell the barber about a child\'s first haircut?',
      variants: [
        ['Say that this is a first haircut.', 'Describe the cut you want and the length for each part.', 'Mention how your child reacts to new places and to noise.'],
        ['Show a photo of the cut.', 'Say how you style your child\'s hair at home.', 'Ask your barber how to hold the head or where to sit.'],
        ['Mention sounds that bother your child, such as a buzz.', 'Ask your barber to explain each step as it comes.', 'Ask for a break if your child needs one.'],
        ['A short note is useful: the cut, the length and the sounds your child dislikes.', 'Say it when you sit down.', 'Confirm the plan before the cutting starts.'],
        ['Start with the part of the cut that bothers your child only a little.', 'Ask your barber what suits the hair type.', 'Ask how to care for the cut at home.'],
        ['Say what your child likes, such as a song or a toy.', 'Ask your barber to start slowly.', 'Say so early if the plan needs to change.'],
      ],
    },
    {
      q: 'What can you do if your child is nervous in the chair?',
      variants: [
        ['Sit your child on your lap, and ask your barber how to hold the head.', 'Use a quiet voice, and say what is coming next.', 'Ask for a break if your child needs one.'],
        ['Bring a toy or a song to hold your child\'s attention.', 'Give praise when your child sits still.', 'Keep the visit short.'],
        ['Stay in sight and name each step before it starts.', 'Let your child hold the cape or touch a comb.', 'Say so early if the plan needs to change.'],
        ['A rough start is common, so keep the plan simple.', 'Ask your barber to start with the part that bothers your child only a little.', 'Look in the mirror together, and give some praise.'],
        ['Show your child that sitting in the chair is easy for you.', 'Describe the sounds before they start.', 'Ask for the cutting to pause if your child needs it.'],
        ['Think about the visit as a few small wins.', 'Give praise for each one, even a short spell of sitting still.', 'Ask your barber what to try next time.'],
      ],
    },
  ],
};

export default def;
