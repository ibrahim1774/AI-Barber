// V2 guide topic `first-visit-in-place`: the MODEL topic for the writers (docs/guide-writer-brief.md). Check it with
//   npx tsx scripts/check-guide-topic.ts first-visit-in-place
// Why it reads like this: a friendly barber talking to a new customer. Every sentence is advice, with no claim about the shop beyond what a token resolves to. The six wordings of a
// block are six different ANGLES on the same job (not six rewrites of one text): a different first idea, a different order, different sentence shapes, different details.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'What to expect on a first visit',
    'Your first visit in {place}',
    'A first haircut visit in {place}',
    'How to plan a first haircut visit',
    'A first visit guide for {place}',
    'A guide to your first visit',
  ],
  blurbs: [
    'Learn what to plan before a first visit.',
    'Learn how to plan a first visit in {place}.',
    'Find out how to describe the cut you want on a first visit.',
    'See what to plan before a first haircut.',
    'Read how to prepare for a first visit.',
    'Read what to say and what to bring on a first visit.',
  ],
  descriptions: [
    'Find out how to describe the cut you want on a first visit.',
    'Read a short guide to a first visit in {place}.',
    'Find out what to settle before a first haircut, from the cut you want to the questions to ask.',
    'Read what to plan before a first visit in {place}.',
    'Plan a first haircut in {place} with a clear idea of the cut.',
    'Read what to say and what to bring on a first visit.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: starts from the cut
        [
          'Pick a photo of the cut you want before a first visit.',
          'A first visit is simple when you know what you are after.',
          'Start with the cut, then sort out the details: how short on the sides, how much to keep on top, and how you like to style it.',
        ],
        // 1: starts from the unknown
        [
          'A first visit means a new chair, a new barber and a few questions you might not have thought about yet.',
          'Decide on the cut before you sit down, and think about what you like and do not like about your current one.',
          'Then leave a little extra time, so you arrive without a rush.',
        ],
        // 2: a short chat
        [
          'This page is a short guide to a first visit in {place}.',
          'A haircut is a conversation between you and your barber, and most of the work happens in the first minute.',
          'Describe the cut you want, mention anything that bothers you about your hair, and ask whatever comes to mind.',
        ],
        // 3: starts from what to bring
        [
          'Bring a photo of a cut you like and a rough idea of the length.',
          'Add a note about how you style your hair, and mention it when you sit down.',
          'Those details tell a new barber where to start, and the rest is easy to sort out in the chair.',
          'Think about what to say before the visit.',
        ],
        // 4: starts from the nerves
        [
          'Nobody expects you to know the names of every cut.',
          'Describe what you see in a photo or in the mirror, in plain words, and say what you would change.',
          'If a term is new to you, ask your barber to explain it, and speak up early if the cut is heading somewhere you did not expect.',
        ],
        // 5: starts from the place
        [
          'Choosing a barber in {place} is easier when you read the page, check the details and plan ahead.',
          'Decide on the cut before you sit down, so the time in the chair goes on the details instead of the basics.',
          'Write down the length you want for the sides, the back and the top, and bring the note along.',
        ],
      ],
    },
    points: {
      h: 'Things to say and bring',
      variants: [
        // 0: what to say
        [
          'Say how short you want the sides and the back.',
          'Tell your barber what you want to keep on top, and how you style it.',
          'Mention any spot where the hair sits oddly, like a cowlick or a double crown.',
          'Confirm a plan before the cutting starts.',
        ],
        // 1: photos
        [
          'Bring a photo of the cut you have in mind.',
          'Point out the part of the photo you like, and the part you do not.',
          'Keep a second photo ready in case you want to show another angle.',
          'Remember that hair is different from head to head, so treat a photo as a starting point.',
        ],
        // 2: ask the barber
        [
          'Ask your barber to explain any term you do not know.',
          'Ask which length suits your hair type, and why.',
          'Ask how to style the cut at home.',
          'Before you stand up, ask for any change you want.',
        ],
        // 3: before you sit down
        [
          'Decide how much to take off the sides, the back and the top.',
          'Think about a clean neckline and the finish near the ears.',
          'Wear a collar that sits low, so the neck stays clear for the cut.',
          'If you are not sure about a style, say so and ask for advice.',
        ],
        // 4: during the cut
        [
          'Speak up during the cut if something is not what you pictured.',
          'Sit still near the ears and the neckline.',
          'If your plans change halfway, say so, and your barber can adjust the rest of the cut.',
          'Ask questions at any point.',
        ],
        // 5: at the end
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Ask about anything you want adjusted before you stand up.',
          'Ask how to style it yourself, and what to say next time to get the same cut.',
          'If you like it, say so, and a barber will often note the details for your next visit.',
        ],
      ],
    },
    steps: {
      h: 'How the visit goes',
      variants: [
        [
          'Choose the cut you want before you set out.',
          'Save a photo of the cut on your phone.',
          'Sit down and describe the cut you have in mind.',
          'Look at the cut in the mirror and say what to adjust.',
        ],
        [
          'Save a photo of the cut where you can find it.',
          'Write down the length you want for the sides and the top.',
          'Tell your barber that you are new, and describe the cut.',
          'Show the photo and describe the length you want.',
          'Confirm a plan before the cutting starts.',
        ],
        [
          'Think about how you style your hair, and make a note of it.',
          'Arrive with a little time to spare.',
          'Take a seat and explain the cut, one part at a time.',
          'Keep an eye on the mirror as the cut takes shape, and speak up if you want a change.',
        ],
        [
          'Pick the cut, then jot down the details you want to mention.',
          'Tell your barber what you like about your current cut and what bugs you about it.',
          'Ask questions while the cut is under way.',
          'Ask how to look after the cut before you stand up.',
        ],
        [
          'Start with the sides and the back, and decide how short to go.',
          'Move on to the top, and decide how much length to keep.',
          'Choose the finish for the neckline and around the ears.',
          'Bring those choices to the chair and say them in that order.',
        ],
        [
          'Arrive with the cut in mind and a photo if you have one.',
          'Describe the cut in your own words before your barber starts.',
          'When the cut is done, look at the sides and the back in the mirror.',
          'Say what you would change, and ask for the same cut next time if you like it.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Save a photo of the cut on your phone.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Open the {svc:haircut} page before you decide.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'Look at the {link:hours} page before you choose a time.',
          'Use {phone} if you have a question about the visit.',
          'Leave a little time to spare, so the visit starts without a rush.',
        ],
        [
          'Check the {link:location} page, then plan the trip.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Think about the whole visit before you set out, from the way there to the cut you want.',
        ],
        [
          'Read the {link:contact} page if you have a question before the visit.',
          'Look for {shop} at {address}.',
          'Plan the way there, so the visit starts without a rush.',
        ],
        [
          'Open the {svc:fade} page if you want that cut.',
          'The {link:location} page shows the way to {shop}.',
          'Think about the whole visit before you set out.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep a plan simple and speak up during the cut.',
          'Confirm the plan with your barber before the cutting starts.',
          'Ask how to care for the cut at home.',
        ],
        [
          'Decide on the cut before you sit down.',
          'Say how short you want the sides and the back.',
          'A first visit is also a chance to ask questions, so use it.',
        ],
        [
          'Show a photo if you can, and say which part of it you like.',
          'Tell your barber how you style your hair.',
          'Ask for a change at any point if something is not right.',
        ],
        [
          'Bring a photo of the cut you have in mind.',
          'Plain words for length work fine: short, medium or long.',
          'Ask your barber to explain any term you do not know.',
        ],
        [
          'Think of the first visit as the start of a routine.',
          'Say if you want the same cut next time, and ask for the details to be noted.',
          'Ask which length suits your hair type before you decide.',
        ],
        [
          'Be ready to describe the cut in a few plain sentences.',
          'Mention the sides, the back, the top and the neckline.',
          'Speak up early, because small changes are easy to make at the start.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you bring to a first visit?',
      variants: [
        ['Bring a photo of the cut you have in mind.', 'Bring a clear idea of the length for the sides, the back and the top.', 'Bring a note about how you style your hair.'],
        ['A photo is the most useful thing to bring, because it shows the shape and the length at a glance.', 'If you have no photo, describe the cut in plain words.', 'Add what you like about your current cut.'],
        ['Bring yourself and a clear idea of the cut.', 'A photo helps, and so does a short note about the finish you want around the neckline.', 'Bring any question you want to ask.'],
        ['Bring a clear idea of the cut, the length and your styling routine.', 'Bring a photo that shows the cut, and say which part of it you like.', 'Keep another photo ready for a different angle.'],
        ['Start with a photo of a cut you like.', 'Add a few words about the length you want.', 'Ask your barber what else would help next time.'],
        ['The short answer is a photo and a plan.', 'The photo shows the cut, and the plan covers the sides, the back and the top.', 'Anything else you want to ask can wait until you sit down.'],
      ],
    },
    {
      q: 'How should you describe the cut you want?',
      variants: [
        ['Describe the sides, the back and the top, one at a time.', 'Use plain words for length, such as short, medium or long.', 'Say how you want the neckline finished.'],
        ['Start with a photo, then add words.', 'Say which part of the photo you like and which part you would change.', 'Ask your barber to repeat back to you whatever plan you agree.'],
        ['Say what you like about your current cut.', 'Say what you would change, and why.', 'Ask your barber to explain any term you do not know.'],
        ['The clearest description is short and specific.', 'Name the length for each part, and mention how you style your hair.', 'Confirm a plan before the cutting starts.'],
        ['Show the length with your fingers if that helps.', 'Point to the part you mean in a photo you show.', 'Say so early if the cut is going somewhere you did not expect.'],
        ['Use the mirror to describe what you see.', 'Say what you want to keep and what you want to change.', 'Check the sides and the back at the end, and ask for any adjustment.'],
      ],
    },
    {
      q: 'What should you ask on a first visit?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut at home.', 'Ask how to care for the cut at home.'],
        ['Ask your barber to explain any term you do not know.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask what to say next time to get the same cut.'],
        ['Ask whatever you are wondering about, at any point in the visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests for your hair type, then check it against any photo you brought.', 'Ask if any part of the cut needs a change before you stand up.', 'Ask how to describe the cut next time.'],
        ['Start with the question that matters to you.', 'Ask it before you sit down, so the answer shapes a plan.', 'Ask any other question as the cut goes on.'],
      ],
    },
  ],
};

