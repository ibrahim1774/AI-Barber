// V2 guide topic `cold-weather-cuts`: cuts that suit cold weather, with no claim about any shop's town or climate.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Haircuts for cold weather',
    'Cold weather cuts to ask for in {place}',
    'Cuts that work with hats and collars',
    'Choosing a cut when the days get cold',
    'A cold weather haircut guide for {place}',
    'Cold weather cuts at {shop}',
  ],
  blurbs: [
    'Read which cuts work with hats, collars and cold days.',
    'See cold weather haircut ideas for {place}.',
    'Learn how to keep a cut tidy under a hat.',
    'Find a shape that stands up to a cap or a beanie and know what to say in the chair.',
    'Read what to ask for at {shop} when you want a cut that copes with cold days.',
    'Compare a few easy shapes for cold weather.',
  ],
  descriptions: [
    'Read which cuts work with hats, hoods and cold days, and how to ask for them.',
    'Cold weather haircut ideas for {place}: more length on top, a neat neckline and a shape that survives a hat.',
    'Learn how to ask for a cut at {shop} that holds up under a beanie or a cap.',
    'A short guide to cuts for cold weather, with plain words to use in the chair.',
    'Plan a cold weather cut in {place} and know what to say about the sides, the top and the back.',
    'Choose a shape that copes with hats and hoods and see how to describe it clearly.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'When the days turn cold, a hat becomes part of the daily routine.',
          'A good cold weather cut keeps its shape after a few hours under a beanie and recovers quickly when you take it off.',
          'Tell your barber that you wear a hat and describe the cut you want.',
        ],
        [
          'Some people like to leave more length on top when the weather cools.',
          'Others keep the sides short and let the top carry the style.',
          'Either way, the plan starts with how you like your hair and how you spend your days.',
        ],
        [
          'A high collar or a hood sits right where the neckline ends.',
          'A clean finish at the back of the neck matters, because hair that is too long there flips and bunches against a scarf or collar.',
          'Ask your barber how to finish the neckline for the clothes you wear.',
        ],
        [
          'Hats flatten the top, and wind tousles it.',
          'A cut with a little texture and some length tends to forgive that better than one that depends on a flat, even shape.',
          'Show a photo and talk it through with your barber at {shop} in {place}.',
        ],
        [
          'Cold weather is a good time for a cut that takes little effort.',
          'A medium length on top, a clean fade at the sides and a clean neckline can handle a hat, a hood and a rush.',
          'Describe how you plan to wear it and ask what suits your hair type.',
        ],
        [
          'Think about your morning first.',
          'If you pull on a hat and head out, you want a cut that looks fine when you take it off.',
          'Ask for a shape with some movement and enough length to restyle with your fingers.',
        ],
      ],
    },
    points: {
      h: 'Cuts and requests to consider',
      variants: [
        [
          'A textured crop keeps enough length on top to bounce back after a hat.',
          'A side part is easy to reset with a comb.',
          'A quiff or a pompadour needs more styling, so think about the time you have.',
          'A crew cut stays tidy under almost anything.',
        ],
        [
          'Ask your barber to leave a little extra length on top.',
          'Keep the sides tidy with a smooth taper.',
          'Mention the hat you wear, because the shape changes how the cut sits.',
          'Ask for a clean neckline that sits above your collar or scarf.',
        ],
        [
          'Think about how your hair behaves in cold, dry air.',
          'Fine hair often flies about, so ask for a shape with a little weight.',
          'Thick hair can feel bulky under a hat, so ask for the weight to be reduced.',
          'Ask your barber for advice that suits your hair type.',
        ],
        [
          'Choose a length you can reshape in a minute.',
          'A cut that dries quickly after a wash helps on cold mornings.',
          'Ask for a shape that looks tidy without much styling.',
          'Say if you wear a cap most days.',
        ],
        [
          'Take a photo of a cut you like and say what you want to keep.',
          'Point out the sides, the back and the top.',
          'Ask your barber how it will look after a hat.',
          'Plan the next visit before you leave.',
        ],
        [
          'Ask whether your barber would shape the ends around the ears so a hat sits comfortably.',
          'Ask for the back to be trimmed with a clean line so it does not bunch up on a collar or scarf.',
          'Keep the top at a length you like to style.',
          'Check the shape in the mirror before you leave.',
        ],
      ],
    },
    steps: {
      h: 'How to plan it',
      variants: [
        [
          'Think about how you dress on a cold day.',
          'Choose a style that works with a hat or a hood, and save a photo of it.',
          'Tell your barber about your routine and describe the sides, the back and the top.',
          'Check the cut in the mirror from every side.',
        ],
        [
          'Decide how much length you want on top.',
          'Decide how short you want the sides and the back.',
          'Say both clearly when you sit down.',
          'Ask how to restyle the cut after a hat.',
          'Plan the next visit before you leave the chair.',
        ],
        [
          'Look at the hats and caps you wear.',
          'Pick a length that sits well with them.',
          'Show a photo and describe the finish at the neckline.',
          'Ask for any change you want before you stand up.',
        ],
        [
          'Start with a photo of a cut you like.',
          'Say which parts you want kept and which you want shorter.',
          'Ask your barber how the cut will look as it grows out.',
          'Pick a time for the next visit.',
        ],
        [
          'Consider keeping a little more length than usual on top.',
          'Ask your barber to taper the sides smoothly.',
          'Look in the mirror as the cut takes shape.',
          'Speak up early if you want a change.',
        ],
        [
          'Decide how you will wear your hair on a cold day.',
          'Choose a style that works without much effort.',
          'Describe it to your barber in plain words, one part at a time.',
          'Ask which length is the easiest to manage with a hat.',
        ],
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'Check the {link:hours} page before you choose a time.',
          'Plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'Look at the {link:services} page to see the cuts you can ask for.',
          'Find the way to {shop} on the {link:location} page.',
          'Bring a photo of the cut you like, and bring your usual hat if you can.',
        ],
        [
          'Use {phone} if you want to ask a question before the visit.',
          'Look for {shop} at {address}.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'The {link:contact} page is the place to ask a question before you come in.',
          'Check the {link:hours} page, then pick a time that suits you.',
          'Think about the trip home too, since a hat will be going back on.',
        ],
        [
          'Plan the trip to {shop} with a little time to spare.',
          'Keep the {link:location} page handy for the way there.',
          'Mention your hat as soon as you sit down.',
        ],
        [
          'Look at the {link:hours} page and plan a visit that fits your week.',
          'Read about {svc:haircut} before you settle on a style.',
          'Ask your barber how long the cut will hold its shape.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Bring the hat you wear most.',
          'Your barber can check how the cut sits when it comes off.',
          'Ask for a shape that recovers quickly.',
        ],
        [
          'If you are not sure how short to go, keep a little extra length.',
          'It is easy to take more off at the next visit, and impossible to put it back.',
          'Say so if you want a gentle step.',
        ],
        [
          'Collars and hoods rub against the neckline.',
          'Ask your barber to give it a clean finish, so it does not bunch up.',
          'Check it in the mirror before you stand up.',
        ],
        [
          'Keep the cut simple and speak up in the chair.',
          'A photo helps, and so do a few plain words about the length.',
          'Ask for a change at any point if something is off.',
        ],
        [
          'Think about how you comb your hair after a hat.',
          'A comb or your fingers can bring the shape back in a minute.',
          'Ask your barber to show you how.',
        ],
        [
          'A longer cut is not a lazier one.',
          'Ask about texture on top and a clean line at the sides.',
          'Plan the next visit so the shape stays in order.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What kind of haircut suits cold weather?',
      variants: [
        ['A cut with a little length on top is a good start, because it bounces back after a hat.', 'Keep the sides tidy with a smooth taper.', 'Ask your barber what suits your hair type.'],
        ['Look for a shape that is easy to reset with a comb.', 'A textured crop, a side part and a crew cut are all easy to manage.', 'Pick the one that matches the length you like.'],
        ['Think about how you spend your days.', 'If you wear a hat a lot, a shape with a bit of movement is easiest.', 'Tell your barber what a normal day looks like.'],
        ['There is no one cut for everyone.', 'A good cold weather cut is one that feels comfortable and suits your hair.', 'Show a photo and describe the length.'],
        ['Start with what bothers you on a cold day, such as a collar rubbing the back of your neck.', 'Ask your barber to give the neckline a clean shape for that.', 'Check the cut in the mirror before you leave.'],
        ['Ask for a cut that dries quickly and sits well on its own.', 'Cold mornings are easier with a shape that needs little effort.', 'Say how much time you want to spend styling it.'],
      ],
    },
    {
      q: 'How do you keep a cut tidy under a hat?',
      variants: [
        ['Take the hat off and reshape the top with a comb or your fingers.', 'A cut with some texture bounces back more easily.', 'Ask your barber to show you a quick way.'],
        ['Choose a length that does not rely on a flat, even shape.', 'Hats press the top down, and texture hides the marks.', 'Ask for a cut that holds up.'],
        ['Let your hair dry fully before you put a hat on.', 'Damp hair takes the shape of the hat and keeps it.', 'A short rest after you take it off helps too.'],
        ['Mention the type of hat you wear, whether it is a beanie, a cap or something else.', 'A barber can plan the sides and the neckline around it.', 'Ask for a finish that sits well with it.'],
        ['Bring the hat to your visit if you can.', 'Your barber can see how the cut looks with it on and off.', 'Ask for any adjustment before you stand up.'],
        ['Keep the cut simple.', 'Complicated shapes show the dents from a hat more.', 'A barber can tell you which style suits your hair.'],
      ],
    },
    {
      q: 'Should you keep more length on top in cold weather?',
      variants: [
        ['It is a matter of taste.', 'Some people like extra length because it bounces back after a hat.', 'Others prefer a shorter cut that needs no effort.'],
        ['A little extra length gives you more ways to style the cut.', 'It also gives you room to change your mind.', 'Ask your barber how much suits your hair.'],
        ['Think about the time you have each morning.', 'More length usually takes a little more effort.', 'Say how much time you want to spend, and ask for a shape to match.'],
        ['Hair on top is the part a hat presses down.', 'A bit of length and some texture recover better than a very short flat top.', 'Ask your barber to compare the two for your hair.'],
        ['If you like short hair all year, keep it short.', 'A clean neckline and clean sides do most of the work.', 'Ask for a little texture on top if you want some movement.'],
        ['Talk it through with your barber.', 'They can see how your hair sits and tell you what works.', 'Show a photo and describe the finish.'],
      ],
    },
  ],
};

export default def;
