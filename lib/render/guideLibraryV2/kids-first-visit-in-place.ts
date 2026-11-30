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
          'Talk about the visit a day or two before, and keep it short and cheerful.',
          'Bring a photo of the cut you want, and tell the barber what your child likes.',
        ],
        [
          'A first haircut is a new chair, a new sound and a new person, and that is a lot for a small child.',
          'Tell your child what the chair is for and why the barber puts a cape on.',
          'Then plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'If your child has never been to the barber, start at home.',
          'Look at a few photos of haircuts together, or watch a short video of a child getting one.',
          'Walk through the visit in plain words, from sitting in the chair to checking the mirror at the end.',
        ],
        [
          'A first haircut is really three small jobs: sit down, hold still and look in the mirror.',
          'Play at it at home with a comb and a towel, so the jobs feel familiar.',
          'Settle on the cut before you go, so the time in the chair stays short.',
        ],
        [
          'Think about what your child likes, and take it along.',
          'A favourite toy makes a strange chair feel a bit more like home.',
          'Ask the barber how to hold your child, and agree on a plan before the clippers come out.',
        ],
        [
          'Pick a cut that fits the way your child sits and moves.',
          'Show a photo, and say how short you want the sides, the back and the top.',
          'Keep your voice light, and let your child watch you sit in the chair first if that helps.',
        ],
      ],
    },
    points: {
      h: 'What to say and bring',
      variants: [
        [
          'Tell your child what happens in the chair, in short sentences.',
          'Say that the barber cuts hair, and that sitting still is the one job your child has.',
          'Show your child the chair and the mirror when you arrive.',
          'Warn your child about the buzz of the clippers before it starts.',
        ],
        [
          'Bring a photo of the cut you want.',
          'Pack a snack or a small toy for the chair.',
          'Throw in a spare shirt, because hair and cape can be a nuisance.',
          'Keep a note of any sounds or touches that bother your child, and mention them.',
        ],
        [
          'Tell the barber that this is a first haircut.',
          'Say how your child reacts to new places and loud noises.',
          'Ask the barber to start with the part that bothers your child least.',
          'Ask for a short break if your child needs one.',
        ],
        [
          'Decide how short you want the sides and the back, and how much to leave on top.',
          'Mention any spot where the hair sticks up or swirls.',
          'Say how you style your child\'s hair at home, if you do.',
          'Ask the barber what suits your child\'s hair.',
        ],
        [
          'Sit your child on your lap if that helps, and ask the barber how to hold the head.',
          'Keep a favourite toy where your child can see it.',
          'Speak quietly, and say what is coming next.',
          'Praise your child for sitting still, even if it is only for a moment.',
        ],
        [
          'Look at the cut together in the mirror at the end.',
          'Ask your child what they think, and say something kind about it.',
          'Ask the barber how to look after the cut at home.',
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
          'Arrive with time to spare, so your child can look around before sitting down.',
          'Sit down, and tell the barber the cut you want while your child settles in.',
          'Look at the cut in the mirror together, and say well done.',
        ],
        [
          'Show your child a picture of a haircut.',
          'Play barber at home with a comb and a towel.',
          'Tell the barber it is a first haircut when you arrive.',
          'Ask the barber to explain each step to your child as it comes.',
        ],
        [
          'Choose the cut, and save a photo of it.',
          'Plan the trip to {shop} in {place} with plenty of time.',
          'Sit with your child in the chair if that helps.',
          'Go over the plan with the barber before the cutting starts.',
          'Check the cut in the mirror when it is done.',
        ],
        [
          'Have a calm chat about the haircut before you leave the house.',
          'Take the toy your child likes most.',
          'Tell the barber the plan in a few short sentences.',
          'Praise your child during the cut, and ask for a break if one is needed.',
        ],
        [
          'Start with the part of the cut that bothers your child least.',
          'Keep your child busy with a song or a game.',
          'Ask the barber to tell you when the cut is nearly done.',
          'Look in the mirror together at the end, and give your child some praise.',
        ],
        [
          'Check the {link:hours} page, and pick a time when your child is rested.',
          'Tell your child where you are going and why.',
          'Describe the cut to the barber one part at a time.',
          'Ask how to look after the cut at home.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Leave early, so your child has time to look around.',
        ],
        [
          'Read about {svc:kids-cut} on its own page before you decide.',
          'Find the way to {shop} on the {link:location} page.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'Use {phone} if you have a question about the visit.',
          'Check the {link:hours} page, then pick a time that suits your child.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Take a photo and a small toy with you.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
          'Read about {svc:kids-cut} on its own page, and think about the cut your child needs.',
          'Tell your child about the trip on the way.',
        ],
        [
          'Look for {shop} at {address}.',
          'Keep the photo ready on your phone when you arrive.',
          'Plan the way there, so the visit starts without a rush.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep the visit short and your voice cheerful.',
          'Praise every small step.',
          'Ask for a break if the chair gets to be too much.',
        ],
        [
          'A first visit is mostly about getting used to the chair.',
          'Expect a rough start, and keep the plan simple.',
          'Ask the barber what would help next time.',
        ],
        [
          'Treat the cut as a short game.',
          'Describe it in simple words, and let your child watch.',
          'Say well done at the end, whatever the cut looks like.',
        ],
        [
          'Bring a photo, and say how you want the sides and the back.',
          'Choose a cut that is easy to keep up at home.',
          'Ask for the same cut next time if it suits your child.',
        ],
        [
          'Stay next to your child during the cut.',
          'Speak quietly, and name each step before it starts.',
          'Finish with a hug.',
        ],
        [
          'Speak up if your child needs a slower pace.',
          'Ask the barber to pause, and start again when your child is ready.',
          'Thank the barber, and note what worked for next time.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you prepare a child for a first haircut?',
      variants: [
        ['Talk about the visit at home, in plain words.', 'Tell your child about the chair, the cape and the buzz of the clippers.', 'Bring a toy for the chair.'],
        ['Show your child a photo or a short video of a haircut.', 'Play barber at home with a comb.', 'Say that the haircut is a job you do together.'],
        ['A short chat is enough: where you are going, what happens and who will be there.', 'Keep your words light.', 'Give a short answer to every question your child asks.'],
        ['Think about what your child likes, and take it along.', 'Pick a time when your child is rested.', 'Arrive early enough to look around.'],
        ['Start talking about the visit a little before you go.', 'Let your child pick the toy to bring.', 'Explain the plan in a few short sentences.'],
        ['Tell your child about each step, one at a time.', 'Say that you are staying in the room.', 'Praise every small step.'],
      ],
    },
    {
      q: 'What should you tell the barber about a child\'s first haircut?',
      variants: [
        ['Say that this is a first haircut.', 'Describe the cut you want and how short each part should be.', 'Mention how your child reacts to new places and loud noises.'],
        ['Show a photo of the cut.', 'Say how you style your child\'s hair at home.', 'Ask the barber how to hold the head, or where your child should sit.'],
        ['Mention sounds that bother your child, such as the buzz of the clippers.', 'Ask the barber to explain each step as it comes.', 'Ask for a break if your child needs one.'],
        ['A short note helps: the cut, the length and the sounds your child dislikes.', 'Say it as soon as you sit down.', 'Go over the plan before the cutting starts.'],
        ['Ask the barber to start with the part that bothers your child least.', 'Ask what suits your child\'s hair.', 'Ask how to look after the cut at home.'],
        ['Say what your child likes, such as a song or a toy.', 'Ask the barber to take it slowly.', 'Speak up early if the plan needs to change.'],
      ],
    },
    {
      q: 'What can you do if your child is nervous in the chair?',
      variants: [
        ['Sit your child on your lap, and ask the barber how to hold the head.', 'Speak quietly, and say what is coming next.', 'Ask for a break if your child needs one.'],
        ['Bring a toy or a song to keep your child busy.', 'Praise your child whenever they sit still.', 'Keep the visit short.'],
        ['Stay where your child can see you, and name each step before it starts.', 'Let your child hold the cape or touch a comb.', 'Speak up early if the plan needs to change.'],
        ['A rough start is common, so keep the plan simple.', 'Ask the barber to start with the part that bothers your child least.', 'Look in the mirror together, and give some praise.'],
        ['Show your child that sitting in the chair is easy by sitting there first.', 'Tell your child about the buzz before it starts.', 'Ask the barber to pause if your child needs it.'],
        ['Think of the visit as a few small wins.', 'Praise each one, even a short spell of sitting still.', 'Ask the barber what to try next time.'],
      ],
    },
  ],
};

export default def;
