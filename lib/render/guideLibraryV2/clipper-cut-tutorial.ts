// V2 guide topic `clipper-cut-tutorial`: a step-by-step tutorial for a simple clipper cut at home. Steps are the strongest block. No product advice, no fade/taper/line-up words.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'A simple clipper cut, step by step',
    'How to do a clipper cut at home',
    'Clipper cut tutorial for beginners',
    'Cutting hair with clippers, in order',
    'A beginner clipper cut guide for {place}',
    'Clipper cut basics from {shop}',
  ],
  blurbs: [
    'Follow a step-by-step guide to a simple clipper cut.',
    'Learn how to pick a guard, work in order and blend with clippers.',
    'See the steps of a basic clipper cut, from the sides to the final check.',
    'Read a beginner guide to clipper cuts, then visit {shop} in {place} for the rest.',
    'Learn what a barber does with a guard, a comb and a mirror.',
    'Read a plain tutorial for a short, even clipper cut.',
  ],
  descriptions: [
    'Follow a step-by-step guide to a simple clipper cut: choose a guard, work in order, blend and check the result.',
    'A beginner guide to a clipper cut at home, from the sides to the final check.',
    'Learn how to pick a guard, work in order and blend with clippers.',
    'Read a plain tutorial for a short clipper cut, then visit {shop} in {place} for a proper finish.',
    'See what a barber does with a guard, a comb and a mirror, step by step.',
    'A short, plain tutorial for a simple clipper cut.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A simple clipper cut is mostly about patience, a steady hand and doing things in the right order.',
          'This tutorial covers a short, even cut with a guard, which is the easiest place to start.',
          'Read it all the way through before you pick up the clippers.',
        ],
        [
          'Clippers do most of the work for you when you choose the right guard.',
          'The guard sets the length, and you only need to move the clippers steadily over the hair.',
          'These steps keep it simple, so the cut ends up even.',
        ],
        [
          'If you have never used clippers, start with a longer guard than you think you need, like a number four.',
          'You can always go shorter, and you cannot put hair back.',
          'The steps below show how to work from the sides to the top, and how to check the result.',
        ],
        [
          'A barber works in the same order every time: the sides, the back, the top and then the edges.',
          'That order keeps the length even and makes mistakes easier to spot.',
          'Copy it at home, and take your time with each step.',
        ],
        [
          'Home clipper cuts suit a style that is short and simple, like a crew cut or a buzz cut.',
          'More detailed shapes are a job for your barber.',
          'This guide covers the basics, and you can ask for the rest at {shop} in {place}.',
        ],
        [
          'Good light, a mirror and a steady hand are most of what you need.',
          'The rest is a plan: which guard, which order and when to stop.',
          'Read through the steps first, so nothing comes as a surprise.',
        ],
      ],
    },
    points: {
      h: 'Before you start',
      variants: [
        [
          'Pick a spot with good light and a mirror, so you can see the back as well as the front.',
          'Set out a comb, the clippers and a set of guards.',
          'Drape a towel or an old shirt over your shoulders.',
          'Decide how short you want the cut before you begin.',
        ],
        [
          'Start with dry, combed hair so the length is easy to judge.',
          'Check that the guard clicks firmly into place.',
          'Switch the clippers on and listen for a smooth, steady sound.',
          'Keep a spare guard handy, one size longer and one size shorter.',
        ],
        [
          'Choose a guard that matches the length you want, and start one size longer if you are unsure.',
          'A number two guard leaves a little length, and a number four guard leaves more.',
          'Ask your barber which size suits you.',
          'Write the number down so you can repeat the cut.',
        ],
        [
          'Sit upright, with your head level and your shoulders relaxed.',
          'Use a second mirror to see the back of your head.',
          'Keep the cord out of your way, or use clippers that run without one.',
          'Work slowly, because small mistakes show up on short hair.',
        ],
        [
          'Know where your hair is thickest and where it sits oddly, like a cowlick or a double crown.',
          'Plan to go over those spots a few extra times.',
          'Hold your hair out between two fingers on top, so the clippers do not catch.',
          'Do not rush the neckline or the hair near the ears.',
        ],
        [
          'Give yourself time, because a first clipper cut takes longer than you expect.',
          'Stop and look in the mirror every few passes.',
          'If something feels wrong, put the clippers down and think.',
          'A pause is better than a patch you cannot fix.',
        ],
      ],
    },
    steps: {
      h: 'The clipper cut, step by step',
      variants: [
        [
          'Put a number four guard on the clippers and start at the bottom of one side.',
          'Move up slowly, using small, upward strokes that go against the way the hair lies.',
          'Repeat on the other side, matching the height and the length.',
          'Do the back the same way, working from the neckline up.',
          'Check both sides in the mirror before you move on.',
        ],
        [
          'Comb the top forward and check the length with your fingers.',
          'Use the same guard, or a longer one, to cut the top in slow passes from front to back.',
          'Go over each part twice, in slightly different angles.',
          'Comb again and look for any uneven spots.',
        ],
        [
          'Switch to a number one or two guard for the lowest part of the sides and the back.',
          'Take only a small amount off at first, and stop at the line you chose.',
          'Blend the two lengths by flicking the clippers out slightly at the top of each stroke.',
          'Look at the join in the mirror from a few angles.',
        ],
        [
          'Remove the guard to get a clean edge near the ears and the neckline, or leave this to your barber.',
          'Hold the clippers gently and move in short, slow strokes.',
          'Keep the clippers flat against the head.',
          'Take small bites, and stop as soon as you have a clean edge.',
        ],
        [
          'Brush off the loose hair and look at the whole cut in the mirror.',
          'Check the sides and the back for any lines or patches.',
          'Go back over any uneven part with the longer guard.',
          'Finish with a last comb through the top.',
        ],
        [
          'Look for the lines where two lengths meet, since that is where mistakes show up.',
          'Pass the clippers over those lines, flicking them out as you move up.',
          'Comb the hair away from the line and check again.',
          'Stop when the join looks soft and even.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Visit {shop} in {place} for a proper finish after a home cut.',
          'Look at the {link:hours} page before you choose a time.',
          'Show your barber what you did, and ask for a clean finish.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Ask your barber to show you the guard sizes for your cut.',
          'Plan a visit to {shop} in {place} when you want a cleaner edge.',
        ],
        [
          'Find {shop} at {address} when you want a barber to fix a home cut.',
          'Bring a photo of the cut you were aiming for.',
          'Say what you tried, and where it went wrong.',
        ],
        [
          'Use {phone} if you have a question about a cut before the visit.',
          'Look at the {link:location} page for the way to {shop}.',
          'Tell your barber what guard you used at home.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Ask for a cut that is easy to keep up with clippers at home.',
        ],
        [
          'Check the {link:hours} page, then plan a visit to {shop} in {place}.',
          'Bring a photo of the finished cut and say what you want to change.',
          'Ask your barber what to do differently next time.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Start with a longer guard, and go shorter in small steps.',
          'Hair does not come back once it is cut.',
          'Check the mirror often.',
        ],
        [
          'A home clipper cut suits a short, even style.',
          'For anything with shape, ask your barber.',
          'Show a photo so the cut matches what you want.',
        ],
        [
          'Keep your clippers moving, because stopping in one spot cuts more than you meant to.',
          'Use light pressure and let the guard do its work.',
          'Slow down near the ears and the neckline.',
        ],
        [
          'Use a mirror for the back, and ask someone to look if you can.',
          'A second pair of eyes spots uneven lengths quickly.',
          'Ask your barber to check the cut at your next visit.',
        ],
        [
          'Do not try a cut for the first time before a big day.',
          'Leave time to fix mistakes or book a visit to a barber.',
          'Practice on a quiet weekend.',
        ],
        [
          'If a patch comes out short, use a shorter guard on the rest to match it.',
          'It is easier to even things out than to undo a patch.',
          'Ask your barber what to do if you get stuck.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'Which guard should you start with?',
      variants: [
        ['Start with a longer guard than you think you need.', 'You can go shorter in small steps, and you cannot put hair back.', 'Ask your barber which size matches your cut.'],
        ['A number four is a gentle starting point for many short cuts.', 'A number two leaves less length.', 'Test on a small patch at the back before you commit.'],
        ['Think about the length you want, and pick the guard that is closest.', 'Then go one size longer for the first pass.', 'Adjust after you see the result in the mirror.'],
        ['If you are not sure, ask your barber which guard they used on your last cut.', 'Write the number down.', 'Use it as a starting point at home.'],
        ['Longer guards are more forgiving.', 'Shorter guards show every uneven pass.', 'Work up to the short length in two or three steps.'],
        ['Try a guard on the back of your head first.', 'It is the part you see least, so mistakes are less obvious.', 'Then use the same guard on the sides.'],
      ],
    },
    {
      q: 'How do you blend two lengths with clippers?',
      variants: [
        ['Use a shorter guard below the line and a longer guard above it.', 'Flick the clippers out as you move up through the join.', 'Check from a few angles, and repeat until it looks soft.'],
        ['Blending is about moving the clippers away from the head at the end of each stroke.', 'That softens the line between two lengths.', 'Go slowly, and look often.'],
        ['Run a comb through the join and cut away what sticks out.', 'Use the clippers with a longer guard to soften any step.', 'Look at the join in the mirror.'],
        ['Work on a small area first, so you can see the effect.', 'Repeat the same motion across the rest of the cut.', 'Ask your barber to show you in person.'],
        ['Take your time, because blending is the hardest part of a clipper cut.', 'Use light pressure and short strokes.', 'Stop as soon as the line disappears.'],
        ['If the join looks harsh, go back over it with a longer guard.', 'Small passes work better than one long one.', 'Your barber can fix a tricky join quickly.'],
      ],
    },
    {
      q: 'Can you cut your own hair with clippers?',
      variants: [
        ['Yes, a simple, short style is possible with practice.', 'The back and the neckline are the hardest parts.', 'Ask a friend for help, or visit your barber for a finish.'],
        ['Many people do, especially for an even, short cut.', 'Detailed shapes are harder, and mistakes show.', 'Start with a long guard and a plan.'],
        ['It takes patience and a mirror.', 'Work in order and check often.', 'Ask your barber for tips.'],
        ['A home cut can save a trip, but it is easy to go wrong at the back.', 'If you try, take it slowly.', 'You can always visit a barber to fix it.'],
        ['The sides and the top are simple to get at.', 'The back is the tricky part, so use two mirrors.', 'Ask a friend to check it.'],
        ['Start with a simple, even style and build up.', 'Do not try something new for an event.', 'Plan a visit to a barber for the shape.'],
      ],
    },
  ],
};

export default def;
