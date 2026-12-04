// V2 guide topic `ask-for-the-cut`: how to ask for the cut you want (sides, back, length, finish, photos).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to ask for the cut you want',
    'Asking for a cut in {place}',
    'Describe the cut you want',
    'Words and photos for your next cut',
    'A guide to describing a cut in {place}',
    'Say what you want from your cut',
  ],
  blurbs: [
    'Learn how to describe the cut you have in mind.',
    'Learn how to ask for the cut you want in {place}.',
    'Read how to explain a cut to your barber.',
    'See which words and photos get your barber on the same page.',
    'Read how to describe the sides, the back and the length.',
    'Plan what to say before you sit down in {place}.',
  ],
  descriptions: [
    'Learn how to ask for the cut you want, with a photo, plain words for the length and a few questions for your barber.',
    'Read how to describe a cut in {place}: the sides, the back, the top and the finish.',
    'Read a short guide to asking for a cut in {place}, with advice on photos and plain words for length.',
    'Read how to explain the cut you want, one part at a time, before you sit down in the chair.',
    'Plan what to say about the sides, the back and the neckline before the visit.',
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
          'Bring both when you head out.',
        ],
        [
          'Words for length mean different things to different people, so point to a spot on your head or on a photo.',
          'Then name the length you want there, one part at a time: the sides, the back, the top and the neckline.',
          'A barber often asks which way you part your hair, so have an answer ready.',
          'Before the cutting starts, check that the look in your head matches what your barber says back to you.',
        ],
        [
          'A clear request covers the sides, the back, the top and the finish.',
          'The finish is the neckline, the edge around the ears and the edge at the front.',
          'Say each part in turn, and ask your barber to repeat your request back to you.',
          'Treat this page as a checklist before you sit down in the chair.',
        ],
        [
          'If you have no photo, describe your current cut and say what you would change.',
          'When you do have one, say which part you like most.',
          'If the person in the photo has different hair from yours, mention that early.',
          'Then ask what your barber suggests before the cutting starts.',
        ],
        [
          'The easiest time to change your mind is before the first snip.',
          'Say what you want, then ask what your barber thinks of it for your hair.',
          'If the advice makes sense, adjust your request, and if it does not, say so politely.',
          'Keep the request in plain words that you both can repeat.',
        ],
        [
          'Plan the cut before you head out, so the request is clear when you sit down.',
          'Jot down the length you want for each part, and bring a note along.',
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
          'Sit down and say each part in that order.',
          'Check the shape in the mirror before the cutting starts.',
        ],
        [
          'Stand at your own mirror and note what you like about your current cut.',
          'Write down what you want to change.',
          'Show your barber the note, or read it out.',
          'Ask your barber to say back what you asked for, in their own words.',
        ],
        [
          'Begin with the part that matters most to you.',
          'Give the length for the sides and the back.',
          'Then say how the neckline and the ears should finish.',
          'Ask whether the cut suits your hair type.',
          'Once you both agree, let the cutting start.',
        ],
        [
          'Save a photo and a short note on your phone.',
          'Take both along when you head out.',
          'Show the photo when you sit down, and read the note line by line.',
          'Once the first part is done, look in the mirror and say what to adjust.',
        ],
        [
          'Tell your barber what you do not want, such as sides that end up shorter than you like.',
          'Then say what you do want, in the same plain words.',
          'Ask which part of the cut needs a decision from you.',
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
          'Look for {shop} at {address} when you plan the trip.',
          'Take a look at the {link:hours} page before you set out.',
          'Save photos and notes before you leave.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
          'Save a photo before you go.',
        ],
        [
          'If you have a question about the cut before the visit, call {phone}.',
          'The {link:location} page shows the way to {shop}.',
          'Bring photos and a short note, and give yourself time to talk.',
        ],
        [
          'If you want to ask something before you arrive, try the {link:contact} page.',
          'Check the {link:hours} page, then pick a time that gives you room to talk.',
          'A relaxed visit is easier than a rushed one, so leave a little extra time.',
        ],
        [
          'If you want that cut, open the {svc:fade} page.',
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
          'Ask your barber to say back what you asked for before the cutting starts.',
        ],
        [
          'Words for length mean different things on different heads, so point to a spot when you can.',
          'Back the words up with a photo.',
          'If the cut drifts from what you asked for, say so early.',
        ],
        [
          'Think of the request as a short list.',
          'Give the length first, then the shape, then the finish.',
          'Ask your barber what else would help them to know.',
        ],
        [
          'A small change is easy at the start of a cut and harder once it is nearly done.',
          'So speak up early, and again if something looks different from what you asked for.',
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
        ['Start with the cut you want, then add the details.', 'Use plain words for length, and show a photo if you have one.', 'Ask your barber to read your request back to you before the cutting starts.'],
        ['Keep the request short and specific, because a clear request is easy to follow.', 'Name each part of the cut and the length you want there.', 'Add one line about how you style your hair.'],
        ['Begin with what you like about your current cut.', 'Then say what you would change, and by how much.', 'If you are unsure about the length, ask for advice.'],
        ['Say it in parts: the sides, the back and the top.', 'Say one thing about each.', 'Finish by saying how the neckline and the edge around the ears should look.'],
        ['Tell your barber the cut you have in mind, then show a photo.', 'Point out which part of the photo you want.', 'Agree a plan before the cutting starts.'],
      ],
    },
    {
      q: 'Should you bring a photo of the cut you want?',
      variants: [
        ['Yes, a photo helps because it shows the shape at a glance.', 'Pick one that shows the cut from the front and the side.', 'Say which part of the photo you want.'],
        ['Yes, bring one if you have it.', 'It helps most when the hair in the photo is similar to yours.', 'If it differs, mention that, so your barber can adjust the cut.'],
        ['Yes, a photo of the finished cut is useful, and so is one of the back if you can find it.', 'Keep the photos on your phone where you can find them.', 'Describe the cut in words as well.'],
        ['Yes, a photo is worth bringing, and plain words add to it.', 'The photo shows the shape, and the words give the length.', 'Ask your barber what the photo suggests for your hair.'],
        ['Yes, a photo is worth bringing, though it is not required.', 'Without one, describe your current cut and the change you want, and use your fingers to show a length.', 'Keep an eye on the mirror as the cut goes on.'],
        ['Yes, bring the photo you like most, plus another from a different angle.', 'Show them before you sit down if you can.', 'Ask what would need to change for your hair type.'],
      ],
    },
    {
      q: 'What can you do if the cut is not what you asked for?',
      variants: [
        ['Tell your barber early, while the cut is still under way.', 'Point to the part you mean in the mirror.', 'Ask for a change in plain words.'],
        ['Look in the mirror before you stand up.', 'Ask your barber to adjust the part that is off.', 'Show a photo again if that helps.'],
        ['A small change is easy to make while you are still in the chair.', 'Describe what you see and what you wanted.', 'Then ask what can be done.'],
        ['Stay in the chair and look at the cut from the front, the sides and the back.', 'Say which part differs from what you asked for.', 'Ask what the next step could be.'],
        ['Think back to what you asked for, and describe the gap.', 'Point to the spot in the mirror.', 'Ask your barber how to adjust it.'],
        ['Start by asking a question about the part you doubt.', 'Say what you pictured and what you see instead.', 'Keep the talk short and specific.'],
      ],
    },
  ],
};

