// V2 guide topic `cut-aftercare`: general aftercare for any haircut (washing day, styling, sleeping, small habits). About the CUT, never the body.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Haircut aftercare basics',
    'After your haircut in {place}',
    'What to do after a cut at {shop}',
    'How to keep a haircut in shape',
    'Looking after a new haircut',
    'Aftercare for any haircut',
  ],
  blurbs: [
    'Learn a few simple habits for the days after a haircut.',
    'Learn how to look after a new haircut in {place}.',
    'Read what to do after a visit to {shop}.',
    'See how washing day, styling and sleeping change the shape of a cut.',
    'Read which small habits help a haircut keep its shape.',
    'Plan the first days after a haircut with a few easy tips.',
  ],
  descriptions: [
    'Learn what to do after a haircut: when to wash, how to style the shape and which habits help it last.',
    'Read a short aftercare guide for a cut from {shop} in {place}, from washing day to the first morning.',
    'A simple guide to haircut aftercare in {place}: styling, sleeping, hats and when to plan the next visit.',
    'Keep a new cut in shape with a few small habits and a quick check in the mirror.',
    'Plan the days after a haircut: what to do, what to avoid and what to tell your barber next time.',
    'Read how to style a new cut at home and what to ask before you leave {shop}.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A haircut looks sharpest on the first day, and a few small habits help it hold its shape after that.',
          'None of them take long, and most of them are common sense.',
          'Read through the ones below, then ask your barber what suits your cut.',
        ],
        [
          'The first morning after a cut is when you find out how it really sits.',
          'In the chair, your hair is styled by someone else, and at home it is up to you.',
          'Ask for a quick lesson before you leave {shop} in {place}, so the first morning goes well.',
        ],
        [
          'Hair grows out unevenly, so the shape you liked on day one softens a little each day.',
          'That is normal for every cut.',
          'The habits below slow it down, and a photo helps you decide when it is time to go back.',
        ],
        [
          'If your barber styled the cut, notice how it was done.',
          'Watch which way the top was combed and how the sides were left.',
          'You can repeat that at home, and it is the quickest way to get the same look again.',
        ],
        [
          'There is no secret to looking after a haircut.',
          'Wash on a sensible day, dry the hair gently, style it the way it was shaped and leave the edges alone.',
          'Ask any questions while you are still in the chair.',
        ],
        [
          'Aftercare starts before you leave the shop.',
          'Take a photo of the cut from the front, the sides and the back.',
          'Then use the habits below to keep the shape, and show the photo when you plan the next visit.',
        ],
      ],
    },
    points: {
      h: 'Small habits that help',
      variants: [
        [
          'Dry your hair gently with a towel, and pat it instead of rubbing.',
          'Comb the top into place while it is still a little damp.',
          'Let the sides dry the way they were cut.',
          'Check the neckline and the back in a mirror once in a while.',
        ],
        [
          'Ask your barber when to wash for the first time.',
          'Ask which way to dry and comb the top.',
          'Ask how much to do in the morning, and how much to leave alone.',
          'Ask what to say next time to get the same cut.',
        ],
        [
          'Sleep on a smooth pillow, so the top is not flattened or twisted overnight.',
          'Comb the top back into shape in the morning.',
          'Wet the top a little if it will not sit down.',
          'Do not worry about a small cowlick on day one.',
        ],
        [
          'Wear a cap or a hat loosely, so it does not press the edges out of shape.',
          'Take it off and comb the top back into place.',
          'Try not to pull at the sides when you put it on.',
          'Remember that a helmet or a hood flattens the top the same way.',
        ],
        [
          'Leave the edges alone, even when a few hairs stick out.',
          'Do not trim the neckline or the sides yourself.',
          'If a spot bothers you, take a photo and show it to your barber.',
          'Ask if a quick tidy is an option between full cuts.',
        ],
        [
          'Take a photo on the first day, and another one a few days later.',
          'Compare the two and notice what changed.',
          'Tell your barber how long the cut looked right.',
          'Use that to plan the next visit before the shape gets too soft.',
        ],
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Before you leave, take a photo of the cut from three sides.',
          'On washing day, dry the hair gently and comb it into place.',
          'Style the top the way your barber showed you.',
          'Check the shape again in a few days.',
        ],
        [
          'Wake up and look at how the top sits.',
          'Wet it a little if it needs help.',
          'Comb it into its shape, and use your fingers for the finish.',
          'Check the sides and the back in the mirror.',
          'Head out, and keep a hat loose if you wear one.',
        ],
        [
          'Pat the hair dry, and do not rub it.',
          'Comb it the way it was cut.',
          'Let it settle for a moment before you style it.',
          'Look at the finished shape in the mirror.',
        ],
        [
          'At the end of the visit, ask your barber how to style the cut.',
          'Try it at home on the first morning.',
          'Make a note of what worked and what did not.',
          'Bring that note to the next visit.',
        ],
        [
          'Think about how you will sleep, and choose a smooth pillow.',
          'Comb the hair into place in the morning.',
          'Keep your hands off the edges during the day.',
          'Plan the next visit when the shape starts to soften.',
        ],
        [
          'Leave the cut alone for the first day, and enjoy it.',
          'On the second day, practise the styling your barber showed you.',
          'Compare the mirror with your photo every few days.',
          'Plan the next visit when the shape no longer matches.',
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
          'Read the {link:services} page to see what you can ask for next time.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Use {phone} if you have a question about the cut.',
          'Check the {link:hours} page before you choose a time.',
          'Decide how soft you are happy to let the shape get, and plan around that.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question after the cut.',
          'Read about {svc:haircut} on its own page before you plan the next visit.',
          'Plan the next visit while the cut still looks good.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take the photo you saved to your next visit.',
          'Mention how the cut held up since the last time.',
        ],
        [
          'Look at the {link:hours} page, then plan the visit.',
          'Tell your barber in {place} how many days the shape stayed right.',
          'Ask which day of the week suits the way you wash and style.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Every head is different, so ask your barber what suits your cut.',
          'The shape softens a little every day, and that is normal.',
          'Compare the mirror with your photo before you decide it is time.',
        ],
        [
          'Leave the clippers and the trimmers to your barber.',
          'Small fixes at home tend to turn into bigger ones.',
          'Ask for a tidy if one spot bothers you.',
        ],
        [
          'A photo from the first day shows what the cut looked like at its sharpest.',
          'Show it next time and say what you want kept the same.',
          'A short note about timing helps your barber plan.',
        ],
        [
          'Style the cut the way it was shaped, not the way you wish it sat.',
          'If you want a different look, tell your barber at the next visit.',
          'Small changes are easy to plan from a clear photo.',
        ],
        [
          'A good routine is one you can repeat every morning.',
          'Keep it short, and drop anything you do not need.',
          'Tell your barber what worked, and ask what else could help.',
        ],
        [
          'Look at the cut in daylight as well as the mirror at the shop.',
          'Notice what you like and what bothers you.',
          'Bring both to the next visit.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'When should you wash your hair after a haircut?',
      variants: [
        ['Ask your barber, because the answer depends on your style.', 'For most cuts, a normal washing day is fine.', 'Dry the hair gently and comb the top into place.'],
        ['There is no strict rule for a plain cut.', 'Wash when you usually wash, and style the cut the way it was shaped.', 'Ask your barber if your cut needs anything different.'],
        ['Think about the finish your barber gave you.', 'If the top was styled in a certain way, wash when you can repeat it.', 'Ask how to do it before you leave.'],
        ['Washing day is a good time to practise the styling.', 'Comb the top while it is damp, then let it dry in shape.', 'Check the mirror before you head out.'],
        ['Most barbers are happy to answer this one.', 'Ask while you are still in the chair.', 'Take a note of the answer for next time.'],
        ['Wash on a day when you have a few minutes to style the cut.', 'That way you can fix a stray hair right away.', 'Keep a mirror handy for the back.'],
      ],
    },
    {
      q: 'How do you style a new haircut at home?',
      variants: [
        ['Dry the hair gently, then comb the top into place.', 'Use your fingers for the finish.', 'Ask your barber to show you the way they styled it.'],
        ['Start with the shape of the cut.', 'Comb the hair the way it was cut, and let it settle.', 'Do not try to force it into a new shape on day one.'],
        ['Less is usually more.', 'A comb and a little patience are enough for most cuts.', 'Ask your barber what else is worth trying.'],
        ['Watch how your barber styles the cut before you leave.', 'Ask them to slow down if you want to see the steps.', 'Repeat them in the mirror on the first morning.'],
        ['Use the photo you saved as a guide.', 'Match the parting, the way the top lies and the finish.', 'Ask for a change at the next visit if the style does not work for you.'],
        ['Take the time to learn what the top does when it is damp and when it is dry.', 'Style it in the way that suits your morning.', 'Tell your barber what you found.'],
      ],
    },
    {
      q: 'How long should a haircut last?',
      variants: [
        ['It depends on how fast your hair grows out and how short the cut is.', 'Short cuts show the change sooner.', 'Ask your barber what to expect for your style.'],
        ['Watch the mirror instead of the calendar.', 'When the shape no longer looks the way you like, plan the next visit.', 'Use your day one photo to compare.'],
        ['The neckline and the area near the ears soften first.', 'When those lose their clean look, it is a good time to go back.', 'Mention it when you book.'],
        ['Think about your routine.', 'If you have an event coming up, go a little earlier.', 'A fresh cut is easy to plan if you look ahead.'],
        ['A longer cut forgives more, and a short one needs a quicker rhythm.', 'Ask your barber which kind of rhythm suits your style.', 'Tell them how often you would like to visit.'],
        ['Most people settle into a rhythm after a few visits.', 'Keep a note of when the cut looked right.', 'Share it with your barber, and plan around it.'],
      ],
    },
  ],
};

export default def;
