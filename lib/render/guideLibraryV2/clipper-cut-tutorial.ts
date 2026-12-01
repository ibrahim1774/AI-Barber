// V2 guide topic `clipper-cut-tutorial`: how to keep a clipper cut looking sharp between visits and what to ask your barber (guards, length, shape check in the mirror). Steps are the strongest block. No product advice, no fade/taper/line-up words.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Keeping a clipper cut sharp between visits',
    'What to ask your barber about a clipper cut',
    'Clipper cut basics, guards and length',
    'How to describe a clipper cut',
    'A clipper cut guide for {place}',
    'Clipper cut basics before your next visit',
  ],
  blurbs: [
    'Learn what guards and clippers do, and how to describe the length you want.',
    'Read how to keep a clipper cut looking sharp between visits.',
    'See how to check the shape of your cut in the mirror and what to ask next time.',
    'Get ready for a clipper cut in {place} with a few plain words about length.',
    'Learn what a barber does with a guard, a comb and a mirror.',
    'Read a plain guide to asking for a short, even clipper cut.',
  ],
  descriptions: [
    'Learn what guards and clippers do, how to describe the length you want, and how to keep a clipper cut sharp between visits.',
    'A plain guide to asking for a clipper cut in {place}, from the sides to the final check in the mirror.',
    'Learn how guard sizes change the length, and what to say to your barber about the sides, the back and the top.',
    'Read how to check the shape of your cut in the mirror and what to ask for next time.',
    'See what a barber does with a guard, a comb and a mirror, step by step.',
    'A short, plain guide to a simple clipper cut and how to keep it looking sharp.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A clipper cut is mostly about length, and the guard on the clippers sets that length.',
          'A longer guard leaves more hair, and a shorter guard takes more off.',
          'Knowing that makes it much easier to describe what you want and to keep the shape looking sharp between visits.',
        ],
        [
          'Most people notice a clipper cut going soft first at the neckline and around the ears.',
          'That is a good moment to look in the mirror and decide what to ask for next time.',
          'This guide covers the guards, the order a barber works in and the words that help.',
        ],
        [
          'If you are asking for a short, even cut, start with the number on the guard.',
          'A number two guard leaves a little length, and a number four guard leaves more.',
          'Say a number, say where you want it, and your barber can fill in the rest.',
        ],
        [
          'A barber usually works in the same order: the sides, the back, the top and then the edges.',
          'That order keeps the length even and makes any uneven patch easy to see.',
          'Knowing it helps you describe a cut and check the result in the mirror.',
        ],
        [
          'Clippers suit a style that is short and simple, like a crew cut or a buzz cut.',
          'More detailed shapes, such as a sharp edge around the ears, are a job for your barber.',
          'Use this page to learn the words, so you can ask for the exact finish you want.',
        ],
        [
          'Good light, a mirror and a few plain words are most of what you need between visits.',
          'The rest is a plan: which guard, which order and when to ask for a tidy-up.',
          'Read through the steps first, so you know what to look for.',
        ],
      ],
    },
    points: {
      h: 'Before you sit down',
      variants: [
        [
          'Decide how short you want the sides and the back before you sit down.',
          'Pick a photo that shows the length, so your barber can match the guard to it.',
          'Say whether the top should stay longer or follow the same length.',
          'Ask which guard sizes were used, so you can repeat the cut.',
        ],
        [
          'Look at your cut in a mirror with good light, from the front and the sides.',
          'Use a second mirror, or a phone photo, to see the back and the neckline.',
          'Note where the hair has grown out most, such as above the ears.',
          'Bring that note to your next visit.',
        ],
        [
          'Choose a guard that matches the length you want, and say if you would rather start longer.',
          'A number two guard leaves a little length, and a number four guard leaves more.',
          'Ask your barber which size suits your hair.',
          'Write the number down so you can ask for the same cut again.',
        ],
        [
          'Sit upright with your head level when you check the shape in the mirror.',
          'Look for lines where two lengths meet, since that is where an uneven patch shows.',
          'Check that both sides match in height and length.',
          'Mention anything that looks off at the next visit.',
        ],
        [
          'Know where your hair is thickest and where it sits oddly, like a cowlick or a double crown.',
          'Tell your barber about those spots, because they change how the clippers are used.',
          'Say if the neckline or the hair near the ears always softens first.',
          'Ask how to describe the edge so it comes out the same each time.',
        ],
        [
          'Give the cut a little time to settle before you judge it.',
          'Check the mirror every few days, and see which part loses its shape first.',
          'A tidy neckline and even sides make the whole cut look sharp.',
          'Ask your barber how often to come back for that shape.',
        ],
      ],
    },
    steps: {
      h: 'Checking and describing the cut',
      variants: [
        [
          'Stand in good light and look at the sides in the mirror.',
          'Check that both sides sit at the same height and length.',
          'Look at the back with a second mirror, and check the neckline for a straight edge.',
          'Comb the top forward and see whether the length looks even.',
          'Write down what you want changed, and say it in the chair.',
        ],
        [
          'Pick the length you want and name the guard, for example a number two guard on the sides.',
          'Say how the top should sit compared with the sides.',
          'Ask your barber to start longer, then take more off if you want it shorter.',
          'Check the result in the mirror before you leave the chair.',
        ],
        [
          'Say where the short part should end, and where the longer hair should start.',
          'Ask your barber to blend the two lengths, so there is no hard line between them.',
          'Look at the join in the mirror from a few angles.',
          'Ask for a small change if you see a step you do not like.',
        ],
        [
          'Ask for the edges near the ears and the neckline to be tidied with the clippers or the trimmers.',
          'Say whether you want a soft edge or a sharp one.',
          'Watch the neckline in the mirror, and check that it is straight.',
          'Run your hand over the back and the sides to feel for uneven spots.',
        ],
        [
          'Brush off the loose hair and look at the whole cut in the mirror.',
          'Check the sides and the back for any lines or patches.',
          'Ask your barber to go over any uneven part with a longer guard.',
          'Finish with a last comb through the top.',
        ],
        [
          'Look for the lines where two lengths meet, since that is where uneven spots show.',
          'Ask your barber how that line was blended.',
          'Comb the hair away from the line and check again.',
          'Stop when the join looks soft and even, then ask what to say next time.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look at the {link:hours} page before you choose a time for the next cut.',
          'Show your barber the cut you have now, and say what to change.',
          'Ask for a clean finish around the ears and the neckline.',
        ],
        [
          'Read the {link:services} page for the list of cuts.',
          'Ask your barber to show you the guard sizes for your cut.',
          'Plan a visit to {shop} in {place} when the edges start to look soft.',
        ],
        [
          'Look for {shop} at {address} when the neckline and the sides need a tidy-up.',
          'Bring a photo of the cut you want to keep.',
          'Say which guard was used last time, if you remember.',
        ],
        [
          'Use {phone} if you have a question about a cut before the visit.',
          'Look at the {link:location} page for the way to {shop}.',
          'Tell your barber what you liked about the last cut.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read the {svc:haircut} page before you decide.',
          'Ask for a cut that grows out evenly between visits.',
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
          'Start a little longer, and go shorter in small steps.',
          'Hair does not come back once it is cut.',
          'Check the mirror often.',
        ],
        [
          'A clipper cut suits a short, even style.',
          'For anything with shape, ask your barber.',
          'Show a photo so the cut matches what you want.',
        ],
        [
          'Clippers cut more the longer they stay in one spot, so a barber keeps them moving.',
          'Ask your barber to explain how the guard and the angle change the result.',
          'Pay attention to the ears and the neckline, where small differences show most.',
        ],
        [
          'Use a mirror for the back, and ask a friend to look if you can.',
          'A second pair of eyes spots uneven lengths quickly.',
          'Ask your barber to check the cut at your next visit.',
        ],
        [
          'Do not leave a new style until right before a big event.',
          'Leave time to fix anything you do not like.',
          'Ask your barber about a tidy-up ahead of the occasion.',
        ],
        [
          'If one patch looks shorter than the rest, say so, and ask your barber to even out the rest to match.',
          'It is easier to even things out than to undo a patch.',
          'Ask what to say next time to avoid it.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'Which guard should you start with?',
      variants: [
        ['Ask your barber to start with a longer guard than you think you need.', 'A barber can go shorter in small steps, and hair cannot be put back.', 'Ask your barber which size matches your cut.'],
        ['A number four is a gentle starting point for many short cuts.', 'A number two leaves less length.', 'Ask to see the difference on a small patch at the back before you commit.'],
        ['Think about the length you want, and pick the guard that is closest.', 'Then ask to go one size longer for the first pass.', 'Adjust after you see the result in the mirror.'],
        ['Ask your barber which guard was used on your last cut.', 'Write the number down.', 'Use it as a starting point next time.'],
        ['Longer guards are more forgiving.', 'Shorter guards show every uneven pass.', 'Ask to work up to the short length in a few steps.'],
        ['Try the guard on the back first, since it is the part you see least.', 'Then ask for the same guard on the sides.', 'Look at the match in the mirror.'],
      ],
    },
    {
      q: 'How does a barber blend two lengths with clippers?',
      variants: [
        ['A barber uses a shorter guard below the line and a longer guard above it.', 'The clippers are flicked out as they move up through the join.', 'Check from a few angles, and ask for more blending until it looks soft.'],
        ['Blending is about moving the clippers away from the head at the end of each stroke.', 'That softens the line between two lengths.', 'Look often, and ask your barber to go slowly.'],
        ['A barber runs a comb through the join and trims away what sticks out.', 'A longer guard softens any step.', 'Look at the join in the mirror.'],
        ['Ask your barber to work on a small area first, so you can see the effect.', 'The same motion then repeats across the rest of the cut.', 'Ask your barber to show you what each pass does.'],
        ['Blending is the hardest part of a clipper cut, so it is worth asking about.', 'Light pressure and short strokes give the softest result.', 'Say when the line disappears and you are happy.'],
        ['If the join looks harsh, ask for another pass with a longer guard.', 'Small passes work better than one long one.', 'A barber can often soften a tricky join with a few small passes.'],
      ],
    },
    {
      q: 'How can you keep a clipper cut looking sharp between visits?',
      variants: [
        ['Check the neckline and the hair around the ears in the mirror every few days.', 'Those edges are the first to look soft as the hair grows out.', 'Plan the next visit when they start to bother you.'],
        ['Look at the sides and the back in good light, with a second mirror.', 'Note where the shape has softened.', 'Tell your barber, and ask what to say next time.'],
        ['Keep the guard number from your last cut, so you can ask for the same one.', 'Say how the sides should blend into the top.', 'Ask how often to come back for that length.'],
        ['A short, even cut loses its shape as it grows out, mostly at the neckline.', 'Ask your barber to leave the neckline a little softer, so it looks even as it grows out.', 'Take a photo on the day of the cut, to compare later.'],
        ['The sides and the top are simple to check, and the back is the tricky part.', 'Use two mirrors, or ask a friend to look.', 'Mention any uneven spot at your next visit.'],
        ['Start from a simple, even style and build up from there.', 'Do not change the style right before an event.', 'Plan a visit to your barber for the shape.'],
      ],
    },
  ],
};

export default def;
