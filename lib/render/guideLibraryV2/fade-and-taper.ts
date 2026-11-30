// V2 guide topic `fade-and-taper`: the difference between a fade and a taper, and how to ask for each.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Fade and taper explained',
    'Fade or taper in {place}',
    'A fade and a taper side by side',
    'How to ask for a fade or a taper',
    'Fade versus taper: a plain guide',
    'Choosing between a fade and a taper',
  ],
  blurbs: [
    'Learn the difference between a fade and a taper.',
    'Learn how to ask for a fade or a taper in {place}.',
    'Read how a fade and a taper differ before you visit {shop}.',
    'See which one to ask for when you want the sides short.',
    'Read what each cut does at the sides and the neckline.',
    'Pick between a fade and a taper with a few simple questions.',
  ],
  descriptions: [
    'Learn the difference between a fade and a taper, and what to say to your barber to get the one you want.',
    'Read how a fade and a taper differ at the sides and the neckline, then plan your visit to {shop} in {place}.',
    'A short guide to fades and tapers in {place}: how short they go, where they start and how to ask.',
    'Read what a fade and a taper each do before your next visit, so you know which one to ask for.',
    'Plan what to say about the sides and the neckline before a fade or a taper in {place}.',
    'See how a fade and a taper blend the hair, and which one suits a tidy everyday cut.',
  ],
  when: 'fade-or-taper',
  allow: ['fade', 'taper'],
  svcGuides: ['fade', 'taper'],
  blocks: {
    intro: {
      variants: [
        [
          'A fade and a taper both blend short hair into longer hair, and the main difference is how far down they go.',
          'A taper stays gentle and keeps some length at the sides and the neckline.',
          'A fade goes shorter, and the hair fades out to very little at the bottom.',
          'Once you know that, the request is much easier to put into words.',
        ],
        [
          'Say you want the sides short and your barber will probably ask one thing back, which is whether you want a fade or a taper.',
          'Both give a smooth change from short to long, so the choice comes down to how short you like the bottom edge.',
          'Look at the photo you saved, because it usually answers the question.',
        ],
        [
          'Picture the hair at your ears and your neckline.',
          'With a taper it gets a little shorter as it goes down, and with a fade it gets a lot shorter.',
          'That one detail is why a taper looks softer and a fade looks sharper.',
          'Plan which look you want before the trip to {shop} in {place}.',
        ],
        [
          'If you want a cut that still looks fine as it grows out, a taper is a calm place to start.',
          'If you want a strong contrast between the sides and the top, a fade is the usual pick.',
          'Neither is better than the other, and both are normal requests in any barbershop.',
        ],
        [
          'Barbers talk about a fade and a taper as two ways of blending, not two separate haircuts.',
          'You can ask for either one with a longer top, a shorter top, or a part.',
          'The blend is the part you are choosing, so describe it first and the rest follows.',
          'A good place to start is a photo and a quick word on how short the bottom should go.',
        ],
        [
          'Some people ask for a fade when they really want a taper, and the other way round.',
          'Check the two words against what you see in your photo, and use plain words if the photo is not clear.',
          'Say how short the sides get at the bottom and how fast the hair gets longer going up.',
          'Then your barber knows exactly what you have in mind.',
        ],
      ],
    },
    points: {
      h: 'Fade or taper: what to say',
      variants: [
        [
          'Say fade if you want the sides to go very short at the bottom.',
          'Say taper if you want the sides to stay a little longer and look softer.',
          'Name the spot where the short part should stop: above the ear, at the temple or higher.',
          'Tell your barber how much length to leave on top.',
        ],
        [
          'Show a photo and point to the sides, not just the top.',
          'Say whether the neckline should be rounded, square or blended into the back.',
          'Ask how the cut will look once it starts to grow out.',
          'Mention if you wear a cap or a helmet, because it changes what looks right.',
        ],
        [
          'Ask your barber to explain the difference in their own words.',
          'Ask which one suits the way your hair sits and the shape of your head.',
          'If you are unsure, start with a taper, because it is easier to go shorter next time than longer.',
          'Say so early if you want to see the sides before the final pass.',
        ],
        [
          'A low fade starts short low down at the ears and the neckline, and a high fade starts further up the head.',
          'A taper usually stays low, around the ears and the back of the neck.',
          'Say low, mid or high so your barber knows where the change should begin.',
          'A number one or two guard on the bottom is another way to say how short the sides go.',
        ],
        [
          'Keep the top in mind as well, because the sides and the top work together.',
          'A longer top looks stronger against a fade, and a taper suits a top you comb or part.',
          'Say how you style the top, and your barber can pick the right blend.',
          'Ask for the same blend on both sides, then check them in the mirror.',
        ],
        [
          'Use plain words for how short: barely there, close, or a little length left.',
          'Add the shape you want at the bottom, round or straight across.',
          'Speak up if the sides look shorter than you pictured, so the rest can stay a little longer.',
          'Ask for the cut by name next time so your barber can repeat it.',
        ],
      ],
    },
    steps: {
      h: 'How to ask for one',
      variants: [
        [
          'Look at your photo and decide whether the bottom of the sides is very short or a little longer.',
          'Tell your barber the word you picked: fade or taper.',
          'Say how high the short part should go.',
          'Describe the top, so the blend matches it.',
          'Check both sides and the back in the mirror before you leave the chair.',
        ],
        [
          'Sit down and show the photo.',
          'Point to the place where the short hair meets the longer hair.',
          'Say if you want that change to be soft or strong.',
          'Ask your barber to say the plan back to you.',
        ],
        [
          'Pick the length for the top first.',
          'Then choose how short the sides go at the bottom.',
          'Name the cut: a fade for a close finish, or a taper for a softer one.',
          'Look at the neckline when the cut is done, and ask for a change if it is not what you expected.',
        ],
        [
          'Start with a quick word on how you wear your hair most mornings.',
          'Say whether you want the change to start low, mid or high.',
          'Ask your barber what suits your head shape.',
          'Agree the plan before the clippers come out.',
          'Speak up if you want the edges left a little longer.',
        ],
        [
          'Describe the sides and the back in your own words.',
          'Add the word fade or taper, then say what you like about the photo.',
          'Watch the mirror as the blend takes shape.',
          'Say so if you want it a touch shorter, and the barber can adjust while the clippers are still out.',
        ],
        [
          'Before you go, save two photos: one from the side and one from the back.',
          'Show both, and say which part you like most.',
          'Ask for a taper if you want the soft option, or a fade if you want a bolder one.',
          'Finish by checking the hairline and the neckline.',
        ],
      ],
    },
    local: {
      h: 'Plan your visit',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Open the {svc:fade} page if you want that cut.',
          'Check the {link:hours} page before you set out.',
        ],
        [
          'Open the {svc:taper} page if a softer blend sounds right.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the trip to {shop} in {place} with a little time to spare.',
        ],
        [
          'Choose the cut first, then look at the {link:services} page.',
          'Use {phone} if you have a question about which one to pick.',
          'Plan the way there so the visit starts without a rush.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Look at the {link:hours} page before you choose a time.',
          'Bring your photo for the visit to {shop} in {place}.',
        ],
        [
          'Keep the {link:location} page handy for the way there.',
          'Open the {svc:fade} page before you decide how short to go.',
          'Think about the cut you want before you set out.',
        ],
        [
          'Have a look at the {link:services} page to see what you can ask for.',
          'Look for {shop} at {address}.',
          'Take a photo with you and a clear idea of the bottom edge.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'When in doubt, ask your barber to start longer and go shorter.',
          'A fade or a taper is easy to shorten but impossible to put back.',
          'Use the mirror and say what you see.',
        ],
        [
          'A photo of the cut you like is the quickest way to say which one you mean.',
          'Add a few words about the height and the neckline.',
          'Ask for the same cut next time if you are happy.',
        ],
        [
          'The words fade and taper can mean slightly different things to different people.',
          'Describe the look as well as the name, so nobody has to guess.',
          'Say how short you want the bottom of the sides.',
        ],
        [
          'Your hair will grow out unevenly, so the blend softens as the days go by.',
          'Plan the next visit when the shape starts to fade from the mirror.',
          'Mention how long it lasted when you sit down next time.',
        ],
        [
          'Treat the first visit as a test and make notes on what you liked.',
          'Next time, you can ask for a little shorter or a little longer.',
          'A barber can adjust the plan the moment you say what you think.',
        ],
        [
          'Say what you want in plain words and add the name of the cut.',
          'A taper is the gentle choice, and a fade is the bolder one.',
          'Check both sides before you stand up.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is the difference between a fade and a taper?',
      variants: [
        ['A taper keeps some length at the bottom of the sides and the neckline, so it looks soft.', 'A fade goes much shorter at the bottom, so the contrast with the top is stronger.', 'Both blend short hair into longer hair.'],
        ['The difference is how short the hair gets at the bottom.', 'A taper gets a little shorter as it goes down, and a fade gets a lot shorter.', 'Show a photo to make it clear.'],
        ['Think of a taper as a gentle slope and a fade as a steeper one.', 'The slope changes how sharp the cut looks.', 'Ask your barber to show you the difference in the mirror.'],
        ['A fade is shorter and bolder, and a taper is longer and calmer.', 'Both start at the sides and move up the head.', 'Pick the one that matches how short you like the sides.'],
        ['Most people choose by how the cut looks as it grows out.', 'A taper keeps a clean look for longer, while a fade shows a clear change once the hair gets longer.', 'Ask your barber what suits your hair.'],
        ['The names overlap a little, so describe the look as well.', 'Say how short the bottom goes and where the short part ends.', 'Then you will get the cut you picture.'],
      ],
    },
    {
      q: 'Which is easier to keep tidy, a fade or a taper?',
      variants: [
        ['A taper usually looks fine for longer, because the change is gentle.', 'A fade looks sharpest straight after the cut.', 'Plan the next visit when the shape starts to look soft.'],
        ['A fade shows the difference as soon as the hair starts to grow out.', 'A taper hides it better.', 'Ask your barber how often to come back for your style.'],
        ['It depends how short the sides are and how fast your hair grows.', 'Short sides show the shape fade more quickly.', 'Look in the mirror and decide when the cut no longer looks the way you like.'],
        ['Neither is hard, but a fade needs more regular visits to keep its sharp edge.', 'A taper gives you more room.', 'Say how often you plan to visit, and your barber can choose a blend to match.'],
        ['Think about how often you want to go back.', 'If you like to visit often, a fade is fine, and if you like a slower rhythm, a taper is easier.', 'Tell your barber which kind of person you are.'],
        ['The neckline and the area near the ears lose their clean look first.', 'That is true for both cuts.', 'A quick tidy there between visits can keep the shape for longer, if your barber agrees.'],
      ],
    },
    {
      q: 'Should you ask for a fade or a taper on your first visit?',
      variants: [
        ['If you are unsure, start with a taper.', 'It is easy to go shorter next time.', 'Tell your barber you want to see how it feels first.'],
        ['Ask your barber which one suits your hair and your head shape.', 'Then show a photo to check you are on the same page.', 'Say what you like about the photo.'],
        ['Choose the one that matches your photo.', 'If the photo has very short sides, say fade, and if the sides look softer, say taper.', 'Add a few words on the length.'],
        ['Think about how you wear your hair from one morning to the next.', 'If you wear a cap or a helmet, say so, because it affects how the sides sit.', 'Then pick the one that suits you.'],
        ['You can ask for both words in one sentence.', 'Say you want a soft blend, and ask whether a fade or a taper suits it.', 'Your barber can answer that straight away.'],
        ['A first visit is a good time for a question.', 'Ask what each cut would look like on you.', 'Pick the one that sounds right, and ask for a change at any point.'],
      ],
    },
  ],
};

export default def;
