// V2 guide topic `choosing-a-length`: advice on deciding the length of the sides, the back and the upper hair. No claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to choose a length',
    'Choosing a length in {place}',
    'Short, medium or long: picking a length',
    'A guide to haircut length',
    'Length for the sides, back and upper hair',
    'Deciding on a length before {shop}',
  ],
  blurbs: [
    'Read ideas for deciding between short, medium and long.',
    'Learn how to choose a length before a visit in {place}.',
    'See how the sides, the back and the upper hair each shape a cut.',
    'Read how to describe a length in plain words.',
    'Plan the length you want before you sit down at {shop}.',
    'Learn how length changes the shape of a cut.',
  ],
  descriptions: [
    'Read how to choose a length for the sides, the back and the upper hair, and how to say it in the chair.',
    'Learn how to decide between short, medium and long before a visit in {place}.',
    'Plan the length you want before a visit to {shop} in {place}, using a photo and a few plain words.',
    'Read how length changes the shape of a cut, and what to say to get the one you have in mind.',
    'Choose a length for each part of the cut, then say it in plain words when you sit down.',
    'Learn how to pick a length, with advice on photos, the mirror and the questions to ask.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A haircut is made of separate parts, and each part has its own length.',
          'Choose each one before you sit down.',
          'Start with the part you care about, and let the rest follow.',
        ],
        [
          'The length is the part that changes the whole shape of a cut.',
          'Think about how much you want to keep, and where you want to take it off.',
          'Plan the trip to {shop} in {place} once those answers are settled.',
        ],
        [
          'If you are unsure where to begin, look at your hair in the mirror.',
          'Look for the spots where it sits well and where it gets in the way.',
          'Use that to decide what to keep and what to change.',
          'Bring a photo to back up your words.',
        ],
        [
          'A length is a trade between what you like and what is easy to live with.',
          'If you pick short, plan for upkeep visits, and if you pick long, plan for more styling at home.',
          'Pick the side of that trade that suits your routine.',
        ],
        [
          'Before you pick a length, think about how you wear your hair at work, at home and out.',
          'Decide whether it should stay out of your face, sit under a cap or hold a style.',
          'Take those answers to your barber, and ask what length fits them.',
        ],
        [
          'Remember that short, medium and long can mean something different to you and to your barber.',
          'Show a photo or use your fingers to mark the length you have in mind.',
          'Describe each part of the cut, then ask your barber to repeat the plan.',
        ],
      ],
    },
    points: {
      h: 'How to decide on a length',
      variants: [
        [
          'Decide on the sides first, because they set the outline of the cut.',
          'Choose the back next, and say how it should meet the neckline.',
          'Pick the upper hair after that, so it matches the sides and the back.',
          'Ask your barber how the lengths sit together.',
        ],
        [
          'Look at a photo of the cut you like and find the part you want to copy.',
          'Say whether it is the length on the sides, the length on the upper hair, or both.',
          'Mention any part of the photo that does not suit your hair type.',
          'Ask for a length that fits your hair type if the photo shows something different.',
        ],
        [
          'Remember that hair sits differently when it is wet and when it is dry.',
          'Ask your barber to set the length with that in mind.',
          'Dry your hair your own way before the visit, so your barber sees how it sits.',
        ],
        [
          'Consider how thick or fine your hair is, because thick hair holds length differently from fine hair.',
          'Ask whether the upper hair needs more or less length to sit well.',
          'Tell your barber if your hair curls or waves as it gets long.',
          'Think about how the length changes when the hair is damp.',
        ],
        [
          'Start with a little extra length if you are unsure, and ask for a change if it needs more.',
          'Say so early if you are unsure, because it is simple to take more off and hard to put it back.',
          'Check the length in the mirror before the cut is finished.',
        ],
        [
          'Think about your hair line, the ears and the neck, because they frame the length you pick.',
          'Choose a length that frames the ears and the neckline the way you like.',
          'Mention if you wear glasses, a cap or a helmet, because that can change what works.',
          'Ask your barber what length sits well with your hair type.',
          'Say how you style your hair, and ask if the length supports it.',
        ],
      ],
    },
    steps: {
      h: 'Steps to a clear length',
      variants: [
        [
          'Look at your hair in the mirror and note where it sits well.',
          'Choose a photo that shows the length you want.',
          'Describe the sides, the back and the upper hair in plain words.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Decide whether you want a small change or a big one.',
          'Say that first, before you go into the details.',
          'Describe each part of the cut, one at a time.',
          'Check the length in the mirror and ask for any adjustment.',
        ],
        [
          'Pick the length for the upper hair.',
          'Decide how the sides and the back should meet it.',
          'Show the plan with a photo and a few plain words.',
          'Say when you want to see the length before the cut is finished.',
          'Ask for a change at any point.',
        ],
        [
          'Think about how you style your hair, and note it down.',
          'Choose a length that works with that routine.',
          'Tell your barber about the routine when you sit down.',
          'Ask what the length needs from you at home.',
        ],
        [
          'Start with the neckline and the ears, and say how you want them finished.',
          'Go on to the sides and the back.',
          'Focus on the upper hair and the way it falls.',
          'Look at the whole shape in the mirror before you stand up.',
        ],
        [
          'Photograph your hair from the front, the side and the back before the visit.',
          'Point out on the photos where you want the length to change.',
          'Show them when you sit down, and say the length for each part.',
          'Ask for a check in the mirror before the cut is finished.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for at {shop}.',
          'Choose the length for each part before you set out.',
          'Bring a photo that shows what you mean.',
        ],
        [
          'Check the {link:hours} page before you plan the trip to {shop} in {place}.',
          'Decide on the length you want, then keep the plan simple.',
          'Bring a photo that shows the sides and the upper hair.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Choose the length before you arrive, so the chair time goes to the details.',
          'Ask any question about the plan in the chair.',
        ],
        [
          'Use {phone} if you have a question about the length before the visit.',
          'Decide what to keep and what to change.',
          'Plan the trip to {shop} with a little time to spare.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Think about the length on the way, and keep a photo ready on your screen.',
          'Say the plan in plain words when you sit down.',
        ],
        [
          'Read about {svc:haircut} on its own page before you choose a length.',
          'Read the {link:contact} page if you want to ask a question first.',
          'Plan the trip to {shop} once the length is settled.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Use plain words for length, such as short, medium or long.',
          'Show a photo, and point at the part you mean.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Remember that hair is easy to take off and hard to put back.',
          'Start with a little extra length if you are unsure.',
          'Ask for a change at the end if you want to go further.',
        ],
        [
          'Say what you want to keep as well as what you want to change.',
          'Mention any part of the cut you like the way it is.',
          'Check the shape in the mirror from the front, the sides and the back.',
        ],
        [
          'Ask your barber what length suits your hair type before you decide.',
          'Mention how you style your hair.',
          'Write the plan down, so you can repeat it next time.',
        ],
        [
          'A length is a starting point, and it can be adjusted at any visit.',
          'Wear the cut for a while, then note what to change.',
          'Say it at the next visit, and ask for the details to be noted.',
        ],
        [
          'Think about the whole shape, not just one part.',
          'Describe how the sides, the back and the upper hair meet.',
          'Speak up early if the length is going somewhere you did not expect.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you choose between short, medium and long?',
      variants: [
        [
          'Think about how much time you want to spend on your hair.',
          'If you want little styling, pick short, and if you want to style more, pick long.',
          'Ask your barber which one fits your hair type.',
        ],
        [
          'Start with a photo of a cut you like.',
          'Say whether you want that length or a little more or less.',
          'Check the sides and the back in the mirror before the cutting ends.',
        ],
        [
          'Look at how your hair sits at its current length.',
          'If it gets in the way, consider a change.',
          'If it sits well, ask for a small trim to keep the shape.',
        ],
        [
          'The middle length is flexible, and it lets you go either way at the next visit.',
          'Choose it if you are unsure.',
          'Say that you want to adjust later, and ask your barber to allow room for that.',
        ],
        [
          'Consider your routine, such as a cap, a helmet or a work rule.',
          'Choose the length that sits well with it.',
          'Mention the routine when you describe the cut.',
        ],
        [
          'Think about the cut at work and on a night out.',
          'Ask whether you would style it, comb it or let it be.',
          'Choose the length that matches the answer.',
        ],
      ],
    },
    {
      q: 'How should you describe a length to your barber?',
      variants: [
        [
          'Use plain words, such as short, medium or long, for each part of the cut.',
          'Show a photo to back them up.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Show the length with your fingers if that helps.',
          'Point at the place on your head where you want the change to start.',
          'Say so early if the cut is going somewhere you did not expect.',
        ],
        [
          'Say the sides, the back and the upper hair, one at a time.',
          'Give each one a plain word for its length.',
          'Mention how you want the neckline finished.',
        ],
        [
          'Say what you want to keep and what you want to change.',
          'Describe the change as a small step or a big one.',
          'Confirm the plan with your barber.',
        ],
        [
          'Use the mirror to describe what you see.',
          'Point at the part that bothers you, and say what you would like instead.',
          'Check the cut in the mirror as it goes on.',
        ],
        [
          'If you know a guard number, say it.',
          'If you do not, say the length in plain words and ask your barber to pick the setting.',
          'Note the setting for next time.',
        ],
      ],
    },
    {
      q: 'What should you do if the length is not what you pictured?',
      variants: [
        [
          'Say so before you stand up.',
          'Describe the part that is off, and say what you want instead.',
          'Ask your barber to adjust it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Point at the part you want to change.',
          'Ask whether the change can be made now or kept for the next visit.',
        ],
        [
          'Wear the cut for a little while before you judge it.',
          'Note what bothers you, and take that note to the next visit.',
          'Ask your barber to adjust the length then.',
        ],
        [
          'Think about whether the problem is the length or the shape.',
          'Say which one it is, and show a photo of what you meant.',
          'Ask your barber what can be done.',
        ],
        [
          'Speak up early next time, while the length can still be changed.',
          'Ask your barber to show you the length before the cut is finished.',
          'Write the plan down, so it is clear at the next visit.',
        ],
        [
          'Take a breath and say what you see.',
          'Ask whether a small adjustment would match the photo.',
          'Note the words that worked, and use them again.',
        ],
      ],
    },
  ],
};

export default def;
