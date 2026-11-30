// V2 guide topic `choosing-a-length`: advice on deciding the length of the sides, the back and the top. No claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to choose a length',
    'Choosing a length in {place}',
    'Short, medium or long: picking a length',
    'A guide to haircut length',
    'Length for the sides, back and top',
    'Deciding on a length before {shop}',
  ],
  blurbs: [
    'Read ideas for deciding between short, medium and long.',
    'Learn how to choose a length before a visit in {place}.',
    'See how the sides, the back and the top each shape a cut.',
    'Read how to describe a length in plain words.',
    'Plan the length you want before you sit down at {shop}.',
    'Learn how length changes the shape of a cut.',
  ],
  descriptions: [
    'Read how to choose a length for the sides, the back and the top, and how to say it in the chair.',
    'Learn how to decide between short, medium and long before a visit in {place}.',
    'Plan the length you want before a visit to {shop} in {place}, using a photo and a few plain words.',
    'Read how length changes the shape of a cut, and what to say to get the one you have in mind.',
    'Choose a length for each part of the cut, then say it in plain words when you sit down.',
    'Learn how to pick a length, with advice on photos, the mirror and what to ask your barber.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: the parts
        [
          'A haircut is really three lengths put together: the sides, the back and the top.',
          'Most people care about one of them more than the others, so start there and let the rest follow.',
          'Your barber can help you match the other two once you say what matters most.',
        ],
        // 1: length changes the shape
        [
          'Length does more than anything else to change the shape of a cut.',
          'Think about how much you want to keep and where you would like to take it off.',
          'Once you have those answers, plan the trip to {shop} in {place}.',
        ],
        // 2: the mirror
        [
          'If you are not sure where to begin, stand in front of the mirror and look at your hair as it is.',
          'Notice where it sits well and where it gets in your way.',
          'That tells you what to keep and what to change, and a photo helps you show it.',
          'Short, medium and long are only the start of the conversation.',
        ],
        // 3: trade-off
        [
          'Every length is a trade between the look you like and the effort you put in.',
          'Shorter usually means more visits to keep the shape, and longer usually means more time styling at home.',
          'Pick the side of the trade that fits your week.',
        ],
        // 4: daily life
        [
          'Think about how you wear your hair at work, at home and when you go out.',
          'Decide whether it should stay out of your face, sit under a cap or hold a style.',
          'Tell your barber the answers and ask what length fits them.',
        ],
        // 5: shared words
        [
          'Short, medium and long mean different things to different people, and your barber cannot read your mind.',
          'Show a photo, or use your fingers to mark the length you have in mind.',
          'Describe each part of the cut, then ask your barber to say the plan back to you.',
        ],
      ],
    },
    points: {
      h: 'How to decide on a length',
      variants: [
        // 0: sides, back, top in order
        [
          'Decide on the sides first, because they set the outline of the cut.',
          'Pick the back next, and say how it should meet the neckline.',
          'Choose the top last, so it works with the sides and the back.',
          'Ask your barber how the three lengths sit together.',
        ],
        // 1: photo
        [
          'Find a photo of a cut you like and work out which part you want to copy.',
          'Say whether it is the sides, the top or both.',
          'If the photo shows hair that is thicker, finer or curlier than yours, point that out.',
          'Ask what length would give you the same shape on your own hair.',
        ],
        // 2: wet vs dry
        [
          'Hair sits differently when it is wet and when it is dry, so a length that looks right in the mirror can change by the time you get home.',
          'Ask your barber to keep that in mind when they set the length.',
          'It also helps to arrive with your hair dry and styled your usual way.',
        ],
        // 3: thick/fine/curl
        [
          'Thick hair holds its length differently than fine hair, and it can need a little more or a little less on top to sit well.',
          'If your hair curls or waves as it gets longer, tell your barber.',
          'Curls spring up when they are cut, so a short length can end up shorter than it looks when it is wet.',
        ],
        // 4: err on long
        [
          'If you are not sure, start a little longer than you think you want.',
          'It is easy to take more off and impossible to put it back.',
          'Ask your barber to show you the length in the mirror before the cut is finished.',
        ],
        // 5: frame
        [
          'The ears and the neck frame whatever length you pick, so decide how you want them to look.',
          'Mention it if you wear glasses, a cap or a helmet, because that can change what works.',
          'Say how you style your hair, and ask whether the length supports it.',
          'Ask what length sits well with your hair type.',
          'Leave room to adjust at the next visit.',
        ],
      ],
    },
    steps: {
      h: 'Steps to a clear length',
      variants: [
        [
          'Look at your hair in the mirror and see where it sits well.',
          'Choose a photo that shows the length you want.',
          'Describe the sides, the back and the top in plain words.',
          'Ask your barber to repeat the plan before the clippers come out.',
        ],
        [
          'Decide whether you want a small change or a big one, and say that first.',
          'Then go through the cut one part at a time.',
          'When the shape starts to show, check the length in the mirror.',
          'Ask for an adjustment if something looks off.',
        ],
        [
          'Pick the length you want on top.',
          'Work out how the sides and the back should blend into it.',
          'Show the plan with a photo and a few plain words.',
          'Ask to see the length before the cut is finished, and say so if you want a change.',
        ],
        [
          'Think about how you style your hair in the morning.',
          'Choose a length that works with that routine.',
          'Tell your barber about the routine when you sit down.',
          'Ask what the length will need from you at home.',
        ],
        [
          'Start with the neckline and around the ears, and say how you want them finished.',
          'Move on to the sides and the back.',
          'Finish with the top and the way it falls.',
          'Take a look at the whole shape in the mirror before you stand up.',
        ],
        [
          'Take a few photos of your hair from the front, the side and the back before the visit.',
          'Mark on the photos where you want the length to change.',
          'Show them when you sit down, and say the length for each part.',
          'Ask for a check in the mirror before your barber finishes.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for at {shop}.',
          'Settle on a length for each part before you set out.',
          'A photo on your phone makes it easier to show what you mean.',
        ],
        [
          'Check the {link:hours} page before you plan the trip to {shop} in {place}.',
          'Decide on the length you want, and keep the plan simple.',
          'Save a photo that shows the sides and the top.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Choose the length before you arrive, so the time in the chair goes on the details.',
          'If a question comes up, ask it while your barber is still working on the sides.',
        ],
        [
          'Use {phone} if you have a question about length before the visit.',
          'Decide what you want to keep and what you want to change.',
          'Leave a little time to spare on the way to {shop}.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Think about the length on the way there, and keep a photo ready on your phone.',
          'Say the plan in plain words as soon as you sit down.',
        ],
        [
          'Read about {svc:haircut} on its own page before you choose a length.',
          'Read the {link:contact} page if you want to ask a question first.',
          'Plan the trip to {shop} once you know the length.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Plain words work fine for length, such as short, medium or long.',
          'Show a photo and point at the part you mean.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Hair is easy to take off and hard to put back.',
          'If you are unsure, go a little longer and see how it sits.',
          'You can always ask to go shorter at the end.',
        ],
        [
          'Say what you want to keep as well as what you want to change.',
          'If there is a part you like the way it is, mention it.',
          'Check the shape in the mirror from the front, the sides and the back.',
        ],
        [
          'Ask your barber what length suits your hair type before you decide.',
          'Mention how you style your hair.',
          'Jot the plan down on your phone, so you can say the same thing next time.',
        ],
        [
          'A length is only a starting point, and you can change it at any visit.',
          'Wear the cut for a while, then note what you would change.',
          'Say it at your next visit, and ask your barber to make a note of the details.',
        ],
        [
          'Think about the whole shape, not just one part.',
          'Describe how the sides, the back and the top meet.',
          'Speak up early if the length is heading somewhere you did not expect.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you choose between short, medium and long?',
      variants: [
        [
          'Think about how much time you want to spend on your hair each day.',
          'If you want little styling, go short, and if you like to style more, go longer.',
          'Ask your barber which one suits your hair type.',
        ],
        [
          'Start with a photo of a cut you like.',
          'Say whether you want that length, or a little more or less.',
          'Check the sides and the back in the mirror before the cut is finished.',
        ],
        [
          'Look at how your hair sits at its current length.',
          'If it gets in your way, a change might be worth trying.',
          'If it sits well, ask for a small trim to keep the shape.',
        ],
        [
          'A medium length is flexible, and you can go either way at the next visit.',
          'It is an easy choice if you are unsure.',
          'Tell your barber you might want to change it later, and ask them to leave room for that.',
        ],
        [
          'Think about your routine, such as a cap, a helmet or a rule at work.',
          'Choose the length that sits well with it.',
          'Mention the routine when you describe the cut.',
        ],
        [
          'Picture the cut at work and on a night out.',
          'Ask yourself whether you would style it, comb it or just leave it.',
          'Pick the length that matches the answer.',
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
          'Use your fingers to show the length if that helps.',
          'Point to the spot on your head where you want the change to start.',
          'Say so early if the cut is heading somewhere you did not expect.',
        ],
        [
          'Go through the sides, the back and the top, one at a time.',
          'Give each one a plain word for its length.',
          'Mention how you want the neckline finished.',
        ],
        [
          'Say what you want to keep and what you want to change.',
          'Say whether the change is a small step or a big one.',
          'Check that your barber has understood the plan.',
        ],
        [
          'Use the mirror and describe what you see.',
          'Point at the part that bothers you, and say what you would like instead.',
          'Pay attention to the cut in the mirror as it goes.',
        ],
        [
          'If you know a guard number, say it, such as a number two guard on the sides.',
          'If you do not, say the length in plain words and let your barber pick the guard.',
          'Ask which guard was used, so you can say it next time.',
        ],
      ],
    },
    {
      q: 'What should you do if the length is not what you pictured?',
      variants: [
        [
          'Say so before you stand up.',
          'Describe the part that is off, and say what you wanted instead.',
          'Ask your barber to adjust it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Point at the part you would like to change.',
          'Ask whether it can be fixed now or whether it is better to wait for the next visit.',
        ],
        [
          'Give the cut a little time before you judge it, because hair often looks different once it settles.',
          'Note what bothers you, and take that note to your next visit.',
          'Ask your barber to adjust the length then.',
        ],
        [
          'Work out whether the problem is the length or the shape.',
          'Say which one it is, and show a photo of what you meant.',
          'Ask your barber what can be done.',
        ],
        [
          'Speak up earlier next time, while the length can still be changed.',
          'Ask your barber to show you the length before the cut is finished.',
          'Write the plan down, so it is clear at the next visit.',
        ],
        [
          'Stay calm and say what you see.',
          'Ask whether a small adjustment would get closer to the photo.',
          'Remember the words that worked, and use them again.',
        ],
      ],
    },
  ],
};

export default def;
