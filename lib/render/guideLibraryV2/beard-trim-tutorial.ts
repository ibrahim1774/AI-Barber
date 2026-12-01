// V2 guide topic `beard-trim-tutorial`: how to keep a trimmed beard looking sharp between visits, how guards and trimmers work, and what to ask your barber.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to keep a beard trim looking sharp',
    'Beard trim tutorial step by step',
    'What to ask for at a beard trim',
    'Keeping a trimmed beard in {place}',
    'Step by step beard trim guide',
    'Guards, edges and the mirror check',
  ],
  blurbs: [
    'Follow a simple step by step guide to what a beard trim involves and what to ask for.',
    'Learn what guards and trimmers do, from the length to the final check.',
    'See the order a barber works in: comb, length, edges and a last look.',
    'Read how to describe a beard trim in {place} so the shape comes out right.',
    'Learn how to check the shape in a mirror and what to ask next time.',
    'Find out how guard lengths and trimmers shape a beard and how to ask for them.',
  ],
  descriptions: [
    'A step by step guide to a beard trim: the comb, the guard, the length, the edges and the mirror check, plus what to ask your barber.',
    'Learn what clippers and trimmers do in a beard trim, in the order a barber works, and how to describe the look you want.',
    'Follow six simple steps to understand a beard trim, then plan a visit to {shop} when you want the shape reset.',
    'Learn how a guard sets the length of a beard, how trimmers finish the edges and how to check both sides in a mirror.',
    'A beginner guide to a beard trim: the tools, the order of work and the details worth asking your barber about.',
    'Read how a beard trim goes step by step, and what to say to a barber in {place} about length and edges.',
  ],
  when: 'beard-service',
  allow: ['beard', 'beard-trim'],
  svcGuides: ['beard-trim', 'cut-beard'],
  blocks: {
    intro: {
      variants: [
        [
          'A sharp beard trim comes from a set order of work: length first, edges second, check last.',
          'Clippers with a guard set the length, and trimmers draw the edges.',
          'Knowing that order helps you describe the trim you want and spot when the shape starts to drift.',
        ],
        [
          'A beard trim can look uneven when the edges were set before the length.',
          'When the length comes first, the edges have something to follow.',
          'This guide walks through the steps in order, so you know what to ask for and what to look at in the mirror.',
        ],
        [
          'Good light and a calm pace make a big difference to how a beard trim turns out.',
          'A barber usually starts with a longer guard and goes shorter only if the look calls for it.',
          'You can do the same thing with your words: start with a little, and ask for more if you want it.',
          'This guide covers the whole job from the first comb to the last check.',
        ],
        [
          'A beard trim has two jobs: even out the length and tidy the outline.',
          'Clippers with a guard do the first job, and trimmers do the second.',
          'Keep the two jobs apart in your mind and the request you make in the chair gets much clearer.',
        ],
        [
          'If you are not sure what to ask for, think about a light trim first and not a big change.',
          'Small, patient passes are easy to adjust, while one big cut is not.',
          'Your barber can reset the shape and the lines whenever you want a bigger change.',
        ],
        [
          'You do not need to know the trade to ask for a good beard trim.',
          'You need a rough idea of the length, a feel for the shape you like and a habit of checking the mirror.',
          'The steps below keep the order simple.',
        ],
      ],
    },
    steps: {
      h: 'Step by step',
      variants: [
        [
          'The beard is combed downward so every hair lies straight and the real length shows.',
          'A long guard goes on the clippers, and they run through the beard from the cheeks down to the chin, going with the grain.',
          'Longer spots get a second look, and a shorter guard comes in only if you ask for a shorter finish.',
          'Trimmers set the cheek line and the neckline, and both sides get a check in the mirror.',
        ],
        [
          'A dry beard is easiest to judge, because wet hair springs back and looks longer than it is.',
          'The comb comes first, so there are no knots or twists.',
          'The sides are trimmed first, then the chin, with the same guard throughout.',
          'The moustache comes last, kept clear of the lip.',
          'Step back and check the whole shape from the front.',
        ],
        [
          'Ask your barber to start with a guard longer than you think you need.',
          'One slow pass over the whole beard, with the grain, shows how much length is left.',
          'If it is still too long, go down one guard length and repeat.',
          'Stop when the beard looks even from the front and from each side.',
        ],
        [
          'The neckline is set first, because it frames the whole beard.',
          'Picture a soft curve from just behind the ears to a point above the throat, with everything below it taken away.',
          'The cheek line follows in a soft curve, removing only the hair that strays below it.',
          'The length comes last, so the edges and the length can be judged together.',
        ],
        [
          'Comb the beard and look for the longest hairs.',
          'Those get trimmed first with the guard, so you know how much to take off.',
          'Work from the cheeks toward the chin in small passes.',
          'Finish by combing again and checking for gaps.',
        ],
        [
          'Check the mirror, then check it again with a second mirror behind you.',
          'Brush the beard flat, and look for any hairs that stick out beyond the line.',
          'The trimmers run lightly along the edges, with the lightest touch.',
          'Wipe the mirror and look again, this time from the side.',
        ],
      ],
    },
    points: {
      h: 'What to watch for',
      variants: [
        [
          'Pressure leaves steps and gaps, so ask your barber for a light, even pass.',
          'Going with the grain first is the usual way to start.',
          'A neckline set too high makes the beard look shorter than it is, so say where you want it.',
          'Do not skip the final check from the side.',
        ],
        [
          'Ask your barber to keep one guard throughout a pass.',
          'A wet beard is hard to judge, so a dry check at the end helps.',
          'Most faces are not symmetrical, so compare the left and the right in the mirror.',
          'The area under the chin is where the hair is often uneven, so ask for extra attention there.',
        ],
        [
          'Small passes and frequent looks keep the trim from going further than you meant.',
          'Clippers keep moving along the beard and do not stay in one spot.',
          'A second mirror shows the back of the jaw and the neck.',
          'If you are unsure about a spot, say so and leave it for the next pass.',
        ],
        [
          'Say that you want to start with a longer guard than you expect to need.',
          'Gentle passes let the guard do the work.',
          'A steady hand and a slow pace keep the line smooth.',
          'Check the length in daylight, because dim bathroom lights hide small differences.',
        ],
        [
          'The edges come at the end, so they do not need redoing as the length changes.',
          'Trimmers stay light along the cheek line and under the jaw.',
          'It is smart to stop a little before you think the beard is finished.',
          'Look again in the morning, and book a tidy if something bothers you.',
        ],
        [
          'Do not ask for the whole shape to change in one go.',
          'A small change between visits is easier to adjust.',
          'If a patch looks short, ask your barber to blend the rest to match.',
          'If you are unsure, take a photo and show it at the next visit.',
        ],
      ],
    },
    local: {
      h: 'When to ask a barber',
      variants: [
        [
          'See the {svc:beard-trim} page if you want a barber to set the shape.',
          'Check the {link:hours} page to find a time for a reset.',
          'Take a photo of your beard before the visit, so your barber can see where you are starting.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Ask which guard length your barber used, so you can ask for it again.',
          'Ask for the neckline and the cheek line to be set, then watch how they change between visits.',
        ],
        [
          'Use {phone} if you have a question about a trim before the visit.',
          'See the {svc:cut-beard} page if you want your hair and beard tidied together.',
          'Say what you liked about your last trim, so your barber knows the goal.',
        ],
        [
          'Look for {shop} at {address} when you want the shape reset.',
          'Show your barber a photo of the beard before the trim, so the starting point is clear.',
          'Mention which part you find hardest to keep tidy.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Plan a visit to {shop} in {place} for the bigger changes.',
          'Ask your barber which guard length gives your favourite look.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Take the photo you saved of a trim you liked.',
          'Tell your barber in {place} how often you like to come back.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Hair does not go back on, so slow always beats fast.',
          'When in doubt, ask for a little more length and trim again later.',
          'Each visit makes it easier to describe what you want.',
        ],
        [
          'Ask which guard length was used.',
          'Next time, you can ask for the same setting and the result will match.',
          'It also gives your barber something useful to work with.',
        ],
        [
          'Light and a mirror matter more than the tools.',
          'Check the shape beside a window, or under a lamp that shines on your face.',
          'A hand mirror helps you see the back.',
        ],
        [
          'If a patch looks uneven, do not panic.',
          'Ask your barber to blend the rest to match.',
          'Short hair grows out, and a barber can often soften the step.',
        ],
        [
          'Brush the beard after a trim to shake out loose hair.',
          'Then look at the shape one more time.',
          'Small leftover bits often show up only after brushing.',
        ],
        [
          'A quick tidy fits between visits, and a full trim resets the shape and the lines.',
          'Using both keeps the beard consistent.',
          'Tell your barber what you noticed between visits.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What guard should you ask for on a beard?',
      variants: [
        ['Ask your barber to start with a longer guard than you think you need.', 'Your barber can always go shorter on the next pass.', 'Ask which number was used, and write it down.'],
        ['It depends on the length you want.', 'A short beard often uses a number one or two guard, and a fuller beard uses a longer one.', 'Ask your barber which guard length they used last time.'],
        ['One guard for the whole beard gives an even length.', 'Two guards give shorter sides and a longer chin.', 'Guards change between passes, not in the middle of one.'],
        ['Try the longest guard first and check the result.', 'Go down one setting at a time.', 'Stop when the length matches your photo.'],
        ['Bring a photo of the beard you want and compare it in the mirror.', 'The guard is only a starting point.', 'The mirror tells you when to stop.'],
        ['Ask your barber for a guard suggestion at your next visit.', 'A barber can see how your beard sits and how it grows in.', 'Use that as your starting point next time.'],
      ],
    },
    {
      q: 'Should a beard be trimmed wet or dry?',
      variants: [
        ['Dry is usually easier, because the length you see is the length you get.', 'Wet hair springs back and looks longer.', 'A comb through the dry beard comes first.'],
        ['A dry trim shows the real length.', 'Trimmers handle the edges on a dry beard as well.', 'Check the shape once everything is dry.'],
        ['Wet hair can hide uneven spots.', 'Dry hair shows exactly where the beard needs work.', 'Wait until it is dry before the finishing touches.'],
        ['If the beard is tangled, a comb goes through it first.', 'A smooth, dry beard cuts more evenly.', 'Go slowly around the chin.'],
        ['A dry beard gives a barber a clear view of the length.', 'That is the reason a dry trim is common.', 'Ask your barber what they prefer.'],
        ['Whichever method is used, the same one each time makes a trim easier to repeat.', 'That helps if you liked the last result.', 'Write it down if it helps.'],
      ],
    },
    {
      q: 'How do you fix an uneven beard trim?',
      variants: [
        ['A big move rarely helps.', 'Ask for the rest to be evened out to match, a little at a time.', 'If the spot bothers you, ask your barber to look at it.'],
        ['Take a photo and look at it with fresh eyes.', 'Some uneven spots look worse in the mirror than they are.', 'A light pass around the spot blends it in.'],
        ['A longer guard can blend a short patch into the rest.', 'Light passes with frequent checks work well.', 'Stop as soon as the step disappears.'],
        ['A barber can usually blend an uneven trim.', 'Show the spot and say what happened.', 'They may suggest a slightly shorter overall length.'],
        ['Give it a few days if you can.', 'The hair keeps coming in and the patch evens out.', 'Then tidy the edges once the beard has filled in.'],
        ['Check the neckline and the cheek line first.', 'A clean neckline makes small uneven spots less noticeable.', 'Then work on the length.'],
      ],
    },
  ],
};

export default def;