// Added 2026-11-30: whole wordings, a standalone pool and extra questions (docs/guide-writer-brief.md).
def.blocks.intro!.variants.push(
  [
    'Asking for a cut is easier when you split it into parts.',
    'Say something about the sides, the back, the top and the neckline, in that order.',
    'Four short sentences cover most of what a barber needs to hear.',
    'Add a photo, and the request is complete.',
  ],
  [
    'Describe your current cut before you describe the new one.',
    'Say what stays the same, such as the part or the length on top.',
    'Then say what changes, for example a little less at the sides.',
    'A change from a known starting point is easy to picture.',
  ],
  [
    'A barber often uses a guard to set the length on the sides and the back.',
    'You can ask which guard number was used, and ask for the same one next time.',
    'If you do not know the number, show the length with your fingers instead.',
    'Either way, say the length for each part out loud.',
  ],
  [
    'Some words for hair sound clear and mean different things to different people.',
    'Short on the sides can mean a little off or a very close finish, so give a reference.',
    'A photo, a finger against your head or a guard number all work.',
    'Pick the reference you find easiest, and use it for every part.',
  ],
  [
    'A good request is calm, specific and short.',
    'Say the cut you want, name the length for each part, and add one line about styling.',
    'Then ask your barber what they would adjust for your hair type.',
    'Listen to the answer, and decide together.',
  ],
  [
    'What you want and what you picture are not always the same, so check them against each other.',
    'Look at a few photos, and pick the shape that matches the picture in your head.',
    'Say what draws you to it, such as the short sides or the longer top.',
    'Your barber can turn that into a cut that suits your hair.',
  ],
);
def.blocks.points!.pool = [
  'Say how short you want the sides, and where the short part should stop.',
  'Tell your barber how much length to leave at the back.',
  'Describe the top as long, medium or short.',
  'Say which side you part your hair on, or say that you wear no part.',
  'Say whether you want the neckline rounded or straight.',
  'Bring photos from the front, the side and the back if you have them.',
  'Point to the part of a photo you like most.',
  'Mention if the person in a photo has different hair from yours.',
  'Show a length with your fingers against your head.',
  'Ask which guard number was used on the sides last time.',
  'Tell your barber how you style your hair on a normal day.',
  'Mention a cowlick or a spot where your hair sits oddly.',
  'Say whether you want the finish textured or smooth.',
  'Ask your barber what they suggest for your hair type.',
  'Say what you want to keep from your current cut.',
  'Describe the change you want next to your current cut, such as a little less at the sides.',
  'Ask for a hand mirror so you can see the back.',
  'Ask your barber to say your request back in their own words.',
];
def.blocks.steps!.variants.push(
  [
    'Look at your current cut in the mirror and decide what to keep.',
    'Decide what to change, such as the length at the sides or the shape at the back.',
    'Save a photo that shows the new shape.',
    'Sit down and describe the cut, one part at a time.',
    'Check the result in the mirror and ask for any adjustment.',
  ],
  [
    'Pick the words you will use for length, such as short, medium or long.',
    'Test them against a photo, so you know the words match the picture.',
    'Say the words to your barber, and show the photo.',
    'Ask your barber to say back what they heard.',
    'Look at the cut together in the mirror when it is done.',
  ],
  [
    'Decide which part of the cut matters most to you.',
    'Tell your barber about that part first, in a few plain words.',
    'Add the other parts in order: sides, back, top, neckline.',
    'Ask if anything in the request needs a decision from you.',
    'Check the sides and the back in the mirror before you stand up.',
  ],
  [
    'Find two photos of cuts you like.',
    'Note what the two have in common, such as short sides and a longer top.',
    'Show both photos and say what you notice about them.',
    'Ask your barber how the shape would work with your hair.',
    'Agree a plan before the cutting starts.',
  ],
  [
    'Think about how you want the cut to feel on a normal day.',
    'Pick a length for the sides and the top to match.',
    'Tell your barber the length and the finish you want.',
    'Ask your barber to confirm the request in one sentence.',
    'Look at the result from the front, the sides and the back.',
  ],
  [
    'Write the request as three short lines: sides, back and top.',
    'Add a fourth line for the neckline.',
    'Hand over the note or read it out when you sit down.',
    'Ask what your barber suggests, and decide together.',
    'When the cut is done, look in the mirror and ask for any small change.',
  ],
);
def.blocks.local!.variants.push(
  [
    'Plan the trip to {shop} in {place}.',
    'Use {phone} to ask a question about the cut before the visit.',
    'Save photos in one album before you go.',
  ],
  [
    'Check the {link:hours} page, then plan the trip to {shop}.',
    'Save photos and a short note before you leave.',
    'Think about the sides, the back and the top on the way.',
  ],
  [
    'Read the {link:services} page to see which cuts you can ask for.',
    'Find the way to {shop}.',
    'Keep a photo and a note where you can find them fast.',
  ],
  [
    'Open the {svc:haircut} page to read about the cut.',
    'The {link:location} page shows the way to {shop}.',
    'Bring photos and a note.',
  ],
  [
    'If you want to ask a question before you go, try the {link:contact} page.',
    'Keep the {link:location} page handy for the way back to {shop}.',
    'Leave a little extra time, so there is room to talk.',
  ],
  [
    'Open the {svc:fade} page if you want that look.',
    'Look for {shop} at {address}.',
    'Say which part of the look you like when you sit down.',
  ],
);
def.blocks.tip!.variants.push(
  [
    'Ask for one change at a time.',
    'Look in the mirror after each step, and say what you see.',
    'Small requests are easy to follow and easy to adjust.',
  ],
  [
    'A photo is a start, not a contract.',
    'Hair differs from head to head, so ask your barber what the shape means for yours.',
    'Agree a plan that suits your hair, and say it back in your own words.',
  ],
  [
    'Name the length for the sides, the back and the top.',
    'Say how the neckline should finish.',
    'Add a line about styling, and the request is complete.',
  ],
  [
    'Be kind and be clear.',
    'A calm chat and a specific request go together.',
    'If something is wrong, say what you see and what you wanted.',
  ],
  [
    'Keep a note on your phone with the words that worked.',
    'Next time, read the note out or show it.',
    'Update the note after each cut, so your request gets easier to write.',
  ],
  [
    'Words get clearer when you point.',
    'Point to a spot on your head, a spot on a photo or a line in the mirror.',
    'Then say the length you want there.',
  ],
);
def.faq![0].variants.push(
  ['Say the cut you have in mind, then give the length for each part.', 'Add how you style your hair, and mention the finish at the neckline.', 'Show a photo to back up the words.'],
  ['Keep it to a few clear sentences.', 'Cover the sides, the back, the top and the neckline.', 'Ask your barber to say your request back before the cutting starts.'],
);
def.faq![1].variants.push(
  ['Yes, bring a photo if you can, and add plain words for the length.', 'A photo is most useful next to a short note about what you like in it.', 'If the hair is different from yours, say so.'],
  ['Yes, a photo makes the request faster, and it takes only a moment to show.', 'Photos from the front, the side and the back give the full picture.', 'If you only have one, say what the other sides should look like.'],
);
def.faq![2].variants.push(
  ['Tell your barber early, and describe what you see in the mirror.', 'Point to the spot, and say what you wanted there.', 'Ask what is possible from this point.'],
  ['Speak up as soon as you notice, because an early change is easy.', 'Name the part that is off, such as the sides or the neckline.', 'Ask your barber how to fix it, and look again once the change is done.'],
);
def.faq!.push(
  {
    q: 'How do you describe the length you want?',
    variants: [
      ['Use plain words and a reference, such as a finger against your head or a spot on a photo.', 'Name the length for each part: the sides, the back and the top.', 'Ask your barber to show the length before the cutting starts.'],
      ['Say short, medium or long, then point to where you mean.', 'Words for length mean different things to different people, so a reference helps.', 'A photo of the cut gives your barber a second way to see it.'],
      ['Point to the spot on your head where the short part should stop.', 'Hold your fingers apart to show the length on top.', 'Say the same thing in words, so you both agree.'],
      ['Ask which guard number was used on your last cut, and name it if you remember.', 'A barber often uses a guard to set the length on the sides and the back.', 'If you do not know the number, say whether you want it shorter or longer than last time.'],
      ['Describe it next to your current cut, such as a little shorter on the sides and the same on top.', 'That gives your barber a clear starting point.', 'Add a photo if you have one.'],
      ['Begin with the part that matters most, and give the length there.', 'Then give the length for each of the other parts.', 'Ask your barber to say the lengths back to you.'],
      ['Use a photo and plain words together.', 'The photo shows the shape, and the words give the length.', 'If the two do not match, say which one you want to follow.'],
      ['Say what you want to be able to do with the length, such as comb it back or leave it natural.', 'That tells your barber how to set each part.', 'Confirm the lengths in the mirror before the cutting starts.'],
    ],
  },
  {
    q: 'Is it fine to ask your barber for advice on the cut?',
    variants: [
      ['Yes, and a request that includes a question often turns out clearer.', 'Ask what suits your hair type and the way you style it.', 'Say what you think of the advice, and agree a plan together.'],
      ['Yes, asking for advice is part of a normal chat in the chair.', 'Say what you want first, then ask what your barber would change for your hair.', 'You decide in the end, so say yes or no in plain words.'],
      ['Yes, especially when you are unsure about the length or the shape.', 'Ask for two or three options and look at each shape.', 'Pick one, and agree a plan before the cutting starts.'],
      ['Yes, and the right time to ask is before the cutting starts.', 'A suggestion is easier to follow when the hair is still long.', 'Ask what the cut involves, then decide.'],
      ['Yes, ask whenever you are unsure.', 'Say what you like about your current cut, and ask what could be better.', 'Listen to the answer, and say if it differs from what you pictured.'],
      ['Yes, but say what you want first.', 'Advice works well as an addition to a clear request, such as a photo and a few plain words.', 'Ask for the reason behind a suggestion, so you can decide.'],
      ['Yes, it is a good habit.', 'Ask which length suits your hair type, and how the cut will look as it grows out.', 'Ask how to style the cut at home.'],
      ['Yes, and you can ask more than once during the visit.', 'Ask at the start, ask again when the shape appears in the mirror, and ask at the end about styling.', 'Keep the questions short and specific.'],
    ],
  },
);