// Added 2026-11-30: whole wordings, a standalone pool and extra questions (docs/guide-writer-brief.md).
def.blocks.intro!.variants.push(
  [
    'A first visit goes better when you treat it as a short chat with a plan.',
    'Think about three things: how short the sides should be, how much to keep on top, and how you like to wear it each morning.',
    'Say those three things in the chair, and ask your barber for ideas if you are unsure.',
  ],
  [
    'Sitting in a new chair can feel odd, and that is fine.',
    'A calm start helps, so take a breath, say hello and describe the cut in plain words.',
    'If you have a photo, show it early, because it saves a lot of guessing.',
    'Ask questions whenever something is unclear.',
  ],
  [
    'Your hair has a history, and a new barber does not know it yet.',
    'Say how long it has been since your last cut, and what you liked or did not like about it.',
    'Mention how your hair behaves, for example if it sticks up at the back or falls to one side.',
    'With those facts in hand, a barber can suggest a cut that suits you.',
  ],
  [
    'The first minute in the chair matters most.',
    'Use it to describe the sides, the back and the top, and to say how you style your hair.',
    'A short, clear request beats a long, vague one.',
    'Your barber can ask follow-up questions after that.',
  ],
  [
    'You do not need the right terms to ask for the right cut.',
    'Plain words work: short on the sides, a bit longer on top, a straight line at the back.',
    'A photo or a hand held against your head shows a length faster than any name.',
    'If a word comes up that you do not know, ask what it means.',
  ],
  [
    'Think of a first visit as the start of a routine with a barber who learns how you like your hair.',
    'Say what you want this time, and what you want to keep in mind for the next cut.',
    'Ask your barber to note the details, or write them down yourself.',
    'That way the second visit goes quicker.',
  ],
);
def.blocks.points!.pool = [
  'Bring a photo of the cut you have in mind.',
  'Say how short you want the sides and the back.',
  'Tell your barber how you style your hair each morning.',
  'Mention any cowlick or double crown before the cutting starts.',
  'Ask your barber to explain any word you do not know.',
  'Describe the length you want in plain words, such as short, medium or long.',
  'Say how long it has been since your last cut.',
  'Tell your barber what you liked about your last cut.',
  'Say what you did not like about your last cut.',
  'Ask which length suits your hair type.',
  'Wear a collar that sits low, so the neckline is easy to see.',
  'Look at the sides and the back in the mirror before you stand up.',
  'Speak up early if the cut is heading somewhere you did not expect.',
  'Ask your barber to repeat your request in plain words before the cutting starts.',
  'Decide how much length to keep on top before you sit down.',
  'Ask how to style your hair after the cut.',
  'Say whether you want the neckline rounded or straight.',
  'Ask for the details of the cut to be noted for your next visit.',
];
def.blocks.steps!.variants.push(
  [
    'Think about what you like and dislike about your current cut.',
    'Pick a photo of a cut you like and save it on your phone.',
    'Sit down and say that you are new.',
    'Describe the sides, the back and the top, one part at a time.',
    'Look in the mirror once the cut is done, and say what to adjust.',
  ],
  [
    'Look at your hair in the mirror and notice where it sits oddly.',
    'Write down any spot you want to mention, such as a cowlick.',
    'Tell your barber about those spots as you sit down.',
    'Ask what to expect while the cut goes on.',
    'Check the back in a hand mirror before you stand up.',
  ],
  [
    'Gather a photo, a short note and a question or two.',
    'Say hello and explain that you are new, and what you have in mind.',
    'Listen to what your barber suggests for your hair type.',
    'Agree a plan in a sentence before the cutting starts.',
    'Check the result from the front, the sides and the back.',
  ],
  [
    'Choose a few style words you like, such as short, tidy or textured.',
    'Say those words and show a photo when you sit down.',
    'Ask your barber what the cut involves.',
    'Watch the mirror as the shape comes together.',
    'Ask how to style the cut before you leave the chair.',
  ],
  [
    'Write down the length you want for each part of your head.',
    'Tell your barber how you style your hair.',
    'Ask for advice on anything you are unsure about.',
    'Say yes to a plan only when it sounds right.',
    'Ask for the details to be noted for your next visit.',
  ],
  [
    'Notice what you would change about your current cut.',
    'Say that to your barber, and name the length you want instead.',
    'Ask for a change at any point during the cut.',
    'When the cut is done, look at the neckline and the edges around the ears.',
  ],
);
def.blocks.local!.variants.push(
  [
    'Plan the trip to {shop} in {place}.',
    'Use {phone} if you have a question about the cut.',
    'Bring a photo and a few notes.',
  ],
  [
    'Check the {link:hours} page before you pick a time.',
    'Keep the {link:location} page handy for the way back to {shop}.',
    'Leave a little extra time so you can talk about the cut.',
  ],
  [
    'Read the {link:services} page to see which cuts you can ask for.',
    'Once the cut is chosen, plan the trip to {shop} in {place}.',
    'Save a photo of the cut on your phone.',
  ],
  [
    'Look for {shop} at {address}.',
    'Open the {svc:haircut} page if you want a closer look at the cut.',
    'Think about the cut on the way, so the request is ready.',
  ],
  [
    'Plan a first visit to {shop}.',
    'Call {phone} if you want to ask a question before you go.',
    'Write down the length you want, so the request is easy to say.',
  ],
  [
    'Find the way to {shop}.',
    'The {link:contact} page is the place to send a question before the visit.',
    'Arrive with a photo of the cut and a rough idea of the length.',
  ],
);
def.blocks.tip!.variants.push(
  [
    'A first visit is easier when you arrive with one clear idea.',
    'Pick the part of the cut that matters most to you, and say it first.',
    'The rest of a plan follows from there.',
  ],
  [
    'Speak up early, because a small change is easy at the start of a cut.',
    'If you are happy halfway through, say so, and your barber will know what to repeat.',
    'Ask for the same cut next time if you like the result.',
  ],
  [
    'Photos do not show how your own hair sits, so describe that too.',
    'Mention a cowlick, a double crown or a spot where the hair lifts.',
    'Ask your barber how the cut works with those spots.',
  ],
  [
    'Plain words are enough.',
    'Short, medium or long gets you most of the way, and a photo does the rest.',
    'Add a note about how you style your hair, and ask any question that comes to mind.',
  ],
  [
    'Keep the visit relaxed.',
    'A haircut is a chat, and you can pause it to ask something at any time.',
    'Look in the mirror before you stand up, and ask for any last adjustment.',
  ],
  [
    'Write down what you liked about the cut as soon as you leave the chair.',
    'Add the length of the sides and how you styled your hair.',
    'Use those notes next time, so your request is short and clear.',
  ],
);
def.faq![0].variants.push(
  ['Bring a photo of the cut you like and a short note about the length.', 'Add anything you want to ask, such as how to style the cut.', 'A low collar helps too, because it keeps the neckline easy to see.'],
  ['The most useful things to bring are a photo and a few plain words about the length.', 'If you can, bring a second photo that shows the back.', 'Bring a question or two as well, so you have something to ask once the talk starts.'],
);
def.faq![1].variants.push(
  ['Use short, plain sentences and cover one part at a time.', 'Say the sides first, then the back, then the top, then the neckline.', 'Add one line about how you style your hair.'],
  ['Start by saying what the cut should look like when it is done.', 'Support that with a photo, and name the length for each part.', 'Ask your barber to say back whatever plan you agree before the cutting starts.'],
);
def.faq![2].variants.push(
  ['Ask which cut suits your hair, and what makes it a good match.', 'Ask what the cut involves, from the first stage to the finish.', 'Ask how to tell when the cut needs a trim again.'],
  ['Ask whatever you are wondering about, because a first visit is the right time.', 'Ask about the finish, the styling and the length.', 'Ask your barber to note the details so the next visit is easier.'],
);
def.faq!.push(
  {
    q: 'Should you tell your barber it is your first visit?',
    variants: [
      ['Yes, say so right away, because a barber can then take a little more time to talk through the cut.', 'It also gives you a natural moment to describe what you want.', 'Mention anything you are unsure about, and ask questions as they come.'],
      ['Yes, it is worth saying, and it takes only a few words.', 'A barber who knows you are new will often explain each step as the cut goes on.', 'Add what you have in mind, and show a photo if you have one.'],
      ['Yes, it helps to say so, because a new customer and a barber start with a short chat.', 'Describe your hair, your last cut and how you style it.', 'Then ask what your barber suggests.'],
      ['Yes, because your barber has no history with your hair yet.', 'Say how it behaved with your last cut, and what you would change.', 'The more you share early, the fewer surprises you meet in the mirror.'],
      ['Yes, and you can say it in one sentence when you sit down.', 'Follow it with the cut you want and the length for each part.', 'If you feel nervous, say that too, and a calm chat will usually follow.'],
      ['Yes, it is always fine to say so, and it usually helps.', 'A short intro opens the chat about the cut you want.', 'Keep it simple: say you are new, show a photo and describe the length.'],
      ['Yes, because a visit goes smoothly when both sides know what to expect.', 'Ask your barber how the visit will go, from the first words to the mirror check.', 'Say what you want to find out, such as how to style the cut.'],
      ['Yes, mention it early and keep it short.', 'Describe the cut next: the sides, the back and the top.', 'Ask to see the result in a mirror from the back before you stand up.'],
    ],
  },
  {
    q: 'Can you change your mind once the cut has started?',
    variants: [
      ['Yes, and the sooner you say so, the easier the change is.', 'Tell your barber what you would like to be different, and point to the spot in the mirror.', 'A calm, plain sentence is enough.'],
      ['Usually yes, as long as you speak up while the cut is under way.', 'Length cannot be put back, so say so early if you want to keep more.', 'Ask your barber what the new plan means for the rest of the cut.'],
      ['Yes, a cut is a conversation, and changes are part of it.', 'Say what you see in the mirror and what you would like instead.', 'Ask what is possible from that point.'],
      ['It depends on how far along the cut is, so say so as soon as you notice.', 'Early on, almost any change is easy.', 'Later on, small adjustments are still possible, such as a little shorter on the sides or a tidier neckline.'],
      ['Yes, and it is better to say so than to say nothing.', 'Start with a question, such as what would change if the sides stayed longer.', 'Make your decision, then agree the new plan in a sentence.'],
      ['Yes, as long as you say it before the part in question is cut.', 'Pause the cut with a polite word, and describe what you want instead.', 'Check in the mirror after each change.'],
      ['You can, and the clearest way is to name the part you mean.', 'Say the sides, the back or the top, and the new length you want there.', 'Ask your barber to say back whatever plan you agree before the cutting continues.'],
      ['Yes, but a change goes smoothly when it is small and specific.', 'Ask for a little more or a little less, and look in the mirror again.', 'If you are unsure, ask for advice before you decide.'],
    ],
  },
);

