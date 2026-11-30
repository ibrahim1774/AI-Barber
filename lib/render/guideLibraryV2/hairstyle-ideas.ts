// V2 guide topic `hairstyle-ideas`: a plain-English tour of the classic styles, one sentence per style, spread across the wordings of `points`.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Classic hairstyle ideas',
    'Hairstyle ideas for {place}',
    'A short tour of classic hairstyles',
    'Hairstyles to ask for at {shop}',
    'Hairstyle ideas and what to say',
    'Common men\'s hairstyles explained',
  ],
  blurbs: [
    'Read a short description of each of the common hairstyles.',
    'Browse hairstyle ideas before a visit in {place}.',
    'See what a crew cut, a quiff and a side part really mean.',
    'Pick a style to show your barber at {shop}.',
    'Learn the names of the classic cuts and how to ask for them.',
    'Read a plain guide to the styles people ask for most.',
  ],
  descriptions: [
    'Read a short description of each of the common hairstyles, from the crew cut to the caesar, before a visit.',
    'Browse hairstyle ideas before you visit {shop} in {place}.',
    'Learn what a side part, a quiff and a textured crop look like and how to ask for one.',
    'A plain guide to classic hairstyles, with a sentence on each one.',
    'Pick a style, then show it to your barber at {shop} in {place}.',
    'If you are not sure what to ask for, read what each classic hairstyle means.',
  ],
  allow: ['fade', 'taper'],
  blocks: {
    intro: {
      variants: [
        [
          'A name like crew cut or quiff is shorthand, and every barber pictures it a little differently.',
          'This page gives each classic style one plain sentence, so you know what the word means before you use it.',
          'Pick the one that sounds closest, then show a photo to make sure you and your barber see the same thing.',
        ],
        [
          'If you cannot decide on a style, start with how much time you want to spend on it each morning.',
          'Some cuts take a comb and a minute, and others need a little more effort with a dryer.',
          'Read the list below, and keep the ones that match the way you like to get ready.',
        ],
        [
          'Hairstyle names are a shortcut for a bundle of choices: the length on top, the shape of the sides and the way it all blends.',
          'Once you know the names, a chat with your barber gets quicker.',
          'Browse the ideas, then bring a photo to {shop} in {place}.',
        ],
        [
          'Maybe you want a fresh cut and are not sure what to call it.',
          'Here is a short tour of the styles people ask for most, from the very short to the long and swept back.',
          'None of them is a rule, so treat each one as a starting point you can adjust.',
          'Your hair type and the way it sits will shape the final look.',
        ],
        [
          'Think of a hairstyle as a pairing: a shape for the sides and a length for the top.',
          'Change either half and you get a different style with a different name.',
          'The ideas below show some of the classic pairings, so you can mix and match when you talk to your barber.',
        ],
        [
          'Plenty of people walk in with a photo and no name for the cut.',
          'That works fine, and it works even better when you also know the word for it.',
          'Read through the styles below, and say the name along with the photo next time you visit {shop}.',
        ],
      ],
    },
    points: {
      h: 'Styles and what they mean',
      variants: [
        [
          'A crew cut is short on the sides and the back, with the top kept a little longer and easy to comb forward.',
          'A buzz cut is the same short length all over, cut with clippers and a single guard.',
          'A side part is a classic shape with a clear parting on one side and the hair combed neatly across.',
          'A comb over sweeps the top across to one side, usually with shorter sides to frame it.',
        ],
        [
          'A pompadour is tall and swept up and back at the front, with shorter sides.',
          'A quiff is similar but softer, with the front lifted and pushed up instead of swept straight back.',
          'A slick back combs all the hair backward from the forehead, and needs some length on top to work.',
          'A caesar is a short, even length on top, brushed forward into a straight fringe.',
        ],
        [
          'An undercut keeps the top long and takes the sides and the back very short, with a clear step between the two.',
          'A textured crop is short and choppy on top, often with a fringe, and a fade or taper on the sides.',
          'A mohawk leaves a strip of longer hair down the middle, with the sides cut close.',
          'A mullet is short at the front and the sides and longer at the back.',
        ],
        [
          'A buzz cut is the easiest style to keep up, because you only choose one length.',
          'A crew cut is a good start if you want something short with a little more shape on top.',
          'A caesar suits people who like a low-maintenance cut with a straight fringe.',
          'A textured crop is a good middle ground for hair with some natural movement.',
          'A side part is a solid pick if you like a clean look that suits almost any setting.',
        ],
        [
          'A quiff, a pompadour and a slick back all need length on top, so they take longer to get started.',
          'A quiff is often the easiest of the three to get right, because it can be lifted with a dryer and a comb.',
          'A pompadour asks for more height and a firm sweep at the front.',
          'A slick back looks smoothest when the hair is damp and combed through before it dries.',
        ],
        [
          'A fade or a taper on the sides gives a side part, a quiff or a textured crop a cleaner edge.',
          'An undercut pairs a long top with very short sides, so the contrast is the whole point.',
          'A mohawk and a mullet are bolder shapes, and both are worth a photo so your barber sees the exact version you mean.',
          'A comb over works well with a fade, and a clean parting line makes it look deliberate.',
        ],
      ],
    },
    steps: {
      h: 'How to choose a style',
      variants: [
        [
          'Collect two or three photos of styles you like.',
          'Look for what they share: the length on top, the shape of the sides, or the way the hair is styled.',
          'Show your barber the photos and say which part you like most.',
          'Ask how the style will sit on your hair type.',
        ],
        [
          'Think about how much time you want to spend on your hair each morning.',
          'Pick the styles on this page that match that time.',
          'Bring one photo, and say the name of the style as well.',
          'Ask your barber what to change so it suits your hair.',
        ],
        [
          'Decide whether you want the sides short or a little longer.',
          'Decide how much length to keep on top.',
          'Match those two choices to a style on this page.',
          'Tell your barber the name, and describe any difference you want.',
          'Look at the result in the mirror and ask for a small adjustment if you need one.',
        ],
        [
          'Start with a style close to your current cut, so the change is easy to picture.',
          'Move one thing at a time, such as shorter sides or a longer top.',
          'Check the mirror at the end and decide whether to go further next visit.',
        ],
        [
          'Read the list and mark any style that sounds right.',
          'Look at the {link:services} page to see what the shop offers.',
          'Show a photo of the style when you sit down, and say what you like about it.',
          'Ask how to style it at home.',
        ],
        [
          'Pick a style that suits the way your hair grows and sits.',
          'Say if you have a cowlick or a parting that always falls the same way.',
          'Ask your barber how to work with that instead of against it.',
          'Ask what to say next time to get the same cut again.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look at the {link:services} page to see which cuts you can ask for.',
          'Plan the trip to {shop} in {place} before the visit.',
          'Bring a photo of the style you picked.',
        ],
        [
          'Read about {svc:fade} on its own page if you want shorter sides.',
          'Check the {link:hours} page before you choose a time.',
          'Bring a photo, and say the name of the style too.',
        ],
        [
          'Find {shop} at {address} when you are ready to try a new style.',
          'Take a photo with you, so your barber can see the shape.',
          'Ask any question about the style before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about a style before the visit.',
          'Look at the {link:location} page for the way to {shop}.',
          'Show a photo when you arrive, and say what you like about it.',
        ],
        [
          'Read the {link:contact} page if you want to ask about a style first.',
          'Read about {svc:taper} on its own page if you want the sides to blend softly.',
          'Choose a style before you set out, so the visit goes smoothly.',
        ],
        [
          'Look at the {link:hours} page, then plan a visit to {shop} in {place}.',
          'Have one photo ready, and a second one for another angle.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A photo is the clearest way to show a style, and a name makes it clearer still.',
          'Hair is different from head to head, so treat every picture as a starting point.',
          'Ask your barber what to change for your hair.',
        ],
        [
          'Most styles can be made shorter or longer, so start a little longer if you are unsure.',
          'Your barber can always take more off, but cannot put it back.',
          'Say how you want to style the cut at home.',
        ],
        [
          'Styles mix and match, so you can take the top from one photo and the sides from another.',
          'Say which part of each photo you like.',
          'Ask your barber how the two will work together on your hair.',
        ],
        [
          'Think about the shape of the style as it grows out, not only on the day of the cut.',
          'Some styles soften nicely and others lose their shape quickly.',
          'Ask which kind you are getting.',
        ],
        [
          'Be ready to change your mind once you see the cut taking shape in the mirror.',
          'Small changes are easy to make early on.',
          'Speak up as soon as you notice something you want different.',
        ],
        [
          'Say the name of the style, show a photo, and describe the length in plain words.',
          'Those three together leave very little room for a mix-up.',
          'Ask your barber to repeat the plan back to you.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is the easiest hairstyle to keep up?',
      variants: [
        ['A buzz cut is the easiest, because it is one length all over and needs no styling.', 'A crew cut comes next, with a little more length on top to comb.', 'Ask your barber which one suits your hair.'],
        ['The easiest style is the one you do not have to think about each morning.', 'That is often a short crew cut or a caesar, with a simple comb through.', 'Say how much time you want to spend on your hair.'],
        ['Short styles tend to need the least work, because there is little hair to move around.', 'A buzz cut sits at the top of that list.', 'Longer styles need more time with a dryer and a comb.'],
        ['Look for a style that sits well without much effort.', 'A side part or a textured crop is a common choice, because it works with the natural fall of the hair.', 'Ask about the options before you decide.'],
        ['Think about your mornings first.', 'A style that takes a quick comb is easier than one that needs lifting and shaping.', 'Tell your barber how long you want to spend on it.'],
        ['The easiest style to keep up is usually a short, even one.', 'Even then, it still looks sharper when you visit regularly.', 'Ask how often to come back for the style you pick.'],
      ],
    },
    {
      q: 'What is the difference between a quiff and a pompadour?',
      variants: [
        ['A pompadour is taller and swept firmly back from the front.', 'A quiff is softer, with the front lifted and a little more movement.', 'Both keep the sides shorter than the top.'],
        ['Both styles lift the front, but a pompadour has more height and a smoother sweep.', 'A quiff is looser and more casual.', 'Show a photo, so your barber sees which one you mean.'],
        ['Think of a quiff as the relaxed version and a pompadour as the dramatic one.', 'They share a longer top and shorter sides.', 'Ask your barber how much length you need to try either.'],
        ['The shape of the front is the main difference.', 'A pompadour sweeps up and back in one smooth line, and a quiff pushes up and forward.', 'Ask your barber to explain how each one sits on your hair.'],
        ['Many people use the two words for almost the same thing.', 'A photo clears up any doubt.', 'Say which part of the photo you like, such as the height or the sweep.'],
        ['A pompadour usually asks for more length and a firmer shape.', 'A quiff is easier to manage and can be lifted with a dryer and a comb.', 'Choose the one that matches the time you want to spend each morning.'],
      ],
    },
    {
      q: 'Can you mix two hairstyles together?',
      variants: [
        ['Yes, most styles split into the sides and the top, so you can mix them.', 'A fade on the sides with a quiff on top is a common pairing.', 'Show a photo of each part, and say which bit you like.'],
        ['You can, and barbers do it all the time.', 'Take the length on top from one style and the sides from another.', 'Ask how the mix will work on your hair type.'],
        ['Mixing is easy when you describe each part in plain words.', 'Say how short the sides should be and how much to keep on top.', 'Confirm the plan before the cutting starts.'],
        ['Think of a style as two choices, one for the sides and one for the top.', 'Change either one and you get a new look.', 'Ask your barber what suits the way your hair sits.'],
        ['A photo of each style helps your barber see the pairing.', 'Point to the part of each photo you like.', 'Ask for a small change if the mix is not what you pictured.'],
        ['Most people end up with a blend of two styles, because no cut matches a photo exactly.', 'That is a good thing, since it fits your hair better.', 'Ask your barber to adjust the plan as the cut takes shape.'],
      ],
    },
  ],
};

export default def;
