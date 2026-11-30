// V2 guide topic `event-haircut`: planning a haircut ahead of a big event, written as what to decide and what to say.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Planning a haircut for a big event',
    'A haircut before a big event in {place}',
    'How to plan a haircut for a special day',
    'Getting the cut right for an event',
    'An event haircut guide for {place}',
    'Planning an event haircut, step by step',
  ],
  blurbs: [
    'Read how to plan a haircut before a big event.',
    'Plan an event haircut in {place} with a clear idea of the shape and the finish.',
    'Learn what to decide and what to say before a haircut for a special day.',
    'See how to time a haircut so it settles in before the event.',
    'Get a haircut ready for a big event in {place} by settling the shape first.',
    'Read what to tell your barber when the cut is for a special occasion.',
  ],
  descriptions: [
    'Plan a haircut for a big event with a clear idea of the shape, the finish and the timing.',
    'Read what to decide and what to say before an event haircut in {place}.',
    'Learn how to time a haircut so it has settled in by the day of the event.',
    'A short guide to event haircuts in {place}: the shape, the neckline and what to tell your barber.',
    'Plan the cut for a wedding, a photo day or a big night out, and know what to say in the chair.',
    'Read how to plan an event haircut and what to ask for on the day.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'A haircut for a big event is the same job as any other cut, with one extra thing to settle, which is when you want it to look sharpest.',
          'A lot of people like the cut to settle in for a little while, because a fresh cut can look a bit stark at first.',
          'Decide on the date, then work backwards and pick a visit that leaves a gap.',
        ],
        [
          'Think about what the event asks of your hair.',
          'A wedding, a graduation and a night with photographers all call for a clean neckline, even sides and a top that holds its shape.',
          'Tell your barber about the event when you sit down, and the rest of the plan follows from that.',
        ],
        [
          'If a big day is coming, resist the urge to try something completely new.',
          'A cut you already know suits you is the steady choice, and a barber can still sharpen the shape around the edges.',
          'Save the bold change for a time with no event coming up, when you can live with it.',
          'Plan the cut in {place} around the event, not the other way round.',
        ],
        [
          'Start with the photos.',
          'If someone will be taking pictures, the back and the sides matter as much as the front, so mention that to your barber.',
          'Then pick a length you can keep tidy on the day without much fuss.',
        ],
        [
          'Nerves before an event are normal, and a clear plan helps.',
          'Decide on the length, the shape on top and the finish at the neckline, then say all three at the start of the visit.',
          'A calm chat in the chair beats a rushed decision at the mirror.',
        ],
        [
          'Look at the event first: the time of day, the outfit and whether you will be wearing a hat or a collar.',
          'Those details tell your barber how much to leave on top and how to finish the back of the neck.',
          'Bring a photo if you have one, and say how you plan to style your hair on the day.',
        ],
      ],
    },
    points: {
      h: 'What to decide and say',
      variants: [
        [
          'Tell your barber what the event is and when it takes place.',
          'Say how short you want the sides and the back.',
          'Describe how you plan to style the top on the day.',
          'Ask whether a fresh cut will look better after a short rest.',
        ],
        [
          'Choose a cut you already like, and ask for it tidied rather than reinvented.',
          'Mention the outfit, because a collar or a hat changes how the neckline sits.',
          'Ask for a clean finish near the ears and at the back of the neck.',
          'Say if you will be on camera, so the barber can check the shape from every side.',
        ],
        [
          'Pick the length for the sides first, then the length on top.',
          'Think about wind, a hat or a long day, and ask for a shape that holds up.',
          'Show a photo of the finish you want at the neckline.',
          'Ask your barber how to style the cut on the morning of the event.',
        ],
        [
          'Say plainly that this cut is for a special occasion.',
          'Ask how the cut will look as it settles in over the next few days.',
          'Mention any spot where your hair sits oddly, like a cowlick or a double crown.',
          'Ask if a small touch-up closer to the date would help.',
        ],
        [
          'Decide whether you want a sharp, fresh finish or a softer one that settles in sooner.',
          'Tell your barber which you prefer, and why.',
          'Check the cut in the mirror from the front, the sides and the back before you stand up.',
          'Ask for any change before you leave the chair.',
        ],
        [
          'Bring a photo of a cut you like, and say what you want to keep from it.',
          'Mention how you usually style your hair, so the barber can match the shape to your routine.',
          'Ask which length is easiest to manage on a long day.',
          'Say if anything about your last cut bothered you, so it does not come back.',
        ],
      ],
    },
    steps: {
      h: 'How to plan it',
      variants: [
        [
          'Write down the date of the event and the kind of occasion.',
          'Decide on the cut, and save a photo of it.',
          'Pick a visit that leaves a little room before the event.',
          'Tell your barber about the occasion and describe the cut.',
          'Look at the shape from every side in the mirror before you leave.',
        ],
        [
          'Think about the outfit and any photos, and note what matters most.',
          'Check the {link:hours} page, then choose a time that fits around the event.',
          'Describe the sides, the back and the top in the chair.',
          'Ask how to style the cut on the day.',
        ],
        [
          'Choose a cut you trust rather than a new one.',
          'Plan the visit so the cut settles in before the event.',
          'Tell your barber what you want to keep and what you want tidied.',
          'Ask for the same details to be noted for the next visit.',
        ],
        [
          'Decide on the length for the sides and the back.',
          'Decide on the shape on top and how you will style it.',
          'Choose the finish for the neckline and near the ears.',
          'Say all three in that order when you sit down.',
          'Check the result in the mirror and ask for any adjustment.',
        ],
        [
          'Look at your calendar and find the last open slot before the event.',
          'Work back from there and leave a gap for the cut to settle.',
          'Show a photo and explain what the event is.',
          'Style the cut at home once before the day, so nothing surprises you.',
        ],
        [
          'Pick the cut and the finish a few days ahead of the visit.',
          'Plan the trip so you arrive calm and on time.',
          'Say what the cut is for, and what you want it to do.',
          'Confirm the plan before the cutting starts.',
        ],
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Check the {link:hours} page when you choose a time for the visit.',
          'Look for {shop} at {address}.',
          'Plan the trip so you are not rushing on the day of the event.',
        ],
        [
          'Open the {svc:haircut} page before you decide on the cut.',
          'Find the way to {shop} on the {link:location} page.',
          'Leave a little time to spare on the day.',
        ],
        [
          'Use {phone} if you have a question about the plan.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Choose the cut first, then plan the trip to {shop} in {place}.',
        ],
        [
          'Keep the {link:location} page handy for the way there.',
          'Think about the whole visit before you set out, from the trip to the finish you want.',
          'Use the {link:contact} page if you want to ask something first.',
        ],
        [
          'Plan the trip to {shop} in {place} with the event date in mind.',
          'Look at the {link:hours} page, then pick a time that leaves a gap before the day.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look at the {link:hours} page and the {link:location} page before you set out.',
          'Ask about the visit through the {link:contact} page if you are unsure.',
          'Think about the trip home too, especially if the weather is wet.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Give the cut a little time to settle in before the event.',
          'Stick to a style you already know suits you.',
          'Ask your barber how to style it on the day.',
        ],
        [
          'A fresh cut can look stark for a short while, so plan around that.',
          'Say what the event is, and let your barber suggest the finish.',
          'Check the back and the sides in the mirror before you go.',
        ],
        [
          'Keep the plan simple and speak up in the chair.',
          'A photo helps, and so do a few plain words about the length.',
          'Ask for a small change at any point if something is off.',
        ],
        [
          'Practise the styling once before the day.',
          'Then you know how the cut behaves when you get up in a hurry.',
          'Ask your barber for a tip if the top refuses to sit right.',
        ],
        [
          'Think about the whole picture: the outfit, the weather and the photos.',
          'Tell your barber about any of them that matter.',
          'Leave enough time before the event to make a change if you want one.',
        ],
        [
          'Bold changes are better saved for a time with no event on the calendar.',
          'Before a big day, tidy what already works.',
          'Say so if you want the sides sharp and the top soft, or the other way round.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How early should you get a haircut before a big event?',
      variants: [
        ['Most people like to leave a short gap, so the cut can settle in.', 'A fresh cut can look a little stark at first, and a few days soften it.', 'Ask your barber what they suggest for your hair type.'],
        ['It depends on the style.', 'A sharp, short cut often sits better a little after the visit, while a softer cut is ready right away.', 'Tell your barber the date and ask what they suggest.'],
        ['Plan the visit so you have a little room for a change if you want one.', 'Cutting it too close leaves no time to fix a small surprise.', 'Ask if a touch-up before the event would help.'],
        ['Think about how you want the cut to look on the day.', 'If you like a clean finish, leave less of a gap, and if you like it relaxed, leave more.', 'Say which you prefer when you sit down.'],
        ['Work back from the date of the event and pick a visit with a gap.', 'The gap lets the shape settle and gives you time to try the styling.', 'Check the {link:hours} page for a time that fits.'],
        ['There is no single answer, so ask.', 'Your barber knows how your hair behaves after a cut.', 'Describe the event and let that guide the timing.'],
      ],
    },
    {
      q: 'What should you tell your barber about the event?',
      variants: [
        ['Say what kind of event it is and when it happens.', 'Mention if there will be photos.', 'Say how you plan to style your hair on the day.'],
        ['Tell your barber about the outfit, especially a collar or a hat.', 'Say if you will be outdoors.', 'Ask for a finish that holds up through a long day.'],
        ['Share the date, the occasion and the look you want.', 'A photo of a cut you like helps a lot.', 'Ask your barber to repeat the plan back to you.'],
        ['Mention anything about your hair that worries you before the day.', 'A stubborn cowlick or a flat spot on top is worth saying out loud.', 'A barber can often shape the cut around it.'],
        ['Start with the occasion, then describe the cut.', 'Say how short you want the sides, the back and the top.', 'Ask for a clean line at the neckline.'],
        ['Tell your barber what you want to feel on the day: sharp, relaxed or somewhere between.', 'That one word guides the finish.', 'Check the shape in the mirror before you leave.'],
      ],
    },
    {
      q: 'Should you try a new style before a big event?',
      variants: [
        ['It is usually wiser to stay with a cut you know suits you.', 'A new style takes a visit or two to get right.', 'Save the bold change for another time.'],
        ['If you want a change, make it early and leave room to adjust.', 'A barber can fine tune a new cut at a short follow-up.', 'Ask what they suggest for your hair type.'],
        ['A small change is fine, like a slightly different length on top.', 'A big change is harder to judge on the day.', 'Show a photo and talk it through first.'],
        ['Think about how you will style the cut at home.', 'A new style needs a little practice, so try the styling before the event.', 'Ask your barber for a quick lesson in the chair.'],
        ['Many people tidy their usual cut and keep the shape the same.', 'It looks sharp, feels familiar and needs no practice.', 'Say so if that is what you want.'],
        ['Listen to your barber if they say a style will not sit well on your hair.', 'Ask for another option that gets close to the look you want.', 'Look at the result in the mirror before you stand up.'],
      ],
    },
  ],
};

export default def;
