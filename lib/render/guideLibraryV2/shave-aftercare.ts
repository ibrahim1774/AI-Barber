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
          'Read the habits below, then plan the next visit around them.',
        ],
        [
          'When the shape starts to look blurry at the neckline, the shave is telling you it is time.',
          'Between visits, the aim is to slow that down and leave the fixing to your barber.',
          'Small problems often start when the edges are touched up between visits.',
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
          'Keep your hands off the finished lines, notice how the look changes and plan the next visit before the lines get too soft.',
          'You do not need any special tools.',
        ],
        [
          'A close finish is the first thing to soften, since stubble comes back at its own pace.',
          'A lighter finish lasts longer to the eye, because less changes.',
          'Tell your barber how long the look held for you, and a plan can be built around that.',
        ],
        [
          'After a shave, the main job is to watch and wait.',
          'The neckline and the cheek line show the first changes, and a photo makes those changes easy to see.',
          'Use the photo and the mirror to decide when to go back.',
        ],
        [
          'A shave leaves a very defined finish, and that finish changes a little as time goes on.',
          'A calm routine of looking, comparing and planning is all it takes.',
          'Leave the work on the edges to the chair.',
        ],
        [
          'Some people like a finish that stays sharp, and some like a softer look as time goes on.',
          'Knowing which one you prefer decides when you plan the next visit.',
          'Say it to your barber, and the timing gets easier each time.',
        ],
        [
          'Think of the days after a shave as a short test of the finish you chose.',
          'Notice what stays crisp, what blurs first and what you would ask for next time.',
          'Those notes make the next shave easier to plan.',
        ],
        [
          'If a big occasion is coming up, the timing of a shave matters as much as the shave itself.',
          'A visit closer to the date keeps the lines at their sharpest.',
          'Plan the visit early and say what the occasion is.',
        ],
        [
          'You can leave the chair with a clear idea of what comes next.',
          'Look at the finish, take a photo and ask how long it usually holds.',
          'A small amount of planning keeps the look tidy for longer.',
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
      pool: [
        'Take a photo of the finish as soon as you are out of the chair.',
        'Look at the neckline in the mirror every few days.',
        'Notice when the cheek line starts to lose its edge.',
        'Leave the lines to your barber.',
        'Tell your barber how long the finish looked right.',
        'Say what you liked about the last shave when you plan the next visit.',
        'Plan the next visit before the lines get too soft.',
        'Ask your barber how long a close finish usually holds.',
        'Mention if you wanted the finish closer or lighter than you got.',
        'Check the finish in daylight, because daylight shows small changes.',
        'Point out any spot that bothers you and ask for a quick fix.',
        'Bring a photo of the finish you liked to the next visit.',
        'Think about the next big event and plan the visit around the date.',
        'Ask whether a quick tidy of the lines is possible between full visits.',
        'Write down the timing that worked for you.',
        'Compare the mirror with your photo before you decide it is time to go back.',
        'Ask for a lighter finish next time if a close one softens too fast for you.',
        'Choose the finish that fits how often you want to visit.',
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
        [
          'Ask your barber how long the finish should hold before you leave the chair.',
          'Take a photo from the front and from each side.',
          'Check the lines in the mirror when the day is over.',
          'Plan the next visit once the neckline starts to blur.',
        ],
        [
          'Look at the finish in a mirror that has good light.',
          'Take a photo of the finish before anything changes.',
          'Leave the lines alone, and watch which one softens first.',
          'Say which line it was when you plan the next visit.',
        ],
        [
          'Decide what you liked about the shave and what you would change.',
          'Write a short note in your phone, with the finish and the timing.',
          'Look at the note when the lines begin to soften.',
          'Share the note with your barber at the next visit.',
        ],
        [
          'Check the neckline in the mirror the next morning.',
          'Compare the finish with the photo you took.',
          'Notice whether the edges or the stubble changed first.',
          'Plan a visit as soon as the look no longer fits what you want.',
        ],
        [
          'Think about whether you want the same finish next time.',
          'Note anything you would like closer, lighter or sharper.',
          'Plan a visit before a big occasion, so the finish is fresh for it.',
          'Tell your barber the plan when you sit down.',
        ],
        [
          'Enjoy the first day and let the finish settle.',
          'Look at the lines again in daylight and take a second photo.',
          'Hold the two photos side by side to see what changed.',
          'Show them to your barber and ask what to adjust next time.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Look at the {link:hours} page when you plan the next visit.',
          'Look for {shop} at {address} when you plan the trip.',
          'Plan ahead so the finish does not get too soft before you go.',
        ],
        [
          'Open the {svc:shave} page before you book again.',
          'Plan the trip to {shop} in {place}.',
          'Say how the finish held up since the last shave.',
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
        [
          'Plan a first visit to {shop}.',
          'See the {svc:shave} page for the finishes you can ask for.',
          'Say how the lines held up since your last shave.',
        ],
        [
          'Use {phone} to ask about a quick tidy between shaves.',
          'Think about the date of any big event when you pick a time.',
          'Bring the photo of the finish you liked.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Tell your barber what you noticed after the last shave.',
          'Ask which finish suits the timing you want.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Plan the next shave before the lines get too soft.',
          'Say how long the last finish looked right.',
        ],
        [
          'Read the {link:contact} page to ask how soon to come back.',
          'Visit {shop}.',
          'Show your photo and say what you liked.',
        ],
        [
          'Open the {svc:shave} page to see the shave options again.',
          'Look at the {link:hours} page to pick a time before a big event.',
          'Tell your barber in {place} what you would change.',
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
        [
          'Daylight shows small differences that a bathroom mirror can hide.',
          'Check the lines by a window before you decide anything.',
          'A photo helps you compare the finish as it softens.',
        ],
        [
          'A big event is a strong reason to time a shave carefully.',
          'Go a little closer to the date, and the lines stay sharp when it counts.',
          'Tell your barber about the date when you plan the visit.',
        ],
        [
          'Say what you want next time while the finish is fresh in your mind.',
          'A few plain words such as closer, lighter or sharper are enough.',
          'Your barber can use those words to set the passes.',
        ],
        [
          'The lines are the first thing to change, and the stubble follows.',
          'Look at the edges before anything else.',
          'That order helps you pick the right moment to go back.',
        ],
        [
          'Different areas change at different speeds.',
          'The neck often changes before the cheeks, and the cheek line changes before the chin.',
          'Tell your barber which area you notice first.',
        ],
        [
          'Keep the photo and the note together in one place.',
          'Both are useful the next time you sit down.',
          'A barber can read them in a few seconds and plan the work.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do after a shave?',
      variants: [
        ['Leave the lines alone at first, take a photo and plan the next visit.', 'The photo lets you compare as the finish softens.', 'Plan the next visit when the lines start to blur.'],
        ['Check the neckline and the cheek line in the mirror, because those are the first places to change.', 'Mention any spot that bothers you at the next visit.', 'A note on your phone is enough.'],
        ['Keep it simple and avoid touching up the lines between visits.', 'A small slip is hard to hide.', 'Ask your barber for a quick tidy if you need one.'],
        ['Notice how the finish changes over a few days, because that tells you how often to come back.', 'Tell your barber what you noticed.', 'The timing can then be planned around you.'],
        ['Decide whether you want the same finish next time.', 'Say what you liked and what you would change.', 'Ask how long the look should hold.'],
        ['Think about your next big event, and plan the visit around it.', 'A shave closer to the date keeps the finish fresh for it.', 'Say so when you book.'],
        ['Look at the finish in daylight and take a photo.', 'That gives you a clear record to compare against later.', 'Show it to your barber at the next visit.'],
        ['Mostly watch and wait.', 'The finish changes slowly, and the lines go soft before anything else.', 'Leave the fixing to the chair.'],
      ],
    },
    {
      q: 'How long does a shave look fresh?',
      variants: [
        ['It depends on how quickly your hair comes back and how close the finish was.', 'The lines start to soften first.', 'Use a photo to compare as time goes by.'],
        ['A close finish softens sooner than a lighter one, because stubble shows up in the smooth spots first.', 'Ask your barber what to expect for your hair.', 'Note your own timing for next time.'],
        ['It depends on the finish, and the neckline and the cheek line show the answer.', 'When they look blurry, the shave is ready for a refresh.', 'Mention that when you plan the visit.'],
        ['Everyone is different, so use the mirror and not the calendar.', 'Write down how long the finish looked right.', 'Tell your barber next time.'],
        ['It depends on the occasion coming up.', 'If a photo or an event is on the way, go a little closer to the date.', 'A fresh finish is easy to plan ahead.'],
        ['A lighter finish lasts longer to the eye, and a close one needs a quicker rhythm if you like it sharp.', 'Choose the one that matches how often you want to visit.', 'Tell your barber which you prefer.'],
        ['It varies, and your own hair is the biggest factor.', 'A person with fast stubble sees the change sooner.', 'Ask your barber what usually happens with your hair.'],
        ['It depends on how sharp you like the lines.', 'A person who wants crisp edges will notice the first softening, and a person who likes a relaxed look will wait longer.', 'Say which one you are.'],
      ],
    },
    {
      q: 'Can you tidy a shave between visits?',
      variants: [
        ['It is better to leave the lines to your barber, because a small slip along the jaw shows clearly.', 'Point out the spot and ask for a quick fix.', 'Take a photo to make the request easy.'],
        ['Check the finish in the mirror and take a photo of any spot you want fixed, but leave the edges alone.', 'Ask your barber to even them out when you visit.', 'A short visit may be possible.'],
        ['The lines depend on steady razor work, which is a job for the chair.', 'The back of the neck is the hardest part to see.', 'Take a photo and show it.'],
        ['If a spot really bothers you, point it out and ask for a quick fix.', 'Ask your barber to look it over, and say what you would like changed.', 'Go slowly with any request.'],
        ['A quick tidy is something a barber can often do between full visits.', 'Ask if that is an option, and say what you want tidied.', 'A short question before you go can save time.'],
        ['Think of aftercare as watching the finish and noting what changes.', 'Everything else belongs in the chair.', 'Tell your barber what you noticed, so the plan is clear.'],
        ['Leave the edges to a barber, because the neck and the jaw are hard to see well.', 'A quick tidy keeps the shape without a full shave.', 'Ask what is possible.'],
        ['Mostly no, and for good reason.', 'A barber shave relies on slow, even strokes.', 'A short visit is the better answer for any small change.'],
      ],
    },
    {
      q: 'How often should you go back for a shave?',
      variants: [
        ['It depends on how sharp you like the finish, and every few weeks is a common rhythm.', 'A close finish softens sooner than a light one.', 'Ask your barber what suits your hair.'],
        ['Go back when the lines start to blur, which is the plainest signal.', 'The neckline usually shows it first.', 'Take a photo so you can compare.'],
        ['There is no fixed rule, so use the mirror.', 'A person who likes a very sharp look may come more often.', 'Plan the rhythm with your barber.'],
        ['It depends on how fast your stubble returns and how neat you want to look.', 'Note how long the last finish held.', 'Use that as your guide.'],
        ['A big event is a good reason to visit sooner.', 'Otherwise, let the finish decide.', 'Say what you noticed at the visit.'],
        ['Most people settle into a rhythm after a few visits.', 'Write down how long the finish looked right, and plan around that.', 'Say it to your barber, and the plan gets easier each time.'],
        ['Usually every few weeks for a regular shave, though the right gap varies.', 'A lighter finish stretches the gap.', 'Ask your barber for a suggestion.'],
        ['It varies from person to person, and your own routine matters.', 'If you like a very sharp look, plan more often.', 'If a softer look is fine, wait longer.'],
      ],
    },
    {
      q: 'What should you tell your barber about your last shave?',
      variants: [
        ['Say how long the finish looked right, because the timing guides the next plan.', 'Mention which line softened first.', 'Add what you liked and what you would change.'],
        ['Tell your barber whether the finish was too close or too light.', 'That single answer shapes the next shave.', 'Say it in plain words.'],
        ['Mention any spot that bothered you, such as the neck or under the chin.', 'A barber can take extra care there.', 'Point to the spot in the mirror.'],
        ['Share a photo from right after the visit and one from later.', 'The two photos show how the finish changed.', 'Say which parts you want kept the same.'],
        ['Say what you liked first, and then what you would change.', 'A positive start makes the request clear and easy to follow.', 'Add the timing that worked for you.'],
        ['Tell your barber if you would like the same finish again.', 'A barber can often note the details for next time.', 'Ask for a short note to be kept.'],
        ['Describe how the lines held up as the finish softened.', 'That tells your barber where the finish is strongest.', 'Add if a big event was involved.'],
        ['Mention anything you wanted to ask and did not.', 'It is fine to ask at the next visit.', 'Say what you would like to try next.'],
      ],
    },
  ],
};

export default def;
