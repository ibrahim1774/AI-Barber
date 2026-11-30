// V2 guide topic `line-up-upkeep`: keeping a line-up (edge-up, shape-up) tidy between visits.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Keeping a line-up tidy',
    'Line-up upkeep in {place}',
    'Between visits: your line-up',
    'How to make a line-up last',
    'A line-up upkeep guide',
    'Looking after your edge-up',
  ],
  blurbs: [
    'Learn how to keep a line-up tidy between visits.',
    'Learn how to look after a line-up in {place}.',
    'Read what to do between line-ups.',
    'See which habits help a sharp edge last longer.',
    'Read how to tell when your line-up needs a refresh.',
    'Plan the days after a line-up with a few simple habits.',
  ],
  descriptions: [
    'Learn how to keep a line-up tidy between visits: what to leave alone, what to watch and when to go back.',
    'Read how to look after a line-up in {place}, from the hairline to the neckline.',
    'A short guide to line-up upkeep in {place}: small habits and a clear idea of when the edge starts to blur.',
    'Keep the edges sharp for longer with simple habits and a quick check in the mirror.',
    'Plan the days after an edge-up: what to do, what to avoid and what to tell your barber next time.',
    'Read how often to refresh a line-up and what to say when you sit down in the chair.',
  ],
  allow: ['line-up'],
  svcGuides: ['line-up'],
  blocks: {
    intro: {
      variants: [
        [
          'A line-up is the sharp edge along the hairline, the temples and the neckline, and it is the first part of a cut to blur.',
          'The hair along those edges grows out quickly, so the line softens within days.',
          'A few small habits slow that down, and the rest is knowing when to go back.',
        ],
        [
          'People call it a line-up, an edge-up or a shape-up, and the idea is the same.',
          'A clean edge frames the cut, and a blurry one makes the whole cut look older.',
          'Read the habits below, then plan the next visit to {shop} in {place}.',
        ],
        [
          'Your line-up looks its sharpest on the first day.',
          'After that, the edges slowly fill in, and the shape gets softer.',
          'That is normal, and a quick look in the mirror tells you when it is time for a fresh one.',
          'Take a photo on day one so you can compare later.',
        ],
        [
          'It is tempting to fix a blurry edge between visits, but that is where small slips tend to happen.',
          'A line-up depends on a steady hand and a clear view of the hairline.',
          'Leave the edges to your barber and spend the time in between on the habits that help.',
        ],
        [
          'Think of a line-up as a short reset for the shape of the cut.',
          'It does not take as long as a full haircut, and it gives the hairline a clean finish.',
          'If you like the way it looks, plan the visits around the edges and not only the length.',
        ],
        [
          'Keeping a line-up tidy comes down to three things: leave the edges alone, watch the mirror and plan the next visit early.',
          'Everything else is detail.',
          'Use this page as a short checklist between visits.',
        ],
      ],
    },
    points: {
      h: 'Habits that help',
      variants: [
        [
          'Leave the edges alone and let the hairline settle.',
          'Comb the top away from the front edge so it does not cover the line.',
          'Check the temples and the back of the neck in a mirror once in a while.',
          'Take a photo on day one so you can compare as the edge softens.',
        ],
        [
          'Do not pick at stray hairs along the hairline.',
          'Leave the clippers and trimmers to your barber along the edge.',
          'If a spot bothers you, point it out when you go back and ask for a quick fix.',
          'Be patient with the first few days, because the edge settles as the cut relaxes.',
        ],
        [
          'Notice when the line at the front looks fuzzy.',
          'Notice when the temples lose their shape.',
          'Notice when the neckline starts to look round and soft.',
          'Any one of those is a good reason to plan a refresh.',
        ],
        [
          'Keep a hat loose so it does not press the edges out of shape.',
          'Dry the top gently and style it away from the front line.',
          'Brush loose hair off the neck so you can see the line.',
          'Try not to rub the back of the neck with a towel.',
        ],
        [
          'Tell your barber how long the line-up looked right last time.',
          'Say if you want the edge a little softer or a little sharper.',
          'Ask which shape suits the way your hairline sits.',
          'Ask if a quick edge tidy is an option between full cuts.',
        ],
        [
          'Plan the line-up before an event, a photo or a big day.',
          'Plan a quick refresh before any week when the edges matter more to you.',
          'Watch the mirror instead of the calendar, because every head is different.',
          'Say what you saw when you sit down, and your barber can pick the right shape.',
        ],
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Take a photo of the line-up on the first day.',
          'Style the top the same way each morning, away from the hairline.',
          'Check the edges in the mirror every few days.',
          'Plan the next visit when the line no longer matches the photo.',
        ],
        [
          'Look at the hairline in good light.',
          'Look at the temples, then the neckline.',
          'Make a note of the spot that bothers you most.',
          'Mention that spot when you book the next visit.',
        ],
        [
          'Keep the edges untouched for the first few days.',
          'Notice the first sign of a blurry line.',
          'Compare the mirror with your photo, and decide if it is time.',
          'Tell your barber what you noticed.',
          'Ask for a quick refresh if the rest of the cut still looks good.',
        ],
        [
          'Comb the top into place and check the front edge.',
          'Brush loose hair off the neck.',
          'Check the neckline with a second mirror.',
          'Go back when the shape no longer looks the way you like.',
        ],
        [
          'Start the day by looking at the front edge and the temples.',
          'Style the top away from those edges.',
          'Glance at the neckline when you check the back.',
          'Book the next visit when two of the three look soft.',
        ],
        [
          'Pick the shape you want to keep, and say it out loud when you sit in the chair.',
          'After the cut, avoid touching the edges.',
          'Notice how long the line stays sharp.',
          'Share that with your barber next time, so the visits match the way your hair grows.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Open the {svc:line-up} page before you plan the next visit.',
          'Look for {shop} at {address} when you head back.',
          'Plan ahead so the edges do not blur before you go.',
        ],
        [
          'Look at the {link:hours} page when you plan the next line-up.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Use {phone} if you have a question about the edges.',
          'Check the {link:hours} page before you choose a time.',
          'Decide how soft you are happy to let the line get, and plan around that.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question after the cut.',
          'Look at the {link:services} page to see what you can ask for.',
          'Plan the next visit while the line-up still looks good.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take the photo you saved to your next visit.',
          'Mention how the edges held up since the last time.',
        ],
        [
          'Open the {svc:line-up} page to see how the edges fit with your usual cut.',
          'Look at the {link:hours} page, then plan the visit.',
          'Tell your barber how long the line stayed sharp.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The edge softens a little as the hair grows out, so do not worry if it looks different after a few days.',
          'The shape is still there, and a quick visit brings it back.',
          'Compare the mirror with your photo before you decide.',
        ],
        [
          'Leave the clippers and the trimmers to your barber.',
          'A small slip on the hairline is hard to fix.',
          'Ask for a tidy if one spot bothers you.',
        ],
        [
          'A sharp edge is easy to see in a photo, so take one.',
          'Show it next time and say what you want kept the same.',
          'A short note about timing helps your barber plan.',
        ],
        [
          'The edges change first, so they tell you more than the length does.',
          'If the length is fine and the edges are not, ask for the line-up on its own.',
          'Say what you want in plain words.',
        ],
        [
          'Pick a shape that suits your hairline, and ask your barber for advice.',
          'A softer shape lasts longer than a very sharp one.',
          'Say which look you prefer.',
        ],
        [
          'Aftercare is a habit, not a chore.',
          'A calm morning routine and a quick check in the mirror are enough.',
          'Tell your barber what worked, and ask what else could help.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you keep a line-up looking sharp?',
      variants: [
        ['Leave the edges alone and style the top away from the hairline.', 'Check the shape in the mirror every few days.', 'Plan the next visit when the line starts to blur.'],
        ['Take a photo on the first day.', 'Compare it with the mirror as the edges fill in.', 'Show the photo to your barber when you go back.'],
        ['Most of it is about timing.', 'A line-up is sharpest in the first days, so plan the next one before it gets too soft.', 'Ask your barber how often suits your style.'],
        ['Avoid trying to fix the edge yourself.', 'The hairline is hard to see and easy to spoil.', 'Ask for a quick tidy if one spot bothers you.'],
        ['Keep a hat loose and dry the top gently.', 'Pressure on the edges can push them out of shape.', 'Comb the front away from the line.'],
        ['Look at the neckline and the temples first, because they change early.', 'When those look soft, the line-up is ready for a refresh.', 'Mention that when you plan the visit.'],
      ],
    },
    {
      q: 'How often should you get a line-up?',
      variants: [
        ['It depends on how fast your hair grows and how sharp you like the edges.', 'Watch the mirror and go back when the line stops looking right.', 'Ask your barber what to expect for your style.'],
        ['Plan the next line-up before the edges look too soft.', 'Waiting too long means more to tidy.', 'Say how long the edge looked right last time.'],
        ['Think about the occasions coming up.', 'If a photo or an event is on the way, go a little earlier.', 'A fresh edge is easy to plan if you think ahead.'],
        ['Some people go back for the edges between full cuts.', 'Ask your barber if that is an option.', 'Say that you only want the line-up done.'],
        ['The neckline and the temples show the change first.', 'When you see it, plan the visit.', 'Take your day one photo to compare.'],
        ['A softer shape lasts longer than a sharp one.', 'A very sharp edge needs a quicker rhythm.', 'Choose the one that matches how often you want to visit.'],
      ],
    },
    {
      q: 'What can you do about a line-up that has softened?',
      variants: [
        ['It is better to leave the edges to your barber.', 'A small slip on the hairline shows clearly.', 'Point out the spot and ask for a quick fix.'],
        ['You can comb the top and brush loose hair off the neck.', 'Leave the hairline and the neckline alone.', 'Ask your barber to even them out when you visit.'],
        ['The edge depends on a steady hand and a clear view.', 'The back is the hardest part to see.', 'Take a photo of any spot that bothers you and show it.'],
        ['Start by checking the shape in the mirror and noting what bothers you.', 'Then ask your barber whether a refresh is worth it now or later.', 'Taking more off is easy, and putting it back is not.'],
        ['A barber can often do a quick edge tidy between full cuts.', 'Ask if that is an option, and say what you want tidied.', 'Check the {link:contact} page for the way to ask.'],
        ['Think of your own care as the top and the loose ends.', 'Everything else belongs in the chair.', 'Tell your barber what you noticed, so nobody is surprised.'],
      ],
    },
  ],
};

export default def;
