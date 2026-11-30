// V2 guide topic `active-routine`: a cut that suits sport, physical work, helmets and caps.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Choosing a cut for an active routine',
    'Haircuts for sport and active days in {place}',
    'A low-fuss cut for a busy, active life',
    'Cuts that work with helmets and caps',
    'An active routine haircut guide for {place}',
    'Active routine cuts at {shop}',
  ],
  blurbs: [
    'Read how to choose a cut that suits sport, work and exercise.',
    'See haircut ideas for an active routine in {place}.',
    'Learn which cuts cope with helmets, caps and long days on your feet.',
    'Find a low-fuss cut and know what to say in the chair.',
    'Read what to ask for at {shop} when you train, play or work hard.',
    'Compare a few easy shapes for busy, active days.',
  ],
  descriptions: [
    'Read how to choose a cut that suits sport, work and exercise, and what to say in the chair.',
    'Haircut ideas for an active routine in {place}: short sides, a manageable top and a neat neckline.',
    'Learn how to ask for a cut at {shop} that copes with helmets, caps and hard days.',
    'A short guide to low-fuss cuts for training, work and play, with plain words to use.',
    'Plan a cut in {place} that stays in place when you move and know how to describe it.',
    'Choose a shape that copes with a helmet or a cap and see how to describe it clearly.',
  ],
  allow: [],
  svcGuides: ['haircut'],
  blocks: {
    intro: {
      variants: [
        [
          'If you move a lot, you want a cut that stays out of the way.',
          'Short sides, a clean back and a top you can fix in a minute are the usual starting point.',
          'Tell your barber what you do, and the cut can be planned around it.',
        ],
        [
          'Sport and hard work ask a lot of your hair.',
          'A helmet, a cap or a headband presses it down, and sweat and wind push it about.',
          'A cut with a simple shape and a bit of texture copes with that better than one that depends on careful styling.',
        ],
        [
          'Start with your day.',
          'Think about whether you wear a helmet, a hard hat or a cap, and how long it stays on.',
          'Those answers tell your barber where to leave length and where to take it off.',
        ],
        [
          'A good active cut is easy to wash, easy to dry and quick to reshape.',
          'That usually means a length you can handle without a mirror.',
          'Show your barber at {shop} what you have in mind and ask what suits your hair type.',
        ],
        [
          'Most people on the move prefer a cut that needs no daily effort.',
          'A crew cut, a buzz cut or a short textured crop all fit that description.',
          'A longer cut works too, as long as you can tie it back or push it aside quickly.',
          'Choose the length you actually like, and plan the rest around it.',
        ],
        [
          'Hair that falls in your eyes while you train gets annoying fast.',
          'Ask for the front to be shorter or shaped so it sits off your face.',
          'Say what you do, and the barber can plan the sides and the back to match.',
        ],
      ],
    },
    points: {
      h: 'What to ask for',
      variants: [
        [
          'Ask for short sides and a back with a clean fade that stays sharp for a good while.',
          'Keep the top at a length you can reshape with a quick rub or a comb.',
          'Ask for the front to sit clear of your eyes.',
          'Mention the cap, helmet or hat you wear most.',
        ],
        [
          'A buzz cut is the simplest option and needs almost no care.',
          'A crew cut keeps a little length on top and stays tidy under a cap.',
          'A short textured crop moves well and recovers after a helmet.',
          'A short side part is easy to reset with a comb.',
        ],
        [
          'Think about sweat and wet hair after a workout.',
          'A shorter length dries faster and does not cling.',
          'Ask for a shape that looks fine when the hair is damp.',
          'Ask your barber how to wash and dry the cut quickly.',
        ],
        [
          'Tell your barber what you wear on your head and for how long.',
          'A helmet, a hard hat and a cap each press the hair differently.',
          'Ask for the sides to be short and even, so the cut does not poke out.',
          'Ask for a clean neckline, since it shows when you take the cap off.',
        ],
        [
          'Choose one feature to keep, such as the length on top.',
          'Keep the rest simple so the cut needs no effort.',
          'Show a photo and say which parts you want shorter.',
          'Check the shape in the mirror before you leave.',
        ],
        [
          'If you tie your hair back, say so.',
          'A barber can leave enough length at the back and shape the front around it.',
          'If you keep it short, ask for a taper that grows out evenly.',
          'Plan the next visit before you leave the chair.',
        ],
      ],
    },
    steps: {
      h: 'How to plan it',
      variants: [
        [
          'Think about your routine, from training to work to play.',
          'List what you wear on your head and how long it stays on.',
          'Choose a cut that works with that, and save a photo of it.',
          'Tell your barber about your routine and describe the sides, the back and the top.',
        ],
        [
          'Decide how much length you want to keep.',
          'Decide how short you want the sides and the back.',
          'Say both clearly when you sit down.',
          'Ask how to reshape the cut in a hurry.',
          'Plan the next visit before you leave the chair.',
        ],
        [
          'Bring your cap or hat if you wear one.',
          'Show a photo of a cut you like.',
          'Ask your barber how the cut will sit with the hat on and off.',
          'Ask for any change before you stand up.',
        ],
        [
          'Start with the part that bothers you most, such as hair falling in your eyes.',
          'Ask your barber to sort that out first.',
          'Look in the mirror as the cut takes shape.',
          'Speak up early if you want a change.',
        ],
        [
          'Choose a low-fuss length.',
          'Describe it to your barber in plain words, one part at a time.',
          'Ask which length is easiest to manage with your routine.',
          'Check the neckline and the sides in the mirror.',
        ],
        [
          'Think about how you wash your hair after training.',
          'Pick a cut that dries fast and sits well on its own.',
          'Describe it to your barber and show a photo.',
          'Ask for the same cut next time if you like it.',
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
          'Bring a photo of the cut you like, and your usual cap if you can.',
        ],
        [
          'Use {phone} if you want to ask a question before the visit.',
          'Look for {shop} at {address}.',
          'Choose the cut first, then plan the trip.',
        ],
        [
          'The {link:contact} page is the place to ask a question before you come in.',
          'Check the {link:hours} page, then pick a time that fits around training or work.',
          'Mention your routine as soon as you sit down.',
        ],
        [
          'Plan the trip to {shop} with a little time to spare.',
          'Keep the {link:location} page handy for the way there.',
          'Say what you do in a normal week.',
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
          'Tell your barber about the helmet or the cap.',
          'It changes where the length goes.',
          'Ask for a shape that recovers when you take it off.',
        ],
        [
          'If you are not sure how short to go, start with a small change.',
          'It is easy to take more off at the next visit, and impossible to put it back.',
          'Say so if you want a gentle step.',
        ],
        [
          'Wet hair after a workout shows the shape of the cut.',
          'Ask for a cut that keeps a clean line at that stage.',
          'Check the sides in the mirror before you stand up.',
        ],
        [
          'Keep the cut simple and speak up in the chair.',
          'A photo helps, and so do a few plain words about the length.',
          'Ask for a change at any point if something is off.',
        ],
        [
          'Think about the neckline and the front.',
          'A clean edge keeps a short cut tidy, and a clear front keeps your eyes clear.',
          'Ask your barber how to keep it tidy between visits.',
        ],
        [
          'A low-fuss cut does not have to be a boring one.',
          'Ask about texture on top and a clean line at the sides.',
          'Plan the next visit so the shape stays in order.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What kind of haircut suits an active routine?',
      variants: [
        ['A short, simple cut with tidy sides and a manageable top is the usual choice.', 'Keep the front clear of your eyes.', 'Ask your barber what suits your hair type.'],
        ['Look for a cut that needs little styling.', 'A crew cut, a buzz cut and a short crop are all easy to manage.', 'Pick the one that matches the length you like.'],
        ['Pay attention to what you wear on your head and how long it stays on.', 'A helmet or a cap presses the top down, so a bit of texture helps.', 'Tell your barber what a normal day looks like.'],
        ['There is no one cut for everyone.', 'A good active cut is one that feels comfortable and suits your hair.', 'Show a photo and describe the length.'],
        ['Start with what bothers you when you train or work, such as hair in your eyes.', 'Ask your barber to fix that first.', 'Check the cut in the mirror before you leave.'],
        ['Ask for a cut that dries quickly and sits well on its own.', 'Busy days are easier with a shape that needs little effort.', 'Say how much time you want to spend styling it.'],
      ],
    },
    {
      q: 'How do you keep a cut tidy under a helmet or a cap?',
      variants: [
        ['Let your hair dry before you put the helmet on.', 'Take it off and reshape the top in the comb direction or with your fingers.', 'A cut with some texture bounces back more easily.'],
        ['Choose a length that does not rely on a flat, even shape.', 'Helmets and caps press the top down, and texture hides the marks.', 'Ask for a cut that holds up.'],
        ['Mention what you wear when you sit down.', 'A barber can plan the sides and the neckline around it.', 'Ask for a finish that sits well with it.'],
        ['Bring your cap to the visit if you can.', 'Your barber can see how the cut looks with it on and off.', 'Ask for any adjustment before you stand up.'],
        ['Keep the cut simple.', 'Complicated shapes show the dents more.', 'A barber can tell you which style suits your hair.'],
        ['Keep the sides short and even.', 'Hair that sticks out at the sides is the first thing a cap or a helmet shows.', 'Ask your barber to taper them cleanly.'],
      ],
    },
    {
      q: 'How often should you get a cut if you are active?',
      variants: [
        ['It depends on the style and on how short you wear it.', 'Look at the neckline and the sides in the mirror, because they show the change first.', 'Ask your barber what rhythm suits your cut.'],
        ['Shorter cuts tend to need a visit more often, because the shape shows when it grows out.', 'Longer cuts forgive more.', 'Plan the next visit before you leave.'],
        ['If you sweat a lot, you will notice the cut losing its shape sooner.', 'That is a good sign it is time for a tidy-up.', 'Say so to your barber.'],
        ['Think about when the cut starts to bother you.', 'That is usually a better guide than a calendar.', 'Ask your barber to tell you what to look for.'],
        ['Set a rough rhythm, such as every few weeks, and adjust it as you learn.', 'A short cut and a hard routine may need a shorter gap.', 'Check the {link:hours} page for a time that fits.'],
        ['Take a photo of the cut when it is fresh.', 'Compare it with how it looks a while later.', 'That shows you how long it holds.'],
      ],
    },
  ],
};

export default def;
