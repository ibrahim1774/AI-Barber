// V2 guide topic `barber-words`: a plain-English glossary. Every definition is generic advice about words, with no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Barber words explained',
    'Barber words for {place}',
    'A plain guide to barber words',
    'Haircut words to know before a visit',
    'Barber words and what they mean',
    'Barber words to use at {shop}',
  ],
  blurbs: [
    'Read short definitions of the words barbers use.',
    'Learn the barber words you may hear in {place}.',
    'See what the common haircut words mean before you sit down.',
    'Read a plain glossary of cut, edge and length words.',
    'Learn the terms to use when you describe a cut at {shop}.',
    'Read what taper, blend, guard and neckline mean.',
  ],
  descriptions: [
    'Read plain definitions of the words barbers use, from taper and blend to guard and neckline.',
    'Learn the barber words you may hear in {place}, each explained in one sentence.',
    'Read a short glossary of haircut words before a visit to {shop} in {place}.',
    'Learn what blend, guard, neckline and line-up mean, so you can describe the cut you want.',
    'Read a plain list of barber terms, with advice on how to use them in the chair.',
    'Read what common barber words mean, then use them with {shop} in {place}.',
  ],
  allow: ['fade', 'taper', 'line-up'],
  blocks: {
    intro: {
      variants: [
        [
          'Barber words are shorthand for the shape of a cut.',
          'Learn a handful of them, and you can describe what you want in a sentence or two.',
          'Pick the words that matter to you, and ask the barber to explain any other word you hear.',
        ],
        [
          'If a word in the chair sounds new, you are not alone.',
          'This page is a plain guide to the common ones.',
          'Read it before a visit to {shop} in {place}, then use the words that fit your cut.',
        ],
        [
          'A list of words only helps if it changes what you say in the chair.',
          'Most of them name a part of the cut, such as the sides, the edges or the length.',
          'Choose the ones that match your cut, and say them in order.',
        ],
        [
          'Barbers usually think of a cut in four parts: the sides, the back, the top and the finish at the edges.',
          'Describe what you want in the same order, and the words below fall into place.',
          'Keep this page on your phone if that helps.',
        ],
        [
          'When a word will not come, a photo is a good backup.',
          'Show the photo, then use the words on this page to point at the parts you like.',
          'If a word still sounds odd, ask for a plain explanation.',
        ],
        [
          'The list below is short, and it covers the words you are most likely to hear in {place}.',
          'Each word gets one sentence.',
          'Read the list once, then come back to it before your next visit.',
        ],
      ],
    },
    points: {
      h: 'Words and what they mean',
      variants: [
        [
          'A taper is a cut where the hair gets shorter toward the neckline and around the ears.',
          'A fade goes further, blending from very short at the bottom of the sides up into more length above.',
          'A line-up is the sharp, defined edge a barber cuts along the hairline.',
          'A blend is the smooth change from one length to the next.',
        ],
        [
          'A guard is the plastic comb that clips onto the clippers and sets how long the hair stays.',
          'The neckline is the edge of the hair at the back of the neck.',
          'Sideburns are the strips of hair in front of the ears.',
          'The temples are the spots on either side of the forehead, where the hairline turns.',
        ],
        [
          'The part is the line where the hair divides, and it can sit on the left, the right or the middle.',
          'Texture is how the hair sits, whether straight, wavy or curly.',
          'Layers are different lengths cut on top of each other, so the hair moves instead of hanging in one piece.',
          'Weight is where most of the length and bulk sits in a cut.',
        ],
        [
          'The crown is the spot at the back of the head where the hair swirls.',
          'The nape is the back of the neck, just below the hairline.',
          'The hairline is the edge where the hair meets the forehead.',
          'The outline is the edge of the whole cut around the ears, the forehead and the neck.',
          'The top is the hair above the ears, and it is usually the part that stays longest.',
        ],
        [
          'A low fade starts the change in length just above the ears.',
          'A high fade starts it much higher up the sides.',
          'A scissor cut means the length is shaped with scissors instead of clippers.',
          'A fringe is the hair that falls over the forehead.',
        ],
        [
          'If a word is not on this page, ask your barber what it means.',
          'Say short, medium or long when the right word escapes you.',
          'Point at a photo to show what you mean, and ask for the name so you can use it next time.',
          'Write down the words that fit your cut, so you can repeat them at your next visit.',
        ],
      ],
    },
    local: {
      h: 'Use the words in the chair',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for at {shop}.',
          'Pick the words that match your cut before you set out.',
          'In the chair, go through the sides, the back, the top and the finish, in that order.',
        ],
        [
          'Check the {link:hours} page before you plan the trip to {shop} in {place}.',
          'Keep this list on your phone, and point at the words you mean.',
          'Ask your barber to confirm each word before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about a word before the visit.',
          'Learn the words for the sides and the neckline first.',
          'You can pick up the rest one visit at a time.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Say the words out loud on the way, and keep a photo ready as a backup.',
          'If you miss a word in the chair, ask your barber to slow down and explain it.',
        ],
        [
          'Read about {svc:fade} on its own page if that is the cut you have in mind.',
          'Then use the words on this page to describe the finish you want.',
          'Look for {shop} at {address} when you are ready to plan the trip.',
        ],
        [
          'Read the {link:contact} page if you want to send a question about the cut before you visit.',
          'Once you know the words you want, plan the trip to {shop} in {place}.',
          'Keep the list handy on the day.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A word can mean a slightly different thing from one barber to the next.',
          'Go over the plan in plain terms before the cutting starts.',
          'Ask your barber to repeat it back to you.',
        ],
        [
          'A photo and a word work well together, because each backs up the other.',
          'Show the photo, then say the word that names the part you like.',
          'Ask for a change at any point if the cut is not what you pictured.',
        ],
        [
          'Plain words for length, such as short, medium or long, are always fine.',
          'Use a barber word only when you know what it means.',
          'If a term is new to you, say so.',
        ],
        [
          'Learn the words one cut at a time.',
          'After each visit, note one word you used and one word you picked up.',
          'Say them again next time, and ask for the same cut.',
        ],
        [
          'Plain words are a fine way to ask for a cut.',
          'If the right word does not come, describe what you see in the mirror.',
          'Ask the barber to name the part, then use that name next time.',
        ],
        [
          'Think of these words as a list of parts, not a test.',
          'Point at the sides, the back and the top, and describe each one in turn.',
          'Check the finish at the end, and say what you would like to change.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is the difference between a fade and a taper?',
      variants: [
        [
          'A taper is a change in length that stays low, around the neckline and the ears.',
          'A fade climbs further up the sides.',
          'Ask your barber which one suits your hair and the cut you have in mind.',
        ],
        [
          'Think of a taper as a small step down in length and a fade as a long slope.',
          'Show a photo, and say which part of the sides you want to change.',
          'Ask your barber how high the change should start.',
        ],
        [
          'The two words are cousins, and both mean hair that gets shorter toward the neck.',
          'A taper is the lighter change, and a fade is the bolder one.',
          'Say how much of the sides you want to change, and ask for a suggestion.',
        ],
        [
          'The main difference is how high the change goes.',
          'A taper stays low, at the edges.',
          'A fade climbs the sides, so look at your sides in the mirror and say where it should end.',
        ],
        [
          'If you want a small change at the neckline, ask for a taper.',
          'If you want a clear change in length up the sides, ask for a fade.',
          'Check the plan with your barber before the cutting starts.',
        ],
        [
          'If you are not sure which word fits, bring a photo.',
          'Point at the place where you want the length to change.',
          'Ask your barber what the cut in the photo is called.',
        ],
      ],
    },
    {
      q: 'What does a line-up mean?',
      variants: [
        [
          'A line-up is a sharp, defined edge cut along the hairline.',
          'Ask for one if you want the outline of the cut to look crisp.',
          'Say how sharp you want the edges, from soft to bold.',
        ],
        [
          'A line-up is all about the outline of a cut.',
          'That means the forehead, the temples and the edge around the ears.',
          'Show a photo to explain how much of the outline you want shaped.',
        ],
        [
          'You may also hear it called a shape-up or an edge-up.',
          'The job is the same: to define the edges of the hairline.',
          'Ask your barber which word they use, and use it too.',
        ],
        [
          'When your hairline loses its shape between visits, a line-up is the usual request.',
          'Say whether you want it with a full cut or on its own.',
          'Ask how to keep the edges tidy at home.',
        ],
        [
          'The outline is separate from the length of the cut.',
          'Describe the hairline you want, such as straight or curved.',
          'Check the edges in the mirror at the end.',
        ],
        [
          'A barber often works from the front hairline to the temples, then the neckline.',
          'Describe what you want in that same order.',
          'Ask for a change before you stand up if an edge needs adjusting.',
        ],
      ],
    },
    {
      q: 'What does a guard number mean?',
      variants: [
        [
          'A guard clips onto the clippers and sets how much hair is left after each pass.',
          'A bigger number means more length, and a smaller number means less.',
          'If you do not know the number, say the length in plain words.',
        ],
        [
          'Guard numbers are a handy way to name a length.',
          'If you know yours, say it for the sides and the back.',
          'If you do not, point at a photo and ask your barber which guard to use.',
        ],
        [
          'Show the same photo to two barbers, and each may pick a different guard.',
          'Describe the cut you want, and let your barber choose the guard.',
          'Ask which one was used, and ask for it next time.',
        ],
        [
          'The number is not the whole story, because the blend matters too.',
          'Ask your barber how the sides change from the bottom up to the top.',
          'Confirm the length before the cutting starts.',
        ],
        [
          'If the numbers confuse you, say short, medium or long.',
          'Bring a photo, and ask your barber to pick the guard that fits.',
          'Write down the number afterwards, so you can ask for it again.',
        ],
        [
          'Think of a guard as a length setting, and a number two guard leaves a little length.',
          'Choose one for the sides and one for the back, and say both.',
          'You can always go shorter, so ask for a different guard if the first pass is not what you pictured.',
        ],
      ],
    },
  ],
};

export default def;
