// V2 guide topic `hair-care-basics`: habits between visits. Advice about the cut and everyday habits only, no health or product claims.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Hair care basics between visits',
    'Everyday hair habits for {place}',
    'Simple hair care habits',
    'Looking after your cut at home',
    'A hair routine between haircuts',
    'Hair care basics for between visits',
  ],
  blurbs: [
    'Read general ideas for looking after your hair between visits.',
    'Learn simple habits that keep a cut tidy between visits in {place}.',
    'See which small habits help a haircut hold its shape.',
    'Read what to ask your barber about everyday care.',
    'Learn a short routine for the days between haircuts.',
    'Read a plain guide to everyday hair habits.',
  ],
  descriptions: [
    'Read general ideas for looking after your hair between visits, with simple habits that help a cut hold its shape.',
    'Simple everyday habits for the days between visits in {place}.',
    'Learn small habits that help a haircut hold its shape between visits.',
    'Read a short routine for the days between haircuts.',
    'Ask your barber in {place} about the habits that suit your cut.',
    'A plain guide to everyday hair habits, with no fuss.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A good cut lasts longer when you give it a little attention at home.',
          'You do not need a long routine, only a few steady habits.',
          'This page covers the basics, so the shape from your last visit holds up until the next one.',
        ],
        [
          'Most hair habits come down to being gentle and keeping it simple.',
          'Wash when it needs it, comb it with care and give it a rest from too much fuss.',
          'Read the ideas below, and ask your barber what suits your hair.',
        ],
        [
          'The days between visits are where a cut either settles in or loses its shape.',
          'Small habits make the difference, like how you dry your hair, how you comb it and how you sleep on it.',
          'None of them take long.',
        ],
        [
          'Everybody has a different hair routine, and none of them is wrong if it suits your cut.',
          'Still, a few simple habits help almost every style.',
          'Use this page as a checklist, and keep the habits that fit your day.',
        ],
        [
          'Think of the time between haircuts as part of the haircut.',
          'The shape you leave the chair with is the shape you can look after, so keep it in mind.',
          'The ideas below are easy to follow and easy to adjust.',
          'Ask your barber about anything specific to your hair.',
        ],
        [
          'If your cut gives a clean look on day one and looks tired a few days later, a few habits could help.',
          'They are not complicated, and most of them are about being gentle.',
          'Read on, and pick the ones that match your routine.',
        ],
        [
          'Hair settles better when you treat it gently and keep the routine short.',
          'A comb, a little patience and a few steady habits do most of the work.',
          'This page lists the habits that keep a cut tidy until the next visit.',
        ],
        [
          'A haircut is a shape, and habits decide how long the shape lasts.',
          'Drying, combing, sleeping and touching all play a part.',
          'The ideas below are small and easy to fit into a normal morning.',
        ],
        [
          'You do not need a special routine to look after a cut.',
          'You need a few plain habits and a barber who sees the cut now and then.',
          'Read the list below and pick the habits that fit how you live.',
        ],
        [
          'Between visits, the hair does what it likes, and a few habits steer it.',
          'Comb it in the direction the cut was made for, dry it with care and keep your hands out of it.',
          'Those habits take little time and fit any morning.',
        ],
        [
          'Some haircuts keep their shape well, and some need more attention.',
          'Either way, a few habits help the shape last until the next visit.',
          'This page covers the basics, and your barber can tailor them to your cut.',
        ],
        [
          'Taking care of a cut is mostly about noticing small changes.',
          'The sides, the neckline and the top lose their shape at different speeds.',
          'This page shows what to watch for and what to do about it.',
        ],
      ],
    },
    points: {
      h: 'Everyday habits',
      variants: [
        [
          'Wash your hair when it needs it, instead of on a fixed schedule.',
          'Comb it gently, and start from the ends if it is long or curly.',
          'Let it dry naturally when you can, and use a dryer on a lower setting when you cannot.',
          'Give it a rest from tight hats or tight bands.',
        ],
        [
          'Keep a comb or a brush handy, and use it every morning.',
          'Pick a comb with wide teeth for curls and waves, and a fine one for short, straight hair.',
          'Replace a worn comb that snags.',
          'Ask your barber which kind suits your hair.',
        ],
        [
          'Pat your hair dry after a wash, because rubbing it can tangle it.',
          'Comb it while it is damp, and set the shape you want.',
          'Let it finish drying before you head out.',
          'Look in the mirror once it is dry, and adjust any spot that stands up.',
        ],
        [
          'Sleep on a smooth pillow case if you can, so your hair moves less while you sleep.',
          'Comb it into shape in the morning with a little water.',
          'A cowlick or a double crown will need a bit of extra care.',
          'Ask your barber how to handle yours.',
        ],
        [
          'Keep your hands out of your hair during the day, since constant touching can change its shape.',
          'Leave any tidying at the neckline to your barber.',
          'Ask your barber what to do about stray hairs between visits.',
          'Plan a return visit before the cut loses its shape.',
        ],
        [
          'Pay attention to the way your hair changes as it grows out.',
          'Notice which parts get out of shape first, usually the sides, the neckline and the hair near the ears.',
          'Tell your barber at the next visit.',
          'A small change to the cut can make the next stretch easier.',
        ],
      ],
      pool: [
        'Wash your hair when it needs a wash, instead of on a fixed schedule.',
        'Comb gently, and start from the ends if your hair is long or curly.',
        'Pat your hair dry with a towel, because rubbing tangles hair.',
        'Comb your hair while it is damp to set the shape you want.',
        'Let your hair finish drying before you head out.',
        'Look in the mirror once your hair is dry and reset any spot that stands up.',
        'Sleep on a smooth pillow case so your hair moves less during the night.',
        'Keep your hands out of your hair during the day.',
        'Keep a comb where you get ready, so a quick reset is always close.',
        'Pick a wide-tooth comb for curls and waves, and a fine comb for short, straight hair.',
        'Replace a comb that snags.',
        'Look at your sides and neckline in the mirror to spot the first signs of a cut losing shape.',
        'Take a photo of the cut on the day you get it, to compare with how your hair looks later.',
        'Ask your barber what to do between visits.',
        'Tell your barber which parts of your cut lose their shape first.',
        'Give your hair a rest from tight hats and tight bands.',
        'Plan a return visit before the cut looks untidy.',
        'Ask your barber how often to come back for your style.',
      ],
    },
    steps: {
      h: 'A simple routine to try',
      variants: [
        [
          'Wash your hair when it needs it, and not more often than that.',
          'Comb it gently while it is damp.',
          'Dry it in place, and give it a last comb.',
          'Look at the shape in the mirror and note anything that bothers you.',
        ],
        [
          'Check your cut in the mirror from the front, the sides and the back.',
          'Spot the parts that are growing out of shape first.',
          'Plan a return visit before they look untidy.',
          'Tell your barber what you noticed.',
        ],
        [
          'Keep a comb in the place where you get ready.',
          'Use it every morning, even when you are in a hurry.',
          'Reset any spot that stands up with a little water.',
          'Leave the rest alone.',
        ],
        [
          'Start with a quick look at your hair each morning.',
          'Decide whether it needs a full reset or only a comb.',
          'Do the least that gets the shape back.',
          'Move on with your day.',
        ],
        [
          'Take a photo of the cut on the day you get it.',
          'Compare the photo with your hair a few days later.',
          'Notice what changed, such as the sides or the neckline.',
          'Show the photo to your barber at the next visit.',
        ],
        [
          'Ask your barber what to do between visits.',
          'Write the answer down or save it on your phone.',
          'Try it for a little while and see if it fits.',
          'Say what worked and what did not at the next visit.',
        ],
        [
          'Look at your hair in the mirror when you get up.',
          'Wet the spots that stand up with a little water.',
          'Comb them into place, working from the front to the back.',
          'Let your hair dry before you head out.',
          'Check the neckline and the sides in a hand mirror and note any change.',
        ],
        [
          'Pat your hair with a towel after a wash.',
          'Comb gently, starting from the ends.',
          'Set the parting or the direction you like.',
          'Let the hair dry in place.',
          'Leave it alone once it sits well.',
        ],
        [
          'Pick a place to keep a comb, such as a bag or a drawer by the mirror.',
          'Pick up the comb when your hair needs a reset during the day.',
          'Keep your hands out of your hair the rest of the time.',
          'Look at the shape again in the evening.',
        ],
        [
          'Think about which parts of the cut lose shape first.',
          'Look at the sides, the neckline and the top in the mirror.',
          'Write down what you see on your phone.',
          'Show your barber the note when you sit down.',
        ],
        [
          'Decide how you want your hair to look in the days after a cut.',
          'Choose two or three habits from this page that help.',
          'Try them for a while and watch the result.',
          'Drop any habit that changes nothing.',
          'Tell your barber which habits you kept.',
        ],
        [
          'Check how the cut sits when your hair is dry and when it is damp.',
          'Notice the difference in the sides, the top and the neckline.',
          'Ask your barber how to make the cut sit well in either state.',
          'Try the advice for a little while.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Ask your barber about everyday habits at your next visit.',
          'Look at the {link:hours} page before you choose a time.',
          'Say what you do at home now, and ask what to change.',
        ],
        [
          'Read the {link:services} page to see which cuts you can ask for.',
          'Ask which cut is easy to look after between visits.',
          'When the shape starts to wear off, plan the trip to {shop} in {place}.',
        ],
        [
          'Look for {shop} at {address}.',
          'Tell your barber how you look after your hair.',
          'Ask for a cut that suits your routine.',
        ],
        [
          'Use {phone} if you have a question about your cut.',
          'The {link:location} page shows the way to {shop}.',
          'Bring a photo of your hair as it looks a few days after the cut.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question first.',
          'Read the {svc:haircut} page before you decide.',
          'Pick a time when your hair looks its least tidy, so your barber can see the problem.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop} in {place}.',
          'Ask your barber how often to come back for your style.',
          'Note the answer for next time.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Bring a photo of the cut from the day you got it.',
          'Ask your barber how to keep that shape between visits.',
        ],
        [
          'Check the {link:hours} page before you choose a time.',
          'Think about what bothers you most between visits.',
          'Say it plainly when you sit down.',
        ],
        [
          'Use {phone} if you want to ask about habits before the visit.',
          'Write down the habits you already have.',
          'Ask your barber which ones to keep.',
        ],
        [
          'Read the {link:services} page to choose the cut.',
          'Ask which cut asks for the least effort between visits.',
          'Say how much time you want to give your hair.',
        ],
        [
          'Look for {shop} at {address}.',
          'Ask your barber to point out the parts of your cut that lose shape first.',
          'Ask what to do about them at home.',
        ],
        [
          'Open the {svc:haircut} page to see the cuts you can ask for.',
          'Pick a cut that suits the habits you already have.',
          'Ask your barber what to add or change.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep it simple, because simple habits are the ones people keep.',
          'Pick two or three from this page and stick with them.',
          'Ask your barber if you want to add more.',
        ],
        [
          'Be gentle with your hair, especially when it is wet.',
          'Comb slowly and stop if it snags.',
          'Ask your barber for advice if it tangles often.',
        ],
        [
          'Different hair needs different care, so copy what suits your hair type.',
          'Straight, wavy, curly and coily hair each have their own habits.',
          'Ask your barber what they see in yours.',
        ],
        [
          'A clean cut depends on regular visits as much as on habits at home.',
          'Plan the next visit when the shape starts to soften.',
          'Say what you want to keep and what you want to change.',
        ],
        [
          'If you try something new and do not like the result, stop and tell your barber.',
          'There is usually a simpler way to get the same look.',
          'Bring a photo of what you tried.',
        ],
        [
          'Habits matter more than tools.',
          'A comb, a little water and a steady routine go a long way.',
          'Ask your barber what to add only if you feel the need.',
        ],
        [
          'A habit you keep beats a habit you only plan.',
          'Pick one small change and stay with it before you add another.',
          'Ask your barber which change matters most.',
        ],
        [
          'Hair can look different from one morning to the next, and that is normal.',
          'Do not judge the cut on a single rough morning.',
          'Give the cut a few mornings before you decide what to change.',
        ],
        [
          'Tight hats and tight bands press on the shape of a cut, so give your hair a break from them.',
          'Notice any dent they leave and mention the dent to your barber.',
          'A small change in length can help.',
        ],
        [
          'Between visits the neckline and the sides lose their shape first.',
          'Check them in a mirror now and then.',
          'Tell your barber what you see, and plan a return visit when the shape bothers you.',
        ],
        [
          'Gentle habits last longer than strict ones.',
          'If a routine feels like a chore, drop a step and keep the rest.',
          'Ask your barber for a version that fits your mornings.',
        ],
        [
          'A photo taken in the same light each time shows how the cut changes.',
          'Compare the photos and look at the sides, the top and the neckline.',
          'Show the photos to your barber to plan what to adjust.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How often should you wash your hair?',
      variants: [
        ['It depends on your hair and your day, so there is no single rule.', 'Wash when your hair feels like it needs it.', 'Ask your barber what suits your hair type.'],
        ['Wash when needed rather than on a strict schedule, and see how the cut behaves.', 'Some people prefer a regular rhythm, and that works too.', 'Choose the approach that fits your routine.'],
        ['It depends on your hair type, because curly and coily hair often needs a different rhythm from straight hair.', 'Ask your barber for their view.', 'Adjust if the shape sits better on some days than on others.'],
        ['As often as the cut needs it, which you can judge by how it behaves after a wash.', 'If the shape sits well, keep doing what you do.', 'If it does not, tell your barber what changes.'],
        ['Often enough to feel comfortable, and no more than the cut needs.', 'Make one change at a time so you can see what helps.', 'Ask your barber for tips on your style.'],
        ['There is no single schedule, and each person settles on a rhythm that suits the hair.', 'Your barber can suggest a starting point.', 'Try it for a while and see how it feels.'],
        ['Less often is fine if your hair sits well, and more often is fine if it does not.', 'Watch how the shape holds right after a wash and a little later.', 'Tell your barber what you see.'],
        ['It depends on how active you are and how your hair behaves, so there is no number to give.', 'A short cut often copes with a flexible routine.', 'Ask your barber what they would suggest for your style.'],
      ],
    },
    {
      q: 'What should you do if your cut loses its shape?',
      variants: [
        ['Reset it with a little water and a comb.', 'Dry it in place, and stop styling.', 'If it still looks off, plan a return visit.'],
        ['Look in the mirror and find the part that changed first.', 'It is often the sides, the neckline or the top.', 'Tell your barber when you visit.'],
        ['Leave any tidying to your barber, because a small mistake is hard to undo.', 'Take a photo of the part that bothers you.', 'Show the photo at your next visit and ask for a tidy-up.'],
        ['Plan a visit when the shape bothers you, because hair grows out unevenly.', 'The shape you liked on the first morning softens over time, and that is normal.', 'Ask your barber for a cut that softens more slowly.'],
        ['Take a photo of how the cut looks now, and show your barber.', 'Say what you liked about the cut at the start.', 'Ask for a change so the shape lasts longer.'],
        ['Think about whether the cut suits your hair, because sometimes a small change in length makes the shape hold better.', 'Ask your barber what length would hold better.', 'Say how your hair behaves when the shape slips.'],
        ['Start with a comb and a little water, because many shape problems are only bed hair.', 'Check the neckline and the sides after your hair dries.', 'If they still look off, tell your barber.'],
        ['Decide whether the cut has lost its shape or only needs a reset.', 'A reset takes water and a comb, and a lost shape needs a visit.', 'Ask your barber how to tell the difference.'],
      ],
    },
    {
      q: 'Do you need to see your barber often?',
      variants: [
        ['It depends on the style, and shorter styles need more frequent visits to hold the shape.', 'Longer styles can wait longer.', 'Ask your barber how often suits your cut.'],
        ['It depends on how neat you want the cut to look, because a sharp look needs more frequent visits.', 'A relaxed look can go longer between visits.', 'Look at the sides and the neckline in the mirror to judge.'],
        ['Often enough to keep the look you like, which you can judge in the mirror.', 'When the sides and the neckline start to look untidy, the time has come.', 'Plan the visit before the cut looks tired.'],
        ['It depends, and your barber can suggest a rhythm after seeing your hair.', 'Ask at the end of your visit.', 'Plan the next one before you leave.'],
        ['It helps to book a return visit as you leave, so the date is already set.', 'You can move the date if your plans change.', 'Ask your barber what they suggest.'],
        ['There is no single answer, since every cut and every head is different.', 'Notice when you start to feel the cut is off.', 'That moment is usually the right time to go back.'],
        ['Not always, because some styles hold up well between visits.', 'A longer, relaxed style forgives more.', 'Ask your barber which kind of style you have.'],
        ['Usually less often than you fear, if the cut was made to grow out well.', 'Ask your barber for a cut with that in mind.', 'Say how much upkeep you want.'],
      ],
    },
    {
      q: 'Should you let your hair air dry or use a dryer?',
      variants: [
        ['It depends on the cut, since many short styles settle well when left to dry on their own.', 'A dryer on a low setting helps when you need shape or lift.', 'Ask your barber what suits your style.'],
        ['Air drying is fine for most short cuts, and a dryer helps longer ones.', 'Pat the hair with a towel first, and comb the hair into place while it is damp.', 'Check the shape in the mirror once the hair is dry.'],
        ['Either works, and the choice comes down to the shape you want.', 'Air drying gives a softer, looser finish, and a dryer gives more control.', 'Choose by the finish you like.'],
        ['It depends on your hair type, because curls and waves often hold their shape better when left alone.', 'Straight hair can take either way.', 'Tell your barber how your hair behaves.'],
        ['Use a dryer when you are in a hurry, and let the hair dry on its own when you have time.', 'Keep the dryer moving and on a lower setting.', 'Finish with a comb.'],
        ['Let your hair dry on its own if the cut falls well, because less effort keeps the shape natural.', 'Use a dryer on days when the shape needs help.', 'Ask your barber which parts of your cut need help.'],
        ['Air drying is the simpler habit, and a dryer is the faster habit.', 'Pick the habit that fits your mornings.', 'Ask your barber if your cut has a preference.'],
        ['Combing as the hair dries matters more than the method.', 'Set the direction while the hair is damp, whether you use a dryer or not.', 'Ask your barber to show the direction that suits your cut.'],
      ],
    },
    {
      q: 'How do you keep hair from tangling?',
      variants: [
        ['Comb gently, and start from the ends before you work up to the top.', 'Use a wide comb for long or curly hair.', 'Comb while the hair is damp, and go slowly if it snags.'],
        ['Pat the hair dry with a towel instead of rubbing, because rubbing tangles the ends.', 'Comb the hair while it is still damp.', 'Ask your barber which comb suits your hair.'],
        ['A smooth pillow case helps, because the hair moves less while you sleep.', 'Comb the hair into place in the morning.', 'Ask your barber if a shorter length would be easier to manage.'],
        ['Keep a comb handy and use it every morning, so small knots never grow into large ones.', 'Replace a comb that snags.', 'Ask your barber what to use for your hair type.'],
        ['Ask your barber about the length, because the length can change how much your hair tangles.', 'Mention the places where knots form.', 'Ask for a cut that makes those places easier.'],
        ['Start from the ends and work up, and never pull hard against a knot.', 'Hold the hair above the knot while you comb.', 'Ask your barber for advice if knots keep coming back.'],
        ['Tie long hair loosely instead of tightly.', 'A loose band lets the hair move.', 'Ask your barber how to wear your length.'],
        ['Comb hair when it is damp, not when it is soaking wet or bone dry.', 'Damp hair is easier to guide.', 'Ask your barber to show you how they comb your hair.'],
      ],
    },
  ],
};

export default def;
