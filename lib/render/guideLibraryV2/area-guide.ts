// V2 guide topic `area-guide`: one page for the neighbourhoods the owner typed ({areas}). Every sentence works for any area names and claims nothing about those places beyond naming them.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  when: 'areas',
  allow: [],
  titles: [
    'Haircuts for customers from {areas}',
    'Visiting {shop} from {areas}',
    'A visit to {shop} in {place}',
    'Planning a haircut trip from {areas}',
    'Getting a haircut in {place}',
    'Planning a haircut trip',
  ],
  blurbs: [
    'Read how customers from {areas} can plan a visit.',
    'Plan a haircut visit to {shop} from {areas}.',
    'See how to plan a trip to {shop} in {place}.',
    'Learn what to settle before a haircut visit from {areas}.',
    'Read a short guide to planning a haircut trip.',
    'Find out how to get ready for a haircut visit.',
  ],
  descriptions: [
    'Plan a haircut visit to {shop} from {areas}: pick the cut, check the details and set out in good time.',
    'Read a short guide for customers from {areas}: what to decide before the trip and what to say in the chair.',
    'Learn how to plan a trip to {shop} in {place}, with a clear idea of the cut and a little time to spare.',
    'Read how to plan a trip from {areas}, check the details and arrive ready to describe the cut.',
    'Read what to settle before a haircut visit, from the cut to the trip, and what to say in the chair.',
    'A short planning guide for a haircut in {place}: choose the cut, check the page and set out without a rush.',
  ],
  blocks: {
    intro: {
      variants: [
        // 0: who it is for
        [
          'Customers come to {shop} from {areas}, and this page is for anyone planning a trip from there.',
          'A haircut visit is easier when the planning is done before you leave home.',
          'Choose the cut first, then sort out the trip, and the time in the chair goes on the details.',
        ],
        // 1: from the trip
        [
          'Whether you live in {areas} or just pass through, a haircut visit starts at home.',
          'Decide on the cut, find a photo if you have one, and think about when you want to go.',
          'Then plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        // 2: the cut first
        [
          'Customers come to {shop} from {areas}, and the first job for every one of them is the same: know the cut you want.',
          'Think about the sides, the back and the top before you set out.',
          'A clear idea of the cut matters more than where you start the trip.',
        ],
        // 3: the planning view
        [
          'This is a short planning guide for a haircut in {place}.',
          'It covers the cut, the visit and what to check before you go.',
          'If you are coming from {areas}, leave a little extra time and read the details on the shop pages first.',
        ],
        // 4: short and practical
        [
          'A trip for a haircut is worth a little thought, especially when you are starting from {areas}.',
          'Check the details, pick the cut and decide what you want to say in the chair.',
          'A few minutes of planning saves a lot of fuss on the day.',
        ],
        // 5: the barber page
        [
          'If you are looking for a barber in {place}, the shop pages are the place to start.',
          '{shop} lists the details on its pages, and you can read them before you set out from {areas}.',
          'Then think about the cut, so you can describe it as soon as you sit down.',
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
          'Say how you style your hair, so the barber can plan around it.',
        ],
        // 1: the plan
        [
          'Check the hours page before you pick a time.',
          'Leave a little extra time for the trip, so you arrive without a rush.',
          'Keep the contact details handy in case you have a question on the way.',
          'Plan the cut and the trip together.',
        ],
        // 2: in the chair
        [
          'Tell your barber what you like about your current cut and what you would change.',
          'Describe the length in plain words, such as short, medium or long.',
          'Ask your barber to explain any term you do not know.',
          'Look at the cut in the mirror before you stand up.',
        ],
        // 3: after
        [
          'Ask how to style the cut at home.',
          'Ask what to say next time to get the same cut.',
          'Note when the shape starts to soften, and plan the next trip from that.',
          'Keep the photo for the next visit.',
        ],
        // 4: first time
        [
          'If it is your first visit, say so when you sit down.',
          'Bring a photo and a few words about the cut.',
          'Ask questions at any point, and speak up if something is not what you pictured.',
          'Plan the return visit before you leave.',
        ],
        // 5: simple
        [
          'Pick the cut before you travel.',
          'Check the details on the shop pages.',
          'Allow time to settle in before the cut starts.',
          'Confirm the plan with your barber before the cutting begins.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Customers come to {shop} from {areas}, and the details of the shop are on its pages.',
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip from {areas} with a little time to spare.',
          'Choose the cut first, then the time.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Plan the trip to {shop} in {place} before the day.',
          'Think about how you will get there, and leave early enough.',
        ],
        [
          'Check the {link:services} page to see the cuts you can ask for.',
          'Setting out from {areas}, give yourself a little extra time.',
          'Keep the {link:location} page handy for the way there.',
        ],
        [
          'Read the {link:contact} page if you have a question about the visit.',
          'Look for {shop} at {address}.',
          'Plan the day around the visit, so nothing feels tight.',
        ],
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'Look at the {link:hours} page, then plan the trip to {shop}.',
          'If you are coming from {areas}, check the details once more before you leave.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Decide on the cut before you set out.',
          'Allow a little extra time for the trip.',
          'Confirm the plan with your barber before the cutting starts.',
        ],
        [
          'A photo and a few plain words are enough to describe a cut.',
          'Speak up early if something is not what you pictured.',
          'Ask how to keep the shape between visits.',
        ],
        [
          'Check the shop pages once more before you leave.',
          'Keep your plan simple.',
          'Ask for any change at any point in the cut.',
        ],
        [
          'Plan the next visit as you leave, so the shape stays neat.',
          'Note what you liked, and say it next time.',
          'Keep the photo of the cut where you can find it.',
        ],
        [
          'A little planning goes a long way.',
          'Know the cut, check the details and arrive in good time.',
          'Ask any question you have in the chair.',
        ],
        [
          'Tell your barber how you style your hair.',
          'Say how short you want the sides and the back.',
          'Look at the finished cut from the front, the sides and the back.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you plan before a haircut trip?',
      variants: [
        ['Decide on the cut, and find a photo of it.', 'Check the hours page and pick a time.', 'Leave a little extra time for the trip.'],
        ['Think about the sides, the back and the top.', 'Plan the way there, so you arrive without a rush.', 'Keep the contact details handy.'],
        ['Start with the cut, then plan the trip.', 'Read the shop pages for the details.', 'Bring a note about how you style your hair.'],
        ['Plan the cut and the trip together.', 'A photo and a clear idea of the length will help.', 'Ask any question before you set out.'],
        ['Check the details on the shop pages.', 'Pick a time that suits your day.', 'Describe the cut in plain words when you sit down.'],
        ['Settle the cut first.', 'Then settle the time, and the way there.', 'Everything else can wait until you sit down.'],
      ],
    },
    {
      q: 'How can you describe the cut you want?',
      variants: [
        ['Describe the sides, the back and the top, one at a time.', 'Use plain words for length, such as short, medium or long.', 'Say how you want the neckline finished.'],
        ['Start with a photo, then add words.', 'Say which part of the photo you like.', 'Ask your barber to repeat the plan back to you.'],
        ['Say what you like about your current cut.', 'Say what you would change, and why.', 'Ask your barber to explain any term you do not know.'],
        ['The clearest description is short and specific.', 'Name the length for each part.', 'Confirm the plan before the cutting starts.'],
        ['Show the length with your fingers if that helps.', 'Point to the part of the photo you mean.', 'Speak up early if the cut is going somewhere you did not expect.'],
        ['Use the mirror to describe what you see.', 'Say what to keep and what to change.', 'Check the sides and the back at the end.'],
      ],
    },
    {
      q: 'What should you ask your barber on a visit?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut yourself.', 'Ask how often to come back.'],
        ['Ask your barber to explain any term you do not know.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask what to say next time to get the same cut.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests for your hair type.', 'Check it against the photo you brought.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters most to you.', 'Ask it before you sit down.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

export default def;
