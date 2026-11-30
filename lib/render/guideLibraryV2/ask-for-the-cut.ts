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
    'See which words and photos get your barber on the same page.',
    'Read how to describe the sides, the back and the length.',
    'Plan what to say before you sit down in {place}.',
  ],
  descriptions: [
    'Learn how to ask for the cut you want, with a photo, plain words for the length and a few questions for your barber.',
    'Read how to describe a cut at {shop} in {place}: the sides, the back, the top and the finish.',
    'Read a short guide to asking for a cut in {place}, with advice on photos and plain words for length.',
    'Read how to explain the cut you want, one part at a time, before you sit down at {shop}.',
    'Plan what to say about the sides, the back and the neckline before you visit {shop}.',
    'Use photos and plain words to describe the cut you want, then agree the plan before the cutting starts.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'Start with a photo of the cut you want, because a picture shows the shape and the length faster than words do.',
          'Then add a few plain words about the sides, the back and the top.',
          'The photo and the words do more together than either one alone.',
          'Bring both when you go to {shop} in {place}.',
        ],
        [
          'Words for length mean different things to different people, so point to a spot on your head or on a photo.',
          'Then name the length you want there, one part at a time: the sides, the back, the top and the neckline.',
          'A barber often asks which way you part your hair, so have an answer ready.',
          'Before the cutting starts, check that the picture in your head matches the plan.',
        ],
        [
          'A clear request covers the sides, the back, the top and the finish.',
          'The finish is the neckline, the edge around the ears and the edge at the front.',
          'Say each part in turn, and ask your barber to say the plan back to you.',
          'Treat this page as a checklist before you sit down at {shop}.',
        ],
        [
          'If you have no photo, describe your current cut and say what you would change.',
          'When you do have one, say which part you like most.',
          'If the person in the photo has different hair from yours, mention that early.',
          'Then ask what your barber suggests before the cutting starts.',
        ],
        [
          'The easiest time to change the plan is before the first snip.',
          'Say what you want, then ask what your barber thinks of it for your hair.',
          'If the advice makes sense, adjust your request, and if it does not, say so politely.',
          'Keep the plan in plain words that you both can repeat.',
        ],
        [
          'Plan the cut before you go to {shop} in {place}, so the request is clear when you sit down.',
          'Jot down the length you want for each part, and bring the note along.',
          'Save a photo as well, so the words and the picture tell the same story.',
        ],
      ],
    },
    points: {
      h: 'What to say about the cut',
      variants: [
        [
          'Say how short you want the sides, and where the short part should stop.',
          'Tell your barber how much length to leave at the back.',
          'Describe the top as long, medium or short, and say whether you part it.',
          'Mention the neckline, and say if you like it rounded or straight.',
        ],
        [
          'If you have photos from the front, the side and the back, bring all three.',
          'Point to what you like in the photo, and say what to ignore.',
          'Say so if the person in the photo has different hair from yours.',
          'Keep the photos in one album, so you can find them fast at the chair.',
        ],
        [
          'Show a length with your fingers against your head.',
          'Point to the spot where you want the short part to stop.',
          'Tell your barber how you style your hair, because that shapes what to ask for.',
          'Say whether you want the finish textured or smooth.',
        ],
        [
          'Tell your barber how you style your hair on a normal day.',
          'Mention which way you part it and which direction it falls.',
          'If the hair sits oddly at the crown or at the front, say that too.',
          'Ask what to change in the cut so it suits the way you style it.',
        ],
        [
          'Start with what you want to keep from your current cut.',
          'Then say what you want to change, such as the length or the shape.',
          'If something about your last cut bothered you, mention it.',
          'Describe the new cut next to the old one, such as a little less length at the sides.',
        ],
        [
          'Speak up when something is not what you pictured.',
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Ask for a hand mirror so you can see the back.',
          'A small change is easy to ask for before you stand up.',
        ],
      ],
    },
    steps: {
      h: 'How to ask, step by step',
      variants: [
        [
          'Find a photo of the cut you want, ideally one from the front and one from the side.',
          'Decide how short you want the sides and the back.',
          'Work out how much length to keep on top.',
          'Sit down and say the plan in that order.',
          'Look at the plan in the mirror before the cutting starts.',
        ],
        [
          'Stand at your own mirror and note what you like about your current cut.',
          'Write down what you want to change.',
          'Show your barber the note, or read it out.',
          'Ask your barber to say the plan back in their own words.',
        ],
        [
          'Begin with the part that matters most to you.',
          'Give the length for the sides and the back.',
          'Then say how the neckline and the ears should finish.',
          'Ask whether the plan suits your hair type.',
          'Once you both agree, let the cutting start.',
        ],
        [
          'Save a photo and a short note on your phone.',
          'Take both to {shop} in {place}.',
          'Show the photo when you sit down, and read the note line by line.',
          'Once the first part is done, look in the mirror and say what to adjust.',
        ],
        [
          'Tell your barber what you do not want, such as sides that end up shorter than you like.',
          'Then say what you do want, in the same plain words.',
          'Ask which part of the plan needs a decision from you.',
          'Finish with a look in the mirror from the front, the sides and the back.',
        ],
        [
          'Pick a reference, either a photo or your own current cut.',
          'Say how the new cut differs from it.',
          'Look at the shape together in the mirror.',
          'If something looks off, ask for a change while the cutting is still under way.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Plan the trip to {shop} at {address} with a little time to spare.',
          'Take a look at the {link:hours} page before you set out.',
          'Save your photos and notes before you leave.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Read about {svc:haircut} on its own page before you decide.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
        ],
        [
          'If you have a question about the cut before the visit, call {phone}.',
          'The {link:location} page shows the way to {shop}.',
          'Bring your photos and your note, and give yourself time to talk.',
        ],
        [
          'If you want to ask something before you arrive, try the {link:contact} page.',
          'Check the {link:hours} page, then pick a time that gives you room to talk.',
          'A relaxed visit is easier than a rushed one, so leave a little extra time.',
        ],
        [
          'If you want that cut, read about {svc:fade} on its own page.',
          'Look for {shop} at {address}.',
          'Have a photo ready on your phone when you arrive.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'The {link:services} page lists what you can ask for.',
          'Think about the cut on the way there.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Bring a photo and a few plain sentences.',
          'Say the sides, the back and the top, in that order.',
          'Ask your barber to say the plan back before the cutting starts.',
        ],
        [
          'Words for length mean different things on different heads, so point to a spot when you can.',
          'Back the words up with a photo.',
          'If the cut drifts from the plan, say so early.',
        ],
        [
          'Think of the request as a short list.',
          'Give the length first, then the shape, then the finish.',
          'Ask your barber what else would help them to know.',
        ],
        [
          'A small change is easy at the start of a cut and harder once it is nearly done.',
          'So speak up early, and again if something looks different from the plan.',
          'If you liked the result, ask for the same cut next time.',
        ],
        [
          'Tell your barber the cut you want, and let them suggest the way to get there.',
          'If you get a suggestion, ask the reason for it.',
          'Then say yes or no in plain words.',
        ],
        [
          'Start from what you have and say what you would change.',
          'Ask for changes in small steps, such as a little less at the sides.',
          'Look in the mirror after each step.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say when you ask for a haircut?',
      variants: [
        ['Give the length for the sides, the back and the top.', 'Say how you want the neckline finished.', 'Mention how you style your hair.'],
        ['Start with the cut you want, then add the details.', 'Use plain words for length, and show a photo if you have one.', 'Ask your barber to say the plan back to you.'],
        ['A request is clear when it is short and specific.', 'Name each part of the cut and the length you want there.', 'Add one line about how you style your hair.'],
        ['Begin with what you like about your current cut.', 'Then say what you would change, and by how much.', 'If you are unsure about the length, ask for advice.'],
        ['Think of the sides, the back and the top as separate parts.', 'Say one thing about each.', 'Finish by saying how the neckline and the edge around the ears should look.'],
        ['Tell your barber the cut you have in mind, then show the photo.', 'Point out which part of the photo you want.', 'Agree the plan before the cutting starts.'],
      ],
    },
    {
      q: 'Should you bring a photo of the cut you want?',
      variants: [
        ['Yes, a photo helps because it shows the shape at a glance.', 'Pick one that shows the cut from the front and the side.', 'Say which part of the photo you want.'],
        ['Bring one if you have it.', 'It helps most when the hair in the photo is similar to yours.', 'If it differs, mention that, so your barber can adjust the plan.'],
        ['A photo of the finished cut is useful, and so is one of the back if you can find it.', 'Keep the photos on your phone where you can find them.', 'Describe the cut in words as well.'],
        ['Use a photo, and add plain words too.', 'The photo shows the shape, and the words give the length.', 'Ask your barber what the photo suggests for your hair.'],
        ['If you have no photo, describe your current cut and the change you want.', 'You can use your fingers to show a length.', 'Keep an eye on the mirror as the cut goes on.'],
        ['Take the photo you like most, plus another from a different angle.', 'Show them before you sit down if you can.', 'Ask what would need to change for your hair type.'],
      ],
    },
    {
      q: 'What can you do if the cut is not what you asked for?',
      variants: [
        ['Say so early, while the cut is still under way.', 'Point to the part you mean in the mirror.', 'Ask for a change in plain words.'],
        ['Look in the mirror before you stand up.', 'Ask your barber to adjust the part that is off.', 'Show the photo again if that helps.'],
        ['A small change is easy to make while you are still in the chair.', 'Describe what you see and what you wanted.', 'Then ask what can be done.'],
        ['Stay in the chair and look at the cut from the front, the sides and the back.', 'Say which part differs from the plan.', 'Ask what the next step could be.'],
        ['Think back to what you asked for, and describe the gap.', 'Point to the spot in the mirror.', 'Ask your barber how to adjust it.'],
        ['Start by asking a question about the part you doubt.', 'Say what you pictured and what you see instead.', 'Keep the talk short and specific.'],
      ],
    },
  ],
};

export default def;
