// V2 guide topic `line-up-tutorial`: step-by-step TUTORIAL of a line-up in order: hairline, temples, neckline.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'A line-up step by step',
    'How a line-up goes in {place}',
    'Line-up tutorial for {shop}',
    'The steps of a line-up',
    'Hairline, temples and neckline: a line-up guide',
    'What happens in a line-up',
  ],
  blurbs: [
    'Follow a line-up from the hairline to the neckline, one step at a time.',
    'Learn how a line-up goes, and what to say at each step.',
    'Read the steps of a line-up before your visit to {shop}.',
    'See what a barber does at the hairline, the temples and the neckline.',
    'Walk through a line-up in {place} and plan what to ask for.',
    'Know the order of a line-up so you can speak up at the right moment.',
  ],
  descriptions: [
    'Follow a line-up step by step: the hairline, the temples and the neckline, and what to say at each one.',
    'Read how a line-up goes in the chair at {shop} in {place}, from the first look in the mirror to the last check.',
    'A short tutorial on the steps of a line-up, with the points where you can ask for a change.',
    'Learn the order of a line-up and how to describe the shape you want at the front, the sides and the neck.',
    'Plan a line-up in {place}: what happens first, what comes next and what to check at the end.',
    'Read what a barber usually does for an edge-up, then plan what to ask for at {shop}.',
  ],
  allow: ['line-up'],
  svcGuides: ['line-up'],
  blocks: {
    intro: {
      variants: [
        [
          'A line-up gives the edges of a cut a crisp, sharp outline.',
          'It usually works from the front of the head to the back: the hairline first, then the temples, then the neckline.',
          'Knowing the order helps you say what you want at the right moment.',
        ],
        [
          'Think of a line-up as drawing a frame around the cut.',
          'A barber often uses trimmers or clippers along the edge, and checks both sides against each other.',
          'The steps below follow the usual order, so you know what is coming and when to speak up.',
        ],
        [
          'People call it an edge-up or a shape-up, and the steps are the same.',
          'It starts with a look at your hairline, because the shape of the front decides how the rest is done.',
          'Plan a few words about that shape before you sit down at {shop} in {place}.',
        ],
        [
          'A line-up can go on its own, or at the end of a haircut.',
          'Either way, the order does not change much: front first, then the sides, then the back of the neck.',
          'Read the steps once, and the chair feels a lot less strange.',
        ],
        [
          'Before the first stroke of the trimmers, your barber usually looks at the shape of your hairline and asks what you like.',
          'That is your chance to say straight, rounded or natural.',
          'The rest of the line-up follows from that choice.',
          'Look through the steps below and decide what you want.',
        ],
        [
          'A line-up is quick, but it rewards a clear request.',
          'The hairline, the temples and the neckline each have a choice of shape.',
          'Decide on all three before you sit down, and the cut takes care of itself.',
        ],
      ],
    },
    steps: {
      h: 'The steps of a line-up',
      variants: [
        [
          'Sit still and look straight ahead while your barber checks the shape of your hairline in the mirror.',
          'Say if you want the front edge straight, rounded or close to its natural shape.',
          'Keep your head level as the trimmers move along the front.',
          'Next, the temples are shaped on each side, so say how far back you want them to go.',
          'Finally, the neckline is shaped, and you can choose a straight, rounded or softer finish.',
        ],
        [
          'Start by saying whether you want a sharp line-up or a soft one.',
          'The hairline comes first, from the middle of the forehead out to the corners.',
          'The temples come next, and each side should match the other.',
          'The back of the neck is last, so tell your barber the shape you like there.',
          'Check the whole outline in the mirror before you stand up.',
        ],
        [
          'Show a photo of a line-up you like, or describe the edge in your own words.',
          'Let your barber trace the hairline in small, careful strokes.',
          'Ask for the temples to be a little higher or lower, if you want a change.',
          'Check that both sides look level while the trimmers are still in hand.',
          'Say yes to the neckline shape, or ask for a different one.',
        ],
        [
          'Tilt your head forward or back when your barber asks.',
          'The hairline is shaped across the front, and the corners are defined carefully.',
          'The temples are shaped with a short line down toward the ears.',
          'The neckline is usually done at the end, with your head tilted down.',
        ],
        [
          'Look at your hairline in the mirror before the cut, and decide what bothers you.',
          'Tell your barber if one side sits higher than the other.',
          'Watch the front go first, then the temples, then the back.',
          'Speak up if an edge looks too far back, and your barber can stop and adjust.',
          'Finish by looking at the line-up from the front and from the side.',
        ],
        [
          'Say how much of your natural hairline you want to keep.',
          'The front is outlined first, with the barber working from the middle outward.',
          'The sides come next, with a short, even line at each temple.',
          'Last comes the back of the neck, where a straight line or a rounded one frames the cut.',
        ],
      ],
    },
    points: {
      h: 'Things to say',
      variants: [
        [
          'Say straight, rounded or natural for the hairline.',
          'Say how high or low you want the temples.',
          'Say whether you want the neckline squared off or rounded.',
          'Ask your barber to check both sides against each other.',
        ],
        [
          'Bring a photo that shows the front and the sides.',
          'Point to the part of the photo you like.',
          'Say if you want the line-up on its own or with a haircut.',
          'Ask your barber what shape suits your hairline.',
        ],
        [
          'Keep your head still, and move only when your barber asks.',
          'Close your eyes if tiny hairs fall onto your face.',
          'Tell your barber early if one side looks different from the other.',
          'Ask for the line to be left a little softer if you prefer.',
        ],
        [
          'Mention any spot where your hairline grows in an odd way.',
          'Say if you wear a cap, a helmet or a headband a lot.',
          'Say how often you plan to come back for the edges.',
          'Ask what to avoid between visits.',
        ],
        [
          'Think about the whole frame: the front, the sides and the back.',
          'Choose the shape for each, and say them in order.',
          'Say if you want a sharper or a softer look overall.',
          'Confirm the plan before the trimmers come out.',
        ],
        [
          'Check the line from the front, then from each side.',
          'Check the back with a second mirror.',
          'Ask for a small change if you want one.',
          'Say what you liked, so your barber can repeat it next time.',
        ],
      ],
    },
    local: {
      h: 'Plan your visit',
      variants: [
        [
          'Read about {svc:line-up} on its own page before you decide.',
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Use {phone} if you have a question about the line-up.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Read the {link:services} page to see what you can ask for.',
          'Look at the {link:hours} page before you choose a time.',
          'Bring a photo of the shape you want.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Look for {shop} at {address}.',
          'Plan the way there so the visit starts without a rush.',
        ],
        [
          'Keep the {link:location} page handy for the way to {shop}.',
          'Read about {svc:line-up} to see how the shop describes the edges.',
          'Think about the shape you want before you set out.',
        ],
        [
          'Look at the {link:hours} page, then plan the trip to {shop}.',
          'Read the {link:contact} page for the way to send a question.',
          'Take a photo and a clear idea of the edge you want.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The easiest way to avoid a surprise is to say what you want before the trimmers start.',
          'Keep your head still and breathe normally.',
          'Speak up if an edge looks too far back.',
        ],
        [
          'A softer line grows out more kindly than a very sharp one.',
          'Say which look you prefer.',
          'Ask for a little more length at the front if you are unsure.',
        ],
        [
          'A photo shows the shape faster than words.',
          'Add a few words about how high the temples sit.',
          'Ask for the same line-up next time if you are happy.',
        ],
        [
          'Every hairline is different, so a photo of someone else is only a guide.',
          'Ask your barber how the shape sits on your head.',
          'Say yes or no to the plan before the cutting starts.',
        ],
        [
          'The line-up is quick, so the whole visit is a short chat and a short cut.',
          'Use the time to ask about the edges.',
          'Plan the next visit before you leave.',
        ],
        [
          'Check both temples at the end, and the neckline too.',
          'Ask for a fix right away if one side looks off.',
          'It is easy to adjust while the trimmers are still out.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is a line-up?',
      variants: [
        ['A line-up is a sharp outline along the hairline, the temples and the neckline.', 'It is also called an edge-up or a shape-up.', 'It frames the cut and makes the edges look neat.'],
        ['It is a short service that shapes the edges of a cut.', 'A barber often uses trimmers or clippers to draw the outline.', 'It can be done alone or at the end of a haircut.'],
        ['Think of a line-up as a frame around the haircut.', 'The front, the sides and the back of the neck each get a clear edge.', 'Describe the shape you want for each part.'],
        ['The name covers a few things: the front hairline, the temples and the neck.', 'Different shops use slightly different words, so describe what you want.', 'Show a photo to avoid a mix-up.'],
        ['A line-up is about edges, not length.', 'You can keep the same length on top and still get a sharper outline.', 'Say whether you want the line-up alone or with a cut.'],
        ['It is a quick way to freshen a cut between full haircuts.', 'Ask your barber if that is an option.', 'Say that you only want the edges.'],
      ],
    },
    {
      q: 'What should you say when you ask for a line-up?',
      variants: [
        ['Say what shape you want for the hairline: straight, rounded or natural.', 'Say how high the temples should sit.', 'Say what you want at the back of the neck.'],
        ['Start with a photo if you have one.', 'Point to the part you like, and say what you want to change.', 'Ask your barber to say the plan back to you.'],
        ['Say how sharp you want the edge.', 'A soft line looks natural, and a crisp line looks bold.', 'Tell your barber which one you prefer.'],
        ['Say whether you want the line-up on its own or with a haircut.', 'Say how you style the top.', 'Say how soon you plan to come back.'],
        ['Mention anything you do not like about your hairline.', 'Mention any spot that is higher on one side.', 'Ask your barber how to handle it.'],
        ['Use the words hairline, temples and neckline.', 'Add whether you want each straight or rounded.', 'Then confirm the plan before the trimmers start.'],
      ],
    },
    {
      q: 'Does a line-up take long?',
      variants: [
        ['It is usually quicker than a full haircut.', 'The time depends on the shape you choose and on how careful your barber is.', 'Ask when you book if the timing matters to you.'],
        ['A line-up is a short job, but a good one is not rushed.', 'Allow a little extra time for the mirror check at the end.', 'Plan to arrive without a rush.'],
        ['The hairline and the temples take the longest, because both sides need to match.', 'The neckline is usually quick.', 'Sit still, and it goes faster.'],
        ['If you have a photo, it saves time at the start.', 'A clear request means fewer changes later.', 'Say what you want in plain words.'],
        ['Timing depends on the shop and the day.', 'Check the {link:hours} page and ask on the {link:contact} page if you need an answer.', 'A call or a message is a good way to check.'],
        ['A line-up on its own is short, and one with a haircut takes longer.', 'Say which you want when you book.', 'Plan your day around that.'],
      ],
    },
  ],
};

export default def;
