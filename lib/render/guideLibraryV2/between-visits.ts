// V2 guide topic `between-visits`: keeping a cut tidy at home between visits, and what not to attempt. Advice about the cut only; no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Between visits',
    'How to keep a cut in shape between visits',
    'Between haircuts in {place}',
    'Habits for the time between cuts',
    'What to do and what to avoid between visits',
    'Looking after your cut until your next visit to {shop}',
  ],
  blurbs: [
    'Read ideas for keeping a cut tidy between visits.',
    'Learn which habits help a cut hold its shape between visits.',
    'See what to do at home, and what to ask your barber to do.',
    'Read how to style, comb and check a cut between visits in {place}.',
    'Plan the time between visits to {shop} with a few simple habits.',
    'Learn what not to attempt at home between haircuts.',
  ],
  descriptions: [
    'Read simple habits for keeping a haircut tidy between visits, and what to ask your barber to do.',
    'Learn how to comb, style and check your cut at home so the shape holds until the next visit in {place}.',
    'See what to do and what to avoid between haircuts, then plan your next visit to {shop}.',
    'Read a short guide to the habits that help a cut keep its outline between visits.',
    'Learn why cutting at home is easy to get wrong, and what to try instead until your next visit.',
    'Read advice on styling and checking your cut between visits, with questions to ask your barber.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A cut starts to soften the day you leave the chair, because hair grows out unevenly.',
          'You can slow that down with a comb, a mirror and the same routine every morning.',
          'Leave the cutting itself to your barber.',
        ],
        [
          'Before you leave the chair, ask your barber what to do at home and what to leave alone.',
          'Barbers get this question often, and the answer depends on your hair and your cut.',
          'Jot it down, so you can follow it a few weeks later.',
        ],
        [
          'If your cut looks a little loose lately, you are not doing anything wrong.',
          'Check the neckline and the sides in the mirror, and style the top the same way each time.',
          'When the shape has drifted too far, it is time to book the next visit.',
        ],
        [
          'Keeping a cut tidy comes down to two jobs, a steady habit and a regular look in the mirror.',
          'The habit is how you comb and dry it, and the look tells you which part moves first.',
          'The sections below cover both.',
        ],
        [
          'Scissors near the edges are tempting, but they spoil more cuts than they save.',
          'A line that looks small in the mirror is hard to put right, and a barber has to work around it.',
          'Use these ideas to hold the shape until your next visit.',
        ],
        [
          'Right after a haircut in {place}, the cut has its sharpest finish.',
          'From there you are holding on to the shape for as long as you can.',
          'A good comb, a quick check in the mirror and a photo from day one go a long way.',
        ],
      ],
    },
    points: {
      h: 'Habits that help a cut hold its shape',
      variants: [
        [
          'Comb or brush your hair the same way every time you style it.',
          'Dry it the way your barber showed you.',
          'Check the neckline and the sides in the mirror, and use a hand mirror for the back.',
          'Ask your barber for one simple way to style the cut yourself.',
        ],
        [
          'Leave the scissors alone, even when a stray bit looks like a quick fix.',
          'Do not pull at the hairs on your neck, because the edge is easy to spoil.',
          'Keep your scissors for paper, and let your barber handle the shaping.',
          'Ask what to do about strays between visits.',
        ],
        [
          'Towel dry your hair, comb it once, then let it fall where it wants to.',
          'If you style it damp, the shape sets as it dries.',
          'Stick to the same routine, and any change in the shape stands out sooner.',
        ],
        [
          'Snap a photo the moment you leave the chair.',
          'Take another from the back every now and then.',
          'Look at them side by side to see which part moves first.',
          'Show them at your next visit and say what you noticed.',
        ],
        [
          'A cap or a helmet pushes the hair around, so check the shape after you take it off.',
          'Comb it back into place before you head out.',
          'Ask your barber how to set the cut after a long day under a hat.',
        ],
        [
          'Work out which part bothers you most as the cut grows out, the neckline, the sides or the top.',
          'Mention that part at your next visit.',
          'Ask if a quick edge-up between full cuts would suit you better.',
          'Book the next visit for the point where that part starts to slip.',
        ],
      ],
    },
    steps: {
      h: 'How to set up a simple routine',
      variants: [
        [
          'Wash and dry your hair the way your barber suggested.',
          'Comb it into the shape of the cut.',
          'Look at the sides, the neckline and the top in the mirror.',
          'Notice what has moved, and plan your next visit around it.',
        ],
        [
          'Stand in front of the mirror and look at the cut from the front and the sides.',
          'Hold up a hand mirror to see the back.',
          'Set the hair with your hands and a comb, and leave the scissors in the drawer.',
          'Take a photo to show at your next visit.',
        ],
        [
          'Begin with the neckline, since that is where a cut shows its age first.',
          'Style the top the same way every time.',
          'Look at your parting and set it where it belongs.',
          'Keep the scissors out of it.',
        ],
        [
          'Pick a styling routine that suits your hair type.',
          'Ask your barber to check it at your next visit.',
          'Stick with it, so the cut sits the same way each time.',
          'Get advice before you change anything.',
        ],
        [
          'Look at the edges every so often, and see where the outline has gone soft.',
          'If only the edges have moved, ask for a quick edge-up.',
          'If the length and the shape have both moved, book a full cut.',
          'Tell your barber which one you want when you sit down.',
        ],
        [
          'Take photos of the cut from the front, the side and the back.',
          'Set the shape with a comb and your hands each time you style it.',
          'Go back to the photos when the cut starts to slip.',
          'Show them at your next visit and say what you would like to change.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Check the {link:hours} page before you book the next visit to {shop}.',
          'Bring the photos you took between visits.',
          'Say which part of the cut moved first.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Pick a time that fits your week.',
          'Ask for an edge-up if that is all you need.',
        ],
        [
          'Read the {link:services} page to see what you can ask for in {place}.',
          'Decide whether you want a full cut or a quick edge-up.',
          'Say which one when you sit down.',
        ],
        [
          'Use {phone} if you have a question about what to do between visits.',
          'Describe the part of the cut that bothers you.',
          'Plan the trip to {shop} once you have an answer.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip before the shape has slipped too far.',
          'Keep a photo of the cut on your phone.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before the visit.',
          'Look at the {svc:haircut} page to see what a full cut covers.',
          'Take your notes along when you go.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A cut is a shape, and a barber has the tools and the angles to fix one.',
          'Let your barber do the cutting.',
          'Ask for styling advice, and follow it.',
        ],
        [
          'Treat the weeks between visits as practice for the next one.',
          'Notice what worked and what did not.',
          'Tell your barber at your next visit.',
        ],
        [
          'A photo shows the change better than memory does.',
          'Look at the back of your head as well as the front.',
          'Describe what you see in plain words next time you sit down.',
        ],
        [
          'If a stray hair bothers you, mention it at your next visit.',
          'Pulling at it or snipping at it usually makes the edge worse.',
          'A quick edge-up is often all the edges need.',
        ],
        [
          'Style your hair the same way every time.',
          'A steady routine makes it easier to spot when the shape changes.',
          'Ask your barber to look over your routine at the next visit.',
        ],
        [
          'Before you try something new at home, ask your barber.',
          'Mention your hair type and the cut you wear.',
          'Write the advice down, so you can follow it.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do about stray hairs between visits?',
      variants: [
        [
          'A stray hair is easy to notice and hard to fix well.',
          'Note where it is, and show your barber at the next visit.',
          'Ask for a quick edge-up if the shape is bothering you.',
        ],
        [
          'Think about what you actually want to change.',
          'If it is the neckline or the edges, ask for a tidy of those.',
          'If it is the length, plan a full cut.',
        ],
        [
          'Leave the shaping to your barber, because a cut is easy to spoil and hard to put back.',
          'Show a photo and say which part bothers you.',
          'Ask for an edge-up if one spot keeps catching your eye.',
        ],
        [
          'If the outline has changed since the last visit, say so when you sit down.',
          'Mention which part bothers you, so your barber can start there.',
          'Ask what to expect as the cut grows out.',
        ],
        [
          'Between visits, style the hair rather than reshape it.',
          'A comb, your hands and a mirror will hold the shape for a while.',
          'Ask your barber which styling steps suit your hair.',
        ],
        [
          'Make a note of the part that bothers you before the visit.',
          'If it is just a small stray hair, ask if a tidy would help.',
          'A photo helps you explain what you mean.',
        ],
      ],
    },
    {
      q: 'How do you keep a haircut tidy between visits?',
      variants: [
        [
          'Style it the same way every time.',
          'Check the neckline, the sides and the top in the mirror.',
          'Ask your barber to show you how to set the cut.',
        ],
        [
          'After you dry your hair, comb it into the shape of the cut.',
          'Use a hand mirror to check the back.',
          'When the outline starts to blur, book your next visit.',
        ],
        [
          'Take a photo when the cut is new and another as the shape moves.',
          'Compare them to see what changes first.',
          'Tell your barber, and ask if a quick edge-up would help.',
        ],
        [
          'Pick the one habit that suits your hair type.',
          'Ask your barber what it is and how to do it.',
          'Try it for a few days, and say how it went at the next visit.',
        ],
        [
          'Keep the routine simple, and stick with it.',
          'A steady routine tells you when the cut needs attention.',
          'Plan your next visit for that point.',
        ],
        [
          'Think about what your cut needs most, like the neckline or the sides.',
          'Give that part a little attention in the mirror.',
          'Mention it at your next visit.',
        ],
      ],
    },
    {
      q: 'What should you ask your barber about home care?',
      variants: [
        [
          'Ask how to style the cut and which way to dry the hair.',
          'Ask which part moves first.',
          'Ask how to tell when it is time for a tidy.',
        ],
        [
          'Ask which habits suit your hair type.',
          'Ask what to avoid at home.',
          'Write the answers down.',
        ],
        [
          'Ask how to set the cut after a cap or a helmet.',
          'Ask how to check the back at home.',
          'Ask what to say when you come back.',
        ],
        [
          'Start with the question that matters most to you.',
          'Ask it before you sit down, so the answer shapes the plan.',
          'Ask about home care again at the end of the visit.',
        ],
        [
          'Ask whether a small tidy between full cuts would suit you.',
          'Ask how to describe the edges you like.',
          'Ask your barber to note the details for next time.',
        ],
        [
          'Ask for a short routine you can repeat.',
          'Ask how you will know when the routine needs a change.',
          'Ask what to say when you come back.',
        ],
      ],
    },
  ],
};

export default def;
