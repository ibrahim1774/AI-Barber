// V2 guide topic `styles-by-hair-type`: which kinds of cut suit straight, wavy, curly and coily hair. Advice only, no promise of a result.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Styles for your hair type',
    'Choosing a cut by hair type in {place}',
    'Which cuts suit straight, wavy, curly and coily hair',
    'Hair type and haircut ideas',
    'Picking a style for the hair you have',
    'A hair type style guide for {place}',
  ],
  blurbs: [
    'Learn which kinds of cut suit straight, wavy, curly and coily hair.',
    'Match a cut to your hair type before a visit in {place}.',
    'See how straight, wavy, curly and coily hair each behave in a cut.',
    'Read what to ask for at {shop} when you know your hair type.',
    'Pick a style that works with the way your hair already moves.',
    'Read a plain guide to cuts and hair types.',
  ],
  descriptions: [
    'Learn which kinds of cut suit straight, wavy, curly and coily hair, and what to say to your barber.',
    'Match a cut to your hair type before a visit to {shop} in {place}.',
    'See how straight, wavy, curly and coily hair behave in a cut and what to ask for.',
    'A plain guide to choosing a style that works with your own hair type.',
    'Read what to ask for at {shop} in {place} when you know your hair type.',
    'Pick a style that works with the way your hair already moves.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'The same cut can look quite different on two heads, and hair type is a big reason.',
          'Straight, wavy, curly and coily hair each fall, lift and spring back in their own way.',
          'Pick a style that works with that movement and the cut will be easier to live with.',
        ],
        [
          'Start with what your hair does on its own, before you pick a style.',
          'Maybe it falls flat, bends into waves, forms curls or coils tightly.',
          'The answer points you to cuts that work with the hair you have instead of against it.',
        ],
        [
          'A photo of a style is only half the story, because the hair in the photo might behave differently from yours.',
          'This page walks through four hair types and the cuts that tend to suit each one.',
          'Use it to talk with your barber at {shop} in {place}.',
        ],
        [
          'Hair type shapes how a cut sits, how it grows out and how much work it takes each morning.',
          'Knowing yours makes it easier to ask for a style that fits.',
          'Read the ideas below, and keep the ones that match your hair.',
          'Your barber can confirm what works once they see it in person.',
        ],
        [
          'Good cuts start from the hair you have.',
          'Straight hair shows every line of a cut, wavy hair adds movement, curly hair adds spring and coily hair adds shape and volume.',
          'Think of your hair type as a helper, and choose a style that lets it do its job.',
        ],
        [
          'If a style looked right in a photo but flat in the chair, hair type is the likely reason.',
          'It helps to know whether your hair is straight, wavy, curly or coily before you choose.',
          'Read the sections below and bring your questions to your next visit.',
        ],
      ],
    },
    points: {
      h: 'Cuts for each hair type',
      variants: [
        [
          'Straight hair holds sharp lines well, so clean shapes like a crew cut, a side part or a slick back suit it.',
          'Wavy hair has natural movement, so a textured crop or a quiff lets the waves show.',
          'Curly hair has spring, so a little length on top keeps the curls from looking flat.',
          'Coily hair has plenty of shape and volume, so a rounded top with shaped sides is a popular choice.',
        ],
        [
          'Straight hair shows every line in a cut, so tell your barber if you want a clean edge.',
          'A taper on the sides and a longer top often suit straight hair, because the contrast is easy to see.',
          'Straight hair can fall flat when it gets too long, so ask where the length should stop.',
          'A fringe on straight hair lies smooth, so say how far down you want it.',
        ],
        [
          'Wavy hair tends to show off its shape with some length, because the waves need room to form.',
          'Cut too short and the waves can disappear, so ask your barber how much length to leave.',
          'A textured top with shorter sides keeps wavy hair easy to manage.',
          'Wavy hair can look different from a dry day to a damp one, so ask for a cut that works either way.',
        ],
        [
          'Curly hair springs up when it is cut, so it sits shorter than it looks when pulled straight.',
          'Ask your barber to cut curls with that spring in mind.',
          'Sides that are cut short and shaped give curly hair a clean edge.',
          'Leave some length on top if you like the curls, or go shorter for something low-maintenance.',
        ],
        [
          'Coily hair has a lot of shape, so many people choose a defined top with a clean edge around it.',
          'A line-up around the forehead and the temples frames a coily cut.',
          'Ask for the length on top to be shaped evenly, so the outline looks round and balanced.',
          'Coily hair keeps its shape well, so a regular visit helps hold the outline.',
        ],
        [
          'If you are not sure of your hair type, show your barber how it looks when it dries naturally.',
          'Say what you do with it each morning, and what you wish it did differently.',
          'Ask which cut suits that hair, and why.',
          'Ask what to say next time so the cut comes out the same.',
        ],
      ],
    },
    steps: {
      h: 'How to choose',
      variants: [
        [
          'Look at your hair when it dries without any styling, and decide whether it is straight, wavy, curly or coily.',
          'Find a photo of a cut on hair that looks like yours.',
          'Show the photo and say which part you like.',
          'Ask your barber what to change for your hair.',
        ],
        [
          'Think about how much time you want to spend on your hair each day.',
          'Pick a style from this page that works with your hair type and that time.',
          'Tell your barber the length you want on the sides and on top.',
          'Look at the cut in the mirror from every side and ask for any small change.',
        ],
        [
          'Decide whether you want to show off your hair type or smooth it down.',
          'Say that plainly, because it changes how your barber cuts the top.',
          'Ask how long the cut will take to look settled.',
          'Ask how to describe the cut next time.',
        ],
        [
          'Start with the sides and decide how short they should be.',
          'Choose the top next, keeping your hair type in mind.',
          'Pick the finish at the neckline and around the ears.',
          'Say all three in that order when you sit down.',
          'Check the result before you stand up.',
        ],
        [
          'Write down what you like about your current cut and what you do not.',
          'Add how your hair behaves on a humid or a dry day.',
          'Bring the note and a photo to the chair.',
          'Ask your barber to explain what will stay the same and what will change.',
        ],
        [
          'Look at the {link:services} page to see the cuts you can ask for.',
          'Choose the one closest to the style you have in mind.',
          'Describe your hair type and how it sits.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look at the {link:services} page to see the cuts you can ask for.',
          'Plan the trip to {shop} in {place} before the visit.',
          'Bring a photo of a cut on hair like yours.',
        ],
        [
          'Read about {svc:taper} on its own page if you want shaped sides.',
          'Check the {link:hours} page before you choose a time.',
          'Say what your hair type is when you sit down.',
        ],
        [
          'Find {shop} at {address} when you are ready for a new cut.',
          'Tell your barber how your hair behaves on its own.',
          'Ask any question about the cut before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about your hair type before the visit.',
          'Look at the {link:location} page for the way to {shop}.',
          'Show a photo when you arrive.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read about {svc:fade} on its own page if you want short sides.',
          'Think about your hair type before you set out.',
        ],
        [
          'Look at the {link:hours} page, then plan a visit to {shop} in {place}.',
          'Bring a photo and a few words about how your hair sits.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Hair type is a guide, not a rule, and most people have a mix.',
          'Say how your hair behaves, and let your barber adjust the plan.',
          'Ask which cuts suit it before you decide.',
        ],
        [
          'Tell your barber if your hair changes with the weather.',
          'Many people find waves and curls look different on a damp day.',
          'Ask for a cut that works in both.',
        ],
        [
          'Show a photo of hair like yours, not only of the style.',
          'Hair that behaves differently from the photo will change the final look.',
          'Ask your barber what to expect.',
        ],
        [
          'If you want to keep your natural shape, say so at the start.',
          'If you want it smoother or shorter, say that too.',
          'Either way, the plan is easier when you say it early.',
        ],
        [
          'Give a new cut a few days to settle before you decide how you feel.',
          'Hair often looks different once it has been washed and dried at home.',
          'Ask your barber how to style it the same way.',
        ],
        [
          'A good cut for your hair type should be easy to repeat.',
          'Ask your barber to note the length and the shape.',
          'Next time, use the same words to get the same cut.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know your hair type?',
      variants: [
        ['Look at your hair when it dries naturally, without any styling.', 'Straight hair falls flat, wavy hair bends in loose shapes, curly hair forms spirals and coily hair forms tight coils.', 'Your barber can tell you what they see.'],
        ['Watch how your hair behaves after it dries on its own.', 'The shape it takes is the biggest clue.', 'Describe it to your barber and ask for an opinion.'],
        ['Most people have a mix, so do not worry about an exact label.', 'Say how your hair looks and feels, and what it does when it grows out.', 'That is enough for a barber to plan a cut.'],
        ['Check how your hair sits at the back and at the front, because they can differ.', 'Take a photo of it in natural light.', 'Show the photo to your barber and ask what they notice.'],
        ['Start with the question of whether your hair holds a bend or hangs straight.', 'Then check if the bends stay loose or tighten into spirals or coils.', 'Share that with your barber when you sit down.'],
        ['Ask your barber, who sees many hair types.', 'A quick look and touch usually gives them the answer.', 'Ask what that means for the cut you want.'],
      ],
    },
    {
      q: 'Should you cut curly hair short or long?',
      variants: [
        ['Either can work, so it comes down to the look you want.', 'Longer curls show more shape, and shorter curls take less work.', 'Ask your barber how the length will sit on your hair.'],
        ['Think about how much spring your hair has, because curls pull up when they are cut.', 'Leave a little extra length if you want a particular size.', 'Ask your barber to cut with that spring in mind.'],
        ['A medium length on top often keeps curls in shape without much effort.', 'Shorter sides give the outline a clean line.', 'Say which one sounds like you.'],
        ['Short curly hair is easy to manage and quick to dry.', 'Long curly hair gives more options but needs more attention.', 'Pick the one that matches your routine.'],
        ['Start a little longer if you are unsure, and go shorter later.', 'A barber cannot put length back once it is cut.', 'Say that you want to be careful.'],
        ['Look at photos of curls at the length you like.', 'Show them to your barber and say what you like about each.', 'Ask how your own curls will compare.'],
      ],
    },
    {
      q: 'Can straight hair look textured?',
      variants: [
        ['Yes, a barber can add texture with cutting techniques on the top.', 'A textured crop is a common style for straight hair.', 'Show a photo and say how much movement you want.'],
        ['A barber can cut the top in short, uneven layers to create movement.', 'It will not behave exactly like wavy hair, but it adds shape.', 'Ask what is realistic for your hair.'],
        ['Texture comes from how the top is cut and how you dry it.', 'A little time with a dryer and your fingers helps.', 'Ask your barber to show you how.'],
        ['Straight hair can fall flat, so a textured cut gives it a break from that.', 'Tell your barber if flat is what you want to avoid.', 'Ask for a cut with movement on top.'],
        ['Look for photos of textured cuts on straight hair.', 'Pick the one closest to your own hair.', 'Ask your barber how it will sit once you style it at home.'],
        ['A short, choppy top is a common way to add texture.', 'Longer hair can also be cut with layers.', 'Ask which one suits the length you have.'],
      ],
    },
  ],
};

export default def;
