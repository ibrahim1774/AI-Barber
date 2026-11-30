// V2 guide topic `styling-basics`: styling at home, drying, combing, how much to do. No product advice, no promised results.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Styling basics for home',
    'Everyday styling tips for {place}',
    'How to style a haircut at home',
    'A simple morning styling routine',
    'Styling your cut between visits',
    'Easy styling ideas from {shop}',
  ],
  blurbs: [
    'Read general ideas for styling hair at home.',
    'Learn a simple morning routine for the cut you just got in {place}.',
    'See how drying and combing shape a haircut.',
    'Read how much styling a cut really needs.',
    'Learn what to ask your barber at {shop} about styling.',
    'Read a short guide to styling without fuss.',
  ],
  descriptions: [
    'Read general ideas for styling hair at home, from drying to combing, and learn what to ask your barber.',
    'A simple styling routine for the cut you get in {place}.',
    'Learn how drying and combing shape a haircut at home.',
    'Read how much styling a cut needs, and what to ask your barber at {shop}.',
    'Short, plain styling tips for the days between visits to {shop}.',
    'Read a short guide to everyday styling without fuss.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'Most of the styling happens before you leave the house, and it does not need to be complicated.',
          'A few minutes with a dryer, a comb or a brush is enough for most cuts.',
          'This page covers the basics, so you can keep the shape from your last visit.',
        ],
        [
          'A good cut does half of the styling for you, because the shape falls where it should.',
          'The rest is how you dry it, how you comb it and how much you fuss with it.',
          'Read the ideas below, then ask your barber at {shop} what suits your hair.',
        ],
        [
          'Styling is mostly about which way the hair lies.',
          'Hair dries the way you point it, so the way you comb it while it is damp sets the shape for the day.',
          'Start from that idea and the rest gets easier.',
        ],
        [
          'People often leave the chair with a great shape and struggle to repeat it at home.',
          'The gap is usually small: a different drying angle, a different comb or a little too much effort.',
          'This page walks through simple habits that close it.',
        ],
        [
          'Think of styling as a quick routine instead of a project.',
          'Get the hair damp, shape it, dry it and stop before you overwork it.',
          'If a step does not change anything, skip it, and ask your barber to show you what matters for your cut.',
        ],
        [
          'Every cut has its own styling needs, and a short style takes less time than a long one.',
          'The ideas here work for most lengths, from a short crop to a longer top.',
          'Use them as a starting point and adjust to your own hair.',
        ],
      ],
    },
    points: {
      h: 'Simple styling habits',
      variants: [
        [
          'Start with damp hair, because it moves and settles more easily than dry hair.',
          'Comb or brush it the way you want it to lie.',
          'Dry it with the dryer pointed along that same line.',
          'Stop when it feels dry, and give it a last comb.',
        ],
        [
          'Use a comb for a smooth, clean finish and your fingers for a looser one.',
          'A brush works well for longer hair, and helps move it into place.',
          'Keep a comb handy for a quick fix during the day.',
          'Ask your barber which tool suits your cut.',
        ],
        [
          'Less is usually more with styling.',
          'A few passes with a comb is often enough for a short cut.',
          'If you keep touching your hair, it tends to lose its shape.',
          'Leave it alone once it sits where you want it.',
        ],
        [
          'Start with the front, because that is the part people see first.',
          'Lift it with the dryer and a brush, then set it with a comb.',
          'Move to the sides and the back last.',
          'Check the finished shape in a mirror.',
        ],
        [
          'Let a short cut dry on its own if it falls well, and save the dryer for the days you need it.',
          'Sleep on it, and a rumpled shape often needs only a little water and a comb to reset.',
          'A cowlick or a double crown usually needs a few extra seconds of drying while you comb it into place.',
          'Ask your barber to show you where yours sits.',
        ],
        [
          'Point the dryer from above instead of from below, so the hair lies flat instead of puffing up.',
          'Keep the dryer moving, so no spot gets all the heat.',
          'Switch to a cooler setting at the end if your dryer has one.',
          'Finish with a comb so the lines stay in place.',
        ],
      ],
    },
    steps: {
      h: 'A quick morning routine',
      variants: [
        [
          'Wet your hair or dampen it with a little water.',
          'Comb it into the shape you want.',
          'Dry it with the dryer, keeping the air moving in the same direction as your comb.',
          'Finish with a quick comb or a brush, and leave it alone.',
        ],
        [
          'Check your hair in the mirror and see how it fell overnight.',
          'Wet only the parts that need to be reset.',
          'Comb those parts back into place.',
          'Dry them the way you combed.',
        ],
        [
          'Decide on the look for the day, a clean look or a loose one.',
          'Work from the front to the back, shaping as you dry.',
          'Use your fingers for a loose finish or a comb for a clean finish.',
          'Look in the mirror and fix one spot at a time.',
          'Stop as soon as it looks right.',
        ],
        [
          'Dampen your hair so it is easy to move.',
          'Use a brush to lift the top, and the dryer to hold it.',
          'Run a comb through the sides to keep them flat.',
          'Check the neckline in a hand mirror, and pay attention to the back.',
        ],
        [
          'Wake up, look in the mirror and see which parts are standing up.',
          'Wet those parts with a little water.',
          'Comb them down or sideways, then dry them in place.',
          'Leave the rest alone.',
        ],
        [
          'Ask your barber how they would style your cut.',
          'Watch which way they comb and dry.',
          'Copy that way of working at home, one step at a time.',
          'Ask if you missed anything the next time you visit {shop}.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Ask for styling tips when you visit {shop} in {place}.',
          'Look at the {link:hours} page before you choose a time.',
          'Show your barber how you style it now, and ask what to change.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Ask your barber to show you how to style the cut.',
          'Plan a visit to {shop} in {place} when the shape starts to wear off.',
        ],
        [
          'Find {shop} at {address} when it is time for a fresh cut.',
          'Tell your barber how much time you want to spend on your hair each morning.',
          'Ask for a cut that suits that time.',
        ],
        [
          'Use {phone} if you have a question about your cut.',
          'Look at the {link:location} page for the way to {shop}.',
          'Take a photo of how you style it at home, and show it in the chair.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read about {svc:haircut} on its own page before you choose the cut.',
          'Plan the trip when you have time to chat about styling.',
        ],
        [
          'Check the {link:hours} page, then visit {shop} in {place} when it suits you.',
          'Ask your barber how to style your cut on a busy morning.',
          'Ask which tool makes the biggest difference.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Styling gets easier when the cut is fresh, and a good cut makes it easier to repeat.',
          'Ask your barber which parts of the cut need the most attention.',
          'Practice a few times, and you will learn what your hair does.',
        ],
        [
          'Do not compare your hair to a photo from a magazine.',
          'The lighting and the hair in the photo will not match your own.',
          'Use the photo for the shape, and adjust the rest.',
        ],
        [
          'A comb works for most cuts, and a brush works for longer ones.',
          'Pick the one that feels natural in your hand.',
          'Ask your barber if you are not sure.',
        ],
        [
          'If a style never sits right at home, tell your barber.',
          'Often a small change to the cut makes it much easier to style.',
          'Speak up at the next visit and ask for an adjustment.',
        ],
        [
          'Keep your routine short, and you are more likely to stick with it.',
          'A few minutes each morning beats a long effort once a week.',
          'Ask your barber what the shortest routine is for your cut.',
        ],
        [
          'Hair changes with the weather and with how you slept.',
          'If it looks off, a little water and a comb usually put it right.',
          'Do not worry about small differences from morning to morning.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How long should styling take each morning?',
      variants: [
        ['A short cut can take only a couple of minutes.', 'Longer styles need a little more time with a dryer and a brush.', 'Ask your barber how long your cut should take.'],
        ['It depends on the length and the shape, and most people settle on a quick routine.', 'If it takes more than a few minutes, the cut may be wrong for you.', 'Mention that to your barber at the next visit.'],
        ['Think about the time you are happy to spend, and tell your barber.', 'A good barber can pick a cut that fits that time.', 'Ask what to expect from the style you choose.'],
        ['A quick comb is enough for many cuts.', 'A cut that needs drying and shaping asks for more time.', 'Be honest about your routine when you choose a style.'],
        ['Start with a simple routine and see how it goes.', 'You can add steps later if you want a different look.', 'Ask which step matters most for your cut.'],
        ['Short, even cuts take the least time.', 'Longer or textured cuts take longer, because you shape them as you dry.', 'Ask your barber for a rough idea before you decide.'],
      ],
    },
    {
      q: 'Should you comb your hair wet or dry?',
      variants: [
        ['Both work, and it depends on the cut.', 'Damp hair is easier to shape, and dry hair is easier to fine-tune.', 'Ask your barber which suits your style.'],
        ['Comb damp hair to set the shape, then let it dry in place.', 'Use a dry comb at the end for a final touch.', 'Be gentle with wet hair, because it tangles more easily.'],
        ['Most people shape their hair when it is damp, because it holds its shape.', 'A short cut can be combed dry as well.', 'Try both and see which feels easier.'],
        ['If your hair is long or curly, comb it with care when it is wet.', 'Use a wide comb and start from the ends.', 'Ask your barber which comb suits you.'],
        ['A little water on a comb is a simple way to reset a cut.', 'It works at home and on the go.', 'Use it when your hair stands up in the morning.'],
        ['Wet combing sets the shape, and dry combing softens it.', 'Pick the one that matches the look you want.', 'Ask your barber to show you the difference.'],
      ],
    },
    {
      q: 'Do you need a dryer to style your hair?',
      variants: [
        ['Not always, since many short cuts dry fine on their own.', 'A dryer helps with lift and shape on longer styles.', 'Ask your barber if you need one for your cut.'],
        ['A dryer makes it easier to control the shape and the volume.', 'It is optional for short styles and useful for longer ones.', 'If you use one, keep it moving.'],
        ['You can style with a comb alone if the cut falls well.', 'Add a dryer on days when you want more shape.', 'Ask your barber what they suggest.'],
        ['Think about the style you chose, and how much lift it needs.', 'A quiff or a pompadour usually asks for a dryer, and a crew cut often does not.', 'Say what you plan to do at home.'],
        ['A dryer on a low setting works for most cuts.', 'Hold it a little way from your head and keep it moving.', 'Stop when your hair feels dry.'],
        ['Many people skip the dryer on busy days and use it when they have time.', 'Both approaches work if the cut is good.', 'Ask your barber to cut with that routine in mind.'],
      ],
    },
  ],
};

export default def;
