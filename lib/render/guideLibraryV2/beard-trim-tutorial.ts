// V2 guide topic `beard-trim-tutorial`: a step-by-step tutorial for trimming a beard at home: guide, grain, edges, check.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to trim a beard at home',
    'Beard trim tutorial step by step',
    'A beard trim you can do yourself',
    'Trimming your beard in {place}',
    'Step by step beard trimming guide',
    'Home beard trim from {shop}',
  ],
  blurbs: [
    'Follow a simple step by step guide to trimming a beard at home.',
    'Learn how to trim a beard yourself, from the guard to the final check.',
    'See the order that works: comb, length, edges and a last look.',
    'Read how to trim a beard in {place} without rushing the shape.',
    'Learn the steps a barber at {shop} would tell you to follow at home.',
    'Find out how to trim with a guard and finish the edges with trimmers.',
  ],
  descriptions: [
    'A step by step guide to trimming a beard at home: comb, set the guard, trim the length, tidy the edges and check.',
    'Learn how to trim your own beard with clippers and trimmers, in the order a barber would, and when to stop.',
    'Follow six simple steps for a home beard trim, then book {shop} in {place} when you want the shape reset.',
    'Trim a beard at home with a guard, steady passes and a good mirror, then finish the edges and check both sides.',
    'A beginner guide to trimming a beard: the tools, the order of work and the mistakes to avoid.',
    'Read how to trim your beard step by step, and when to leave the shape to a barber in {place}.',
  ],
  when: 'beard-service',
  allow: ['beard', 'beard-trim'],
  svcGuides: ['beard-trim', 'cut-beard'],
  blocks: {
    intro: {
      variants: [
        [
          'Trimming a beard at home is easier than it looks, as long as you take it slowly.',
          'The trick is to work in a set order: length first, edges second, check last.',
          'You only need clippers with a guard, a pair of trimmers, a comb and a good mirror.',
        ],
        [
          'Most home trims go wrong because people start with the edges.',
          'If you set the length first, the edges have something to follow.',
          'Follow the steps below in order, and stop as soon as the beard looks right.',
        ],
        [
          'Before you begin, give yourself good light and a little time.',
          'A rushed trim is the one that leaves a gap or a step in the beard.',
          'Choose a long guard to start with, because you can always go shorter on the next pass.',
          'This guide covers the whole job from the first comb to the last check.',
        ],
        [
          'A beard trim has two jobs: even out the length and tidy the outline.',
          'Clippers with a guard do the first job, and trimmers do the second.',
          'Keep the two jobs apart and the result looks much more deliberate.',
        ],
        [
          'If you are trimming for the first time, plan on a light trim and not a big change.',
          'Small, patient passes are easy to fix, while one big cut is not.',
          'Your barber can reset the shape later if you want a bigger change.',
        ],
        [
          'You do not need to be a barber to keep a beard tidy.',
          'You need a steady hand, a guard that suits the length you want, and the patience to check as you go.',
          'The steps below keep the order simple.',
        ],
      ],
    },
    steps: {
      h: 'Step by step',
      variants: [
        [
          'Comb the beard downward so every hair lies straight and you can see the real length.',
          'Fit a long guard on the clippers and run them through the beard from the cheeks down to the chin, going with the grain.',
          'Go back over any longer spots, and then change to a shorter guard only if you want to go shorter.',
          'Use the trimmers to set the cheek line and the neckline, then check both sides in the mirror.',
        ],
        [
          'Start with a dry beard, because wet hair springs back and looks longer than it is.',
          'Comb it out so there are no knots or twists.',
          'Trim the sides first, then the chin, using the same guard throughout.',
          'Finish with the moustache, trimming it clear of the lip.',
          'Step back and check the whole shape from the front.',
        ],
        [
          'Pick a guard longer than you think you need.',
          'Make one slow pass over the whole beard, with the grain, and look at the result.',
          'If it is still too long, go down one guard length and repeat.',
          'Stop when the beard looks even from the front and from each side.',
        ],
        [
          'Set the neckline first, because it frames the whole beard.',
          'Picture a soft curve from just behind the ears to a point above the throat, and trim below it.',
          'Then set the cheek line in a soft curve, taking away only the hair that strays below it.',
          'Trim the length last, so you can see how the edges and the length work together.',
        ],
        [
          'Comb the beard and look for the longest hairs.',
          'Trim those first with the guard, so you know how much to take off.',
          'Work from the cheeks toward the chin in small passes.',
          'Use scissors for any stray hairs that the clippers miss.',
          'Finish by combing again and checking for gaps.',
        ],
        [
          'Check the mirror, then check it again with a second mirror behind you.',
          'Brush the beard flat, and trim any hairs that stick out beyond the line.',
          'Run the trimmers lightly along the edges, with the lightest touch you can manage.',
          'Wipe the mirror and look again, this time from the side.',
        ],
      ],
    },
    points: {
      h: 'Mistakes to avoid',
      variants: [
        [
          'Do not press the clippers hard against the face, because pressure leaves steps and gaps.',
          'Do not trim against the grain until you have tried it with the grain first.',
          'Do not set the neckline too high, because it makes the beard look shorter than it is.',
          'Do not skip the final check from the side.',
        ],
        [
          'Avoid changing guards halfway through a pass.',
          'Avoid trimming when the beard is wet, because the length is hard to judge.',
          'Avoid going for the same line on both sides without checking, because most faces are not symmetrical.',
          'Avoid rushing the area under the chin, where the hair is often uneven.',
        ],
        [
          'Take small passes and look often, so you never go further than you meant to.',
          'Keep the clippers moving, and avoid holding them in one place.',
          'Use a second mirror to see the back of the jaw and the neck.',
          'If you are unsure about a spot, leave it for now and come back to it.',
        ],
        [
          'Start with a longer guard than you expect to need.',
          'Keep the passes gentle and let the guard do the work.',
          'Keep your hand steady and move the clippers slowly along the beard.',
          'Check the length in daylight, because dim bathroom lights hide small differences.',
        ],
        [
          'Leave the edges until the end, so you do not chase them as the length changes.',
          'Keep the trimmers light along the cheek line and under the jaw.',
          'Stop a little before you think the beard is finished.',
          'Sleep on it, and look again in the morning.',
        ],
        [
          'Do not try to change the whole shape in one go.',
          'A small change every few days is easier to correct.',
          'If a patch looks short, do not even it out by shortening everything else.',
          'If you are stuck, take a photo and ask your barber what to do.',
        ],
      ],
    },
    local: {
      h: 'When to ask a barber',
      variants: [
        [
          'Read about {svc:beard-trim} on its own page if you want a barber to set the shape.',
          'Check the {link:hours} page to find a time for a reset.',
          'Take a photo of your home trim, so your barber can see what you were aiming for.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Bring the guard length you used, so your barber can match it.',
          'Ask for the neckline and cheek line to be set, then follow them at home.',
        ],
        [
          'Use {phone} if you have a question about a trim that went wrong.',
          'Read about {svc:cut-beard} on its own page if you want your hair and beard tidied together.',
          'Say what you tried at home, so nobody is surprised.',
        ],
        [
          'Look for {shop} at {address} when you want the shape reset.',
          'Show your barber a photo of the beard before the trim, so the starting point is clear.',
          'Mention which part you struggled with at home.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before you pick up the clippers.',
          'Plan a visit to {shop} in {place} for the bigger changes.',
          'Ask your barber to show you which guard length gives your favourite look.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Take the photo you saved of a trim you liked.',
          'Tell your barber in {place} how often you trim at home.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Hair does not go back on, so slow always beats fast.',
          'When in doubt, leave it a little longer and trim again tomorrow.',
          'Each trim gets a little easier than the last.',
        ],
        [
          'Write down the guard length you used.',
          'Next time, you can start from the same setting and the result will match.',
          'It also gives your barber something useful to work with.',
        ],
        [
          'Light and a mirror matter more than the tools.',
          'Trim beside a window, or use a lamp that shines on your face.',
          'A hand mirror helps you see the back.',
        ],
        [
          'If you get a bad patch, do not panic.',
          'Even out the rest to match, or ask your barber to blend it.',
          'Short hair grows out, and a good barber can often hide the step.',
        ],
        [
          'Brush the beard after every trim to remove loose hair.',
          'Then look at the shape one more time.',
          'Small leftover bits often show up only after brushing.',
        ],
        [
          'A home trim keeps the beard tidy between visits.',
          'A barber resets the shape and the lines.',
          'Using both gives you the most consistent result.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What guard should you use to trim a beard?',
      variants: [
        ['Start with a longer guard than you think you need.', 'You can always go shorter on the next pass.', 'Write down the number you end up using.'],
        ['It depends on the length you want.', 'A short beard often uses a number one or two guard, and a fuller beard uses a longer one.', 'Ask your barber which guard length they used last time.'],
        ['Use one guard for the whole beard if you want an even length.', 'Use two guards if you want the sides shorter than the chin.', 'Change guards between passes, not in the middle of one.'],
        ['Try the longest guard first and check the result.', 'Go down one setting at a time.', 'Stop when the length matches your photo.'],
        ['Take a photo of the beard you want and compare it as you trim.', 'The guard is only a starting point.', 'The mirror tells you when to stop.'],
        ['Ask your barber for a guard suggestion at your next visit.', 'They can see how your beard sits and how it grows in.', 'Use that as your starting point at home.'],
      ],
    },
    {
      q: 'Should you trim a beard wet or dry?',
      variants: [
        ['Dry is usually easier, because the length you see is the length you get.', 'Wet hair springs back and looks longer.', 'Comb it dry before you start.'],
        ['Trim it dry for the length.', 'Use the trimmers on the edges, dry as well.', 'Check the shape once everything is dry.'],
        ['Wet hair can hide uneven spots.', 'Dry hair shows exactly where the beard needs work.', 'Wait until it is dry before you finish.'],
        ['If the beard is tangled, comb it out first.', 'A smooth, dry beard cuts more evenly.', 'Go slowly around the chin.'],
        ['Most barbers trim the beard dry for the same reason.', 'It gives them a clear view of the length.', 'Copy that approach at home.'],
        ['Whichever you choose, keep to the same method each time.', 'That makes it easier to repeat a trim you liked.', 'Write it down if it helps.'],
      ],
    },
    {
      q: 'How do you fix an uneven beard trim?',
      variants: [
        ['Do not try to fix it with a big move.', 'Even out the rest to match, a little at a time.', 'If you are stuck, ask your barber to look at it.'],
        ['Take a photo and look at it with fresh eyes.', 'Some uneven spots look worse in the mirror than they are.', 'Trim lightly around the spot to blend it.'],
        ['Use a longer guard to blend a short patch into the rest.', 'Make light passes, and check often.', 'Stop as soon as the step disappears.'],
        ['A barber can usually blend a bad trim.', 'Show them the spot and say what happened.', 'They may suggest a slightly shorter overall length.'],
        ['Wait a day or two if you can.', 'The hair keeps coming in and the patch evens out.', 'Then tidy the edges once the beard has filled in.'],
        ['Check the neckline and the cheek line first.', 'A clean neckline makes small uneven spots less noticeable.', 'Then work on the length.'],
      ],
    },
  ],
};

export default def;
