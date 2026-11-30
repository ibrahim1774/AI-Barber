// V2 guide topic `shave-aftercare`: what to do after a shave to keep the finish tidy, and what to say next time.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'After a shave: keeping the finish',
    'Shave aftercare in {place}',
    'What to do after your shave',
    'Keeping a shave looking fresh',
    'After a shave: what to check',
    'Shave upkeep between visits',
  ],
  blurbs: [
    'Read what to do after a shave to keep the finish looking tidy.',
    'Learn how to keep a shave looking fresh in {place}.',
    'See what to leave alone and what to check in the mirror after a shave.',
    'Read when the finish starts to soften and what to say next time.',
    'Find out how to plan the next visit after a shave.',
    'Learn a few habits that keep the lines of a shave sharp.',
  ],
  descriptions: [
    'Learn what to do after a shave to keep the finish tidy: what to leave alone, what to check and when to go back.',
    'Read how to keep a shave looking fresh in {place}, and what to tell your barber next time.',
    'A short guide to shave upkeep: right after the visit, the days that follow and how to plan the next one.',
    'Keep the finish of a shave looking neat with a few habits and a clear idea of when the lines start to soften.',
    'Plan the days after a shave in {place}: small habits, what to avoid and what to say at the next visit.',
    'Read how the finish changes after a shave, and how to decide when to go back.',
  ],
  when: 'shave',
  allow: ['shave'],
  svcGuides: ['shave'],
  blocks: {
    intro: {
      variants: [
        [
          'A shave looks its sharpest right after the visit, and it softens a little as time goes on.',
          'That is normal, because the stubble starts to come back and the lines lose their edge.',
          'A few small habits keep the finish tidy for longer, and the rest is knowing when to go back.',
        ],
        [
          'The work does not end when you leave the chair.',
          'What you do right after the visit, and how you look after the finish, changes how long it lasts.',
          'Read the habits below, then plan the next visit to {shop} in {place}.',
        ],
        [
          'When the shape starts to look blurry at the neckline, the shave is telling you it is time.',
          'Between visits, the aim is to slow that down and leave the fixing to your barber.',
          'Small problems often start with a quick touch-up of the edges.',
          'Keep it simple and let your barber handle the lines.',
        ],
        [
          'If you liked the finish, remember what it looked like right after the visit.',
          'Take a photo from the front and from each side before anything changes.',
          'Then use that photo to decide when the look has gone too far for you.',
          'Show it again at your next visit.',
        ],
        [
          'Shave aftercare is mostly common sense.',
          'Keep your hands off the finished lines, notice how the look changes and plan the next visit before it gets too soft.',
          'You do not need any special tools.',
        ],
        [
          'A close finish is the first thing to soften, since stubble comes back at its own pace.',
          'A lighter finish lasts longer to the eye, because less changes.',
          'Tell your barber how long the look held for you, and they can plan around it.',
        ],
      ],
    },
    points: {
      h: 'Habits that help',
      variants: [
        [
          'Leave the lines alone at first, so the shape stays as your barber set it.',
          'Resist the urge to touch up a spot between visits.',
          'Check the look in daylight once in a while, because it shows small changes.',
          'Take a photo right after the visit so you can compare later.',
        ],
        [
          'Notice when the neckline starts to blur.',
          'Notice when the cheek line loses its edge.',
          'Notice when stubble starts to show in the spots that were smooth.',
          'Any one of those is a good reason to plan the next visit.',
        ],
        [
          'Leave the edges to your barber, because a small slip is easy to see.',
          'A small slip along the jaw is hard to hide, so the chair is the place for it.',
          'If a spot bothers you, point it out and ask your barber to fix it.',
          'Ask whether a quick tidy is possible, and say if you only want the lines done.',
        ],
        [
          'Think about the occasion, since a big event may call for a shave closer to the date.',
          'Tell your barber what is coming up when you plan the visit.',
          'Ask how long the finish usually holds for your style.',
          'Plan the next one while the look is still fresh in your mind.',
        ],
        [
          'Say what you liked about the shave, and what you would change.',
          'Mention if you wanted it closer or lighter than you got.',
          'Ask for the same finish again if you were happy with it.',
          'Tell your barber how long it looked right.',
        ],
        [
          'Use the mirror and a photo, and not the calendar, to decide when it is time.',
          'Look at the neckline first, because it changes first.',
          'Look at the cheek line next.',
          'If both look soft, it is time to go back.',
        ],
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Take a photo of the finish right after the visit.',
          'Leave the lines alone for a few days.',
          'Check the neckline and the cheek line in the mirror every few days.',
          'Plan the next visit when the look starts to soften.',
        ],
        [
          'Look at the finish in good light the next morning.',
          'Make a note of the spot that changes first.',
          'Mention that spot when you book.',
          'Ask for a quick tidy if that is all you need.',
        ],
        [
          'Enjoy the finish while it is fresh and take a photo.',
          'Over the next few days, watch how the lines hold up.',
          'When the edges look blurry, plan a visit.',
          'Bring the photo so your barber can match the finish.',
        ],
        [
          'Notice the first signs of stubble.',
          'Compare the mirror with your photo.',
          'Decide whether you want a full shave again or just the lines tidied.',
          'Tell your barber what you noticed.',
        ],
        [
          'Keep the habits simple: look, compare and leave the lines alone.',
          'Write down how long the finish looked right.',
          'Use that to plan the next visit before it gets too late.',
          'Tell your barber the timing that worked for you.',
        ],
        [
          'Right after the visit, look at the finish once and then leave it alone.',
          'The next morning, check it again in daylight.',
          'Note which line looks softest first, the neckline or the cheek line.',
          'Describe that spot to your barber when you book the next visit.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Look at the {link:hours} page when you plan the next visit.',
          'Look for {shop} at {address} when you head back.',
          'Plan ahead so the finish does not get too soft before you go.',
        ],
        [
          'Open the {svc:shave} page before you book again.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Use {phone} if you have a question about the finish.',
          'Check the {link:hours} page before you choose a time.',
          'Decide how soft you are happy to let the lines get, and plan around that.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question after the shave.',
          'Plan the next visit while the finish still looks good.',
          'Mention how long the look lasted this time.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take the photo you saved to your next visit.',
          'Say how the lines held up since the last time.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Look at the {link:hours} page, then plan the visit.',
          'Tell your barber in {place} how long the finish looked right.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The finish softens a little as it settles, so do not worry if it looks different after a few days.',
          'The shape is still there, and a quick visit brings it back.',
          'Compare the mirror with your photo before you decide.',
        ],
        [
          'Leave the razor work on the edges to your barber.',
          'Small fixes between visits tend to turn into bigger ones.',
          'Ask for a tidy if one spot bothers you.',
        ],
        [
          'Clean lines are easy to see in a photo, so take one.',
          'Next time, show it and say what you want kept the same.',
          'A short note about timing helps your barber plan.',
        ],
        [
          'A lighter finish gives you more time between visits than a close one.',
          'If a close finish softens too fast for you, say so and ask about a lighter one.',
          'Choose the one that fits your routine.',
        ],
        [
          'Notice the neckline first, because it shows the change early.',
          'Notice the cheek line next.',
          'If you notice both, it is time to go back.',
        ],
        [
          'Aftercare is a habit, not a chore.',
          'A calm morning and a quick look in the mirror are enough.',
          'Tell your barber what worked, and ask what else could help.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do after a shave?',
      variants: [
        ['Leave the lines alone at first.', 'Take a photo so you can compare later.', 'Plan the next visit when the finish starts to soften.'],
        ['Check the neckline and the cheek line in the mirror.', 'Those are the first places to change.', 'Mention any spot that bothers you at the next visit.'],
        ['Keep it simple and avoid touching up the lines between visits.', 'A small slip is hard to hide.', 'Ask your barber for a quick tidy if you need one.'],
        ['Notice how the finish changes over a few days.', 'That tells you how often to come back.', 'Tell your barber what you noticed.'],
        ['Decide whether you want the same finish next time.', 'Say what you liked and what you would change.', 'Ask how long the look should hold.'],
        ['Think about your next big event, and plan the visit around it.', 'A shave closer to the date keeps the finish fresh for it.', 'Say so when you book.'],
      ],
    },
    {
      q: 'How long does a shave look fresh?',
      variants: [
        ['It depends on how quickly your hair comes back and how close the finish was.', 'The lines start to soften first.', 'Use a photo to compare as the days go by.'],
        ['A close finish softens sooner than a lighter one.', 'Stubble shows up in the smooth spots first.', 'Ask your barber what to expect for your hair.'],
        ['Look at the neckline and the cheek line.', 'When they look blurry, the shave is ready for a refresh.', 'Mention that when you plan the visit.'],
        ['Everyone is different, so use the mirror and not the calendar.', 'Write down how long it looked right.', 'Tell your barber next time.'],
        ['Think about the occasion coming up.', 'If a photo or an event is on the way, go a little closer to the date.', 'A fresh finish is easy to plan ahead.'],
        ['A lighter finish lasts longer to the eye.', 'A close one needs a quicker rhythm if you like it sharp.', 'Choose the one that matches how often you want to visit.'],
      ],
    },
    {
      q: 'Can you tidy a shave between visits?',
      variants: [
        ['It is better to leave the lines to your barber.', 'A small slip along the jaw shows clearly.', 'Point out the spot and ask for a quick fix.'],
        ['You can check the finish in the mirror and take a photo of any spot you want fixed.', 'Leave the edges alone.', 'Ask your barber to even them out when you visit.'],
        ['The lines depend on steady razor work, which is a job for the chair.', 'The back of the neck is the hardest part to see.', 'Take a photo and show it.'],
        ['If a spot really bothers you, point it out and ask for a quick fix.', 'Taking more off is easy, and putting it back is not, so go slowly.', 'Ask your barber to look it over afterwards.'],
        ['A quick tidy is something a barber can often do between full visits.', 'Ask if that is an option, and say what you want tidied.', 'Check the {link:contact} page for the way to ask.'],
        ['Think of aftercare as watching the finish and noting what changes.', 'Everything else belongs in the chair.', 'Tell your barber what you noticed, so the plan is clear.'],
      ],
    },
  ],
};

export default def;