// Added 2026-12: more whole wordings (guide-writer-brief, measured near-twins).
def.blocks.intro!.variants.push(
  [
    'A short list in your head makes a first visit easier.',
    'Put the length for the sides first, the shape on top second, and the finish at the neckline third.',
    'Say them in that order, and your barber can follow along without guessing.',
    'If something is missing, a quick question sorts it out.',
  ],
  [
    'One small habit helps on a first visit: saying a plan out loud before the cutting starts.',
    'Tell your barber the cut, the length and the way you wear your hair.',
    'Ask your barber to say the plan back in plain words.',
    'If their version sounds different from yours, fix it while the hair is still long.',
  ],
  [
    'Think back to the last cut you liked and the last one you did not.',
    'The difference between them is a very useful clue for a new barber.',
    'Say what made the good one good, such as short sides or a tidy neckline.',
    'Say what went wrong with the other, and ask how to avoid it this time.',
  ],
  [
    'A first visit has a little pause at the start, when your barber looks at your hair and listens.',
    'Use that pause to say what you want rather than what you do not.',
    'Name the cut, the length and the finish, and add a word about your morning routine.',
    'Ask questions after that, whenever you like.',
  ],
  [
    'If you cannot name the cut, describe the shape instead.',
    'Say the sides are tight, the top is long enough to comb, or the back is square.',
    'Words like those give a clear picture, and a photo adds the shape.',
    'A barber can turn that picture into the right length and the right technique.',
  ],
  [
    'A calm first visit starts before you leave.',
    'Choose a photo, write two lines about the length, and pick one question to ask.',
    'Put those on your phone, so they are easy to find.',
    'In the chair, read them out if your mind goes blank.',
  ],
);
def.blocks.steps!.variants.push(
  [
    'Decide whether you want the same cut as before or something new.',
    'Find a photo that matches the cut you picked.',
    'Sit down, say that it is your first visit, and describe the cut.',
    'Listen to the ideas your barber gives, and agree on a plan.',
    'Look at the sides and the back in the mirror before you stand up.',
  ],
  [
    'Think about how much time you usually give your hair each morning.',
    'Tell your barber that when you sit down, so the cut suits your routine.',
    'Describe the length for the sides, the back and the top.',
    'Say yes to a plan only when it sounds right.',
    'When the cut is done, ask how to style it and what to say next time.',
  ],
  [
    'Choose a word or two for the look you want, such as tidy, short or relaxed.',
    'Say those words to your barber, and show a photo if you have one.',
    'Ask what the cut involves and how long the sides will be.',
    'Watch the mirror while the cut takes shape, and speak up if you want a change.',
    'Check the neckline and the edges around the ears before you leave the chair.',
  ],
  [
    'Gather a photo and a note about the length you want.',
    'Tell your barber what you liked and disliked about your last cut.',
    'Ask which length suits your hair type.',
    'Agree a plan, then let the cutting begin.',
    'Ask for the details to be noted, so the next visit is easier to plan.',
  ],
  [
    'Pick the part of your hair that matters most to you, such as the sides or the top.',
    'Say that part first when you sit down.',
    'Add the other parts one at a time, ending with the neckline.',
    'Pause the cut with a polite word if you notice a surprise.',
    'Look at the cut from the back with a hand mirror, and say what to adjust.',
  ],
  [
    'Think of one question you want to ask a barber, such as which length suits your hair.',
    'Greet your barber and say that you are new.',
    'Describe the cut you want, then ask your question.',
    'Follow the cut in the mirror, and say so if something is off.',
    'Say thanks, and ask for the details of the cut to be noted for next time.',
  ],
);
def.blocks.local!.variants.push(
  [
    'When a photo is saved, plan the trip to {shop} in {place}.',
    'Look at the {link:services} page to see what you can ask for.',
    'Think about your request on the way, so it is ready when you sit down.',
  ],
  [
    'Before you set out, look for {shop} at {address}.',
    'Use {phone} if you would like to check a detail before you go.',
    'Leave a little extra time for a chat about the cut.',
  ],
  [
    'Read the {svc:fade} page if the sides are the part you care about most.',
    'Once the cut is chosen, plan a first visit to {shop}.',
    'Pack a photo and a note with the length you want.',
  ],
  [
    'Look at the {link:hours} page when you decide which day suits you.',
    'Find the way to {shop} before you set out.',
    'Pack a photo and a note with the length you want for each part.',
  ],
  [
    'Write your questions down before the visit.',
    'Send one through the {link:contact} page if you want an answer early.',
    'The {link:location} page is worth saving on your phone before you set out.',
  ],
  [
    'Read the {svc:haircut} page to see how the cut is listed.',
    'When the details are settled, plan the trip to {shop} in {place}.',
    'Arrive a few minutes early, so the visit starts without a rush.',
  ],
);
def.blocks.tip!.variants.push(
  [
    'A first visit is a good time to learn what works for your hair.',
    'Ask your barber to point out what suits the shape of your head.',
    'Note the answer, and use it the next time you describe a cut.',
  ],
  [
    'Hold back a little on length if you are unsure.',
    'A barber can always take more off, but cannot put it back.',
    'Ask to start longer on the sides, look in the mirror, and say if you want more off.',
  ],
  [
    'A photo shows the finished shape, and your words show how you wear it.',
    'Use both, and say which one matters more to you.',
    'If the two disagree, mention that early.',
  ],
  [
    'Be honest at the end of the cut.',
    'If something bothers you, say it while you are still in the chair.',
    'A small adjustment is easy at that point.',
    'If you like the cut, say that as well, and note what you liked.',
  ],
  [
    'Pick one question that matters to you and ask it early.',
    'It could be about the length, the finish or how to style the cut.',
    'The answer often shapes the rest of the visit.',
  ],
  [
    'Bring your usual way of wearing your hair to the chair.',
    'Comb it the way you normally do, so your barber sees how it falls.',
    'Mention the part, the fringe and any spot that sticks up.',
    'That picture tells your barber more than a photo can.',
  ],
);
def.faq![0].variants.push(
  ['Bring a photo, a few notes about the length and one question you want to ask.', 'The photo shows the shape, the notes cover the sides, the back and the top, and the question gets the chat going.', 'Keep all three on your phone, so they are easy to find in the chair.'],
  ['The main thing to bring is a clear idea of the cut, and a photo is the easiest way to show it.', 'If you have no photo, bring a few plain words about the length you want.', 'A note about how your hair behaves is a useful extra, such as a cowlick or a part that always falls the same way.'],
  ['Bring the cut you want, in a photo or in words, and a short history of your last cut.', 'Say how long it has been, and what you liked or did not like.', 'That gives your barber a starting point for the new cut.'],
  ['Not much: a photo, a plan and a few questions.', 'Write the plan as one line for each part, the sides, the back and the top.', 'Add a line about how you style your hair, and you are ready.'],
);
def.faq![1].variants.push(
  ['Describe it as a picture first: how the sides, the back and the top should look when it is done.', 'Then add the length for each part in plain words.', 'If your barber asks a question, answer it as plainly as you can.'],
  ['Compare it with your current cut, because that gives your barber a clear starting point.', 'Say what stays the same, such as the part, and what changes, such as shorter sides.', 'Add a photo if you can, and say which part of it you mean.'],
  ['Use your hands: show the length with your fingers and point to where the sides should end.', 'Add a plain word or two, such as tight, neat or relaxed.', 'Ask your barber to repeat whatever plan you agree before the cutting starts.'],
  ['Keep it short and cover one part at a time.', 'Say the sides, the back, the top and the neckline, and use a photo for the shape.', 'If a word is new to you, ask for it to be explained.'],
);
def.faq![2].variants.push(
  ['Ask what the cut involves from start to finish, because that sets clear expectations for the visit.', 'Ask which length suits your hair, and why.', 'Ask how to style the cut so it looks the same after you leave.'],
  ['Ask the question that worries you most, whatever it is.', 'It might be about a spot where the hair sits oddly, or about the shape of the neckline.', 'A calm question early on makes the rest of the visit easier.'],
  ['Ask how often the cut needs a visit to keep its shape.', 'Ask which parts lose their shape first, so you know what to expect.', 'Ask what to say next time, so the request stays short.'],
  ['Ask your barber for a few options if you are unsure about the cut.', 'Ask what each option looks like when it is styled, and what the sides would look like.', 'Choose one, and ask your barber to say back whatever plan you agree.'],
);
def.faq![3].variants.push(
  ['Yes, a short mention is enough, and it takes only a few words.', 'Say it when you sit down, then go on to describe the cut.', 'You can also say what you hope to find out, such as which length suits your hair.'],
  ['Yes, because it lets your barber know to start from the basics.', 'Say how long you have worn your hair this way, and how you style it.', 'Keep it relaxed, and add questions whenever they come.'],
  ['It is a good idea, especially if you have a clear picture of the cut.', 'Say it, show the picture and describe the length.', 'If you are not sure what you want, say that too, and ask for suggestions.'],
  ['Yes, and one plain line is plenty.', 'Try saying that it is your first visit and you would like to talk through the cut.', 'From there, a barber will often ask about your hair and your routine.'],
);
def.faq![4].variants.push(
  ['Yes, and a small, clear change is the easiest kind.', 'Say which part you mean, for example the sides, and how you want it to be different.', 'Ask your barber to check whatever plan you agree with you before going on.'],
  ['Yes, though it is easier early on than late.', 'If the cut is only just starting, almost any plan can change.', 'If most of it is done, ask what is still possible, such as a neater neckline.'],
  ['Usually yes, and a polite pause is a good way to start.', 'Say what you have noticed in the mirror, and what you would like instead.', 'Ask your barber how the change affects the rest of the cut.'],
  ['Yes, it is better to say so than to leave with a cut you doubt.', 'Speak up when the doubt appears, not at the end.', 'Say what you are unsure about, and ask for advice on how to move forward.'],
);

export default def;
