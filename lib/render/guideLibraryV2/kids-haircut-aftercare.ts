// V2 guide topic `kids-haircut-aftercare`: looking after a child's haircut afterwards (shape, styling, habits, what to ask next time).
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  when: 'kids-cut',
  allow: ['kids-cut'],
  svcGuides: ['kids-cut'],
  titles: [
    'Looking after a child\'s haircut',
    'After your child\'s haircut',
    'Keeping a child\'s cut tidy at home',
    'Aftercare for a child\'s haircut in {place}',
    'What to do after a haircut at {shop}',
    'A parent\'s aftercare guide',
  ],
  blurbs: [
    'Learn how to keep a child\'s haircut looking neat after the visit.',
    'Read what to do at home after a child\'s haircut.',
    'See how to style and comb a child\'s cut at home.',
    'Learn when to go back for a tidy-up after a child\'s haircut.',
    'Read simple aftercare habits for a child\'s haircut in {place}.',
    'Find out what to ask the barber about caring for the cut at {shop}.',
  ],
  descriptions: [
    'Learn how to keep a child\'s haircut neat at home: combing, styling, bath time habits and when to go back for a tidy-up.',
    'Read simple aftercare advice for a child\'s haircut, from the first night to the next visit.',
    'Find out what to do after a haircut at {shop} in {place}: easy styling, small habits and what to ask next.',
    'Learn how to look after a child\'s cut between visits, and how to describe the shape you want for next time.',
    'Read what to do when a child\'s haircut is finished: look at the shape, comb it, and plan the return visit.',
    'Keep a child\'s haircut tidy with a few easy habits and a clear idea of when it needs another trim.',
  ],
  blocks: {
    intro: {
      variants: [
        // 0: the first day
        [
          'The visit is over, and now the cut has to live in real life: school, play, sleep and bath time.',
          'A few small habits keep a child\'s haircut neat for as long as the shape lasts.',
          'Nothing on this page is difficult, and most of it takes a minute.',
        ],
        // 1: from the mirror
        [
          'Before you leave the chair, look at the cut in the mirror from the front, the sides and the back.',
          'Ask the barber how to comb it and how it will look once it has been slept on.',
          'Those answers shape what you do at home for the next few weeks.',
        ],
        // 2: grows out
        [
          'Children\'s hair changes shape quickly, and a cut with a clean neckline on day one softens as it grows out.',
          'That is normal, and it is the reason a quick tidy-up now and then is worth planning.',
          'Look for the neckline and the sides losing their edge, and that is your sign.',
        ],
        // 3: keep it easy
        [
          'Looking after a child\'s haircut should be easy, because a child will not sit through a long routine.',
          'A comb, a towel and a bit of patience cover most of it.',
          'Keep the habits short and make them part of the morning, and your child will get used to them.',
        ],
        // 4: parents' questions
        [
          'Parents often wonder what to do once the haircut is finished.',
          'The answer is mostly about styling, combing and knowing when to book a tidy-up.',
          'Ask the barber for tips that suit your child\'s hair, because every head is a little different.',
        ],
        // 5: next visit
        [
          'Aftercare begins with the next visit in mind.',
          'Note what you liked about the cut, and what you would change, while it is fresh.',
          'Then use the weeks in between to keep the shape tidy at home.',
        ],
      ],
    },
    points: {
      h: 'Easy habits after the cut',
      variants: [
        // 0: combing and styling
        [
          'Comb the hair the way the barber showed you.',
          'Keep the styling simple, and use a wide comb if the hair is thick or wavy.',
          'Let the hair dry before you comb it into shape, so it sits the way you want.',
          'Ask the barber to show you the parting or the fringe, if there is one.',
        ],
        // 1: leave the shape alone
        [
          'Leave the neckline and the sides alone, and resist the urge to trim them yourself.',
          'Do not cut the fringe at home unless the barber says it is easy to do.',
          'If a bit of hair sticks out, wait until the next visit and ask for it to be evened up.',
          'Take a photo of the cut on the day, so you can compare it as it grows out.',
        ],
        // 2: day to day
        [
          'Put a towel round your child\'s shoulders at bath time, in case any loose hair is left.',
          'Brush off the cape area and the collar when you get home.',
          'Change the pillowcase if loose hairs have collected, so nothing tickles at night.',
          'Make the morning comb a quick, regular part of getting dressed.',
        ],
        // 3: praise and routine
        [
          'Say what you like about the cut, so your child feels good about it.',
          'Let your child pick how to wear it, within reason.',
          'Mention the barber by name next time, if your child took to the visit.',
          'Keep the habit short and cheerful, and praise the effort.',
        ],
        // 4: watching the shape
        [
          'Look at the cut once a week, from the front and the sides.',
          'Watch the neckline and the area behind the ears, because they lose their edge first.',
          'Notice if the fringe starts to fall into your child\'s eyes, which is a good time to ask for a trim.',
          'Plan the next visit when the shape starts to blur.',
        ],
        // 5: what to ask
        [
          'Ask the barber how often to come back for a tidy-up.',
          'Ask what to say next time to get the same cut.',
          'Ask whether a shorter or longer style would suit your child\'s hair.',
          'Keep the answers in a note on your phone.',
        ],
      ],
    },
    steps: {
      h: 'What to do after the visit',
      variants: [
        [
          'Look at the cut in the mirror before you leave the chair, and ask for any change.',
          'Ask the barber how to comb it and style it at home.',
          'Brush off any loose hair when you get home.',
          'Comb it the same way each morning.',
          'Plan the next visit once the edges start to soften.',
        ],
        [
          'Say what you liked about the cut while it is fresh.',
          'Take a photo of the finished cut from the front and the side.',
          'Keep the daily comb simple and quick.',
          'Compare the cut to the photo once a week.',
        ],
        [
          'Check the neckline and the sides before you stand up.',
          'Let your child look in the mirror and say what they think.',
          'Go home and keep the morning routine short.',
          'Ask the barber when to return for a tidy-up.',
        ],
        [
          'Have your child sit on a towel while you brush off loose hair.',
          'Dry the hair before you style it.',
          'Comb it into shape the way the barber showed you.',
          'Praise your child, and say what you like about the new cut.',
        ],
        [
          'Write down what the barber says about the cut.',
          'Leave the edges alone and let the barber tidy them next time.',
          'Look at the shape once a week.',
          'Book a tidy-up when the sides and neckline look soft.',
        ],
        [
          'Start with a quick comb the morning after.',
          'Notice how the hair sits after a night\'s sleep.',
          'Tell the barber next time if a cowlick or a parting needs a different cut.',
          'Plan how short to go the next time.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Look for {shop} at {address} when you plan the return visit.',
          'Check the {link:hours} page for a time that suits your child.',
          'Plan the next trip to {shop} in {place} before the shape grows out.',
        ],
        [
          'Read about {svc:kids-cut} on its own page before you plan the next visit.',
          'Find the way back to {shop} on the {link:location} page.',
          'Pick a time when your child is rested.',
        ],
        [
          'Use {phone} if you have a question about the cut.',
          'Plan the next visit to {shop} in {place} before the edges soften too much.',
          'Say it is a return visit, and describe what you would change.',
        ],
        [
          'Check the {link:services} page to see the cuts you can ask for next time.',
          'Keep a photo of the finished cut to show on the next visit.',
          'Plan the return so it fits your child\'s routine.',
        ],
        [
          'Read the {link:contact} page if you have a question about the haircut.',
          'Look for {shop} at {address} when you plan the day.',
          'Note what to say next time, so the cut stays the same.',
        ],
        [
          'Look at the {link:hours} page, then plan the next trip to {shop}.',
          'Keep the {link:location} page handy for the way there.',
          'Choose a quiet time of day for the next visit.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Keep the habits short and cheerful.',
          'Leave the shaping to the barber, and tidy only what looks loose.',
          'Plan the next visit before the cut looks worn out.',
        ],
        [
          'A child\'s hair changes shape quickly, so the cut will not look the same for long.',
          'Take a photo on the day, and compare it as it grows out.',
          'Tell the barber what you noticed at the next visit.',
        ],
        [
          'Praise your child for sitting through the visit.',
          'Make the morning comb a quick, happy moment.',
          'Ask the barber how to keep the cut tidy at home.',
        ],
        [
          'The edges lose their shape first, so look at the neckline and the sides.',
          'Wait for the barber to tidy them, because home trims can turn out uneven.',
          'Ask for a shorter or longer cut next time if you want a change.',
        ],
        [
          'Say what worked and what did not, and the barber can adjust.',
          'Note how your child felt about the visit.',
          'Keep the routine simple, so your child stays happy about haircuts.',
        ],
        [
          'Ask how often to come back, and write it down.',
          'Look at the cut once a week.',
          'A small tidy-up is easier on a child than a big change.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you look after a child\'s haircut at home?',
      variants: [
        ['Comb it the way the barber showed you.', 'Keep the styling quick and simple.', 'Leave the edges for the barber to tidy.'],
        ['A morning comb is enough for most cuts.', 'Let the hair dry before you style it.', 'Ask the barber for tips that suit your child\'s hair.'],
        ['Brush off loose hair when you get home.', 'Use a towel round the shoulders at bath time.', 'Praise your child for sitting through the cut.'],
        ['Start with a photo of the finished cut.', 'Compare it to the real thing once a week.', 'Plan a tidy-up when the shape starts to blur.'],
        ['Keep the routine short, because children do not like long ones.', 'Make it part of getting dressed.', 'Ask the barber what else would help.'],
        ['Look at the cut from the front, the sides and the back.', 'Notice what has changed since the visit.', 'Tell the barber at the next visit.'],
      ],
    },
    {
      q: 'When does a child need another haircut?',
      variants: [
        ['Look for the neckline and the sides losing their edge.', 'Notice if the fringe is falling into your child\'s eyes.', 'Plan the next visit when the shape starts to blur.'],
        ['It depends on the cut and how fast the hair changes.', 'Ask the barber how often to come back.', 'Use the mirror at home to judge it.'],
        ['A short cut shows its age sooner than a longer one.', 'Check the sides and the back once a week.', 'Come back for a tidy-up before it looks worn out.'],
        ['Your child will tell you, in a way, by pushing hair away from the face.', 'That is a good sign it is time.', 'Ask for the same cut again, or a change.'],
        ['Take a photo on the day of the cut.', 'Compare it to a photo a few weeks on.', 'Plan the return visit from what you see.'],
        ['Look at the haircut next to a photo of the day.', 'If the edges look soft, it is time.', 'Say what you would like different next time.'],
      ],
    },
    {
      q: 'What should you ask the barber after a child\'s haircut?',
      variants: [
        ['Ask how to comb and style the cut at home.', 'Ask how often to come back.', 'Ask what to say next time to get the same cut.'],
        ['Ask whether a shorter or longer style would suit your child\'s hair.', 'Ask how the hair will look after a night\'s sleep.', 'Ask if anything needs a change before you stand up.'],
        ['Ask which parts of the cut will grow out first.', 'Ask how to handle a cowlick or a parting.', 'Ask what you can tidy at home and what to leave.'],
        ['Ask for tips that suit your child\'s hair.', 'Ask if the barber noted anything about the cut.', 'Ask when to book the next visit.'],
        ['Say what you liked, and ask the barber to note it.', 'Ask how to describe the cut next time.', 'Ask what worked well with your child in the chair.'],
        ['Start with the question that matters most to you.', 'Ask it before you stand up.', 'Ask a second one at the next visit.'],
      ],
    },
  ],
};

export default def;
