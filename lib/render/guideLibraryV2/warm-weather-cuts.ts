// V2 guide topic `warm-weather-cuts`: cuts that suit hot weather, with no claim about any shop's town or climate.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Haircuts for warm weather',
    'Warm weather cuts to ask for in {place}',
    'Shorter cuts for hot days',
    'Choosing a cut when the days get warm',
    'A warm weather haircut guide for {place}',
    'Warm weather cuts at {shop}',
  ],
  blurbs: [
    'Read which cuts suit hot, sticky days and how to ask for them.',
    'See warm weather haircut ideas for {place}.',
    'Learn how shorter sides and a lighter top make hot days easier.',
    'Find a low-fuss cut for warm weather and know what to say in the chair.',
    'Read what to ask for at {shop} when you want a lighter cut.',
    'Compare a few easy shapes for warm days.',
  ],
  descriptions: [
    'Read which cuts suit hot, sticky days and how to ask for them in the chair.',
    'Warm weather haircut ideas for {place}: shorter sides, a lighter top and a neat neckline.',
    'Learn how to ask for a lighter cut at {shop} when the days get warm.',
    'A short guide to cuts that are easy to wear in warm weather, with plain words to use.',
    'Plan a lighter cut in {place} and know what to say about the sides, the top and the back.',
    'Choose an easy warm weather cut and see how to describe it clearly.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'When the days get warm, a lot of people want less hair on their head.',
          'The usual answer is shorter sides and back, with enough length left on top to style.',
          'Tell your barber that the cut is for warm weather and describe how short you want to go.',
        ],
        [
          'A warm weather cut is not a single style.',
          'It is any cut that feels light, dries fast and takes little time to fix in the morning.',
          'Think about how you spend your days, then pick a length that suits them.',
        ],
        [
          'Hot, sticky days make long hair feel heavy, especially around the neck and the ears.',
          'Cutting the sides and the back shorter lets air in, and leaving some length on top keeps your options open.',
          'Say how much you want off and your barber can plan the blend from there.',
        ],
        [
          'Before you ask for a big chop, think about how short you actually like your hair.',
          'A small change, such as tighter sides or a lighter top, can make a warm day more comfortable without a big shift.',
          'Show a photo if you can, and say what you want to keep.',
        ],
        [
          'Warm weather is a good time to try something shorter.',
          'A crew cut, a buzz cut or a short textured crop are easy to wear and easy to manage.',
          'Visit {shop} in {place} with an idea of the length, and ask what suits the shape of your head.',
        ],
        [
          'If you spend the day outdoors, plan a cut that keeps a clean line through wind, sun and a hat.',
          'Shorter lengths tend to hold their shape with less effort.',
          'Tell your barber how you spend your time, and the cut can be planned around it.',
        ],
      ],
    },
    points: {
      h: 'Cuts and requests to consider',
      variants: [
        [
          'A buzz cut is the shortest, lightest option and needs almost no styling.',
          'A crew cut keeps a little length on top with very short sides.',
          'A short textured crop leaves enough on top to style and stays light.',
          'A shorter side part keeps a clean shape without a lot of weight.',
        ],
        [
          'Ask for shorter sides and back, and say how short you want them.',
          'Keep the length on top if you like to style it, and ask for it to be lightened.',
          'Mention the neckline, since a clean line looks good even when the hair grows out.',
          'Check the shape in the mirror before you leave.',
        ],
        [
          'Think about how your hair behaves in humid weather.',
          'Curly or wavy hair often puffs up, so ask for a shape that works with that.',
          'Straight hair can feel flat and limp, so ask for a little texture on top.',
          'Ask your barber for advice that suits your hair type.',
        ],
        [
          'Choose a length you can manage on a busy morning.',
          'A cut that dries quickly after a wash saves time.',
          'Ask for a shape that looks tidy without styling.',
          'Say if you wear a cap, because it changes where the hair sits.',
        ],
        [
          'Take a photo of a short cut you like.',
          'Point out the sides, the back and the top, and say which parts you want shorter.',
          'Ask your barber how it will look as it grows out.',
          'Plan the next visit before you leave.',
        ],
        [
          'Ask for a gradual fade rather than a sharp step if you want a softer look.',
          'Ask for a sharper step if you like a bold outline.',
          'Tell your barber how often you want to visit, and ask for a cut that fits that rhythm.',
          'Keep a little length on top if you are unsure.',
        ],
      ],
    },
    steps: {
      h: 'How to plan it',
      variants: [
        [
          'Think about how short you are willing to go.',
          'Choose a style that fits that length, and save a photo of it.',
          'Tell your barber it is a warm weather cut and describe the sides, the back and the top.',
          'Check the cut in the mirror from every side.',
        ],
        [
          'Decide what you want to keep, such as the length on top.',
          'Decide what you want shorter, such as the sides and the back.',
          'Say both clearly when you sit down.',
          'Ask how to style the cut on a quick morning.',
          'Plan the next visit before you leave the chair.',
        ],
        [
          'Look at how you spend your days outdoors.',
          'Pick a length that stays tidy through all of it.',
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
          'Consider a small step first, such as slightly shorter sides.',
          'Ask your barber to take it a little further if you like it.',
          'Look in the mirror as the cut takes shape.',
          'Speak up early if you want a change.',
        ],
        [
          'Decide how you will wear your hair on a hot day.',
          'Choose a style that works without effort.',
          'Describe it to your barber in plain words, one part at a time.',
          'Ask which length is the easiest to manage.',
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
          'Bring a photo of the cut you like.',
        ],
        [
          'Use {phone} if you want to ask a question before the visit.',
          'Look for {shop} at {address}.',
          'Choose the length first, then plan the trip.',
        ],
        [
          'The {link:contact} page is the place to ask a question before you come in.',
          'Check the {link:hours} page, then pick a time that suits you.',
          'Think about the trip home too, since a short cut feels different in the wind.',
        ],
        [
          'Plan the trip to {shop} with a little time to spare.',
          'Keep the {link:location} page handy for the way there.',
          'Say that the cut is for warm weather as soon as you sit down.',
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
          'Shorter hair needs a visit more often to keep its shape.',
          'Ask your barber how often that is for your style.',
          'Plan the next visit before you leave.',
        ],
        [
          'If you are not sure how short to go, start with a small change.',
          'It is easy to take more off at the next visit, and impossible to put it back.',
          'Say so if you want a gentle step.',
        ],
        [
          'A cap or a hat flattens the top, so plan the length with that in mind.',
          'Tell your barber if you wear one most days.',
          'Ask for a shape that recovers when you take it off.',
        ],
        [
          'Keep the cut simple and speak up in the chair.',
          'A photo helps, and so do a few plain words about the length.',
          'Ask for a change at any point if something is off.',
        ],
        [
          'Think about the finish at the neckline.',
          'A clean edge keeps a short cut looking sharp as it grows out.',
          'Ask your barber how to keep it tidy between visits.',
        ],
        [
          'A lighter cut does not have to be a boring one.',
          'Ask about texture on top, and about a taper for a clean line at the sides.',
          'Check the cut in the mirror before you stand up.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What kind of haircut suits warm weather?',
      variants: [
        ['A shorter cut with tighter sides and back is the usual choice.', 'Keep some length on top if you like to style it.', 'Ask your barber what suits your hair type.'],
        ['Look for a cut that feels light and needs little styling.', 'A crew cut, a buzz cut and a short crop are all easy to manage.', 'Pick the one that matches the length you like.'],
        ['Think about how you spend your days.', 'If you are outdoors a lot, a shorter shape that stays tidy is easiest.', 'Tell your barber what a normal day looks like.'],
        ['There is no one cut for everyone.', 'A good cut for warm weather is one that feels comfortable and suits your hair.', 'Show a photo and describe the length.'],
        ['Start with what bothers you on a hot day, such as hair on your neck or around your ears.', 'Ask your barber to shorten those areas first.', 'Check the shape in the mirror before you leave.'],
        ['Ask for a shape that is easy to wash and dry.', 'Fast mornings are easier with a cut that sits well on its own.', 'Say how much time you want to spend styling it.'],
      ],
    },
    {
      q: 'How short should you go for warm weather?',
      variants: [
        ['Go as short as you are happy with, and no shorter.', 'If you are not sure, start with a small change.', 'It is easy to take more off at the next visit.'],
        ['Think about how your hair looks at different lengths.', 'Show your barber a photo, and ask how it will suit your hair.', 'Check the length in the mirror as the cut goes on.'],
        ['The sides and the back are the parts that matter most for comfort.', 'Take those shorter and keep the top at a length you can style.', 'Ask your barber to taper them smoothly.'],
        ['Say a number one guard or a number two guard if you know the guard you like.', 'If you do not, describe the length in plain words, such as short or very short.', 'Ask your barber to start longer and go shorter if you want.'],
        ['A good rule is to choose a length you could live with even if it is a little longer than planned.', 'That leaves room for the cut to grow out.', 'Tell your barber about it.'],
        ['Ask your barber to show the guard against your hair before cutting.', 'Many barbers will do that if you ask.', 'Pick the length you like from there.'],
      ],
    },
    {
      q: 'Does a short cut need more upkeep?',
      variants: [
        ['A short cut often needs a visit more often, because the shape shows when it grows out.', 'Ask your barber how often that is for your style.', 'Plan the next visit before you leave.'],
        ['Daily styling usually takes less time with a short cut.', 'Visits tend to be more regular, so it balances out.', 'Ask your barber what rhythm suits your hair.'],
        ['The neckline and the sides show the change first.', 'A clean edge helps a short cut stay tidy for longer.', 'Ask for a clean finish at the back of the neck.'],
        ['It depends on the cut and on how quickly your hair grows.', 'A buzz cut can look fine for a while, and a sharp crop shows change sooner.', 'Ask your barber about your own hair.'],
        ['Think about how much you like the shape of the cut on day one.', 'If that matters, plan visits to keep it.', 'If it does not, a softer cut is easier to live with.'],
        ['Short cuts forgive less when the sides grow out unevenly.', 'A blend that is soft at the start tends to age better.', 'Say so if you want to stretch the time between visits.'],
      ],
    },
  ],
};

export default def;