// Added 2026-12: more whole wordings (guide-writer-brief, measured near-twins).
def.blocks.intro!.variants.push(
  [
    'Think of a request for a cut as a short set of instructions.',
    'Each part of your head gets one line: the sides, the back, the top and the front.',
    'One line each is enough, and a photo can fill in the shape.',
    'Keep the request calm and specific, and your barber can follow it.',
  ],
  [
    'Your hair type changes how a cut turns out, so mention it when you ask.',
    'Straight, wavy, curly and coily hair all sit differently at the same length.',
    'Say which one is yours, and say how your hair behaves when it is a little longer.',
    'A barber can change the cut from there so the shape holds.',
  ],
  [
    'Do not forget the finish: say how you want the neckline and the edges.',
    'Rounded, square and tapered are three common choices.',
    'Ask your barber to show the neckline in the mirror before the cutting ends.',
    'The same goes for the edge around the ears.',
  ],
  [
    'If you want the same cut as last time, say how long ago that was and what you liked about it.',
    'Describe any change you want, such as a little more on top.',
    'A short description plus a small change is an easy request to follow.',
    'If you have a photo of the last cut, show that too.',
  ],
  [
    'Ask for the look first, then the details.',
    'The look is the overall idea, for example neat, short and easy to style.',
    'The details are the length, the shape and the finish for each part.',
    'Say both, and your barber can fill in anything you left out.',
  ],
  [
    'A request does not need fancy words.',
    'Say that you want the sides shorter than last time, or the top a little longer.',
    'Compare with your last cut, and name the part you mean.',
    'If your barber suggests something different, ask why before you agree.',
  ],
);
def.blocks.steps!.variants.push(
  [
    'Choose one photo that shows the shape you like.',
    'Write one line for the sides, one for the back and one for the top.',
    'Show the photo and read the lines when you sit down.',
    'Ask your barber to repeat your request back to you before the cutting starts.',
    'Look at the cut in the mirror when it is done, and ask for any small change.',
  ],
  [
    'Decide which part of your hair matters most to you.',
    'Say that part first, and name the length you want there.',
    'Go through the other parts one at a time, ending with the neckline.',
    'Ask your barber what they think of your choices.',
    'Check the sides and the back in the mirror before you stand up.',
  ],
  [
    'Look at your current cut in the mirror and notice what you would change.',
    'Describe the cut as it is now, then describe the change.',
    'Show a photo of the shape you want and point at the part you like.',
    'Agree a plan with your barber before the cutting starts.',
    'Look at the back with a hand mirror, and ask for any last change.',
  ],
  [
    'Save two photos, one from the front and one from the side if you have them.',
    'Sit down and show both photos.',
    'Say which length you want at the sides and at the back.',
    'Ask your barber to point out where the length changes on your head.',
    'Compare the finished cut with the photos in the mirror.',
  ],
  [
    'Think of three words that describe the look you want.',
    'Say those words and add a photo.',
    'Ask your barber how those words turn into lengths.',
    'Agree on the lengths before the cutting begins.',
    'When the cut is done, say what you like and what you want changed.',
  ],
  [
    'Write a short note for each part of the cut.',
    'Add a line about how you style your hair.',
    'Hand over the note when you sit down, or read it out.',
    'Speak up during the cut if the shape is not what you pictured.',
    'Say yes to the final shape only when it looks right in the mirror.',
  ],
);
def.blocks.local!.variants.push(
  [
    'Once a photo is saved, plan the trip to {shop} in {place}.',
    'Look at the {link:services} page to see how cuts are listed.',
    'Say the cut in one sentence on the way, so the request comes easily.',
  ],
  [
    'Before you set out, look for {shop} at {address}.',
    'Call {phone} if you would like to check a detail before the visit.',
    'Take a photo of the part you want to talk about.',
  ],
  [
    'Read the {svc:haircut} page before you decide on the cut.',
    'Once your note is written, find the way to {shop}.',
    'Keep the note where you can read it fast.',
  ],
  [
    'Look at the {link:hours} page when you decide which day suits you.',
    'After you choose a time, plan the trip to {shop} in {place}.',
    'Arrive with a few minutes to spare, so the request is not rushed.',
  ],
  [
    'Write your questions on your phone before the visit.',
    'Send them through the {link:contact} page if you would like an answer early.',
    'Before you travel, find the way to {shop}.',
  ],
  [
    'Read the {svc:taper} page if you want a gradual finish at the neckline.',
    'Check the {link:location} page, then plan the trip.',
    'Keep your request short enough to say in one breath.',
  ],
);
def.blocks.tip!.variants.push(
  [
    'Pair every length with a reference.',
    'Say a little shorter than your last cut, or the same as a photo, so your barber has something to measure against.',
    'A reference makes a small word clear.',
  ],
  [
    'If your hair is hard to describe, describe how you want to style it.',
    'Say you want it quick to comb, or easy to leave alone.',
    'Your barber can choose a length and a shape for that.',
  ],
  [
    'Check your request once your barber has repeated it.',
    'If a word does not match what you meant, say so right away.',
    'It is much easier to change a request than a finished cut.',
  ],
  [
    'Do not worry about sounding silly.',
    'Plain words such as shorter, tidier or a bit more on top are fine.',
    'Add a photo and a gesture, and the meaning is clear.',
  ],
  [
    'Say what you do not want as well as what you do.',
    'If a past cut was too short at the back, mention it.',
    'That helps your barber stay on the right side of the length.',
  ],
  [
    'Take a photo of the finished cut before you leave the chair.',
    'Use it next time, together with the words that worked.',
    'Over a few visits, your request gets short and sure.',
  ],
);
def.faq![0].variants.push(
  ['Say the overall look first, such as short and tidy, then give the length for each part.', 'Mention the sides, the back, the top and the neckline.', 'Add one line about how you style your hair.'],
  ['Say what you want in a few short sentences, and keep each sentence to one part.', 'The sides get one, the top gets one and the finish gets one.', 'Add a photo and the request is complete.'],
  ['Say what you liked and did not like about your last cut, then say what you want this time.', 'Name the length for each part, with a reference.', 'Ask what your barber suggests, and agree a plan together.'],
  ['Tell your barber how you usually wear your hair, then describe the cut that fits that.', 'Say if you comb it, brush it back or leave it alone.', 'Add the length for each part, and ask for the cut to be said back.'],
);
def.faq![1].variants.push(
  ['Yes, because a photo shows the shape in a moment.', 'Pick one where the hair looks like yours, and say what you like in it.', 'If you have no photo, plain words and a gesture work too.'],
  ['It helps, but it is not required.', 'A photo is a good starting point, and words fill in the rest.', 'If you do not have one, describe your current cut and what you would change.'],
  ['Yes, and a few photos are even better than one.', 'Choose one from the front and one from the side or the back.', 'Say which angle matters most to you.'],
  ['Yes, a photo helps most when you also explain it.', 'Say what draws you to the cut, such as the short sides or the longer top.', 'Ask your barber how that shape would work with your hair.'],
);
def.faq![2].variants.push(
  ['Tell your barber calmly and as early as you can, and point to the part that differs.', 'Describe what you asked for and what you see in the mirror.', 'Ask your barber what can be done from here.'],
  ['Compare the cut with a photo or a short note, one part at a time.', 'Name the part that does not match, such as the neckline or the sides.', 'Ask for a small change, and check the mirror again.'],
  ['Pause, take a breath and describe the gap between what you asked for and the result.', 'Do not wait until the end if you notice it earlier.', 'Ask what options are left, and choose the one that feels right.'],
  ['Ask your barber to look at it with you in the mirror.', 'Say what you wanted and what you see, in plain words.', 'Agree on a fix, and ask what to say next time so the request is clearer.'],
);
def.faq![3].variants.push(
  ['Use a comparison: shorter than now, the same as now or a little longer.', 'Pair it with a spot on your head or a spot on a photo.', 'Ask your barber to confirm the length before the cutting starts.'],
  ['Name where the length should stop, such as above the ears or at the collar.', 'Say it for each part of the cut, one part at a time.', 'Add a photo if you have one, to show the shape.'],
  ['Describe how the length should behave, such as long enough to comb over or short enough to leave alone.', 'That gives your barber a goal, not just a measurement.', 'Check the length in the mirror once the first part is done.'],
  ['Ask your barber to show a few lengths against your head before the cutting starts.', 'Pick the one you like, and say it back.', 'If you are unsure, ask your barber to start longer and go shorter later.'],
);
def.faq![4].variants.push(
  ['Yes, you can ask for advice at any point.', 'Ask for it early, while the hair is still long and the cut can change.', 'Say what you think of the advice, and decide in plain words.'],
  ['Yes, and one good question is what the cut would look like on your hair.', 'Another is how the shape holds as it grows out.', 'Take the answer and compare it with a photo.'],
  ['Yes, as long as you also say what you want.', 'Advice is most useful when it adds to your request, not when it replaces it.', 'Ask for the reason behind each suggestion, then decide.'],
  ['Yes, and you do not have to take every suggestion.', 'Listen, ask a follow-up, and then say yes or no.', 'A calm no is fine, and you can ask for another idea.'],
);

export default def;
