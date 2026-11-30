// V2 guide topic `barber-matters`: why the choice of barber matters and how to pick one, with no claims about any real shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  allow: [],
  titles: [
    'Why your barber matters',
    'How to choose a barber',
    'Choosing a barber in {place}',
    'What to look for in a barber',
    'Picking a barber you can talk to',
    'A guide to choosing a barber at {shop}',
  ],
  blurbs: [
    'Learn why the choice of barber shapes your haircut.',
    'Read how to choose a barber you can talk to.',
    'See what to look for when you pick a barber in {place}.',
    'Learn how to compare barbers before you sit in the chair.',
    'Read a short guide to choosing a barber, with questions to ask.',
    'Find out how to judge a first cut and decide on a barber.',
  ],
  descriptions: [
    'Learn why your barber matters and how to choose one: what to read on a shop page, what to ask and how to judge the first cut.',
    'Read how to pick a barber in {place}: look at the details, ask a few questions and see how the conversation goes.',
    'Find out what to look for when you choose a barber, from a clear chat to a cut that matches what you asked for.',
    'Read a short guide to choosing a barber, with plain questions to ask before and during your first visit.',
    'Learn how to compare barbers by reading a shop page, asking questions and checking the cut in the mirror.',
    'Learn how to choose a barber at {shop} in {place} by starting with the cut you want and a clear conversation.',
  ],
  blocks: {
    intro: {
      variants: [
        // 0: the chair is a conversation
        [
          'A haircut is a conversation as much as it is a cut.',
          'Two barbers can follow the same photo and still give you different results, because they hear the request differently.',
          'That is why finding a barber you can talk to matters as much as the tools in their hands.',
        ],
        // 1: you will go back
        [
          'Most people find a barber and then stay put.',
          'Over a few visits a barber learns how your hair sits, how you like it styled and which parts to leave alone.',
          'So it is worth spending a little time on the choice before the first visit.',
          'Start with what you want from a cut, then look for a barber who listens.',
        ],
        // 2: what the page can tell you
        [
          'A shop page cannot show you everything, but it can tell you the basics.',
          'Read the services, check the hours and look at where the shop is.',
          'Then think about the rest: whether the page makes it easy to ask a question, and whether the cuts it lists match what you want.',
        ],
        // 3: habit of checking
        [
          'Picking a barber is a bit like picking a regular spot for anything you do often.',
          'You want a place that suits your cut, your schedule and the way you like to talk.',
          'Try one visit, judge it fairly and decide from there.',
        ],
        // 4: compare
        [
          'If you are choosing between a few barbers in {place}, compare them on the same things.',
          'Look at the cuts they list, how easy they are to contact and how clear their page is.',
          'A short list of questions helps, and the first visit answers the rest.',
        ],
        // 5: fit
        [
          'The right barber for a friend may not be the right barber for you.',
          'Hair types differ, styles differ and so does the way people like to talk in the chair.',
          'Work out what matters to you, such as a quiet visit, a quick one or lots of advice, and look for that.',
        ],
      ],
    },
    points: {
      h: 'What to look for',
      variants: [
        // 0: the page
        [
          'Look for a page that lists the cuts clearly, so you know what you can ask for.',
          'Check that the hours and the location are easy to find.',
          'See whether there is a simple way to ask a question before you go.',
          'Notice whether the page says what each cut involves.',
        ],
        // 1: communication
        [
          'Notice how the barber asks about your cut.',
          'A good conversation starts with questions about the sides, the back and the top.',
          'Notice if the barber repeats the plan back to you before starting.',
          'Say so if you feel rushed, because a clear plan matters more than a quick one.',
        ],
        // 2: photos
        [
          'If a page shows photos of finished cuts, look for the kind of cut you want.',
          'Check the sides, the neckline and the finish, not just the top.',
          'Remember that a photo shows one head, and your hair will behave differently.',
          'Bring your own photo and see how the barber reads it.',
        ],
        // 3: during the visit
        [
          'Watch whether the barber looks at your hair type and how it sits before cutting.',
          'See if the barber checks with you as the cut goes on.',
          'Notice if questions get a clear answer.',
          'Look at the cut from the front, the sides and the back before you stand up.',
        ],
        // 4: fit with you
        [
          'Think about the kind of visit you like, whether quick and quiet or chatty.',
          'Choose a barber who works with the style you wear most.',
          'Pick a time and a place that fit your routine, so you can come back with ease.',
          'Give a new barber a fair first try, and a second if the first was close.',
        ],
        // 5: ask
        [
          'Ask which length would suit your hair type.',
          'Ask how the cut will look as it grows out.',
          'Ask what to say next time to get the same cut.',
          'Ask any question you have about the cut, and listen to how it is answered.',
        ],
      ],
    },
    steps: {
      h: 'How to choose',
      variants: [
        [
          'Decide on the cut you want and find a photo of it.',
          'Read the services and the page of each barber you are considering.',
          'Ask a question by phone or message, and see how it is answered.',
          'Book a first visit, and describe the cut in plain words.',
          'Look at the result in the mirror and decide if it matched.',
        ],
        [
          'Write down what you want from a barber: the cut, the style of visit and the time you have.',
          'Compare two or three pages on those points.',
          'Pick one and go for a first visit.',
          'Judge the cut after a day or two, when the hair has settled.',
        ],
        [
          'Start with the services page, and look for the cut you want.',
          'Check the hours and the location pages.',
          'Contact the shop with any question.',
          'Sit down, tell your barber what you want, and see how the chat goes.',
          'Give feedback at the end, and say what you would like next time.',
        ],
        [
          'Think about what went wrong with your last cut, if anything.',
          'Look for a barber whose page suggests the kind of cut you want.',
          'Describe the problem in plain words on your first visit.',
          'Check the cut in the mirror from every side.',
        ],
        [
          'Pick a barber you can visit regularly, with times that suit you.',
          'Go for a cut you know well first, so you can judge fairly.',
          'Try something different on a later visit, once you trust the conversation.',
          'Stay if it works, and move on if it does not.',
        ],
        [
          'Say what you want in a few clear sentences.',
          'Listen for questions about your hair and how you style it.',
          'Watch how the cut takes shape in the mirror.',
          'Decide at the end if you would sit in that chair again.',
        ],
      ],
    },
    local: {
      h: 'Check the details',
      variants: [
        [
          'Look for {shop} at {address} when you plan the visit.',
          'Check the {link:hours} page before you set out.',
          'Plan the trip to {shop} in {place} so you arrive without a rush.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Find the way to {shop} on the {link:location} page.',
          'Choose the cut first, then the time.',
        ],
        [
          'Use {phone} if you have a question before you decide.',
          'Look at the {link:hours} page before you choose a time.',
          'Compare what you read with what you want from a barber in {place}.',
        ],
        [
          'Read the {link:contact} page if you want to ask something first.',
          'Look for {shop} at {address}.',
          'Think about how easy it will be to come back.',
        ],
        [
          'Read about {svc:haircut} on its own page before you decide.',
          'Keep the {link:location} page handy for the way there.',
          'Think about whether the visit fits your week.',
        ],
        [
          'Read about {svc:fade} on its own page if you want that cut.',
          'Look at the {link:hours} page, then plan the trip to {shop}.',
          'Ask a question first if anything is unclear.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Say what you want in plain words, and a good barber will listen.',
          'Speak up if the cut is heading somewhere you did not expect.',
          'Judge the cut once the hair has settled.',
        ],
        [
          'One visit is a fair test, but two are better.',
          'Tell the barber what you liked and what you would change.',
          'A barber who asks questions is usually listening.',
        ],
        [
          'Bring a photo, and say which part you like.',
          'Notice how the barber reads it.',
          'Give feedback calmly, and see how it is taken.',
        ],
        [
          'The conversation matters as much as the cut.',
          'Choose a barber you can talk to, and keep the plan simple.',
          'Ask for the same cut next time if you liked it.',
        ],
        [
          'No barber can read your mind, so be specific.',
          'Mention the sides, the back, the top and the neckline.',
          'Check the cut in the mirror before you stand up.',
        ],
        [
          'Stay with a barber who listens, and move on from one who does not.',
          'Keep a photo of the cut you like.',
          'A regular barber learns your hair over time.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'Why does the choice of barber matter?',
      variants: [
        ['A haircut depends on how well you and your barber understand each other.', 'The same photo can give different results with different barbers.', 'A barber you can talk to makes the whole visit easier.'],
        ['Over a few visits a barber learns how your hair sits.', 'That makes each cut faster to describe and easier to repeat.', 'It is worth choosing with care.'],
        ['Your barber shapes the cut, and also how the visit feels.', 'Some people like a quiet visit and others like advice.', 'Look for the one that suits you.'],
        ['The cut is only half of it.', 'The other half is the conversation before it.', 'A clear chat means fewer surprises.'],
        ['Hair types differ, and so do requests.', 'A barber who asks questions will usually get closer to what you want.', 'That saves you from a cut you need to fix.'],
        ['Think of it as a long-term arrangement.', 'A barber you can rely on to listen makes every later visit easier.', 'So take the first choice seriously.'],
      ],
    },
    {
      q: 'How can you choose a barber on a first visit?',
      variants: [
        ['Read the shop page first.', 'Look at the cuts it lists, the hours and the location.', 'Then go for a first visit and see how the chat goes.'],
        ['Ask a question before you book, and notice how it is answered.', 'Describe the cut you want in plain words.', 'Check the result in the mirror.'],
        ['Bring a photo and show it.', 'See if the barber asks about the sides, the back and the top.', 'Judge the cut once the hair has settled.'],
        ['Pick a cut you know well for the first visit.', 'That makes the result easy to judge.', 'Try something new on a later visit.'],
        ['Decide what matters to you, such as a quiet visit or a quick one.', 'Compare pages on those points.', 'Go and see which one fits.'],
        ['Listen to how the barber talks about the cut.', 'Notice whether you feel heard.', 'Decide at the end if you would come back.'],
      ],
    },
    {
      q: 'What should you ask a new barber?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how the cut will look as it grows out.', 'Ask how to style it at home.'],
        ['Ask your barber to explain any term you do not know.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask how often to come back for the same shape.', 'Ask what to say next time to get the same cut.', 'Ask what your barber thinks of the photo you brought.'],
        ['A question at the start saves a fix at the end.', 'Ask how the cut will be done.', 'Ask if the plan suits your hair.'],
        ['Ask what your barber would change about the cut.', 'Ask how long the shape will last before it needs a tidy-up.', 'Ask any question you have, and listen to the answer.'],
        ['Start with the question that matters most to you.', 'Ask it before you sit down.', 'Ask another as the cut goes on.'],
      ],
    },
  ],
};

export default def;
