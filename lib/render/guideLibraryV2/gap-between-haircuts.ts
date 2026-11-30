// V2 guide topic `gap-between-haircuts`: how to judge in the mirror when it is time for the next cut. No numbers, no counted durations, no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'When to get your next haircut',
    'Timing your next haircut in {place}',
    'How to tell it is time for a cut',
    'Signs your haircut needs a visit',
    'How to plan the gap between haircuts',
    'Choosing your next visit to {shop}',
  ],
  blurbs: [
    'Learn what shapes the gap between haircuts.',
    'Read how to tell in the mirror that it is time for a cut.',
    'See the signs that a cut has lost its shape.',
    'Learn how style and hair type change the gap between visits.',
    'Plan your next visit to {shop} by looking at the shape in the mirror.',
    'Read how to time a haircut in {place}.',
  ],
  descriptions: [
    'Learn how to tell when it is time for another cut, with signs to look for in the mirror and no set rule.',
    'Read what shapes the gap between haircuts, from the style you wear to the way your hair sits.',
    'Look for the signs that a cut has lost its shape, then plan a visit to {shop} in {place}.',
    'See how style and hair type shape the gap between cuts, and what to say at the next visit.',
    'Read a short guide to timing a haircut in {place}, based on what you see in the mirror.',
    'Learn how to judge the gap between haircuts by looking at the sides, the neckline and the top.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: mirror
        [
          'There is no single right gap between haircuts, because every cut loses its shape in its own way.',
          'Look in the mirror and let the cut tell you.',
          'Check the sides, the neckline and the top, then decide how you feel about them.',
        ],
        // 1: gradual change
        [
          'A haircut starts to change the moment you leave the chair, but you only notice it after a while.',
          'Notice the point where you first think the cut looks a little off.',
          'That is your cue to plan the next visit, and it is worth remembering for next time.',
        ],
        // 2: question
        [
          'If you are wondering whether it is time for a cut, start with the mirror.',
          'Look at the sides, the neckline and the top, one at a time.',
          'Each one is a clue to how the whole cut is holding up.',
        ],
        // 3: style rule of thumb
        [
          'A style with clean edges usually needs a visit sooner, while a looser style can go longer between cuts.',
          'That is only a rule of thumb, and your hair type adds its own twist.',
          'Read the signs below, then pick a rhythm that fits your routine.',
          'When you are ready, plan the trip to {shop} in {place}.',
        ],
        // 4: before and after photos
        [
          'Some cuts hold their shape for a long time, and others slip early.',
          'To find out which kind you have, put a photo from the day of your cut next to a photo of your hair now.',
          'The difference tells you how often you will want to come back.',
        ],
        // 5: it is a choice
        [
          'How often you get a haircut is up to you, and you can change it at any visit.',
          'Think about how much change you are happy to live with as it grows out.',
          'Your barber can tell you what to watch for with your cut.',
        ],
      ],
    },
    points: {
      h: 'Signs it is time for a cut',
      variants: [
        // 0: neckline, ears, sides
        [
          'Check the neckline and see whether the edge has gone soft.',
          'Look at the hair around your ears and see whether it is starting to flop over them.',
          'Take a look at the sides and see whether they have lost their shape.',
          'Ask your barber what the first sign is for your kind of cut.',
        ],
        // 1: top
        [
          'Run a comb through the top and see whether it falls the way it did at the start.',
          'Check your part and see whether it still sits where you set it.',
          'Look at the front and see whether the hair keeps falling in your face.',
          'Take a photo, and set it beside the one from your last visit.',
        ],
        // 2: style and hair type
        [
          'A neat outline shows change early, and a loose style hides it for longer.',
          'Curls and waves change shape in their own way, so watch the volume as well as the length.',
          'Pick a rhythm that suits your cut, and adjust it after each visit.',
        ],
        // 3: effort
        [
          'Notice how much effort it takes to style the cut.',
          'If you are working harder to get the shape you want, that is a clue.',
          'If you have started to hide the cut under a cap, that is another one.',
          'At your next visit, say when you first noticed it slipping.',
        ],
        // 4: back view
        [
          'Check the back with a hand mirror, or ask a friend to take a photo of it.',
          'Look at the lines at the neck and the shape across the back.',
          'Hold the photo up beside the one from your last visit.',
          'Decide whether the shape is still what you want.',
        ],
        // 5: no rush
        [
          'A small change is not a reason to rush in.',
          'You can let the shape move until you really want it back.',
          'Plan the visit for that point, rather than for the very first sign.',
          'Ask your barber how your cut changes as it grows out.',
        ],
      ],
    },
    steps: {
      h: 'How to set your own gap',
      variants: [
        [
          'Take a photo of the cut as you step out of the chair.',
          'Take another when you start to notice a change.',
          'Hold the two photos side by side and see what moved.',
          'Show both at your next visit, and ask what to do about it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Work out which part changes first, such as the neckline or the sides.',
          'Plan the next visit for when that part loses its shape.',
        ],
        [
          'Decide how tidy you want the cut to stay.',
          'Choose a gap that matches that level of tidy.',
          'Tell your barber about it, and ask whether it suits your hair type.',
          'After the next visit, think about it again and see how it went.',
        ],
        [
          'Look at your calendar for any event where the cut matters.',
          'Plan the visit for a little before it.',
          'Leave some room in case the cut needs a few days to settle.',
        ],
        [
          'Ask your barber when your cut usually starts to lose its shape.',
          'Remember the answer, and watch for the sign in the mirror.',
          'Plan the next visit around it.',
          'Next time, tell your barber whether the guess was too early or too late.',
        ],
        [
          'Start with the style you want to keep.',
          'List the parts that matter for that style, such as the edges or the top.',
          'Watch those parts in the mirror as the cut grows out.',
          'Plan the visit when they slip.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Check the {link:hours} page when you pick a time for the next visit.',
          'Plan the trip to {shop} in {place} before the shape slips too far.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Pick a time that fits around your week.',
          'Make a note of it, so the gap stays steady from one cut to the next.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Decide between a full cut and a quick edge-up before you set out.',
          'Say which one you want as soon as you sit down.',
        ],
        [
          'Use {phone} if you have a question about when to book the next visit.',
          'Describe the signs you have noticed in the mirror.',
          'Plan the trip to {shop} in {place} when you have decided what you want.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Leave yourself a little room to spare.',
          'Keep the photo from your last visit handy on your phone.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before you choose a time.',
          'Look at the {svc:haircut} page, then decide how much change you want.',
          'Plan the visit for when the shape has slipped.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The gap is yours to set.',
          'Think about it again after each visit, using what you saw in the mirror.',
          'Ask your barber to note the cut, so your next visit starts from the same place.',
        ],
        [
          'A neat style shows change early, and a loose one hides it.',
          'Choose the gap that suits the style you wear.',
          'If you would like fewer visits, ask about a style that holds its shape longer.',
        ],
        [
          'Trust a photo more than your memory.',
          'Hold it up beside the mirror and see what changed.',
          'At the next visit, describe the change in plain words.',
        ],
        [
          'Think of the cut as a shape that keeps moving.',
          'Plan the visit for the point where you want the shape back.',
          'If only the edges need work, ask for a quick edge-up instead of a full cut.',
        ],
        [
          'If your routine changes, say so at the next visit.',
          'A new job, a new sport or a new cap can all change how often you want a cut.',
          'Ask your barber how the cut fits the change.',
        ],
        [
          'Before you stand up from the chair, think about the next visit.',
          'Ask what to watch for, and how to describe it.',
          'Remember the answer the next time you plan.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know it is time for a haircut?',
      variants: [
        [
          'Look at the neckline, the sides and the top in the mirror.',
          'If the outline has gone soft, the cut has lost its shape.',
          'Plan a visit before the change starts to bother you.',
        ],
        [
          'Take a photo of the cut when you get it, and another when you start to notice a change.',
          'Look at which part moved first.',
          'Plan the visit around that part.',
        ],
        [
          'Think about how the hair falls when you style it.',
          'If it takes more effort to hold the shape, a visit is probably due.',
          'Tell your barber what you noticed.',
        ],
        [
          'Check the hair around your ears and over your collar.',
          'If it has crept over them, the sides have moved past the shape you chose.',
          'Ask for a cut that sets them right again.',
        ],
        [
          'One good sign is the day you start to hide the cut under a cap.',
          'Plan the next visit for around that point.',
          'Mention it to your barber, and ask how to time it.',
        ],
        [
          'The answer is personal, so start from how you want the cut to sit.',
          'Look in the mirror, then decide how much change you can live with.',
          'Ask your barber for a suggestion based on your cut.',
        ],
      ],
    },
    {
      q: 'Does hair type change when you need a cut?',
      variants: [
        [
          'Every hair type holds its shape in its own way.',
          'With curls and waves, watch the outline, and with straight hair, watch the neckline.',
          'Ask your barber what to look for with your hair type.',
        ],
        [
          'Think about where your hair changes first.',
          'If your hair is thick, look at the top, and if it is fine, look at the neckline.',
          'Check both in the mirror and say what you see.',
        ],
        [
          'The style matters as much as the hair type.',
          'Describe the cut you wear, and ask for a suggestion.',
          'Make a note of the answer for next time.',
        ],
        [
          'If your hair is straight, watch the outline.',
          'If it is wavy or curly, watch the volume and the shape.',
          'Ask your barber how to read the signs for your own hair.',
        ],
        [
          'Work out where your cut changes first, and plan around that part.',
          'Mention your hair type when you describe the cut.',
          'Ask whether a different style would need fewer visits.',
        ],
        [
          'Start with a photo of your hair as it sits now.',
          'Ask your barber what changes first for your hair type.',
          'Use the answer as your guide for the next gap.',
        ],
      ],
    },
    {
      q: 'Should you let the cut grow out before the next visit?',
      variants: [
        [
          'It depends on the style you wear.',
          'A neat style is better off with an early visit, and a loose style can go longer.',
          'Decide how much change you are happy to live with, and plan the visit for that point.',
        ],
        [
          'There is no need to rush, and no need to stretch it either.',
          'Look in the mirror and pick the point where you want the shape back.',
          'Ask your barber what suits your cut.',
        ],
        [
          'If you like a clean line, go in before the edges go soft.',
          'If you prefer a looser shape, allow more time.',
          'Say which one you want when you sit down.',
        ],
        [
          'A cut that has grown out a lot takes more work to reshape.',
          'Describe the cut you want, and ask your barber for a plan.',
          'Keep the plan in mind for the next visit.',
        ],
        [
          'If you want to try a longer style, make it a plan rather than an accident.',
          'Tell your barber at the start.',
          'Ask how to keep the shape tidy along the way.',
        ],
        [
          'Think about what you want from the cut.',
          'If you want a steady shape, keep a steady gap.',
          'If you want a change, tell your barber which way you would like to go.',
        ],
      ],
    },
  ],
};

export default def;
