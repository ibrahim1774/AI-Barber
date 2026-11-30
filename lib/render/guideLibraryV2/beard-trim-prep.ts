// V2 guide topic `beard-trim-prep`: getting ready for a beard trim: what to decide and what to say.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Getting ready for a beard trim',
    'Before your beard trim in {place}',
    'What to decide before a beard trim',
    'Beard trim prep checklist',
    'Preparing for a beard trim at {shop}',
    'How to prepare for a beard trim',
  ],
  blurbs: [
    'Read what to think about before a beard trim.',
    'Learn how to get ready for a beard trim in {place}.',
    'See what to decide and what to say before you sit down.',
    'Read a short checklist for the day of your beard trim.',
    'Find out what to tell your barber at {shop} about your beard.',
    'Learn how a little planning makes a beard trim go smoothly.',
  ],
  descriptions: [
    'Learn what to decide and what to say before a beard trim, from the length to the neckline and the cheek line.',
    'Read how to get ready for a beard trim at {shop} in {place}: the look, the photo and the questions to ask.',
    'A short checklist for your beard trim in {place}: what to decide, what to bring and what to say in the chair.',
    'Get ready for a beard trim with a clear idea of the length, the shape and the edges you want.',
    'Plan a beard trim: choose the look, take a photo and know what to tell your barber before you start.',
    'Read what to think about the day before and the day of a beard trim, so the visit goes smoothly.',
  ],
  when: 'beard-service',
  allow: ['beard', 'beard-trim'],
  svcGuides: ['beard-trim', 'cut-beard'],
  blocks: {
    intro: {
      variants: [
        [
          'A good beard trim starts before you sit down.',
          'The more clearly you know the length and the shape you want, the easier it is for your barber to deliver it.',
          'A few minutes of thinking at home saves a lot of guessing in the chair.',
        ],
        [
          'Look at your beard in the mirror tonight, in good light.',
          'Notice what bothers you most, whether that is the length, the neckline, the cheeks or the moustache.',
          'That one observation is the most useful thing you can tell your barber.',
        ],
        [
          'There are really only three questions to answer before a beard trim.',
          'Work out how short you want it, how sharp you want the edges, and how much you want the shape to change.',
          'Answer those, and the rest of the visit is easy.',
        ],
        [
          'If this is your first trim with a new barber, a little preparation helps even more.',
          'Your barber has never seen how your beard sits when you are relaxed, so a photo does a lot of the talking.',
          'Bring one, and think about what you liked and disliked last time.',
        ],
        [
          'Most beard trims go wrong because of a small misunderstanding about length.',
          'Short can mean very different things to different people.',
          'Pick a way to show your barber what you mean, such as a photo or a finger gap between the hair and the face.',
          'Then the trim has a clear target.',
        ],
        [
          'Think of a beard trim as a short conversation with a hands-on ending.',
          'You say what you want, your barber checks the shape, and you agree on a plan before any hair is cut.',
          'This page helps you get the first part ready.',
        ],
      ],
    },
    points: {
      h: 'Things to decide and say',
      variants: [
        [
          'Decide on the length for the cheeks and the chin, and say which one matters more to you.',
          'Say how you want the neckline to sit, whether high and tight or lower and softer.',
          'Mention how you want the moustache to end, and whether it should stay clear of the lip.',
          'Tell your barber how often you plan to trim, so the shape can fit your routine.',
        ],
        [
          'Bring a photo of a beard you like, and say what you like about it.',
          'Bring a photo of your own beard on a good day, if you have one.',
          'Point out anything in the photo you would not want, such as the length or the cheek line.',
          'Be ready to say whether you want the same look or a small change.',
        ],
        [
          'Tell your barber if you have a patchy spot you want to work around.',
          'Mention any swirls or turns in the hair that always seem to stick out.',
          'Say if you want the beard to follow the natural shape or to be shaped more strongly.',
          'Ask what is realistic for your beard before you commit.',
        ],
        [
          'Do not trim your beard at home just before the visit.',
          'Your barber needs enough length to work with, so you can always go shorter.',
          'Comb your beard on the day, so the length is easy to see.',
          'Leave the edges alone, because the cheek line and neckline are the first things your barber will set.',
        ],
        [
          'Say what you want in plain words, such as short and tidy, full and soft, or a bit shorter than now.',
          'Ask your barber to check the length with a guard before cutting.',
          'Say if you would like a finishing touch at the end, and ask whether that is possible.',
          'Ask for a mirror check before the trim ends.',
        ],
        [
          'Think about the occasion, whether it is a photo, an event or an ordinary week.',
          'A special day often calls for slightly crisper edges and a fresh neckline.',
          'Tell your barber what is coming up, so the trim fits the date.',
          'Ask how long the shape will hold before it needs another tidy.',
        ],
      ],
    },
    steps: {
      h: 'The day before and the day of',
      variants: [
        [
          'Look at your beard in good light and decide what you want to change.',
          'Find a photo that shows the look, or take one of your own beard.',
          'Comb the beard the morning of your visit so the length is easy to see.',
          'Arrive a few minutes early and tell your barber what you decided.',
        ],
        [
          'Write down two or three words that describe the beard you want.',
          'Choose the length for the cheeks, the chin and the moustache.',
          'Decide how the neckline should sit.',
          'Say it all in the chair, and ask your barber to repeat it back.',
        ],
        [
          'Leave your beard alone for a few days before the trim, apart from a comb.',
          'Take a photo from the front and from the side.',
          'Think of one thing you want to keep and one thing you want to change.',
          'Share both with your barber at the start of the visit.',
        ],
        [
          'Check your calendar and decide how much time you have.',
          'Pick a time on the {link:hours} page that suits you.',
          'Bring your photo and a few words about the shape.',
          'Ask for a check in the mirror once the trim is done.',
        ],
        [
          'Think about how you wear your beard day to day.',
          'Decide whether you want the same shape or a fresh start.',
          'Choose what you want to say first, whether it is the length, the edges or the neckline.',
          'Say it at the start of the visit and keep the photo to hand.',
        ],
        [
          'Sit down, and tell your barber how the beard feels right now.',
          'Describe what you want in a few words and show the photo.',
          'Agree on the length before the clippers come out.',
          'Look in the mirror at the end and say if you want anything adjusted.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Read about {svc:beard-trim} on its own page before you decide what to ask for.',
          'Look at the {link:hours} page to choose a time that suits you.',
          'Plan to arrive a few minutes early so you can talk it through.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Bring your photo and any notes about the shape you want.',
          'Plan a little time at the end for a check in the mirror.',
        ],
        [
          'Use {phone} if you have a question about the trim before you come in.',
          'Read about {svc:cut-beard} on its own page if you want your hair and beard done together.',
          'Tell your barber what you decided when you sit down.',
        ],
        [
          'Look for {shop} at {address} when you head over.',
          'Bring a photo of the beard you want, and one of your own on a good day.',
          'Say how you want the neckline to sit.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Plan your trip to {shop} in {place} with a little time to spare.',
          'Ask what to expect, and say what you hope to leave with.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Think about how the beard will look after the trim, and tell your barber in {place}.',
          'Mention how often you plan to come back.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Start a little longer than you think you want, because length is easy to take off and hard to put back.',
          'You can always ask for a second pass.',
          'It is much better to go short in two steps than in one.',
        ],
        [
          'A photo works better than words.',
          'If you do not have one, hold your finger and thumb apart to show the length.',
          'Your barber will understand a gesture instantly.',
        ],
        [
          'Say what you do not want as well as what you do.',
          'Something like not too short on the cheeks tells your barber a lot.',
          'It also keeps you from a result you would regret.',
        ],
        [
          'You are allowed to ask for a change in the middle of the trim.',
          'If the length looks wrong in the mirror, say so straight away.',
          'A calm word early is easier than a fix at the end.',
        ],
        [
          'If you are nervous about a new look, ask for a small change first.',
          'You can always go further next time.',
          'Take a photo afterwards to remember what you chose.',
        ],
        [
          'Be honest about how much effort you want to put in at home.',
          'A shape that suits a busy week is better than one that needs daily work.',
          'Your barber can adjust the trim to match your routine.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do before a beard trim?',
      variants: [
        ['Look at your beard in good light and decide what you want to change.', 'Bring a photo if you have one.', 'Comb it on the day so the length is easy to see.'],
        ['Leave the edges alone, so your barber has something to work with.', 'Think about the length and the neckline.', 'Plan a few words to describe the look.'],
        ['Decide whether you want a small tidy or a bigger change.', 'That helps your barber choose the right approach.', 'Say it first when you sit down.'],
        ['Take a photo of your beard from the front and the side.', 'It shows your barber how it looks when it needs work.', 'Add a photo of a beard you like for comparison.'],
        ['Think about how long you want to go between trims.', 'A shorter beard needs more frequent visits.', 'Mention this at the start so the shape can match.'],
        ['Check the {link:hours} page and pick a time that gives you room.', 'Arrive a little early to talk through the look.', 'Bring any notes you have made.'],
      ],
    },
    {
      q: 'Should you trim your beard before a visit?',
      variants: [
        ['It is usually better not to.', 'Your barber needs length to work with, and a home trim can leave uneven spots.', 'Comb it and leave the rest to the chair.'],
        ['A tiny tidy on the neck is fine if it is bothering you.', 'Anything bigger can make it harder to shape the beard.', 'If you did trim, tell your barber what you did.'],
        ['Hair that is a little longer gives your barber more options.', 'You can always go shorter, but not longer.', 'Show up with the beard as it is.'],
        ['If you already trimmed and it went wrong, say so.', 'Your barber can often make it look intentional.', 'Bring a photo of what you were aiming for.'],
        ['Think of the trim as a reset.', 'A beard that is a bit overgrown is easier to shape than one cut unevenly.', 'Leave the clippers in the drawer until after the visit.'],
        ['It depends on how much time has passed since your last trim.', 'If the beard is very long, a barber may want to shorten it first.', 'Ask your barber what they prefer.'],
      ],
    },
    {
      q: 'What should you say to your barber about your beard?',
      variants: [
        ['Say how long you want it, and describe the neckline and the cheek line.', 'Show a photo if you can.', 'Add how often you plan to come back.'],
        ['Start with what you like, then say what you want to change.', 'Be clear about the length at the sides and at the chin.', 'Ask for a mirror check before the end.'],
        ['Use plain words, such as short and tidy, full and natural, or sharp and defined.', 'Add what you do not want.', 'A short note on your routine at home helps too.'],
        ['Mention any patches or swirls you want to work around.', 'Ask what shape suits the way your beard comes in.', 'Say if you want a change or just a tidy.'],
        ['Describe the occasion, if there is one.', 'A special day may call for sharper edges.', 'Tell your barber, so the trim fits the date.'],
        ['Say what you hope the beard will look like in a few days, not just right after the trim.', 'That helps your barber plan the shape.', 'Ask how long it will hold.'],
      ],
    },
  ],
};

export default def;
