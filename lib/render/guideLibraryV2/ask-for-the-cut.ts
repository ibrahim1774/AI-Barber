// V2 guide topic `ask-for-the-cut`: how to ask for the cut you want (sides, back, length, finish, photos).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to ask for the cut you want',
    'Asking for a cut in {place}',
    'Describe the cut you want at {shop}',
    'Words and photos for your next cut',
    'A guide to describing a cut in {place}',
    'Say what you want from your cut',
  ],
  blurbs: [
    'Learn how to describe the cut you have in mind.',
    'Learn how to ask for the cut you want in {place}.',
    'Read how to explain a cut to your barber at {shop}.',
    'See which words and photos make a clear request.',
    'Read how to describe the sides, the back and the length.',
    'Plan what to say before you sit down in {place}.',
  ],
  descriptions: [
    'Learn how to ask for the cut you want, with a photo, plain words for the length and a few questions for your barber.',
    'Read how to describe a cut at {shop} in {place}: the sides, the back, the upper hair and the finish.',
    'Read a short guide to asking for a cut in {place}, with advice on photos and plain words for length.',
    'Read how to explain the cut you want, one part at a time, before you sit down at {shop}.',
    'Plan what to say about the sides, the back and the neckline before you visit {shop}.',
    'Use photos and plain words to describe the cut you want, then confirm the plan before the cutting starts.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'Start with a photo of the cut you want, because a picture shows the shape and the length at a glance.',
          'Say a few plain words about the sides, the back and the upper hair.',
          'The photo and the words are the parts of a clear request.',
          'Use both when you ask at {shop} in {place}.',
        ],
        [
          'Describe length with a reference, because one word can mean many things to different heads.',
          'Describe each part of the cut on its own: the sides, the back, the upper hair and the neckline.',
          'Point to a spot on your head or on a photo, and name the length you want there.',
          'Check that the picture in your mind matches the plan before the cutting starts.',
        ],
        [
          'A clear request covers the sides, the back, the upper hair and the finish.',
          'The finish means the neckline, the edge around the ears and the edge at the front.',
          'Say each part in turn, and ask your barber to repeat the plan back.',
          'Use this page as a checklist before you sit down at {shop}.',
        ],
        [
          'If you have no photo, describe your current cut and say what you would change.',
          'When you have a photo, say which part of it you like.',
          'If the photo shows a different hair type from yours, mention that early.',
          'Ask what your barber suggests before the cutting starts.',
        ],
        [
          'Begin the conversation before the cutting starts, while you can still change the plan.',
          'Say what you want, then ask what your barber thinks of it for your hair type.',
          'Take in the answer, then adjust the request if the advice makes sense to you.',
          'Keep the plan in plain words that you both can repeat.',
        ],
        [
          'Plan a cut at {shop} in {place} with a clear request in hand.',
          'Write down the length for each part of the cut, and bring the note along.',
          'Save a photo too, so the words and the picture match.',
        ],
      ],
    },
    points: {
      h: 'What to say about the cut',
      variants: [
        [
          'Say how short you want the sides, and where the short part should end.',
          'Tell your barber how much length to keep at the back.',
          'Describe the upper hair as long, medium or short, with a parting or without one.',
          'Mention the neckline, and say if you want it rounded or straight.',
        ],
        [
          'Show a photo from the front, the side and the back if you have them.',
          'Point to the part of the photo you want, and say what to ignore.',
          'Say if the person in the photo has a different hair type from yours.',
          'Save the photos in one folder, so you can find them at the chair.',
        ],
        [
          'Show a length with your fingers against your head.',
          'Point to the spot where you want the short part to end.',
          'Tell your barber the way you style your hair, because that shapes what to ask for.',
          'Say if you want the finish textured or flat.',
        ],
        [
          'Tell your barber how you style your hair each time you style it.',
          'Mention how you part your hair and which way it falls.',
          'Say if the hair sits oddly at the crown or at the front.',
          'Ask what to change in the cut so it suits the way you style it.',
        ],
        [
          'Say what you want to keep from your current cut.',
          'Say what you want to change, such as the length or the shape.',
          'Mention what you disliked about your previous cut.',
          'Describe the new cut in terms of the old one, such as a little less length at the sides.',
        ],
        [
          'Speak up when something is not what you pictured.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Ask for a hand mirror to check the back.',
          'Ask for a small change before you stand up.',
        ],
      ],
    },
    steps: {
      h: 'How to ask, step by step',
      variants: [
        [
          'Find a photo of the cut you want, ideally from the front and the side.',
          'Decide how short you want the sides and the back.',
          'Decide how much length to keep for the upper hair.',
          'Sit down and say the plan in that order.',
          'Check the plan in the mirror before the cutting starts.',
        ],
        [
          'Look at your current cut in the mirror and note what you want to keep.',
          'Write down what you want to change.',
          'Show your barber the note, or say it out loud.',
          'Ask your barber to repeat the plan in their own words.',
        ],
        [
          'Start with the part that matters to you.',
          'Give the length for the sides and the back.',
          'Give the finish for the neckline and the ears.',
          'Ask if the plan suits your hair type.',
          'Confirm the plan, then let the cutting start.',
        ],
        [
          'Save a photo and a short note on your device.',
          'Bring both to {shop} in {place}.',
          'Show the photo when you sit down, and read the note line by line.',
          'Look in the mirror once the first part is done, and say what to adjust.',
        ],
        [
          'Tell your barber what you do not want, such as a length that is too short at the sides.',
          'Tell your barber what you do want, in the same plain words.',
          'Ask which part of the plan needs a decision from you.',
          'Check the cut in the mirror at the end.',
        ],
        [
          'Pick a reference, either a photo or your own current cut.',
          'Say how the new cut differs from it.',
          'Look at the shape together in the mirror.',
          'Ask for any change while the cutting is still under way.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Save your photos and notes before you go.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Plan the trip to {shop} in {place} once the cut is chosen.',
        ],
        [
          'Use {phone} if you have a question about the cut before the visit.',
          'Find the way to {shop} on the {link:location} page.',
          'Bring your photos and your note.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you arrive.',
          'Check the {link:hours} page, then pick a time to go.',
          'Plan the trip with a little room to spare, so you can describe the cut without a rush.',
        ],
        [
          'Read about {svc:fade} on its own page if you want that cut.',
          'Look for {shop} at {address}.',
          'Keep a photo ready on your device when you arrive.',
        ],
        [
          'Look at the {link:location} page for the way to {shop} in {place}.',
          'Read the {link:services} page to see what to ask for.',
          'Think about the cut on the way there.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Bring a photo and a few plain sentences.',
          'Say the sides, the back and the upper hair, in that order.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Remember that words for length differ from one head to the next, so point to a spot when you can.',
          'Use a photo to back up the words.',
          'Say so early if the cut drifts from the plan.',
        ],
        [
          'Think of the request as a short list.',
          'Say the length, then the shape, then the finish.',
          'Ask your barber what else would help to know.',
        ],
        [
          'Remember that a small change is simple at the start of a cut.',
          'Speak up early, and speak up again if something looks different from the plan.',
          'Ask for the same cut next time if it suits you.',
        ],
        [
          'Keep your request about the cut, and let your barber suggest the way to get there.',
          'Ask for the reason behind any suggestion.',
          'Say yes or no to it in plain words.',
        ],
        [
          'Start from what you have and say what you would change.',
          'Describe a change in small steps, such as a little less at the sides.',
          'Check each step in the mirror.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say when you ask for a haircut?',
      variants: [
        ['Say the length for the sides, the back and the upper hair.', 'Say how you want the neckline finished.', 'Mention how you style your hair.'],
        ['Start with the cut you want, then add the details.', 'Use plain words for length, and show a photo if you have one.', 'Ask your barber to repeat the plan back to you.'],
        ['A request is clear when it is short and specific.', 'Say each part of the cut and the length you want there.', 'Give one line about how you style your hair.'],
        ['Begin with what you like about your current cut.', 'Say what you would change, and by how much.', 'Ask for advice if you are unsure about the length.'],
        ['Think of the sides, the back and the upper hair as separate parts.', 'Say one thing about each part.', 'Say how the neckline and the edge around the ears should look.'],
        ['Tell your barber the cut you have in mind, then show the photo.', 'Say which part of the photo you want.', 'Confirm the plan before the cutting starts.'],
      ],
    },
    {
      q: 'Should you bring a photo of the cut you want?',
      variants: [
        ['A photo is a useful thing to bring, because it shows the shape at a glance.', 'Pick a photo that shows the cut from the front and the side.', 'Say which part of the photo you want.'],
        ['Bring one if you have it.', 'Bring a photo of a cut on a similar hair type to yours.', 'Mention any difference, so the plan can be adjusted.'],
        ['Bring a photo of the finished cut, and a photo of the back if you can.', 'Keep the photos on your device where you can find them.', 'Describe the cut in words as well.'],
        ['Use a photo, and add plain words too.', 'Use the photo for the shape, and use the words for the length.', 'Ask your barber what the photo suggests for your hair.'],
        ['If you have no photo, describe your current cut and the change you want.', 'Use your fingers to show a length.', 'Look at the cut in the mirror as it goes.'],
        ['Take the photo you like and another one for a different angle.', 'Show them before you sit down, if you can.', 'Ask what would need to change for your hair type.'],
      ],
    },
    {
      q: 'What can you do if the cut is not what you asked for?',
      variants: [
        ['Say so early, while the cut is still under way.', 'Point to the part you mean in the mirror.', 'Ask for a change in plain words.'],
        ['Check the cut in the mirror before you stand up.', 'Ask your barber to adjust the part that is off.', 'Show the photo again if that helps.'],
        ['A small change is simple to make while you are still in the chair.', 'Describe what you see and what you wanted.', 'Ask what can be done.'],
        ['Stay in the chair and look at the cut from the front, the sides and the back.', 'Say which part differs from the plan.', 'Ask for the next step.'],
        ['Think about what you asked for, and describe the gap.', 'Point to the spot in the mirror.', 'Ask your barber for a way to adjust it.'],
        ['Start by asking a question about the part you doubt.', 'Say what you pictured, and what you see instead.', 'Keep the talk short and specific.'],
      ],
    },
  ],
};

export default def;
