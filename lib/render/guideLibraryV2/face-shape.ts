// V2 guide topic `face-shape`: general ideas for matching a cut to a face shape. Advice only, no promises.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  allow: [],
  titles: [
    'Choosing a style for your face shape',
    'Face shapes and haircuts',
    'Oval, round, square and heart face shapes',
    'How to pick a cut that suits your face',
    'Face shape ideas before your visit to {shop}',
    'Matching a haircut to your face in {place}',
  ],
  blurbs: [
    'Read general ideas for matching a style to your face.',
    'Learn how oval, round, square and heart shapes change the way a cut sits.',
    'See what to look at in the mirror before you choose a cut.',
    'Read how to talk about your face shape with a barber in {place}.',
    'Plan a cut that works with your face before you visit {shop}.',
    'Find simple ideas for the top, the sides and the length.',
  ],
  descriptions: [
    'General ideas for matching a haircut to your face shape, with plain advice on the top, the sides and the length.',
    'Read how oval, round, square and heart face shapes can guide the cut you ask for, and what to say to your barber.',
    'A short guide to face shapes: how to spot yours, what each one suggests and why a photo and a chat matter most.',
    'Choosing a cut in {place}, read what to look at in the mirror and what to ask before visiting {shop}.',
    'Use face shape as a starting point, not a rule. Read ideas for sides, top and length you can take to the chair.',
    'Learn the common face shapes and how a haircut can balance them, then talk it through with your barber.',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'Face shape is one thing a barber looks at when planning a cut.',
          'The common shapes are oval, round, square, heart and long, and most faces are a mix.',
          'The idea is simple: a cut can add height, width or softness to balance what you already have.',
          'Treat it as a starting point and not a rule.',
        ],
        [
          'Stand in front of a mirror with your hair pushed back.',
          'Look at the forehead, the cheeks and the jaw, and see which is widest.',
          'That one check tells you most of what you need to start a chat about your cut.',
        ],
        [
          'There is no wrong face shape, and there is no single right cut for each one.',
          'What a barber does is use the top, the sides and the length to shape the overall outline.',
          'Read the ideas below, then compare them with a photo you like.',
        ],
        [
          'Many people choose a cut by copying a photo and then wonder why it looks different on them.',
          'Often the reason is the shape of the face.',
          'A quick look at yours helps you pick a photo that suits your outline.',
        ],
        [
          'Think about how you want your haircut to frame your face.',
          'Maybe you want more height on top, or less width at the sides, or a softer line around the forehead.',
          'Face shape ideas help you put that into words for your barber.',
        ],
        [
          'Face shape guides are a tool, so use them for ideas and not for rules.',
          'Your barber also looks at your hair type, your hairline and how you style it.',
          'Start with the shapes below, and let the chat in the chair fill in the rest.',
        ],
      ],
    },
    points: {
      h: 'Ideas by face shape',
      variants: [
        [
          'An oval face is balanced, so most cuts sit well, and you can choose by what you like.',
          'A round face is about as wide as it is long, and extra height on top with tidy sides adds a longer line.',
          'A square face has a strong jaw, and a softer top can balance it, or you can lean into the strength with a sharp cut.',
          'A heart-shaped face is wider at the forehead, and a little length or fullness at the sides can balance it.',
        ],
        [
          'Round faces often suit shorter sides with some volume on top, because that adds height.',
          'Square faces often suit a textured top that softens the corners, or a short, neat cut that shows the jaw.',
          'Long faces often suit a cut that keeps the height on top moderate and adds width at the sides.',
          'Ask your barber how the sides and the top will work together on your face.',
        ],
        [
          'Look at the widest part of your face first.',
          'If it is the forehead, you may have a heart shape, and if it is the cheeks, you may have a round or diamond shape.',
          'If the forehead, cheeks and jaw are about the same width, you may have a square or oblong shape.',
          'None of these tells you what to do, but each gives you a place to start the conversation.',
        ],
        [
          'A fringe can shorten a long face by covering part of the forehead.',
          'Height on top can lengthen a round face, and a flatter top can shorten a long one.',
          'Keeping the sides close, with a taper or a fade, can slim a wide area, while leaving them fuller can add width where you want it.',
          'Mention which of these you want, and ask your barber what is realistic for your hair.',
        ],
        [
          'Use a photo of someone whose face is close to yours in shape.',
          'Pay attention to the line near the ears and the neck, because that shows how the sides frame the face.',
          'Check the height on top and see whether you like how it balances the jaw.',
          'Show your barber the photo and say which part you like.',
        ],
        [
          'Short sides draw the eye up, so they work well when you want a longer-looking face.',
          'Fuller sides add width, which can help if you want to soften a narrow face.',
          'A side part can break up a very symmetrical face, and a center part can balance a face that looks uneven.',
          'Ask your barber to hold the hair against the side of your face and describe what they see.',
        ],
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Visit the {link:location} page to plan the trip to {shop}.',
          'Bring a photo or two of cuts you like, ideally on a face shaped like yours.',
          'Plan a minute at the start for a mirror check with your barber.',
        ],
        [
          'Read about {svc:haircut} to see what {shop} offers before you go.',
          'Ask your barber how the sides and top will frame your face.',
          'Take a photo of the finished cut, so you can compare it with the plan.',
        ],
        [
          'Find {shop} at {address} when you are ready.',
          'Say which part of your face you want the cut to balance.',
          'Then ask for the length that suits it.',
        ],
        [
          'Choose a time from the {link:hours} page that leaves room to talk.',
          'A face shape chat takes a minute or two at most.',
          'Do it before the clippers come out.',
        ],
        [
          'Use {phone} if you want to ask a question before you come to {place}.',
          'Describe your face shape if you know it, or just say what you want to change.',
          'Bring a photo in any case.',
        ],
        [
          'The {link:services} page shows what is on offer at {shop}.',
          'Pick the cut that is closest to the one you have in mind.',
          'Tell your barber what you like about your face, and ask how the cut can work with it.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'No face shape rule beats what you like.',
          'If a cut feels right on you, that matters more than any chart.',
          'Use the ideas as a conversation starter, then trust your own taste.',
        ],
        [
          'Hair type and hairline matter as much as face shape.',
          'A cut that suits a round face may sit differently on curly hair than on straight hair.',
          'Tell your barber about all three, and let them work out the rest.',
        ],
        [
          'Most faces are a mix, so do not worry if you cannot pick one shape.',
          'Describe which parts are wider or narrower, and your barber will take it from there.',
          'That is more useful than any label.',
        ],
        [
          'A cut that looks good in a photo may not sit on your head in the same way.',
          'Ask your barber how it would work on you before you decide.',
          'It is a reasonable question, and a good barber will give an honest answer.',
        ],
        [
          'Glasses or a high forehead both change how a cut frames the face.',
          'Mention anything you wear or do every day.',
          'The cut should work with the real you, not an average face.',
        ],
        [
          'You can try an idea and change it next time.',
          'Hair grows out, so a cut that is not quite right will soften and you can adjust it.',
          'Say what worked and what did not, and tell your barber at the next visit.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you find your face shape?',
      variants: [
        ['Push your hair back and look in a mirror.', 'Compare the width of your forehead, cheeks and jaw, and see which one stands out.', 'Then compare the width to the length of your face.'],
        ['Take a photo straight on, with your hair pulled back.', 'Look at where your face is widest and how the jaw curves.', 'Most people see a clear match with one or two shapes.'],
        ['Ask your barber to take a look.', 'They see many faces and can often name the shape in a moment.', 'Ask what they would change or keep with the cut.'],
        ['Trace the outline of your face in the mirror with a finger.', 'A round curve, a square corner or a pointed chin shows up quickly.', 'Do not worry if it lands between two shapes.'],
        ['Look at the jaw and the forehead side by side.', 'A wide forehead and narrow chin suggest a heart shape, and a strong jaw suggests a square one.', 'An even, gentle curve suggests an oval.'],
        ['Start with what you notice first about your face.', 'That is usually the widest or longest part.', 'Tell your barber, and they can suggest a shape that fits.'],
      ],
    },
    {
      q: 'Should face shape decide your haircut?',
      variants: [
        ['No, it is only one of several things to think about.', 'Your hair type, hairline and daily habits matter just as much.', 'Use the shape as a guide, then pick a cut you like.'],
        ['It helps, but it should not decide for you.', 'If you love a style, there is usually a way to adjust it to your face.', 'Ask your barber how.'],
        ['Think of it as a starting point.', 'It gives you a few ideas for the top, sides and length.', 'Your taste and your barber then do the rest.'],
        ['Only if you want it to.', 'Some people like a cut that balances the face, and others prefer one that stands out.', 'Both are fine choices.'],
        ['It can help you rule things in or out.', 'If a cut keeps looking odd on you, the face shape may be part of the reason.', 'A barber can tell you what to change.'],
        ['Use it for ideas, not rules.', 'A cut that suits your daily routine and your hair is likely to work better than one chosen by chart alone.', 'Take both into account.'],
      ],
    },
    {
      q: 'What should you say to a barber about your face?',
      variants: [
        ['Say what you want to change or keep.', 'For example, you might want more height on top, or sides that look less wide.', 'A photo helps you show what you mean.'],
        ['Mention anything you notice, such as a high forehead or a strong jaw.', 'Then ask how the cut can work with it.', 'Your barber will often add ideas you have not thought of.'],
        ['Point to the part of the cut you like in a photo.', 'It might be the sides, the top or the line around the ears.', 'Then ask whether it will sit the same way on you.'],
        ['Start with one clear goal.', 'It might be a longer look, a softer look or a sharper look.', 'Your barber can build the cut around that goal.'],
        ['Ask what the cut will do for the shape of your face.', 'A barber can explain how the sides and the top frame it.', 'That helps you choose the length with confidence.'],
        ['Say how you feel about your current cut.', 'Tell your barber what you like and what bothers you.', 'That gives them more to work with than a face shape label.'],
      ],
    },
  ],
  svcGuides: ['haircut'],
};
export default def;
