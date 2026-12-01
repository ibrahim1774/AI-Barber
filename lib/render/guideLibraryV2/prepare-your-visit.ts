// V2 guide topic `prepare-your-visit`: what to do before a visit so it goes smoothly (the cut, the photo, the plan for the trip).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Preparing for your visit',
    'Get ready for your visit in {place}',
    'A short checklist before a haircut',
    'A checklist for before your haircut',
    'Plan your next haircut in {place}',
    'What to do before you sit down',
  ],
  blurbs: [
    'Read a short checklist to use before you arrive.',
    'Read what to prepare before a visit in {place}.',
    'Find out what to settle before the visit, from the cut to the questions.',
    'Learn what to decide before you sit in the chair.',
    'See which details to settle before you set out.',
    'Plan the cut and the trip before you sit down.',
  ],
  descriptions: [
    'Read a short checklist to use before you arrive: the cut, a photo, a few notes and a plan for the trip.',
    'Get ready for a haircut in {place} with a clear idea of the cut, a photo and a plan for the trip.',
    'Learn what to decide and what to bring before a haircut in {place}.',
    'Use this checklist before a haircut: pick the cut, save a photo and settle what you want to say.',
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
          'A clear plan also gives your barber something solid to work from.',
        ],
        [
          'Think of the visit as three small jobs: the cut, a photo and the trip.',
          'Do them before you leave, and you will not be making decisions on the spot.',
          'Tick each one off before you head out.',
        ],
        [
          'If you wonder where to start, start at the mirror.',
          'Look at your hair and decide what to keep and what to change.',
          'Then find a photo, and plan the trip.',
        ],
        [
          'A short list beats a good memory when you are in the chair.',
          'Write down the cut, the length, how you style your hair and any question you have.',
          'Keep a list with a photo, so both are ready when you sit down.',
        ],
        [
          'Before a visit, stand in front of the mirror and take a proper look.',
          'Check the sides, the back, the top and the neckline of your current cut.',
          'Note what you like and what bugs you, and bring those notes along.',
        ],
        [
          'The visit starts with a plan, well before you sit in the chair.',
          'Write down the cut you want, save a photo and think about how you style your hair.',
          'Once the cut is settled, plan the trip.',
        ],
        [
          'Some people prepare for a haircut by thinking about the sides first.',
          'Decide how short you want them, then move on to the back and the top.',
          'Add a photo, and your request is ready to say out loud.',
        ],
        [
          'A good plan for a haircut fits on the back of an envelope.',
          'Write the cut, the length for each part, and one question you want answered.',
          'Take the note and a photo with you, and the rest is a chat.',
        ],
        [
          'Think about the end result before you think about the shop.',
          'Picture how you want your hair to look on a normal morning, and what you want to do with it.',
          'Choose a cut that fits that picture, and save a photo of it.',
        ],
        [
          'Nobody expects you to arrive with a polished plan, but a rough one helps a lot.',
          'Know the cut you want, even if you can only describe it with a photo.',
          'Add how you style your hair, and any spot where the hair sits oddly.',
        ],
        [
          'A visit goes smoothly when the decisions are already made.',
          'Decide between a small tidy-up and a new shape, and say which one you want.',
          'Pack a photo and a few notes, and leave a little time to spare.',
        ],
        [
          'It helps to look at your last cut before you plan the next one.',
          'Note what held its shape and what lost it, and what you wished were different.',
          'Bring those thoughts with you, and your barber can build on them.',
        ],
        [
          'A smooth haircut visit begins a little before you leave the house.',
          'Spend a few minutes on three things: the cut you want, a photo that shows it and a rough plan for getting there.',
          'With those settled, the chair is for talking about details instead of guessing.',
        ],
        [
          'The questions a barber asks are easy to answer when you have thought about them first.',
          'How short on the sides, how much on top, how do you style it: have a short answer for each.',
          'Jot the answers on your phone, and the visit starts with a clear picture.',
        ],
        [
          'Look at your current cut in daylight, because a dim bathroom mirror hides a lot.',
          'Notice where it has lost its shape, and where it still looks right.',
          'Take that to the chair along with a photo, and your request is half done.',
        ],
        [
          'One saved photo can do more than a long speech.',
          'Choose a picture of a cut you like on hair similar to yours, and keep it somewhere you can find in a second.',
          'Add a sentence about the length you want, and you have a complete request.',
        ],
        [
          'If a haircut feels like a gamble, a little homework changes that.',
          'Decide whether you want the same cut again or something different.',
          'Then work out the details, from the sides to the neckline, before you set out.',
          'A decision made calmly beforehand is easier to explain than one made under a cape.',
        ],
        [
          'Plan for a haircut the way you would plan for any appointment.',
          'Know where you are going, and leave enough time to get there without hurrying.',
          'Know what you want, too, and be ready to say it in a sentence or two.',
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
          'Bring a photo and notes.',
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
          'Keep a photo ready on your phone.',
          'Head to the chair with your request in mind and your questions ready.',
          'Take a last look at your hair in the mirror before you go.',
        ],
      ],
      pool: [
        'Save a photo of a cut you like on your phone before you set out.',
        'Write down how short you want the sides, the back and the top.',
        'Decide whether you want a small tidy-up or a whole new shape.',
        'Look at your hair in the mirror from the front, the sides and the back.',
        'Think about how you style your hair on a normal morning.',
        'Note any spot where your hair sits oddly, like a cowlick or a double crown.',
        'Wear a collar that sits low, so your neck stays clear.',
        'Add a question or two to a short list before you leave.',
        'Leave a little time to spare, so you arrive without a rush.',
        'Think about how long it has been since your last cut, and what you would change.',
        'Pick the finish you want at the neckline before you sit down.',
        'Save photos where you can find them on your phone.',
        'Choose an outfit you can sit in comfortably for a while.',
        'Describe the cut you want in plain words before you go.',
        'List what you like and what you dislike about your current cut.',
        'Plan to ask for advice if you are unsure about the length.',
        'Decide whether you want the sides short or left a little longer.',
        'Bring a second photo that shows the back of the cut you like.',
      ],
    },
    steps: {
      h: 'Before you set out',
      variants: [
        [
          'Look at your hair in the mirror, and decide what to keep.',
          'Choose the cut you want, and save a photo of it.',
          'Write down the length for each part.',
          'Pack the photo and the notes.',
          'Leave with a little time to spare.',
        ],
        [
          'Pick the cut, then pick the details: the sides, the back, the top and the neckline.',
          'Make a note of how you style your hair.',
          'Write down the question that matters most to you.',
          'Put a photo and notes in one place.',
        ],
        [
          'Think about what matters most to you in a cut.',
          'Write it down in plain words.',
          'Save a photo that shows it.',
          'Say your request out loud once, so the words come easily.',
          'Sit down and say it to your barber.',
        ],
        [
          'Save a few photos of cuts you like.',
          'Pick the photo that suits your hair type.',
          'Decide what you would change about the cut in it.',
          'Pack the photo and a note, and set out with time in hand.',
        ],
        [
          'Ask yourself what you want from the cut.',
          'Put the answer into a few plain words.',
          'Check the words against a photo.',
          'Take both with you when you leave.',
          'Say the words as soon as you sit down.',
        ],
        [
          'Settle the cut before the visit.',
          'Check the length you want for the sides, the back and the top.',
          'Gather a photo, notes and a question.',
          'Arrive a few minutes early, and say your request when you sit down.',
        ],
        [
          'Look through photos on your phone for a cut you like.',
          'Delete the ones that do not suit your hair type.',
          'Pick the cut you keep coming back to.',
          'Write down what you would change about it.',
          'Show the photo and the note in the chair.',
        ],
        [
          'Think back to your current cut and how well it held its shape.',
          'Decide whether you want the same cut or a change.',
          'Write the choice in a short note.',
          'Keep the note with a photo, and show both when you sit down.',
        ],
        [
          'Check your hair in daylight, from the front and the sides.',
          'Note any spot that sits oddly, like a cowlick.',
          'Choose a cut that works with that spot, and save a photo of it.',
          'Mention the spot as soon as you sit down.',
        ],
        [
          'Make a short list of what you want to keep and what you want to change.',
          'Add a question or two for the chair.',
          'Read the list over before you go out.',
          'Keep it on your phone, where it is easy to find.',
          'Read it out when you sit down.',
        ],
        [
          'Choose an outfit with a low collar.',
          'Pack only what you need, like your phone with a photo on it.',
          'Leave early enough that nothing feels rushed.',
          'Take a seat and describe the cut in plain words.',
        ],
        [
          'Talk the cut over with a friend or family member who knows your hair.',
          'Pick the details you agree on.',
          'Write them in a note with a photo.',
          'Bring both to the chair.',
          'Ask your barber to repeat your request before the cutting starts.',
        ],
        [
          'Open photos, and pick the cut you want.',
          'Look at your hair in the mirror, and compare it with the photo.',
          'Write down the differences, like shorter sides or a tidier neckline.',
          'Plan how you will get there, and set out a little early.',
          'Sit down, show the photo and read the notes out.',
        ],
        [
          'Think about which part of the cut matters most to you.',
          'Look at that part in the mirror, so you know what you see now.',
          'Write one plain sentence about how you want it to look.',
          'Keep the sentence on your phone beside a photo.',
          'Say the sentence as soon as you sit down.',
        ],
        [
          'Check how you style your hair on a normal morning.',
          'Decide whether you want that routine to stay the same or get simpler.',
          'Choose a cut that fits your answer, and save a photo of it.',
          'Set out with time to spare.',
          'Tell your barber about the routine when you sit down, and show the photo.',
        ],
        [
          'Decide whether you want a small tidy-up or a clear change.',
          'Write that choice at the top of a short note.',
          'Add the length you want for the sides and for the top.',
          'Arrive a few minutes early, and read the note once more.',
          'Hand your phone to your barber, or read the note out.',
        ],
        [
          'Pick the cut, and save a photo of it.',
          'Choose clothes with a low collar, so your neck is clear.',
          'Check that the photo opens quickly on your phone.',
          'Leave in good time.',
          'Say your plan as soon as you sit down.',
        ],
        [
          'Think about what has annoyed you about your current cut.',
          'Write each thing down in a few words, like too bulky at the sides or too short at the back.',
          'Choose a photo that fixes those points.',
          'Take the list along, and walk through it with your barber.',
          'Check each point in the mirror before you stand up.',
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
          'Open the {svc:haircut} page before you decide.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
          'Keep a photo ready on your phone.',
        ],
        [
          'If you want to ask something before you arrive, read the {link:contact} page.',
          'Keep a photo handy on the way there.',
          'Leave a little room to spare.',
        ],
        [
          'Look for {shop} at {address}.',
          'Open the {svc:fade} page if you are thinking about a fade.',
          'Use the trip to think about what you want to say.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'Check the {link:hours} page before you choose a time.',
          'Plan the way there, so the visit starts without a rush.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Pick a cut, and save a photo of it.',
          'Plan the trip, and arrive with a little time to spare.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Think about the cut on the way there.',
          'Keep a photo handy.',
        ],
        [
          'Open the {svc:haircut} page before you settle on the cut.',
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Check a photo and notes once more before you go.',
        ],
        [
          'Call {phone} if a question comes up before the visit.',
          'Plan the trip to {shop} in {place} before the visit.',
          'Keep notes where you can find them.',
        ],
        [
          'Once the cut is chosen, visit {shop}.',
          'Read the {link:contact} page if you have a question.',
          'Take a photo and notes along.',
        ],
        [
          'Find the way to {shop} before you set out.',
          'Check the {link:hours} page for a time that suits you.',
          'Keep your request short, and arrive with a little time to spare.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Read the {link:services} page to pick out the cut you want.',
          'Plan to arrive a few minutes early.',
        ],
        [
          'Look for {shop} at {address}.',
          'Call {phone} if you want to ask something before the visit.',
          'Keep a photo on your phone, where you can find it quickly.',
        ],
        [
          'Check the {link:hours} page for a time that suits you.',
          'Save {address} in your phone before you go.',
          'Pick the cut ahead of time, and write it down.',
        ],
        [
          'Open the {svc:haircut} page to see how the cut is described.',
          'Once a photo is saved, plan the trip to {shop} in {place}.',
          'Use the way there to think through what you want to say.',
        ],
        [
          'Read the {link:contact} page if you would like to ask a question before you set out.',
          'Visit {shop}.',
          'Arrive a few minutes early, so the visit starts without a rush.',
        ],
        [
          'The address is {address}, so put it in your phone before you leave.',
          'Open the {svc:fade} page if you are thinking about a fade.',
          'Spend the trip thinking about the length you want.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep your request short: the cut, a photo and the trip.',
          'Write your notes in plain words.',
          'Before the cutting starts, ask your barber to repeat your request back.',
        ],
        [
          'Decide on the cut before the visit, not in the chair.',
          'Say how short you want the sides and the back.',
          'If you are unsure, ask for advice.',
        ],
        [
          'A photo and a few notes are usually all the request you need.',
          'If you have a doubt, say it early.',
          'Confirm your request before the cutting starts.',
        ],
        [
          'Treat the visit as a chat, not a test.',
          'Bring the questions you want answered, and ask them at the start.',
          'If the cut suits you, ask for the same one next time.',
        ],
        [
          'Give yourself time to arrive without a rush.',
          'Take a last look at your hair in the mirror before you go.',
          'Keep a photo handy.',
        ],
        [
          'Sort out the small things before the visit, like a photo and notes.',
          'Leave the finer details for the chair, where you have a mirror.',
          'Say what you see, and adjust as you go.',
        ],
        [
          'A plan can be rough and still help.',
          'Even a rough idea of the length gives your barber somewhere to start.',
          'Add details as the cut takes shape.',
        ],
        [
          'Bring one clear photo rather than a pile of them.',
          'A single picture is easier to talk about than many.',
          'Say which part of the picture matters most to you.',
        ],
        [
          'Think about how your hair behaves on a normal day.',
          'Tell your barber about any spot that sits oddly.',
          'A cut that works with those spots is easier to live with.',
        ],
        [
          'Plain words work well: short, medium or long.',
          'Add a place on your head if you want to be exact, like above the ears or at the neck.',
          'Ask your barber to point to the length in the mirror.',
        ],
        [
          'If a term is new to you, ask what it means.',
          'Words like taper, blend and guard come up often, so a question about one is normal.',
          'Say what you want in your own words as well.',
        ],
        [
          'Look at the cut in the mirror before you stand up.',
          'Check the sides, the back and the neckline.',
          'Say what you would change while changes are still easy to make.',
        ],
        [
          'Save a photo where you can open it with one tap.',
          'A search through a long camera roll in the chair eats into the time you have to talk.',
          'Put it in a favourites folder before you go.',
        ],
        [
          'Say the most important detail first.',
          'If the neckline matters most, start there, and add the sides and the top afterwards.',
          'A short, ordered request is easier to follow than a long list.',
        ],
        [
          'Do not worry if your plan is not complete.',
          'A photo and one clear sentence are a good start.',
          'Fill in the rest as the cut takes shape, and ask your barber what is suggested.',
        ],
        [
          'Write your plan as a few words, not a speech.',
          'Something like short sides, a little length on top and a tidy neckline says a lot.',
          'Read it out as you sit down.',
        ],
        [
          'Check your plan against your calendar as well as your mirror.',
          'If you have an event coming up, tell your barber, because the finish may change.',
          'Say so at the start.',
        ],
        [
          'A photo of your current cut is a handy extra.',
          'It shows your barber where you are starting from.',
          'Point to what you want to keep and what you want to change.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do before a haircut visit?',
      variants: [
        [
          'Decide on the cut, and save a photo of it.',
          'Write down how short you want the sides, the back and the top.',
          'Plan the trip so you arrive without a rush.',
        ],
        [
          'Look at your hair in the mirror and note what you want to change.',
          'Think about how you style it.',
          'Bring a question or a note along.',
        ],
        [
          'Start with the cut, then a photo, then the trip.',
          'Keep your request short and in plain words.',
          'Check the details of the visit before you leave.',
        ],
        [
          'A short list is enough: the cut you want, a photo and a question.',
          'Mention how you style your hair.',
          'When you sit down, confirm your request with your barber.',
        ],
        [
          'Settle the cut before you leave, while you have time to think.',
          'Save a photo and write a few words.',
          'Then arrive with time to talk.',
        ],
        [
          'Think about what to keep, what to change and what to ask.',
          'Jot each one down on a short note.',
          'Show the note when you sit down.',
        ],
        [
          'Pick the cut you want and describe it in a sentence or two.',
          'Add a photo, and note how short each part should be.',
          'Pack your questions, and leave a little time to spare.',
        ],
        [
          'Look at your last cut first, and decide what worked and what did not.',
          'Choose whether you want a tidy-up or a change.',
          'Bring a photo that shows the result you have in mind.',
        ],
        [
          'Choose the cut you want, and save a photo of it.',
          'Look at your hair in the mirror, and note what you would keep or change.',
          'Plan the trip, and leave a few minutes to spare.',
        ],
        [
          'Settle three things: the cut, the length for each part and how you style your hair.',
          'Put them in a short note on your phone.',
          'Read the note over once before you set out.',
        ],
        [
          'Get your plan in order, and keep it short.',
          'A photo, a sentence about the length and one question are plenty.',
          'Then leave early enough to arrive without hurrying.',
        ],
        [
          'Spend a few minutes with your current cut in the mirror.',
          'Decide whether you want a tidy-up or a change, and look for a photo that matches.',
          'Keep that photo and your questions on your phone, and you are ready.',
        ],
      ],
    },
    {
      q: 'What should you bring to a haircut?',
      variants: [
        [
          'Bring a photo of the cut you have in mind.',
          'Bring a note with the length for each part.',
          'If you have a question, bring that too.',
        ],
        [
          'A photo and a note are the most useful things to bring.',
          'Keep both on your phone, where you can find them.',
          'Add a clear idea of how you style your hair.',
        ],
        [
          'Bring yourself and a plan.',
          'A photo of the cut and a few words about it will do.',
          'If something is on your mind, bring that along as well.',
        ],
        [
          'A photo that shows the cut from the front and the side helps a lot.',
          'Keep another photo ready for the back.',
          'Add a few words about the length you want.',
        ],
        [
          'Start with a photo of a cut you like.',
          'Describe the length you want in a few words.',
          'Ask your barber what else would help on your next visit.',
        ],
        [
          'Bring a photo, notes and a low collar.',
          'Pack only what you need.',
          'Look over the list once more before you go.',
        ],
        [
          'Bring a clear idea of what you want, and one photo that shows it.',
          'A second photo of the back is a bonus.',
          'Think about the questions you want to ask, and bring them in a short note.',
        ],
        [
          'A phone with a few saved photos is usually enough.',
          'Add a note about how you style your hair and any spot that sits oddly.',
          'Bring your questions, and your barber can answer them as the cut goes on.',
        ],
        [
          'Bring a photo of the cut you want, saved on your phone.',
          'Add a short note about the length for the sides, the back and the top.',
          'A question or two for your barber rounds it out.',
        ],
        [
          'Your phone with a photo on it is the one thing worth packing.',
          'A few notes in the same place help.',
          'Anything beyond that is optional.',
        ],
        [
          'Bring a clear idea of the cut, because it matters more than any object.',
          'A photo makes the idea easy to share.',
          'Add a short description of how you style your hair.',
        ],
        [
          'Take two photos if you can, one of the front and one of the back.',
          'Bring words for the length you want too.',
          'If you wear a cap or glasses often, take them along so your barber can see how they sit with the cut.',
        ],
      ],
    },
    {
      q: 'How do you choose the cut before a visit?',
      variants: [
        [
          'Look at photos of cuts you like, and pick the one you keep coming back to.',
          'Check that it suits your hair type.',
          'Ask your barber for advice when you sit down.',
        ],
        [
          'Start with your current cut, and decide what to keep.',
          'Then decide what to change.',
          'Pick a photo that shows the change.',
        ],
        [
          'Think about how you style your hair, and choose a cut that fits that routine.',
          'Ask your barber whether it does.',
          'Adjust your request if the answer is no.',
        ],
        [
          'A cut is easy to choose once you know the length you want.',
          'Decide on the sides, the back and the top.',
          'Then choose the finish for the neckline.',
        ],
        [
          'Look at a few photos, and note what the cuts you like have in common.',
          'Describe that shape in plain words.',
          'Bring the photos along as a reference.',
        ],
        [
          'Start with a direction you like, and say so in the chair if you are still undecided.',
          'Ask for advice on the length and the shape.',
          'Choose a cut, then confirm your request before the cutting starts.',
        ],
        [
          'Choose by the length you can live with, not only by the look in a photo.',
          'Think about how much time you want to spend styling.',
          'Say that to your barber, and ask what suits your hair.',
        ],
        [
          'Begin with what bothers you about your current cut.',
          'Choose a cut that fixes that part, and keep the parts you like.',
          'Show a photo and describe the change in plain words.',
        ],
        [
          'Begin with how you want your hair to look on a normal morning.',
          'Pick a cut that suits that look, and check it against a photo.',
          'Ask your barber if it suits your hair, and adjust your request together.',
        ],
        [
          'Look at photos until the same features keep catching your eye.',
          'Maybe you keep choosing short sides, or a longer top.',
          'Name those features in plain words, and use them as your request.',
        ],
        [
          'Choose by what you want to change, not only by what you want to copy.',
          'List the parts of your cut you like and the parts you do not.',
          'Then pick a photo that keeps the first list and fixes the second.',
        ],
        [
          'Think about how much time you want to spend styling.',
          'A shorter, simpler cut takes less work, and a longer shape asks for more.',
          'Pick the one that fits your mornings, and say so in the chair.',
        ],
      ],
    },
    {
      q: 'Should you bring a photo to a haircut?',
      variants: [
        [
          'Yes, a photo is the quickest way to show the cut you want.',
          'It shows the shape and the length at a glance.',
          'Keep it on your phone, and say which part of it you like.',
        ],
        [
          'Yes, if you can, bring one clear photo.',
          'Pick a picture that shows the cut from the front and the side.',
          'Add a few words about the length for each part.',
        ],
        [
          'Yes, a photo helps, but it is not required.',
          'If you have none, describe the cut in plain words and point to the length on your head.',
          'Your barber can build a plan from that.',
        ],
        [
          'Yes, because words about hair can mean different things to different people.',
          'A picture removes the guesswork.',
          'Treat it as a starting point, since hair differs from head to head.',
        ],
        [
          'It is a good idea, and one photo is plenty.',
          'Choose a photo of a person whose hair type is close to yours.',
          'Ask your barber how the cut would look on your hair.',
        ],
        [
          'Yes, and a second photo of the back is useful too.',
          'Say which parts you like and which parts you would change.',
          'Ask your barber to repeat your request before the cutting starts.',
        ],
        [
          'Usually yes, because a photo saves a lot of explaining.',
          'If you only have a photo of your own old cut, that works as well.',
          'Add a few words about what you would change.',
        ],
        [
          'Yes, bring a photo, and keep it easy to find on your phone.',
          'Show it as soon as you sit down.',
          'Mention if your hair is different from the hair in the picture.',
        ],
        [
          'Yes, one clear photo is worth bringing.',
          'It shows the length and the shape faster than a description.',
          'Keep it on your phone, and show it as you sit down.',
        ],
        [
          'Yes, it helps a lot, though you can do without it.',
          'If you have no photo, describe the length for each part and point to where you want it.',
          'A mirror and a few plain words go a long way.',
        ],
        [
          'Yes, and pick a photo of hair like yours if you can.',
          'Hair type changes how a cut falls, so a similar match tells you more.',
          'Say which part of the picture you want most.',
        ],
        [
          'Yes, since a picture avoids a lot of misunderstanding.',
          'Show the front, and add a second photo of the back if you have one.',
          'Treat the photos as a starting point, and let your barber adjust them to your hair.',
        ],
      ],
    },
    {
      q: 'Do you need to know the name of the cut you want?',
      variants: [
        [
          'No, you do not need the name of a cut.',
          'Describe the sides, the back and the top in plain words.',
          'A photo fills in whatever the words leave out.',
        ],
        [
          'Not at all, because the length for each part matters more than the name.',
          'Say short, medium or long for the sides, the back and the top.',
          'Your barber can translate that into the right cut.',
        ],
        [
          'No, names change from place to place, so plain words work better.',
          'Say what you like about your current cut and what you would change.',
          'Add a photo, and your request is clear.',
        ],
        [
          'No, it helps to know a name, but it is not necessary.',
          'If you know one, say it and add a short description.',
          'If you do not, describe what you see in a photo.',
        ],
        [
          'No, and not knowing the names of cuts is fine.',
          'Point out the part of a photo you like, and say how short you want the sides.',
          'Ask your barber to name the cut so you can use the name on another visit.',
        ],
        [
          'No, you can skip the name and talk about the result.',
          'Say how you want your hair to look and how you style it.',
          'Ask your barber to suggest a cut that fits, and check it against a photo.',
        ],
        [
          'No, a clear description beats a name.',
          'Say how short, how much on top, and how you want the neckline finished.',
          'Confirm your request before the cutting starts.',
        ],
        [
          'No, you do not need the name, only a clear idea of the shape.',
          'Bring a photo, or describe your hair in a few plain sentences.',
          'Ask what the cut is called, and write the name down for later.',
        ],
        [
          'No, plain words and a photo are enough.',
          'Say how short you want each part, and how you style it.',
          'Your barber can supply the name.',
        ],
        [
          'Not really, because the same name can mean different cuts.',
          'Describe the sides, the back and the top instead.',
          'Ask for the name at the end if you want to use it next time.',
        ],
        [
          'No, and a good description is more useful than a name.',
          'Say what you like about the cut in a photo and what you would change.',
          'Add how you style your hair, and your request is complete.',
        ],
        [
          'No, it does not matter, so skip the worry.',
          'Talk about the result you want: short and tidy, longer and shaped, or somewhere between.',
          'Your barber will ask follow-up questions if something is unclear.',
        ],
      ],
    },
  ],
};

export default def;
