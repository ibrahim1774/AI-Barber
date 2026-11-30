// V2 guide topic `styles-for-events`: cuts and finishes that suit formal events and photos.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Haircut styles for formal events',
    'Event styles to ask for in {place}',
    'Cuts that suit weddings and photos',
    'Choosing a cut for a formal occasion',
    'A guide to dressy haircuts in {place}',
    'Dressy styles to ask for at {shop}',
  ],
  blurbs: [
    'Read which cuts and finishes suit formal events and photos.',
    'See dressy haircut ideas for a formal event in {place}.',
    'Learn which styles hold their shape for weddings, dinners and photos.',
    'Find a finish for a formal event and know what to ask for.',
    'Read what to ask for at {shop} when the cut is for a dressy occasion.',
    'Compare a few classic shapes for a formal day.',
  ],
  descriptions: [
    'Read which cuts and finishes suit formal events and photos, and what to say in the chair.',
    'Dressy haircut ideas for weddings and formal dinners in {place}, with tips on the finish.',
    'Learn which classic shapes hold up for photos and what to ask for at {shop}.',
    'A short guide to formal event styles: the side part, the slick back, a tidy crop and more.',
    'See how to pick a cut for a formal day in {place} and describe it clearly.',
    'Choose a formal style and know how to ask for it at {shop} in {place}.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'Formal events tend to favour shapes with clear lines and a finish that stays put.',
          'A side part, a slick back and a short textured crop all fit that description.',
          'Pick the one that matches your hair, then describe it to your barber with a photo.',
        ],
        [
          'A dressy cut is mostly about the details.',
          'The neckline, the sides and the way the top sits matter more than a fancy name.',
          'Think about those three things and the style follows.',
        ],
        [
          'If photos are coming, think about your hair from every angle.',
          'The back and the sides get captured as often as the front, so ask your barber to check them in the mirror.',
          'A shape with a clean line photographs well, and a barber can tell you which shapes suit your hair.',
        ],
        [
          'If you are not sure which style to pick, start with the length.',
          'Keep the length you are comfortable with on top, then choose a shape that works at that length.',
          'Short hair suits a clean cut like a crop or a side part, and longer hair suits a slick back or a quiff.',
        ],
        [
          'A formal day usually means a long day, so choose a shape that keeps itself together.',
          'Hair that stays in place through wind, a hat and a few hours of hugging is a good sign.',
          'Talk it through with your barber at {shop} and ask which style suits the way your hair grows.',
        ],
        [
          'Think of the style as part of the outfit.',
          'A collar, a tie or an open neck changes where the hair ends at the back.',
          'Describe your outfit to your barber, and the neckline and the length will fall into place.',
        ],
      ],
    },
    points: {
      h: 'Styles to consider',
      variants: [
        [
          'A side part gives a classic, clean line and works with a short or medium top.',
          'A slick back suits hair with a bit of length and a clear sweep back.',
          'A short textured crop needs little styling and holds a shape well.',
          'A quiff adds height at the front and suits people who like a bolder outline.',
        ],
        [
          'A crew cut is short, neat and easy to manage on a long day.',
          'A pompadour has volume at the front and is worth planning with your barber.',
          'A comb over is a short, tidy shape with a clear parting.',
          'A buzz cut is the simplest dressy option, as long as the neckline is finished well.',
        ],
        [
          'Choose a shape that you can style in a few minutes.',
          'Ask your barber how much length to leave on top for the style you want.',
          'Think about the sides: a gradual fade looks smooth, and a sharper step looks bolder.',
          'Ask about the neckline, which is the part everyone sees in a back view.',
        ],
        [
          'If your hair is thick, ask for a shape that keeps the weight under control.',
          'If your hair is fine, ask for a length that gives it body.',
          'If your hair is curly, ask for a cut that works with the curl rather than against it.',
          'Show a photo so your barber can compare it with your own hair.',
        ],
        [
          'Pick one clear feature, such as a neat parting, a defined top or very short sides.',
          'Keep the rest simple so the feature stands out.',
          'Ask your barber if the shape will sit well on your hair type.',
          'Check it in the mirror before you stand up.',
        ],
        [
          'Avoid a style you have never worn on a formal day.',
          'Try a cut you like at an ordinary visit first.',
          'Ask for a finish that matches your outfit, sharp for a suit and softer for a relaxed event.',
          'Tell your barber if you will be wearing a hat for part of the day.',
        ],
      ],
    },
    steps: {
      h: 'How to choose',
      variants: [
        [
          'Think about the outfit and the occasion.',
          'Pick two or three styles that fit, and save a photo of each.',
          'Show them to your barber and ask which suits your hair.',
          'Settle on one and describe the sides, the back and the top.',
        ],
        [
          'Decide how much length you want to keep on top.',
          'Match that length to a style, like a crop for short hair or a slick back for longer hair.',
          'Choose the finish around the neckline and the ears.',
          'Confirm the plan with your barber before the cutting starts.',
          'Check the result from the front, the sides and the back.',
        ],
        [
          'Start with a photo of the style you like.',
          'Point out what you like about it and what you would change.',
          'Ask whether your hair type suits that shape.',
          'Ask how to style it on the day.',
        ],
        [
          'Plan the visit with the event in mind.',
          'Tell your barber what the event is and how long the day will be.',
          'Choose a shape that holds through it.',
          'Look at the cut in the mirror and ask for any final change.',
        ],
        [
          'List the details you want: the part, the sides and the neckline.',
          'Rank them, so your barber knows which matters most.',
          'Describe the style in your own words, then show a photo.',
          'Ask for a quick demonstration of the styling.',
        ],
        [
          'Choose the outfit details first, such as the collar and any hat.',
          'Pick a style that sits well with them.',
          'Describe it to your barber from the sides first, then the back, then the top.',
          'Ask for the finish you want at the neckline before you stand up.',
        ],
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'Check the {link:hours} page before you choose a time.',
          'Plan the trip to {shop} in {place} so you arrive on time.',
        ],
        [
          'Look at the {link:services} page to see the cuts you can ask for.',
          'Find the way to {shop} on the {link:location} page.',
          'Bring a photo of the style you like.',
        ],
        [
          'Use {phone} if you want to ask about a style before the visit.',
          'Look for {shop} at {address}.',
          'Choose the style first, then plan the trip.',
        ],
        [
          'The {link:contact} page is the place to ask a question before you come in.',
          'Check the {link:hours} page, then pick a time that suits the day.',
          'Show your barber a photo as soon as you sit down.',
        ],
        [
          'Plan the trip to {shop} with a little time to spare.',
          'Keep the {link:location} page handy for the way there.',
          'Read about {svc:haircut} before you decide on the style.',
        ],
        [
          'Think about the whole visit, from the trip to {shop} in {place} to the finish you want.',
          'Look at the {link:hours} page and plan a time that leaves room before the event.',
          'Ask about styling before you leave the chair.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A photo is the clearest way to describe a style.',
          'Tell your barber what you like about it and what you would change.',
          'Ask for a finish that suits the outfit.',
        ],
        [
          'Choose a style that suits the way your hair sits on its own.',
          'Fighting your hair makes a style harder to keep on the day.',
          'Ask your barber what works with it.',
        ],
        [
          'The neckline and the sides are noticed first in a back view.',
          'Ask your barber to give them a clean finish.',
          'Check them in the mirror before you stand up.',
        ],
        [
          'Practise the styling at home once before the event.',
          'You will learn how long it takes and how the cut behaves.',
          'Ask your barber for a tip if the top will not sit the way you want.',
        ],
        [
          'Keep the style close to what you already wear well.',
          'A small step from your usual cut is easier to manage than a big jump.',
          'Say what you want to change and what you want to keep.',
        ],
        [
          'Be ready to describe the style in a few plain sentences.',
          'Mention the part, the length and the finish.',
          'Speak up early if the cut is heading somewhere you did not expect.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'Which haircut suits a formal event?',
      variants: [
        ['Classic shapes tend to work well, such as a side part, a slick back or a short textured crop.', 'The right one depends on your hair type and the length you have on top.', 'Ask your barber which suits you.'],
        ['A clean cut with a clear outline is a good place to start.', 'Pick a shape you can style in a few minutes.', 'Show a photo and talk through the details.'],
        ['Think about the outfit and the length of the day.', 'A short crop is easy to manage, and a slick back looks formal with a suit.', 'Ask your barber for advice on the finish.'],
        ['There is no single answer for every head of hair.', 'A shape that works with the way your hair already sits is usually the easiest.', 'Ask your barber what suits your hair type.'],
        ['Start with a style you already like.', 'Ask for it with a clean neckline and clear sides.', 'Check the result in the mirror from every side.'],
        ['Compare two or three styles with a barber before you decide.', 'Say what the event is and what you will wear.', 'Pick the one you can style with confidence.'],
      ],
    },
    {
      q: 'How do you get a haircut that photographs well?',
      variants: [
        ['Ask your barber to check the cut from the front, the sides and the back.', 'A clean neckline and even sides make a clear outline.', 'Let the cut settle in for a short while before the photos.'],
        ['Choose a shape with a defined outline.', 'Short sides and a tidy top give a clear shape in pictures.', 'Practise the styling at home beforehand.'],
        ['Tell your barber that photos are planned.', 'A barber can shape the cut with the camera in mind.', 'Ask about the finish at the back of the neck, which is easy to forget.'],
        ['Think about wind and long days.', 'A cut that keeps its shape is better than a complicated one.', 'Ask how to style it so it holds.'],
        ['Look at the cut in the mirror under good light.', 'Ask for any change before you stand up.', 'A small adjustment is easy to make in the chair.'],
        ['Keep the style simple and familiar.', 'Photos show the outline more than the detail.', 'A barber can tell you which outline suits your head.'],
      ],
    },
    {
      q: 'Should you ask for a neckline finish before an event?',
      variants: [
        ['Yes, it is worth mentioning, because the neckline shows in every back view.', 'Ask whether you want it rounded or squared, and look at a photo together.', 'Check it in the mirror before you leave.'],
        ['A clean neckline can be the difference between a polished cut and a rough one.', 'Describe the shape you want, or show a photo.', 'Ask your barber how long it will stay tidy.'],
        ['Most barbers will finish the neckline as part of the cut, but it helps to say what you like.', 'Say if you want it sharp or soft.', 'Mention your collar, because it changes where the line sits.'],
        ['Think about how the neckline will look with your outfit.', 'A high collar and an open neck call for slightly different finishes.', 'Ask for what suits your outfit.'],
        ['Ask your barber to explain the options before the cutting starts.', 'Each shape ages differently as the hair grows out.', 'Choose the one you can keep tidy.'],
        ['Say so early if you care about the back of your neck.', 'It is a small detail with a big effect in photos.', 'Confirm the plan, then check the result.'],
      ],
    },
  ],
};

export default def;
