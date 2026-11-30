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
          'The terms in this guide are shorthand for the shape of a cut.',
          'Learn a handful of them, and describe the cut you want in a sentence or so.',
          'Pick the words that matter to you, and ask your barber to explain any other word you hear.',
        ],
        [
          'If a word in the chair sounds new, you are not alone.',
          'This page is a plain guide to the common terms.',
          'Read it before a visit to {shop} in {place}, then use the words that fit your cut.',
        ],
        [
          'A glossary is only useful when it changes what you say in the chair.',
          'The words below are labels for the parts of a cut, such as the sides, the edges and the length.',
          'Choose the words that match your cut and say them in order.',
        ],
        [
          'Before you sit down, learn how barbers talk about a cut.',
          'The usual split is the sides, the back, the upper hair and the finish at the edges.',
          'Use the same split when you describe what you want, and the words below fit into place.',
          'Keep this page on your screen if that helps.',
        ],
        [
          'If a word is unclear, a photo is a useful backup.',
          'Show the photo, then use the words on this page to point at the parts you like.',
          'Ask for a plain explanation of any word that still sounds odd.',
        ],
        [
          'The list below is short, and it covers the words you may hear in {place}.',
          'The words are defined one sentence at a time.',
          'Read the list once, then come back to it when you plan your next visit.',
        ],
      ],
    },
    points: {
      h: 'Words and what they mean',
      variants: [
        [
          'A taper is a cut where the hair gets short toward the neckline and around the ears.',
          'A fade is a cut where the hair blends from short at the sides into more length above.',
          'A set of defined edges is a line-up.',
          'A blend is the gradual change from one length to the next.',
        ],
        [
          'A guard is the plastic piece that sets the length the hair is cut to.',
          'The neckline is the edge of the hair at the back of the neck.',
          'The sideburns are the strips of hair in front of the ears.',
          'The temples are the spots at either side of the forehead, where the hairline turns.',
        ],
        [
          'The part is the line where the hair divides, and it can sit on the left, the right or the middle.',
          'The texture of hair is how rough, wavy or straight it sits.',
          'The layers in a cut are lengths set at different levels, so the hair moves instead of sitting in one piece.',
          'The weight of a cut is how much length and bulk sit in one spot.',
        ],
        [
          'The crown is the spot at the back of the head where the hair swirls.',
          'The nape is the back of the neck, just below the hairline.',
          'The hairline is the edge where the hair meets the forehead.',
          'An edge is the outline of the cut around the ears, the forehead and the neck.',
          'The upper hair is the length on the part of the head above the ears.',
        ],
        [
          'A low fade means a change in length that starts just above the ears.',
          'A high fade means a change in length that starts well up the sides.',
          'A scissor cut means the length is shaped with scissors instead of a machine.',
          'A fringe is the hair that falls over the forehead.',
        ],
        [
          'Ask your barber to explain any word that is not on this page.',
          'Say short, medium or long if a word escapes you.',
          'Use a photo to point at the word you mean, and ask for it by name next time.',
          'Write down the words that fit your cut, so you can repeat them at the next visit.',
        ],
      ],
    },
    local: {
      h: 'Use the words in the chair',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for at {shop}.',
          'Pick the words that match your cut before you set out.',
          'Say them in the chair in the order of sides, back, upper hair and finish.',
        ],
        [
          'Check the {link:hours} page before you plan the trip to {shop} in {place}.',
          'Bring this list on your screen, and point at the words you mean.',
          'Ask your barber to confirm each word before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about a word before the visit.',
          'Learn the words for the sides and the neckline first.',
          'Learn the other words one visit at a time.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Say the words out loud on the way, and keep a photo ready as a backup.',
          'Ask your barber to slow down and explain any word you missed.',
        ],
        [
          'Read about {svc:fade} on its own page if that is the cut you have in mind.',
          'Use the words on this page to describe the finish you want.',
          'Look for {shop} at {address} when you are ready to plan the trip.',
        ],
        [
          'Read the {link:contact} page if you want to send a question about the cut before you visit.',
          'Plan the trip to {shop} in {place} once you know the words you want to use.',
          'Keep the list handy for the visit.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Remember that a word can mean a slightly different thing from one barber to the next.',
          'Confirm the plan in plain terms before the cutting starts.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'Use a photo and a word together, because each backs up the other.',
          'Show the photo, then say the word that names the part you like.',
          'Ask for a change at any point if the cut is not what you pictured.',
        ],
        [
          'Use plain words for length, such as short, medium or long.',
          'Use a barber word only when you understand it.',
          'Say so if a term is new to you.',
        ],
        [
          'Learn the words one cut at a time.',
          'After each visit, note the one word you used and the one word you learned.',
          'Say them again at the next visit, and ask for the same cut.',
        ],
        [
          'Remember that plain words are a fine way to ask for a cut.',
          'Describe what you see in the mirror if the right word does not come.',
          'Ask your barber to name the part, then use that name next time.',
        ],
        [
          'Think of these words as a list of parts, not a test.',
          'Point at the sides, the back and the upper hair, and describe each in turn.',
          'Check the finish at the end, and say what you would like to adjust.',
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
          'A fade is a change in length that climbs the sides.',
          'Ask your barber which one suits your hair type and the cut you have in mind.',
        ],
        [
          'Think of a taper as a small step down in length, and a fade as a long slope.',
          'Show a photo and say which part of the sides you want to change.',
          'Ask your barber to explain how high the change should start.',
        ],
        [
          'These words are related, and both describe hair that gets short toward the neck.',
          'The taper is a light change, and the fade is a bold change.',
          'Describe how much of the sides you want to change, and ask for a suggestion.',
        ],
        [
          'The key difference is the height of the change.',
          'A taper is a low change that stays at the edges.',
          'A fade is a change that climbs the sides, so check the sides in the mirror and say where it should end.',
        ],
        [
          'If you want a small change at the neckline, ask for a taper.',
          'If you want a clear change in length up the sides, ask for a fade.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
        [
          'If you are unsure which word fits, bring a photo.',
          'Point at the place where you want the length to change.',
          'Ask your barber to name the cut you are describing.',
        ],
      ],
    },
    {
      q: 'What does a line-up mean?',
      variants: [
        [
          'A set of hairline edges is a line-up.',
          'Ask for one if you want the outline of the cut defined.',
          'Say how defined you want the edges, from light to bold.',
        ],
        [
          'The outline of a cut is what a line-up describes.',
          'The outline covers the forehead, the temples and the edge around the ears.',
          'Show a photo to explain how much of the outline you want shaped.',
        ],
        [
          'The other names are shape-up and edge-up.',
          'The job is to define the edges of the hairline.',
          'Ask your barber which word to use, then repeat it.',
        ],
        [
          'If your hairline has lost its shape between visits, a line-up is the usual request.',
          'Say whether you want it with a cut or on its own.',
          'Ask how to keep the edges tidy at home.',
        ],
        [
          'The outline is separate from the length of the cut.',
          'Describe the shape of the hairline you want, such as straight or curved.',
          'Check the edges in the mirror at the end.',
        ],
        [
          'Start with the hairline, then the temples, then the neckline.',
          'Describe your wishes in that order, because the work follows it.',
          'Ask for a change before you stand up if an edge needs adjusting.',
        ],
      ],
    },
    {
      q: 'What does a guard number mean?',
      variants: [
        [
          'A guard is the attachment that sets how much hair is left after a pass.',
          'A big number means more length, and a small number means less.',
          'Say the length in plain words if you do not know the number.',
        ],
        [
          'The numbers on guards are a handy way to name a length.',
          'If you know yours, say it for the sides and the back.',
          'If you do not, point at a photo and ask your barber to name the guard.',
        ],
        [
          'If you show the same photo to different barbers, each may pick a different guard.',
          'Describe the cut you want, and ask your barber to choose the guard.',
          'Note the number afterwards, so you can ask for it next time.',
        ],
        [
          'The number is not the whole story, because the blend matters too.',
          'Ask your barber how the sides change from the bottom to the upper hair.',
          'Confirm the length before the cutting starts.',
        ],
        [
          'Say short, medium or long if the numbers confuse you.',
          'Bring a photo, and ask your barber to pick the guard that fits.',
          'Ask which guard was used, then write it down.',
        ],
        [
          'Think of a guard as a length setting.',
          'Choose one for the sides and one for the back, and say both.',
          'Ask for a different setting if the first pass is not what you pictured.',
        ],
      ],
    },
  ],
};

export default def;
