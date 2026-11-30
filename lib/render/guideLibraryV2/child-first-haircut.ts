// V2 guide topic `child-first-haircut`: a first haircut for a child: preparing, what to say, what to expect.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  when: 'kids-cut',
  allow: ['kids-cut'],
  svcGuides: ['kids-cut'],
  titles: [
    'A child\'s first haircut',
    'What to expect at a first haircut',
    'A first haircut for your child in {place}',
    'Getting a child ready for a first cut',
    'A parent\'s guide to a first haircut',
    'First haircut tips for parents in {place}',
  ],
  blurbs: [
    'Learn how to get a child ready for a first haircut.',
    'Read what to expect when your child sits in the chair for the first time.',
    'See how to plan a first haircut in {place}.',
    'Learn what to say to your child and to the barber before a first cut.',
    'Read a short guide to a first haircut, with advice for parent and child.',
    'Find simple ways to keep a first haircut easy for a child.',
  ],
  descriptions: [
    'Learn how to get a child ready for a first haircut, what to say to the barber and what to expect once the cut starts.',
    'Read a short guide to a first haircut in {place}, with advice for the child and for the parent.',
    'Plan your child\'s first haircut in {place}: talk it through at home, pick the cut and know what happens in the chair.',
    'Read what to expect at a first haircut, from the cape to the mirror, and how to help a nervous child.',
    'Find easy tips for a first haircut: what to tell your child, what to tell the barber and how to end on a good note.',
    'Learn what a first haircut involves and how to make the visit short and simple for a child.',
  ],
  blocks: {
    intro: {
      variants: [
        // 0: from the child's point of view
        [
          'To a small child, a barber shop is full of new sounds, new smells and a chair that goes up and down.',
          'A first haircut goes better when none of that is a surprise.',
          'Tell your child what will happen, in order, and keep your voice light.',
          'Then choose the cut together with the barber once you sit down.',
        ],
        // 1: from the plan
        [
          'Plan a first haircut like a short outing, with a start, a middle and an end.',
          'Pick a time when your child is rested and fed, because tired children find it hard to sit still.',
          'Decide on the cut before you go, and plan the trip to {shop} in {place} so nobody is rushing.',
        ],
        // 2: what to expect
        [
          'A first haircut for a child is usually quick, and a lot of it is just getting used to the chair.',
          'A barber often starts with a comb and scissors, and brings out the clippers only if the child is happy with that.',
          'You can sit close by, and a barber can usually work around a parent sitting close.',
          'Say what you want, and say how your child is feeling.',
        ],
        // 3: for parents who are nervous
        [
          'If you are as nervous as your child, you are not alone.',
          'Children pick up on the mood of the room, so a relaxed parent makes a big difference.',
          'Talk about the visit as a normal day out, and keep the tone light and matter of fact.',
        ],
        // 4: start from the photo
        [
          'Start with a photo of the cut you have in mind, and let your child look at it too.',
          'A first cut does not need to be fancy, and a simple shape is easier to do on a wriggly child.',
          'Tell the barber what matters to you, such as how short the sides should be and how much to leave on top.',
          'Mention anything your child dislikes, like the buzz of clippers around the ears.',
        ],
        // 5: the question to ask
        [
          'One good question for a first haircut is how to make it easy on your child.',
          'Ask the barber what usually works with a young child, and share what has worked for you at home.',
          'Together you can pick the tools, the pace and the spot where you stand or sit.',
        ],
      ],
    },
    points: {
      h: 'Tips for a calm first cut',
      variants: [
        // 0: before the visit
        [
          'Talk about the haircut a few days before, in plain, cheerful words.',
          'Look at photos of cuts together and let your child point to one.',
          'Play barbers at home with a comb and a towel round the shoulders.',
          'Pick a time of day when your child is usually in a good mood.',
        ],
        // 1: comfort
        [
          'Bring a favourite toy or a small book, so your child has something to hold.',
          'Let your child sit on your lap if the chair feels too big.',
          'Hold a hand or sit within sight, so your child knows you are there.',
          'Praise the small things, like sitting still for a moment.',
        ],
        // 2: talking to the barber
        [
          'Tell the barber it is a first haircut before you sit down.',
          'Say if your child is shy, or does not like the buzz of clippers around the ears.',
          'Ask the barber to show the clippers first, and to switch them on away from your child.',
          'Agree on how short to go, and ask to start longer if you are unsure.',
        ],
        // 3: during the cut
        [
          'Keep your voice calm, and keep the tone easy and even.',
          'Point out what is happening in the mirror, so your child can follow along.',
          'If your child gets upset, ask for a short pause and a calm moment.',
          'Let the barber lead, and step in only when your child needs you.',
        ],
        // 4: realistic expectations
        [
          'Expect some wriggling, because that is normal for a first cut.',
          'Accept that a first cut may be rough around the edges.',
          'Remember that a shorter visit that ends happily beats a long one that ends in tears.',
          'Plan to come back for a tidy-up if you want to finish the shape another day.',
        ],
        // 5: the finish
        [
          'Look in the mirror together when the cut is done, and say what you like about it.',
          'Check the sides and look for a clean neckline before you stand up.',
          'Ask the barber how often to come back, and what to say next time.',
          'Finish with a small treat or a bit of praise, so the visit ends on a good note.',
        ],
      ],
    },
    steps: {
      h: 'How a first haircut goes',
      variants: [
        [
          'Tell your child what is coming, in plain words, a few days before.',
          'Arrive a little early, so your child can look around and settle.',
          'Sit down, and tell the barber it is a first haircut.',
          'Describe the cut you want, then let the barber begin.',
          'Look in the mirror together at the end, and praise your child.',
        ],
        [
          'Choose a cut from a photo, and keep it simple.',
          'Check the {link:hours} page, then pick a time when your child is rested.',
          'Take a favourite toy to hold in the chair.',
          'Stay close during the cut, and talk about what you can see in the mirror.',
        ],
        [
          'Explain what the cape is for, and that it will go on at the start.',
          'Let your child watch the barber for a moment before the cut begins.',
          'Say how short you want the sides and how much to leave on top.',
          'Keep the visit short, and stop for a break if your child needs one.',
          'Say thank you and talk about how well it went.',
        ],
        [
          'Practise at home with a comb and a towel.',
          'Tell the barber about anything your child does not like.',
          'Ask for the scissors first if the clippers seem too loud.',
          'Check the cut from the front, the sides and the back.',
        ],
        [
          'Plan the trip to {shop} so you arrive without a rush.',
          'Let your child get comfortable in the chair before anything starts.',
          'Agree on the shape with the barber, and say it out loud once more before the cutting starts.',
          'Hold your child\'s hand or sit close, whichever helps most.',
          'Finish by saying what went well.',
        ],
        [
          'Say the plan at home: sit, hold still, look in the mirror.',
          'On the day, tell the barber the plan and any worries.',
          'Start with the part your child finds easiest, such as the top.',
          'Move on to the sides and the neckline once your child is settled.',
          'Ask the barber what to say next time to get the same cut.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Leave a little extra time, so your child can look around before the cut.',
          'Check the {link:hours} page before you set out.',
        ],
        [
          'Read the {svc:kids-cut} page before you decide.',
          'Find the way to {shop} on the {link:location} page.',
          'Plan the day so your child is rested and fed before the visit.',
        ],
        [
          'Use {phone} if you have a question about the visit.',
          'Plan the trip to {shop} in {place} with time to spare.',
          'Let your child know where you are going and what you will do there.',
        ],
        [
          'Check the {link:services} page to see the cuts you can ask for.',
          'Pick a time of day when your child is usually calm for the visit, if you can.',
          'Plan the trip to {shop} before the day, so the morning is relaxed.',
        ],
        [
          'Read the {link:contact} page if you have a question before the visit.',
          'Choose the cut first, then plan the way there.',
          'Take a favourite toy along for the trip and the chair.',
        ],
        [
          'Look at the {link:location} page, then plan the trip to {shop} in {place}.',
          'Look at the {link:hours} page and choose a time that suits your child.',
          'Keep the plan simple, so the whole outing feels easy.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A first haircut is as much about getting used to the chair as it is about the cut.',
          'Keep your own voice calm and cheerful.',
          'End the visit on a good note, even if the cut is only half done.',
        ],
        [
          'Speak up for your child, and tell the barber if something is too loud or too fast.',
          'Take a break whenever your child needs one.',
          'Choose a simple cut, because simple is easier for a first time.',
        ],
        [
          'Children follow your mood, so show them it is a normal day out.',
          'Bring a small toy, and tell the barber what usually settles your child.',
          'Praise the effort, not just the result.',
        ],
        [
          'Every child is different, so ask the barber to go at your child\'s pace.',
          'Ask for what you want, and ask for changes as you go.',
          'Plan a return visit, so the next haircut feels familiar.',
        ],
        [
          'Short sessions suit little ones.',
          'Decide the cut in advance so the chair time stays brief.',
          'Remember that a few tears do not mean the visit failed.',
        ],
        [
          'Talk about the visit afterwards, and say what went well.',
          'Ask the barber what to say next time, and write it down.',
          'Keep the photo of the cut for the next visit.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How should you prepare a child for a first haircut?',
      variants: [
        ['Talk about the visit a few days before, in plain and cheerful words.', 'Look at photos of haircuts together.', 'Tell your child what the cape, the comb and the mirror are for.'],
        ['Play barbers at home with a comb and a towel.', 'Let your child take a turn doing the combing.', 'Keep it fun, and stop when your child has had enough.'],
        ['Choose a time when your child is rested and fed.', 'Bring a favourite toy to hold.', 'Tell your child that you will be close the whole time.'],
        ['Good preparation is a short chat and a simple plan.', 'Say that the barber will use a comb and clippers, and that the chair is for sitting still.', 'Keep the talk light and simple.'],
        ['Start by showing your child a photo of the cut.', 'Explain the steps in order, from sitting down to looking in the mirror.', 'Practise sitting still for a short while.'],
        ['Keep your own mood relaxed, because children read it.', 'Plan a short outing with no rush.', 'Say what you will do afterwards, so the visit has a happy end.'],
      ],
    },
    {
      q: 'What should you tell the barber before a first haircut?',
      variants: [
        ['Say that it is a first haircut.', 'Say how short you want the sides and how much to leave on top.', 'Mention anything your child does not like, such as the buzz of clippers around the ears.'],
        ['Tell the barber if your child is shy or easily upset.', 'Ask what usually works with young children.', 'Agree on a plan before the cutting starts.'],
        ['Show a photo of the cut you want.', 'Say if you want to start longer and go shorter later.', 'Ask the barber to show your child the tools first.'],
        ['A short chat is enough.', 'Say what your child enjoys, and what has worked at home.', 'Ask to stop for a pause if your child needs one.'],
        ['Mention if your child has a cowlick or a spot where the hair sits oddly.', 'Say how you usually style it.', 'Ask the barber to explain what is happening, so you can tell your child.'],
        ['Tell the barber what a happy visit looks like to you.', 'Ask whether you should sit close or stand back.', 'Check the plan once more before the clippers start.'],
      ],
    },
    {
      q: 'What if your child will not sit still or gets upset?',
      variants: [
        ['Stay calm and ask for a short break.', 'Let your child hold a toy or sit on your lap.', 'Try again in a few minutes, or finish another day.'],
        ['A first haircut does not have to be finished in one go.', 'The barber can tidy what is done and stop there.', 'Come back when your child feels ready.'],
        ['Talk in a soft voice and point to the mirror.', 'Change the tool if the noise is the problem.', 'Praise any moment of sitting still.'],
        ['Tell the barber early, and the barber can adjust the pace.', 'Sit within sight of your child at all times.', 'Remember that tears are common at a first visit.'],
        ['Take your child out of the chair for a short break if you need to.', 'Offer a small treat for trying, and keep it low key.', 'Choose a shorter style next time.'],
        ['Do not argue or rush.', 'Let your child watch the barber at work for a moment.', 'Say that it is fine to stop, and leave on a good note.'],
      ],
    },
  ],
};

export default def;
