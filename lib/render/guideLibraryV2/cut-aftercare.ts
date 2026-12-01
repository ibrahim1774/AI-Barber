// V2 guide topic `cut-aftercare`: general aftercare for any haircut (washing day, styling, sleeping, small habits). About the CUT, never the body.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Haircut aftercare basics',
    'After your haircut in {place}',
    'What to do after a cut',
    'How to keep a haircut in shape',
    'Looking after a new haircut',
    'Aftercare for any haircut',
  ],
  blurbs: [
    'Learn a few simple habits for the days after a haircut.',
    'Learn how to look after a new haircut in {place}.',
    'Read what to do after a haircut, from the first morning on.',
    'See how washing day, styling and sleeping change the shape of a cut.',
    'Read which small habits help a haircut keep its shape.',
    'Plan the first days after a haircut with a few easy tips.',
  ],
  descriptions: [
    'Learn what to do after a haircut: when to wash, how to style the shape and which habits help it last.',
    'Read a short aftercare guide for a new cut in {place}, from washing day to the first morning.',
    'A simple guide to haircut aftercare in {place}: styling, sleeping, hats and when to plan the next visit.',
    'Keep a new cut in shape with a few small habits and a quick check in the mirror.',
    'Plan the days after a haircut: what to do, what to avoid and what to tell your barber next time.',
    'Read how to style a new cut and what to ask your barber before you leave the chair.',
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
          'Ask for a quick lesson before you leave the chair, so the first morning goes well.',
        ],
        [
          'Hair grows out unevenly, so the shape you liked on day one softens as it grows.',
          'That is normal for every cut.',
          'The habits below slow the change down, and a photo helps you decide when it is time to go back.',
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
          'Aftercare starts before you leave the chair.',
          'Take a photo of the cut from the front, the sides and the back.',
          'Then use the habits below to keep the shape, and show the photo when you plan the next visit.',
        ],
        [
          'Think of the first morning after a cut as a quick test.',
          'Look at how the top lies, how the sides sit and whether the neckline looks even.',
          'Whatever you notice tells you what to ask for next time.',
          'A few simple habits keep the shape in good order from there.',
        ],
        [
          'Daylight tells you more about a cut than a shop mirror does.',
          'Step outside or stand by a window and look at the back and the sides.',
          'Make a note of anything that bothers you while you still remember it.',
        ],
        [
          'Most of the care a haircut needs is plain common sense.',
          'Dry the hair gently, comb it the way it was cut and keep your hands off the edges.',
          'If you have a question, ask it in the chair, because your barber can show you the answer on your own hair.',
        ],
        [
          'A short cut and a longer cut need slightly different habits.',
          'Short sides show every change in the outline, and longer hair mostly needs a little shaping with a comb.',
          'Ask your barber what a normal morning should look like for your length.',
        ],
        [
          'A barber hands over a shape, and the days after the cut decide how long the shape holds.',
          'Sleep, hats, towels and combs all play a small part.',
          'Pay attention to what changes the shape, and you will know what to avoid.',
          'Tell your barber what you noticed when you go back.',
        ],
        [
          'If you only remember one thing, remember the way your barber dried and combed the top.',
          'That direction shapes the whole cut, so keep to it on the first few mornings.',
          'Ask to see the movement once more before you stand up, and watch how the comb travels.',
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
          'Sleep on a smooth pillow, so the top is not flattened or twisted while you sleep.',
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
          'Leave the neckline and the sides to your barber.',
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
      pool: [
        'Pat wet hair dry with a towel and avoid rubbing hard.',
        'Comb the top into place while the hair is still a little damp.',
        'Let the sides dry in the direction of the cut.',
        'Sleep on a smooth pillowcase so the top does not get twisted.',
        'Wear a cap loosely so the edges stay in shape.',
        'Check the neckline and the back with a hand mirror in daylight.',
        'Ask your barber which way to comb the top on a normal morning.',
        'Ask your barber when to wash for the first time after a cut.',
        'Take a photo of your cut from the front, the sides and the back.',
        'Leave the edges alone, even when a few hairs stick out.',
        'Use your fingers for the finish once the top is combed.',
        'Wet the top a little if a stray piece will not lie down.',
        'Write down what your barber says about styling the cut.',
        'Notice which part of the cut softens first and tell your barber when you go back.',
        'Ask for a quick tidy between full cuts if a spot bothers you.',
        'Look at the sides in the mirror before you head out in the morning.',
        'Dry the hair gently and avoid pulling at the sides.',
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
          'Try the steps at home on the morning after the cut.',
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
          'Leave the cut alone at first, and enjoy it.',
          'A little later, practise the styling your barber showed you.',
          'Compare the mirror with your photo every few days.',
          'Plan the next visit when the shape no longer matches.',
        ],
        [
          'Look at the cut in daylight before you do anything else.',
          'Pat the hair dry with a towel if it is damp.',
          'Comb the top in the direction it was cut.',
          'Check the back with a hand mirror.',
          'Tell your barber about anything that looks off when you go back.',
        ],
        [
          'Choose a smooth pillowcase for the night after the cut.',
          'In the morning, check how the top has settled.',
          'Wet the top a little and comb it back into place.',
          'Look at the sides and the neckline in the mirror.',
          'Put on a cap loosely if you wear one.',
        ],
        [
          'Ask your barber how to style the cut before you leave the chair.',
          'Take a photo from the front, the side and the back.',
          'On washing day, comb the top while the hair is damp.',
          'Let the hair dry in the direction of the cut.',
          'Compare the result with your photo.',
        ],
        [
          'Take a close look at the neckline and the sides in daylight.',
          'Make a note of anything that feels uneven.',
          'Style the top the way your barber showed you for a few mornings.',
          'Compare the shape with your photo.',
          'Tell your barber what you noticed when you go back.',
        ],
        [
          'Dry the hair gently with a towel.',
          'Comb the top into place while it is a little damp.',
          'Use your fingers to set the finish.',
          'Look in the mirror from the front and from both sides.',
          'Leave the edges alone and let the shape settle.',
        ],
        [
          'Hold a hand mirror up behind you after you wash.',
          'Check that the neckline sits level.',
          'Look at the sides near the ears.',
          'Take a photo of anything that looks uneven.',
          'Show the photo to your barber when you plan a tidy.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Look at the {link:hours} page when you plan the next visit.',
          'Look for {shop} at {address}.',
          'Plan ahead so the cut does not get too soft before you go.',
        ],
        [
          'Read the {link:services} page to see what you can ask for next time.',
          'Find the way to {shop} on the {link:location} page.',
          'Bring the photo you saved on the day of the cut.',
        ],
        [
          'Use {phone} if you have a question about the cut.',
          'Check the {link:hours} page before you choose a time.',
          'Decide how soft you are happy to let the shape get, and plan around that.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question after the cut.',
          'Open the {svc:haircut} page before you plan the next visit.',
          'Plan the next visit while the cut still looks good.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take the photo you saved to your next visit.',
          'Mention how the cut held up since the last time.',
        ],
        [
          'Look at the {link:hours} page, then plan the visit.',
          'Tell your barber how long the shape stayed right.',
          'Ask what washing routine suits the way you style.',
        ],
        [
          'Once the shape starts to soften, plan the trip to {shop} in {place}.',
          'Check the {link:hours} page for a time that suits you.',
          'Bring the photo from the day of the cut, and say how the cut held up.',
        ],
        [
          'Use {phone} if the cut feels off and you want to ask a question.',
          'Say which part bothers you, so your barber knows where to look.',
          'A photo makes the question easy to answer.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Take the photo you saved on the first day.',
          'Say what you would like kept the same.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Think about what you liked and what you would change.',
          'A short note on your phone keeps the details straight.',
        ],
        [
          'Open the {svc:haircut} page when you want to book the next cut.',
          'Ask your barber how soon a tidy makes sense for your style.',
          'Bring a photo of the cut as it looked on day one.',
        ],
        [
          'Read the {link:contact} page if you would like to ask about a tidy between cuts.',
          'Say which spot bothers you.',
          'Bring a photo of the spot so the question is easy to answer.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Every head is different, so ask your barber what suits your cut.',
          'The shape softens a little as the hair grows out, and that is normal.',
          'Compare the mirror with your photo before you decide it is time.',
        ],
        [
          'Leave the shaping of the edges to your barber.',
          'Small fixes between visits tend to turn into bigger ones.',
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
        [
          'Look at your hair the way a stranger would, from a few steps back.',
          'Small differences in length are easier to spot from a distance.',
          'If something looks off, take a photo and bring it along.',
        ],
        [
          'Do not judge a new cut on the first morning alone.',
          'Hair settles, and the shape often looks different after normal styling.',
          'Give the cut a fair look before you decide to change anything.',
        ],
        [
          'A comb used in the same direction each morning keeps the top neat.',
          'Switching the way you comb makes the top harder to control.',
          'Ask your barber which direction suits your cut.',
        ],
        [
          'Tell your barber what you do on a normal morning.',
          'A cut that suits a quick routine looks different from one that needs time with a comb.',
          'Say how much effort you want to put in, and ask for a shape to match.',
        ],
        [
          'A stray hair or two on the first day is normal.',
          'Leave the edges alone, and see how the shape settles with normal styling.',
          'If something still bothers you, ask for a tidy.',
        ],
        [
          'Keep a photo of the cut on your phone.',
          'It is the easiest way to show your barber what you liked.',
          'Pair the photo with a short note about what you would change.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'When should you wash your hair after a haircut?',
      variants: [
        [
          'Wash on your usual day, unless your barber says the cut needs something different.',
          'A plain cut does not need a special schedule.',
          'After washing, pat the hair dry and comb the top into place.',
        ],
        [
          'Ask your barber, because the answer depends on the style and the finish.',
          'A cut with a styled top may want a different routine from a plain short one.',
          'Ask while you are still in the chair, and save the answer on your phone.',
        ],
        [
          'Usually you can wash on your normal day.',
          'What matters more is how you dry and comb the hair afterwards.',
          'Comb the top while it is damp, and let the sides dry in the direction of the cut.',
        ],
        [
          'Pick a morning when you have a few minutes to style the cut.',
          'Washing day is when you find out how the shape behaves, so give it a little time.',
          'Keep a mirror handy for the back.',
        ],
        [
          'There is no strict rule for most cuts, so wash on your usual day.',
          'If the top was styled in a particular way, ask how to repeat that after washing.',
          'A barber will usually show the steps if you ask.',
        ],
        [
          'Wash when the hair needs it, and do not worry much about the timing.',
          'Dry the hair gently with a towel and comb the top before it sets.',
          'If a stray piece sticks up, wet it a little and comb it down.',
        ],
        [
          'It depends on the style, so check with your barber before you leave.',
          'Some finishes need a damp comb-through, and others dry in place.',
          'Ask which kind you have.',
        ],
        [
          'Wash on your normal day, and pay attention to how the cut dries.',
          'Notice where the top lifts and where the sides sit.',
          'Tell your barber what you saw when you go back.',
        ],
      ],
    },
    {
      q: 'How do you style a new haircut at home?',
      variants: [
        [
          'Dry the hair gently, then comb the top into place.',
          'Use your fingers for the finish.',
          'Ask your barber to show you how the cut was styled before you leave.',
        ],
        [
          'Follow the direction your barber used when the cut was styled.',
          'Comb the top the way it was cut, and let the hair settle.',
          'Do not try to force a new shape on day one.',
        ],
        [
          'Keep things simple, because a comb and a little patience are enough for most cuts.',
          'Comb while the hair is a little damp, then let the top dry in shape.',
          'Ask your barber what else is worth trying.',
        ],
        [
          'Watch how your barber styles the cut before you leave the chair.',
          'Ask for the steps to be slowed down if you want to see each one.',
          'Repeat the steps in the mirror on the morning after the cut.',
        ],
        [
          'Use your photo as a guide.',
          'Match the parting, the way the top lies and the finish.',
          'If the style does not suit your mornings, ask for a change at the next visit.',
        ],
        [
          'Learn what the top does when it is damp and when it is dry.',
          'Style the cut in the way that suits your morning, and keep the steps short.',
          'Tell your barber what you found.',
        ],
        [
          'Style a short cut with a comb and your fingers, and give a longer cut a little more time.',
          'Check the sides and the back with a hand mirror.',
          'Ask your barber which parts need extra attention.',
        ],
        [
          'Begin with hair that is dry or only slightly damp.',
          'Comb the top in the direction of the cut, then check the parting and the sides.',
          'A few quick passes with your fingers usually finish the job.',
        ],
      ],
    },
    {
      q: 'How long should a haircut last?',
      variants: [
        [
          'It depends on the length of the cut and how quickly your hair comes in, so watch the mirror instead of a calendar.',
          'Short cuts show the change sooner.',
          'Ask your barber what to expect for your style.',
        ],
        [
          'A haircut lasts until the shape stops matching your photo from day one.',
          'Compare the mirror with that photo every so often.',
          'When the outline looks soft, plan the next visit.',
        ],
        [
          'The neckline and the area near the ears soften first, so look there.',
          'When those lose their crisp look, it is a good time to go back.',
          'Mention those spots when you book.',
        ],
        [
          'It depends on your routine and your plans.',
          'If you have an event coming up, go back a little earlier.',
          'A fresh cut is easy to plan when you look ahead.',
        ],
        [
          'A longer cut forgives more, and a short one needs a quicker rhythm.',
          'Ask your barber which rhythm suits your style.',
          'Say how often you would like to visit, and plan around that.',
        ],
        [
          'It varies from person to person, so use your own rhythm as the guide.',
          'Keep a note of when the cut looked right and when it started to drift.',
          'Share the note with your barber.',
        ],
        [
          'A cut lasts as long as the sides and the neckline stay tidy for you.',
          'Hair grows out unevenly, so one side may soften before the other.',
          'Check both sides in the mirror.',
        ],
        [
          'There is no fixed answer, because every head and every style is different.',
          'Short styles lose their shape sooner than longer ones.',
          'Ask your barber how your cut grows out.',
        ],
      ],
    },
    {
      q: 'Can you wear a hat after a haircut?',
      variants: [
        [
          'Yes, but wear the hat loosely so it does not press the edges out of shape.',
          'Lift the hat off and comb the top back into place.',
          'A tight cap flattens the top.',
        ],
        [
          'Yes, a hat is fine for most cuts.',
          'Choose a loose one, and avoid pulling it down hard over the sides.',
          'Comb the hair afterwards.',
        ],
        [
          'Usually yes, as long as the hat is not tight.',
          'A snug band can flatten the top and leave a line in the hair.',
          'Lift the hat off and comb the hair before you check the mirror.',
        ],
        [
          'Yes, though a helmet or a hood flattens the top the same way a cap does.',
          'Comb the hair into place when the hat comes off.',
          'Look at the sides in the mirror before you head out again.',
        ],
        [
          'You can, and the main thing is to keep the fit loose.',
          'A looser hat leaves the sides and the neckline alone.',
          'Ask your barber if your style needs any extra care.',
        ],
        [
          'Yes, wear a hat whenever you like, and fix the shape afterwards.',
          'A quick comb or a little water on the top is usually enough.',
          'Check the sides in a mirror before you head out again.',
        ],
        [
          'It is fine for most styles, but a tight hat can pull the edges out of shape.',
          'Put the hat on gently and avoid tugging at the sides.',
          'Look at the neckline once the hat is off.',
        ],
        [
          'Yes, and it helps to know how your top sits under a hat.',
          'Try a loose hat on the morning after the cut and notice what it does.',
          'Tell your barber what you saw, so the cut can be shaped to suit.',
        ],
      ],
    },
    {
      q: 'Is it normal for a new haircut to look different once it settles?',
      variants: [
        [
          'Yes, it is normal, because hair settles and softens after the cut.',
          'The shape you saw in the chair was styled by someone else.',
          'Give the cut some time with normal styling before you decide.',
        ],
        [
          'Yes, a cut often looks a little different once the hair settles.',
          'The finish in the chair and your own styling are rarely identical.',
          'Ask your barber to show how the top was styled.',
        ],
        [
          'Usually yes, and small changes in the first mornings are nothing to worry about.',
          'The top may lie differently, and the edges soften as the hair grows out.',
          'If something still bothers you, take a photo and show your barber.',
        ],
        [
          'Yes, because the cut is styled in the chair and then lives with you.',
          'Your pillow, your hat and your comb all change the shape a little.',
          'Notice what changes the shape and tell your barber.',
        ],
        [
          'It is normal, and a short cut shows every small change.',
          'Compare the mirror with your photo from day one.',
          'If the difference is big, ask your barber to adjust the cut.',
        ],
        [
          'Yes, hair behaves differently once it has dried in its own way.',
          'A cowlick or a stray piece on top often shows up at this stage.',
          'Mention that spot at the next visit, and ask how the cut can allow for it.',
        ],
        [
          'Yes, a freshly styled finish looks different from your own styling.',
          'A barber often styles the top with a comb and a dryer, which is hard to copy exactly.',
          'Ask for a short lesson, and note the steps.',
        ],
        [
          'Yes, and the change is usually small.',
          'The top relaxes, the sides soften and the neckline loses its first crisp look.',
          'Take a photo on day one and another later to compare.',
        ],
      ],
    },
  ],
};

export default def;
