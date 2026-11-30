// V2 guide topic `gap-between-haircuts`: how to judge in the mirror when it is time for the next cut. No numbers, no time units, no claim about any shop.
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
    'Learn how to judge the gap between haircuts by looking at the sides, the neckline and the upper hair.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'The right gap is different for each cut.',
          'Look in the mirror and let the shape tell you.',
          'Check the sides, the neckline and the upper hair, then decide.',
        ],
        [
          'The change in a cut is gradual, and it begins when you stand up.',
          'Look for the point where you start to notice it.',
          'Plan the next visit around that point, and note it for next time.',
        ],
        [
          'If you wonder whether it is time for a cut, begin with the mirror.',
          'Check the sides, the neckline and the upper hair one at a time.',
          'Look at each one as a clue to the shape of the whole cut.',
        ],
        [
          'If your style has tight edges, plan a visit early, and if it is loose, the gap can stretch.',
          'This is the general idea, and your hair type adds its own twist.',
          'Read the signs below, then pick a rhythm that suits your routine.',
          'Plan the trip to {shop} in {place} when you are ready.',
        ],
        [
          'If a cut holds its shape for a while, the gap can stretch, and if the shape slips early, plan the visit early as well.',
          'Learn which kind of cut you have by looking at a photo of the cut next to a photo of your hair now.',
          'Use the difference to set your own gap.',
        ],
        [
          'The gap between haircuts is a choice, and you can adjust it at any visit.',
          'Think about how much change you are glad to live with.',
          'Ask your barber what to watch for with your cut.',
        ],
      ],
    },
    points: {
      h: 'Signs it is time for a cut',
      variants: [
        [
          'Look at the neckline, and check whether the edge has blurred.',
          'Check the hair around the ears, and see whether it sits over them.',
          'Look at the sides, and see whether they have lost their shape.',
          'Ask your barber what the first sign is for your cut.',
        ],
        [
          'Comb the upper hair and see whether it falls the way it did at the start.',
          'Check the part, and see whether it still sits where you set it.',
          'Look at the front, and see whether the hair is in your face.',
          'Take a photo, and set it beside the photo from your visit.',
        ],
        [
          'Think about the style you wear, because a neat outline shows change early and a loose one hides it.',
          'Consider your hair type, because curls and waves change shape in their own way.',
          'Choose a rhythm that suits the cut, and adjust it after each visit.',
        ],
        [
          'Think about how the cut behaves when you style it.',
          'If you need more effort to get the shape you want, that is a clue.',
          'If you start to hide the cut under a cap, that is another.',
          'Say so at the next visit, and describe the point where it started to slip.',
        ],
        [
          'Look at the cut from the back with a hand mirror, or ask a friend to take a photo.',
          'Check the lines at the neck and the shape of the back.',
          'Look at the photo beside the one from your visit.',
          'Decide whether the shape is still what you want.',
        ],
        [
          'Remember that a small change is not a reason to rush.',
          'Let the shape move until you want it back.',
          'Plan the visit for that point, not for the first sign.',
          'Ask your barber how your cut changes as the hair gets long.',
        ],
      ],
    },
    steps: {
      h: 'How to set your own gap',
      variants: [
        [
          'Take a photo of the cut as you step out of the chair.',
          'Take another photo when you start to notice a change.',
          'Look at the photos side by side and note what moved.',
          'Show both photos at the next visit, and ask what to do about it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Pick the part that changes first, such as the neckline or the sides.',
          'Plan the next visit for the point where that part loses its shape.',
        ],
        [
          'Decide how tidy you want the cut to stay.',
          'Choose a gap that matches that level of tidy.',
          'Tell your barber about it, and ask whether it suits your hair type.',
          'Think again about the gap after the next visit, once you see how it goes.',
        ],
        [
          'Check your calendar for events where the cut matters.',
          'Plan the visit for a point before the event.',
          'Allow room for a change if the cut needs a little time to settle.',
        ],
        [
          'Ask your barber when the cut starts to lose its shape.',
          'Note the answer, and watch for the sign in the mirror.',
          'Plan the next visit for that point.',
          'Tell your barber if the guess was too early or too late.',
        ],
        [
          'Begin with the style you want to keep.',
          'List the parts that matter for that style, such as the edges or the upper hair.',
          'Look at those parts in the mirror as the cut gets long.',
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
          'Choose a time that fits your routine.',
          'Note the plan, so the gap stays steady.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Decide between a full cut and a light tidy before you set out.',
          'Say which one you want when you sit down.',
        ],
        [
          'Use {phone} if you have a question about how to time the next visit.',
          'Describe the signs you noticed.',
          'Plan the trip to {shop} once the plan is clear.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip with a little room to spare.',
          'Keep the photo from your previous visit on your screen.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before you choose a time.',
          'Read about {svc:haircut} on its own page, then decide how much change you want.',
          'Plan the visit for the point where the shape has slipped.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Remember that the gap is yours to set.',
          'Think about the gap again after each visit, using what you saw in the mirror.',
          'Ask your barber to note the cut, so the next visit starts from the same place.',
        ],
        [
          'If your style is neat, it shows change early, and if it is loose, it hides change.',
          'Choose the gap that suits the style you wear.',
          'Say if you want to switch to a style that needs fewer visits.',
        ],
        [
          'Use a photo as your guide, not memory.',
          'Look at the photo beside the mirror, and see what changed.',
          'Describe the change at the next visit, in plain words.',
        ],
        [
          'Think about the cut as a shape that moves.',
          'Plan the visit for the point you want the shape back.',
          'Ask for a small tidy if the cut only needs the edges set.',
        ],
        [
          'If your routine changes, say so at the next visit.',
          'When your routine changes, think about the gap again.',
          'Ask your barber how the cut fits the change.',
        ],
        [
          'Keep the next visit in mind before you stand up from the chair.',
          'Ask what to watch for, and how to describe it.',
          'Note the answer for the next time you plan.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know it is time for a haircut?',
      variants: [
        [
          'Look at the neckline, the sides and the upper hair in the mirror.',
          'If the outline has blurred, the cut has lost its shape.',
          'Plan a visit before the change bothers you.',
        ],
        [
          'Take a photo of the cut when you get it, and another when you start to notice a change.',
          'Look at which part moved first.',
          'Plan the visit around that part.',
        ],
        [
          'Think about the way the hair falls when you style it.',
          'If you need more effort to hold the shape, a visit is due.',
          'Tell your barber what you noticed.',
        ],
        [
          'Check the hair around the ears and over the collar.',
          'If it sits over them, the sides have moved past the shape you chose.',
          'Ask for a cut that sets them again.',
        ],
        [
          'A useful sign is the point where you start to hide the cut.',
          'Plan the next visit for that point.',
          'Mention it, and ask your barber how to time it.',
        ],
        [
          'The answer is personal, so start from how you want the cut to sit.',
          'Look at the mirror, then decide how much change you accept.',
          'Ask your barber for a suggestion based on the cut.',
        ],
      ],
    },
    {
      q: 'Does hair type change when you need a cut?',
      variants: [
        [
          'Remember that each hair type holds its shape in its own way.',
          'Look for the outline in curls and waves, and for the neckline in straight hair.',
          'Ask your barber what to watch for with your hair type.',
        ],
        [
          'Think about where your hair changes first.',
          'If your hair is thick, look at the upper hair, and if it is fine, look at the neckline.',
          'Look at both in the mirror, and say what you see.',
        ],
        [
          'Remember that the style matters as much as the hair type.',
          'Describe the cut you wear, and ask for a suggestion.',
          'Note the answer for the next visit.',
        ],
        [
          'If your hair is straight, watch the outline.',
          'If your hair is wavy or curly, watch the volume and the shape.',
          'Ask your barber how to read the signs for your own hair.',
        ],
        [
          'Think about where the cut changes first, and plan around that part.',
          'Mention your hair type when you describe the cut.',
          'Ask whether a different style would need fewer visits.',
        ],
        [
          'Start with a photo of your hair as it sits now.',
          'Ask your barber what changes first for your hair type.',
          'Use that as your guide for the next gap.',
        ],
      ],
    },
    {
      q: 'Should you let the cut get long before the next visit?',
      variants: [
        [
          'Think about the style you wear.',
          'If your style is neat, plan an early visit, and if it is loose, the gap can stretch.',
          'Decide how much change you want to live with, and plan the visit for that point.',
        ],
        [
          'Remember that there is no need to rush, or to stretch the gap.',
          'Look at the mirror, and choose the point where you want the shape back.',
          'Ask your barber what suits your cut.',
        ],
        [
          'If you want a tidy outline, plan the visit before the edges blur.',
          'If you want a looser shape, allow more length.',
          'Say which one you prefer when you sit down.',
        ],
        [
          'If a cut carries extra length, there is more to reshape.',
          'Describe the cut you want, and ask your barber for a plan.',
          'Note the plan for the next visit.',
        ],
        [
          'If you choose a change in length, make it a plan, not a problem.',
          'If you want to try a long style, say so.',
          'Ask your barber how to keep the shape along the way.',
        ],
        [
          'Think about what you want from the cut.',
          'If the answer is a steady shape, choose a steady gap.',
          'If the answer is a change, tell your barber which way you want to go.',
        ],
      ],
    },
  ],
};

export default def;
