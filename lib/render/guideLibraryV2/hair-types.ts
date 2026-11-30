// V2 guide topic `hair-types`: straight, wavy, curly and coily hair and what each means for a cut.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  allow: [],
  titles: [
    'Hair types explained',
    'Straight, wavy, curly and coily hair',
    'What your hair type means for a cut',
    'Know your hair type before you sit down',
    'Choosing a cut for your hair type in {place}',
    'A plain guide to hair types at {shop}',
  ],
  blurbs: [
    'Read short descriptions of straight, wavy, curly and coily hair.',
    'Learn what your hair type means when you ask for a cut.',
    'See how straight, wavy, curly and coily hair each behave in the chair.',
    'Read how to describe your hair to a barber in {place}.',
    'Find out what to say about your hair before a visit to {shop}.',
    'Check which hair type sounds like yours and what to ask for.',
  ],
  descriptions: [
    'A plain guide to straight, wavy, curly and coily hair, and what each one means when you ask for a cut.',
    'Learn how to describe your hair type to a barber, and which questions to ask before the first cut.',
    'Read how straight, wavy, curly and coily hair each sit, move and grow out, with ideas for what to say in the chair.',
    'If you are not sure of your hair type, read short descriptions and plan a visit to {shop} in {place}.',
    'Hair type shapes how a cut falls. Read what to tell your barber about straight, wavy, curly or coily hair.',
    'Find your hair type, learn the words for it and plan a cut that works with it in {place}.',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'Hair comes in four broad types: straight, wavy, curly and coily.',
          'Most people sit somewhere between two of them, and that is completely normal.',
          'The type matters because it changes how a cut falls, how short the hair can go and how it looks as it grows out.',
          'Knowing which one sounds like yours makes it much easier to ask for what you want.',
        ],
        [
          'Two people can ask for the same cut and end up with different results.',
          'The reason is usually the hair type.',
          'Straight hair hangs down, wavy hair bends, curly hair springs into loops and coily hair forms tight coils.',
        ],
        [
          'Before you pick a style from a photo, look at the hair in the picture.',
          'If it is a different type from yours, the cut may sit differently on your head.',
          'Read the short descriptions below, then bring a photo of hair that looks like yours.',
        ],
        [
          'A barber reads your hair type in a few seconds, but it helps if you can say it too.',
          'Say whether the hair lies flat, bends, curls or coils, and whether that changes when it is wet or dry.',
          'That one detail guides the length, the tools and the shape.',
        ],
        [
          'Think of hair type as the starting point for every cut.',
          'It sets how much the hair shrinks up when dry, how well it holds a line and how long it takes to look different after a visit.',
          'The sections below describe each type in plain words, so you can find yours.',
        ],
        [
          'You do not need to know the technical names to get a good cut.',
          'You only need to say what your hair does when you leave it alone.',
          'If you want a quick way to put it, start with straight, wavy, curly or coily and add a few details.',
        ],
      ],
    },
    points: {
      h: 'The four types',
      variants: [
        [
          'Straight hair hangs without a bend, so it shows every line in a cut and tends to look flat if the length is uneven.',
          'Wavy hair has a loose bend that shows up more when it is a little longer.',
          'Curly hair forms loops or springs, and it looks shorter dry than it does wet.',
          'Coily hair forms tight coils or zigzags, and it can shrink up a lot when it dries.',
        ],
        [
          'Straight hair is the easiest to see mistakes in, because a crooked line has nowhere to hide.',
          'Wavy hair sits between straight and curly, so it can lie flat when short and bend when longer.',
          'Curly hair is usually cut dry or with the curl in mind, so the barber can see where it springs.',
          'Coily hair has a lot of natural shape, which makes it great for a clean line and crisp sides.',
        ],
        [
          'If your hair lies flat from root to end, you probably have straight hair.',
          'If it bends in loose waves, especially when it is long enough to show them, you probably have wavy hair.',
          'If it springs into loops, you have curly hair, and if it forms small tight coils, it is coily.',
          'Many people have a mix, with waves at the back and curls on top, and a barber will see that right away.',
        ],
        [
          'Short hair hides the type, so a buzz cut or a fade can look much the same on everyone.',
          'The difference shows when you leave the length on top.',
          'Straight hair falls, wavy hair lifts into a soft bend, curly hair bounces and coily hair stands up.',
          'Tell your barber how you want the top to behave, and ask how the hair will fall at that length.',
        ],
        [
          'Wet hair can fool you, because it hangs lower and straighter than it will when it dries.',
          'Curly and coily hair shrink the most, so a length that looks long wet can look short dry.',
          'Straight hair changes the least between wet and dry.',
          'Wavy hair falls in between, so ask your barber to check the length with the hair dry.',
        ],
        [
          'Each type has strengths a barber can use.',
          'Straight hair holds a clean line, and wavy hair gives a relaxed, natural shape.',
          'Curly hair gives body and movement on top, and coily hair holds a tight crop and clear edges.',
          'Pick the cut that suits what your hair already does, rather than a cut that fights it.',
        ],
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Read about {svc:haircut} to see what {shop} offers for a cut.',
          'Plan a few minutes at the start of the visit to talk about your hair.',
          'Read the {link:services} page if you want to see the full list before you go.',
        ],
        [
          'Find {shop} at {address} when you are ready to try a new cut.',
          'Bring a photo of hair that looks like yours.',
          'Say the type you think you have, and let your barber add to it.',
        ],
        [
          'Use {phone} if you want to ask a question about your hair before you come.',
          'Plan to describe how it looks wet and how it looks dry.',
          'Check the {link:hours} page to choose a time that is not rushed.',
        ],
        [
          'Visit the {link:location} page for how to find {shop} in {place}.',
          'Tell the barber what you do with your hair on a normal morning.',
          'That tells them more than any label.',
        ],
        [
          'The {link:contact} page lists the ways to get in touch with {shop}.',
          'Send a photo or ask a question before you arrive if you are unsure about a style.',
          'A short chat at the start of the visit is useful too.',
        ],
        [
          'Planning a cut in {place}, choose a time from the {link:hours} page that gives you room to talk.',
          'Ask what the hair will do once it is a little longer.',
          'Take notes on what your barber says, and use them at the next visit.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Your hair type is not a fixed label, and it can look different from one part of your head to another.',
          'Say what you see, and let your barber decide how to cut each part.',
          'A short chat before the clippers come out saves a lot of guessing.',
        ],
        [
          'Do not ask for a cut just because it looked good on someone else.',
          'Check that their hair is close to yours, then bring the photo.',
          'The same shape on a different type will look different.',
        ],
        [
          'If you are unsure of your type, describe what happens when you wake up.',
          'Ask yourself whether the hair lies flat, bends, curls or coils.',
          'That description is more useful than a name.',
        ],
        [
          'A good cut for your type often works with the way the hair already sits.',
          'Ask your barber what the hair wants to do, then decide how much of that you want.',
          'You can always work with the shape or against it, as long as you know which one you are choosing.',
        ],
        [
          'Hair can change over time, so what suited you a few years ago may not suit you now.',
          'Check the type again whenever you try a new length.',
          'A short chat at the start of each visit keeps things up to date.',
        ],
        [
          'Remember that hair behaves differently wet and dry.',
          'Show your barber how it looks when you style it at home.',
          'That is the version you will live with day to day.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know which hair type you have?',
      variants: [
        ['Look at your hair when it is dry and has not been styled.', 'Straight hair hangs flat, wavy hair bends in loose waves, curly hair forms loops and coily hair forms tight coils.', 'If it looks like a mix, say so.'],
        ['Check the hair a few hours after washing, when it has settled.', 'Notice whether it bends, loops or coils, and how it looks at the back compared with the front.', 'Describe that to your barber.'],
        ['Ask your barber.', 'A barber sees many heads of hair and can name the type in a moment.', 'You can also compare your hair with photos of each type.'],
        ['Look at the shape of one strand when it is a little longer.', 'A straight line means straight, a gentle wave means wavy and a spring means curly.', 'A tight zigzag or small coil means coily.'],
        ['Start with how the hair acts, not what it is called.', 'Ask whether it hangs, bends, springs or coils.', 'The answer is usually enough for a barber to plan the cut.'],
        ['Look at old photos of your hair at different lengths.', 'The type often shows when the hair is a little longer.', 'Bring one of those photos to your visit.'],
      ],
    },
    {
      q: 'Does hair type change what you should ask for?',
      variants: [
        ['Yes, because it changes how a cut falls.', 'A style that looks sharp on straight hair may sit softer on wavy hair.', 'Show a photo and say what you like about it.'],
        ['It changes the length you pick.', 'Curly and coily hair shrink as they dry, so you may want to ask for a little more length than you think.', 'Straight hair stays close to the length you see.'],
        ['It changes how the barber handles the cut.', 'Some types are cut with the curl in mind, and others are cut wet and checked dry.', 'Ask how your barber plans to work with yours.'],
        ['It changes how often the shape needs a refresh.', 'Straight hair shows a crooked line quickly, while curls hide small differences for longer.', 'Ask what to look for in the mirror.'],
        ['It changes which styles are easy to wear.', 'Pick one that works with the way your hair already moves.', 'That usually means less effort each morning.'],
        ['Yes, so say your type, even if you only guess.', 'Your barber can correct you, and that starts a useful chat.', 'Then ask how the cut will look as it grows out.'],
      ],
    },
    {
      q: 'Can hair be a mix of types?',
      variants: [
        ['Yes, and it is common.', 'The front can curl while the back waves, or the sides can lie flat while the top bends.', 'Tell your barber where you see the differences.'],
        ['Many people have a mix.', 'A good barber will look at each area and adjust the cut so the whole head works together.', 'Point out the spots that behave differently.'],
        ['It happens a lot, especially when the hair is a little longer.', 'The shape can change from one area to the next.', 'Say which part gives you trouble.'],
        ['Yes, and the mix can change as the length changes.', 'Ask your barber how a shorter or longer cut will show it.', 'That helps you decide what to keep.'],
        ['Absolutely, and it is nothing to worry about.', 'Describe the main type, then mention the exceptions.', 'Your barber will plan around them.'],
        ['Hair on one head often has more than one shape.', 'The crown, the sides and the back can each do their own thing.', 'A short check in the mirror shows it clearly.'],
      ],
    },
  ],
  svcGuides: ['haircut'],
};
export default def;
