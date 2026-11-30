// V2 guide topic `fade-aftercare`: what to do after a fade or taper to keep its shape between visits.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Fade aftercare between visits',
    'Keeping a fade in shape in {place}',
    'After a fade or a taper',
    'How to keep a fade looking sharp',
    'Fade and taper upkeep guide',
    'What to do after your fade',
  ],
  blurbs: [
    'Learn how to keep a fade in shape between visits.',
    'Learn how to look after a fade or a taper in {place}.',
    'Read what to do after a visit to {shop} to keep the blend.',
    'See which habits help a fade stay tidy for longer.',
    'Read how to spot when a fade needs a refresh.',
    'Plan the days after a fade with a few simple habits.',
  ],
  descriptions: [
    'Learn what to do after a fade or a taper to keep the shape between visits, and when to ask for a refresh.',
    'Read how to look after a fade in {place}: the sides, the neckline and the top.',
    'A short guide to fade aftercare in {place}: small habits, what to leave alone and when to go back.',
    'Keep the blend tidy between visits with simple habits and a clear idea of when the shape starts to soften.',
    'Plan the days after a fade or a taper: what to do, what to avoid and what to say next time.',
    'Read what to look for in the mirror and when to book the next visit to {shop}.',
  ],
  when: 'fade-or-taper',
  allow: ['fade', 'taper'],
  svcGuides: ['fade', 'taper'],
  blocks: {
    intro: {
      variants: [
        [
          'A fade looks sharpest straight after the cut and softens a little more as the hair grows out.',
          'That is normal, because the short hair on the sides grows out first and the blend loses its edge.',
          'A few small habits keep the shape tidy for longer, and the rest is knowing when to go back.',
        ],
        [
          'The work does not stop when you leave the chair.',
          'How you style the top, how you treat the neckline and how you sleep all change how long the shape lasts.',
          'Read the habits below, then plan the next visit to {shop} in {place}.',
        ],
        [
          'A taper is gentler than a fade, so it forgives a little more.',
          'Both cuts depend on the sides staying short and even.',
          'That means the main aftercare is mostly about leaving the blend alone and watching the mirror.',
          'Take a photo on the day you leave, so you can compare later.',
        ],
        [
          'When the sides start to look fuzzy, the fade is telling you it is time.',
          'Between visits, the goal is to slow that down and not to fix it yourself.',
          'Trying to even things out at home is where small slips tend to happen.',
          'Keep your hands off the blend and let your barber handle it.',
        ],
        [
          'If you liked the cut, remember what it looked like on day one.',
          'Take a photo from the side and the back before the shape starts to change.',
          'Then use that photo to decide when the cut has gone too far for you.',
          'Show it again at your next visit to {shop}.',
        ],
        [
          'Fade aftercare is mostly common sense.',
          'Style the top gently, leave the sides alone, and plan the next visit before the blend gets too soft.',
          'A little attention goes a long way, and you do not need any special tools.',
        ],
      ],
    },
    points: {
      h: 'Habits that help',
      variants: [
        [
          'Leave the sides and the neckline alone and let the blend do its work.',
          'Style the top with your fingers or a comb, so the sides stay untouched.',
          'Check the back in a mirror once in a while, because you cannot see it easily.',
          'Take a photo on day one so you can compare as it grows out.',
        ],
        [
          'Dry your hair gently and comb it into place before you head out.',
          'Avoid pulling at the edges near the ears.',
          'Wear a cap loosely so the sides are not pressed flat.',
          'Brush off loose hair at the neck, so the line stays easy to see.',
        ],
        [
          'Notice when the short sides start to look fuzzy.',
          'Notice when the line at the back of the neck loses its shape.',
          'Notice when the top covers the blend and hides the contrast.',
          'Any one of those is a good reason to plan the next visit.',
        ],
        [
          'Leave the clippers to your barber when the blend needs evening out.',
          'A small slip near the ears is hard to hide.',
          'If a spot bothers you, point it out and ask your barber to fix it.',
          'Ask whether a quick tidy is possible, and say if you only want the edges done.',
        ],
        [
          'Sleep on a smooth pillow so the top does not get flattened or twisted.',
          'Comb the top back into shape in the morning.',
          'Wet the top a little if it will not sit down.',
          'Try not to pull a hat on and off all day.',
        ],
        [
          'Ask your barber how often to come back for your style.',
          'Mention how fast your hair grows out and how short you like the sides.',
          'Say if you would like a taper next time to give the cut more room.',
          'Ask for the same cut again if you were happy with the result.',
        ],
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Take a photo of the cut on the first day.',
          'Style the top the same way each morning.',
          'Check the sides and the back in the mirror every few days.',
          'Plan the next visit when the blend starts to soften.',
        ],
        [
          'Dry and comb the top into place.',
          'Check the neckline in a mirror.',
          'Leave the sides alone, even when a few hairs stick out.',
          'Go back to your barber when the shape no longer matches the photo.',
        ],
        [
          'Look at the blend in good light every now and then.',
          'Make a note of the spot that bothers you most.',
          'Mention that spot when you book.',
          'Ask for a quick refresh if that is all you need.',
        ],
        [
          'Style the top gently in the morning.',
          'Keep a hat loose.',
          'Notice the first signs of a fuzzy edge.',
          'Compare the mirror with your photo, and decide if it is time.',
          'Tell your barber what you noticed.',
        ],
        [
          'On day one, enjoy the cut and take a photo.',
          'Over the next few days, check the sides and the back.',
          'When the sides look longer than you like, plan a visit.',
          'Bring the photo so your barber can match the shape.',
        ],
        [
          'Keep the habits simple: comb, check and leave the blend alone.',
          'Write down how long the cut looked right.',
          'Use that to plan the next visit before it gets too late.',
          'Tell your barber the timing that worked for you.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Look at the {link:hours} page when you plan the next visit.',
          'Look for {shop} at {address} when you head back.',
          'Plan ahead so the cut does not get too soft before you go.',
        ],
        [
          'Open the {svc:fade} page before you book the next visit.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Use {phone} if you have a question about the cut.',
          'Check the {link:hours} page before you choose a time.',
          'Decide how soft you are happy to let the blend get, and plan around that.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question after the cut.',
          'Open the {svc:taper} page if you want a softer blend next time.',
          'Plan the next visit while the cut still looks good.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take the photo you saved to your next visit.',
          'Mention how the blend held up since the last time.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Look at the {link:hours} page, then plan the visit.',
          'Tell your barber how long the shape lasted this time.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The blend softens a little as the hair grows out, so do not worry if it looks different after a few days.',
          'The shape is still there, and a quick visit brings it back.',
          'Compare the mirror with your photo before you decide.',
        ],
        [
          'Leave the clippers to your barber.',
          'Small fixes between visits tend to turn into bigger ones.',
          'Ask for a tidy if one spot bothers you.',
        ],
        [
          'Sharp edges are easy to see in a photo, so take one.',
          'Next time, show it and say what you want kept the same.',
          'A short note about timing helps your barber plan.',
        ],
        [
          'A taper gives you more time between visits than a fade.',
          'If the fade softens too fast for you, say so and ask about a taper.',
          'Choose the one that fits your routine.',
        ],
        [
          'Notice the neckline first, because it shows the change early.',
          'Notice the sides next.',
          'If you notice both, it is time to go back.',
        ],
        [
          'Aftercare is a habit, not a chore.',
          'A calm morning routine and a quick look in the mirror are enough.',
          'Tell your barber what worked, and ask what else could help.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you keep a fade looking sharp between visits?',
      variants: [
        ['Style the top gently and leave the sides and the neckline alone.', 'Check the shape in the mirror every few days.', 'Plan the next visit when the blend starts to look soft.'],
        ['Take a photo on the first day.', 'Compare it with the mirror as the hair grows out.', 'Show the photo to your barber when you go back.'],
        ['Most of it is about timing.', 'A fade is sharpest early on, so plan the next visit before it gets too soft.', 'Ask your barber how often suits your style.'],
        ['Avoid trying to even out the sides yourself.', 'A small mistake around the ears is easy to make and hard to hide.', 'Ask your barber for a quick tidy if one spot bothers you.'],
        ['Keep the top neat, and it will frame the sides.', 'A well combed top makes the blend easier to see.', 'Keep a hat loose so it does not flatten the edges.'],
        ['Look at the back of the neck, because it changes first.', 'When the line there looks fuzzy, the fade is ready for a refresh.', 'Mention that when you plan the visit.'],
      ],
    },
    {
      q: 'When should you go back for the next fade?',
      variants: [
        ['Go back when the blend stops looking the way you like.', 'Look at the sides, the neckline and the way the top sits.', 'Use your day one photo to compare.'],
        ['It depends on your hair and on how short you like the sides.', 'Short sides soften sooner than longer ones.', 'Ask your barber what to expect for your style.'],
        ['Plan the next visit before the cut looks too soft.', 'Waiting too long means the barber has more to do.', 'Say how long the cut looked right last time.'],
        ['Think about the occasions coming up.', 'If a photo or an event is on the way, go a little earlier.', 'A fresh blend is easy to book if you plan ahead.'],
        ['Watch the neckline and the area around the ears.', 'They show the change first.', 'When you see it, plan the visit.'],
        ['A taper lasts a little longer than a fade, because the change is gentler.', 'A fade needs a quicker rhythm if you like it sharp.', 'Choose the one that matches how often you want to visit.'],
      ],
    },
    {
      q: 'What can you do about a fade that has softened?',
      variants: [
        ['It is better to leave the blend to your barber.', 'A small slip around the ears shows clearly.', 'Point out the spot and ask for a quick fix.'],
        ['You can comb the top and tidy loose hair at the neck.', 'Leave the sides and the edges alone.', 'Ask your barber to even them out at your next visit.'],
        ['The blend depends on even clipper work, which belongs in the barber chair.', 'The back is the hardest part to see.', 'Take a photo of any spot that bothers you and show it.'],
        ['Start by checking the shape in the mirror and noting what bothers you.', 'Then ask your barber whether a refresh is worth it now or later.', 'Taking more off is easy, and putting it back is not.'],
        ['A barber can often do a quick tidy between full cuts.', 'Ask if that is an option, and say what you want tidied.', 'Check the {link:contact} page for the way to ask.'],
        ['Think of your own care as the top and the loose ends.', 'Everything else belongs in the chair.', 'Tell your barber what you noticed, so nobody is surprised.'],
      ],
    },
  ],
};

export default def;
