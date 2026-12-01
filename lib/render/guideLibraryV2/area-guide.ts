// V2 guide topic `area-guide`: one page for the neighbourhoods the owner typed ({areas}). Every sentence works for any area names and claims nothing about those places beyond naming them; {areas} appears only as "readers in {areas}" or "the trip to {shop} from {areas}".
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  when: 'areas',
  allow: [],
  titles: [
    'A haircut guide for readers in {areas}',
    'Planning a visit to {shop} in {place}',
    'Getting a haircut in {place}',
    'What to decide before a haircut visit',
    'How to describe the cut you want',
    'Planning a haircut visit',
  ],
  blurbs: [
    'Read what to decide before a haircut visit, written for readers in {areas}.',
    'Plan the trip to {shop} from {areas}.',
    'See how to plan a visit to {shop} in {place}.',
    'Learn what to say in the chair so the cut comes out the way you pictured it.',
    'Read a short guide to describing a cut in plain words.',
    'Find out what to bring to a haircut visit.',
  ],
  descriptions: [
    'Read a short guide for readers in {areas}: what to decide before the visit and what to say in the chair.',
    'Plan the trip to {shop} from {areas}, with a clear idea of the cut and a photo to show your barber.',
    'Learn how to plan the trip to {shop} in {place}, with a clear idea of the cut and a photo ready to show.',
    'Read how to describe a cut in plain words, from the sides and the back to the top and the neckline.',
    'Read what to settle before a haircut visit, from the length you want to the questions worth asking.',
    'A short guide to a haircut in {place}: choose the cut, bring a photo and speak up in the chair.',
  ],
  blocks: {
    intro: {
      variants: [
        // 0: who it is for, then what to decide first
        [
          'This page is for readers in {areas}.',
          'A good haircut starts with a decision: how short you want the sides, the back and the top.',
          'Settle that first, and the rest of the visit gets easy.',
        ],
        // 1: the photo
        [
          'A photo does more than a paragraph of description.',
          'Find one that shows the cut from the front and from the side, and keep it on your phone.',
          'Your barber can read a lot from a picture, and you can add the details in a few words.',
        ],
        // 2: the words in the chair
        [
          'Most misunderstandings in the chair come from words like short and medium, which mean different things to different people.',
          'Say a guard number, or show the length with your fingers, and the picture gets clearer.',
          'Readers in {areas} can use the same approach with any barber.',
        ],
        // 3: the story of a visit
        [
          'A haircut visit runs smoothly in a simple order.',
          'You say what you want, your barber checks it against your hair, and you agree on a plan before the cutting starts.',
          'Then you look in the mirror at the end and say if anything needs a change.',
        ],
        // 4: how the last cut went
        [
          'Think about your last cut before you book the next one.',
          'Note what you liked, what grew out badly and what you would change.',
          'That short list is the most useful thing you can hand to a barber.',
        ],
        // 5: the barber pages
        [
          'If you are looking for a barber in {place}, the shop pages are the place to start.',
          'They show what the shop offers, so you can pick the cut that fits.',
          'Then think about the words you will use to describe it.',
        ],
      ],
    },
    points: {
      h: 'Before you set out',
      variants: [
        // 0: the cut
        [
          'Decide how short you want the sides and the back.',
          'Think about how much to keep on top.',
          'Find a photo of the cut, and keep it handy.',
          'Say how you style your hair, so your barber can plan around it.',
        ],
        // 1: the words
        [
          'Describe the length in plain words, such as short, medium or long.',
          'Name a guard number if you know it.',
          'Point to the spot in the photo that matters most to you.',
          'Ask your barber to repeat the plan back to you.',
        ],
        // 2: in the chair
        [
          'Tell your barber what you like about your current cut and what you would change.',
          'Ask your barber to explain any term you do not know.',
          'Speak up early if the cut is heading somewhere you did not expect.',
          'Look at the finished cut in the mirror before you stand up.',
        ],
        // 3: after
        [
          'Ask how to style the cut after you leave.',
          'Ask what to say next time to get the same cut.',
          'Note when the shape starts to soften, and plan the next visit from that.',
          'Keep the photo for the next time.',
        ],
        // 4: first time
        [
          'If it is your first visit, say so when you sit down.',
          'Mention how long it has been since your last cut.',
          'Ask questions at any point.',
          'Book the return visit before you leave.',
        ],
        // 5: simple
        [
          'Pick the cut before you book.',
          'Read the shop pages to see what you can ask for.',
          'Bring a note about the parts of the cut that matter most to you.',
          'Agree the plan with your barber before the cutting begins.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Plan the trip to {shop} from {areas}.',
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you pick a time.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Choose the cut first, then the time.',
          'Keep a photo of the cut on your phone.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Plan the trip to {shop} in {place} once the cut is settled.',
          'Think about how you will get there.',
        ],
        [
          'Check the {link:services} page to see the cuts you can ask for.',
          'Readers in {areas} can read it before they book.',
          'Keep the {link:location} page handy for the way there.',
        ],
        [
          'Read the {link:contact} page if you have a question about the visit.',
          'Look for {shop} at {address}.',
          'Plan the rest of your day around the visit.',
        ],
        [
          'Read the {svc:haircut} page before you decide on a cut.',
          'Look at the {link:hours} page, then plan the trip to {shop}.',
          'Bring your phone with the photo on it.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Decide on the cut before you book.',
          'Agree the plan with your barber before the cutting starts.',
          'Ask for any change at any point in the cut.',
        ],
        [
          'A photo and a few plain words are enough to describe a cut.',
          'Ask how to keep the shape between visits.',
          'Plan the next visit as you leave.',
        ],
        [
          'Tell your barber how you style your hair.',
          'Say how short you want the sides and the back.',
          'Look at the finished cut from the front, the sides and the back.',
        ],
        [
          'Note what you liked, and say it next time.',
          'Keep the photo of the cut where you can find it.',
          'Small changes between cuts are easier to judge than big ones.',
        ],
        [
          'A little planning goes a long way.',
          'Know the cut and have a photo ready.',
          'Ask any question you have in the chair.',
        ],
        [
          'Say what you do not want as well as what you do.',
          'A short list of both helps your barber more than a long story.',
          'Take a moment at the end to say how the cut feels to you.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you decide before a haircut visit?',
      variants: [
        ['Decide on the cut, and find a photo of it.', 'Think about the sides, the back and the top.', 'Pick a time that suits your day.'],
        ['Start with the length you want on each part.', 'Think about how you style your hair.', 'Keep your plan simple.'],
        ['Settle the cut first.', 'Then settle the time.', 'Everything else can wait until you sit down.'],
        ['A photo and a clear idea of the length will help.', 'Read the shop pages to see what you can ask for.', 'Ask any question before you book.'],
        ['Think about what you liked and did not like last time.', 'Write it down in a few words.', 'Bring the note with you.'],
        ['Pick the one thing that matters most to you, such as the sides, the top or the neckline.', 'Say it first when you sit down.', 'The rest of the plan follows from that.'],
      ],
    },
    {
      q: 'How can you describe the cut you want?',
      variants: [
        ['Describe the sides, the back and the top, one at a time.', 'Use plain words for length, such as short, medium or long.', 'Say how you want the neckline finished.'],
        ['Start with a photo, then add words.', 'Say which part of the photo you like.', 'Ask your barber to repeat the plan back to you.'],
        ['Say what you like about your current cut.', 'Say what you would change, and why.', 'Ask your barber to explain any term you do not know.'],
        ['The clearest description is short and specific.', 'Name the length for each part.', 'Agree the plan before the cutting starts.'],
        ['Show the length with your fingers if that helps.', 'Point to the part of the photo you mean.', 'Speak up if the cut is going somewhere you did not expect.'],
        ['Use the mirror to describe what you see.', 'Say what to keep and what to change.', 'Check the sides and the back at the end.'],
      ],
    },
    {
      q: 'What should you ask your barber on a visit?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut between visits.', 'Ask how often to come back.'],
        ['Ask what the cut involves before it starts.', 'Ask for a change at any point.', 'Ask about anything that sounds unfamiliar.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask what to say next time to get the same cut.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests for your hair type.', 'Compare it with the photo you brought.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters most to you.', 'Ask it before the cutting starts.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

export default def;
