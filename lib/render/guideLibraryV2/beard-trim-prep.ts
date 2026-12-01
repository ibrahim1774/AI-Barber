// V2 guide topic `beard-trim-prep`: getting ready for a beard trim: what to decide and what to say.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Getting ready for a beard trim',
    'Before your beard trim in {place}',
    'What to decide before a beard trim',
    'Beard trim prep checklist',
    'Preparing for a beard trim',
    'How to prepare for a beard trim',
  ],
  blurbs: [
    'Read what to think about before a beard trim.',
    'Learn how to get ready for a beard trim in {place}.',
    'See what to decide and what to say before you sit down.',
    'Read a short checklist for the day of your beard trim.',
    'Find out what to tell your barber about your beard.',
    'Learn how a little planning makes a beard trim go smoothly.',
  ],
  descriptions: [
    'Learn what to decide and what to say before a beard trim, from the length to the neckline and the cheek line.',
    'Read how to get ready for a beard trim in {place}: the look, the photo and the questions to ask.',
    'A short checklist for your beard trim in {place}: what to decide, what to bring and what to say in the chair.',
    'Get ready for a beard trim with a clear idea of the length, the shape and the edges you want.',
    'Plan a beard trim: choose the look, take a photo and know what to tell your barber before you start.',
    'Read what to think about before and on the day of a beard trim, so the visit goes smoothly.',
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
          'A few minutes of thinking beforehand saves a lot of guessing in the chair.',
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
          'A beard trim can go wrong over a small misunderstanding about length.',
          'Short can mean very different things to different people.',
          'Pick a way to show your barber what you mean, such as a photo or a finger gap between the hair and the face.',
          'Then the trim has a clear target.',
        ],
        [
          'Think of a beard trim as a short conversation with a hands-on ending.',
          'You say what you want, your barber checks the shape, and you agree on a plan before any hair is cut.',
          'This page helps you get the first part ready.',
        ],
        [
          'The most useful thing to bring to a beard trim is a clear picture of what you want.',
          'That can be a photo, a few plain words or a gesture that shows the length.',
          'Whichever you choose, settle it before you sit down.',
        ],
        [
          'You do not need a full plan for a beard trim, only a few clear answers.',
          'Decide how short the cheeks should be, how tidy the neckline should look and how close to keep the moustache.',
          'Those three answers cover most of the conversation.',
        ],
        [
          'A beard trim goes smoothly when you and your barber agree on a target early.',
          'Think about the target before the visit, and write it down in a few words.',
          'A short note on your phone is enough.',
        ],
        [
          'Take a moment to look at your beard the way your barber will.',
          'Brush it downward, check each cheek and look at the line under the jaw.',
          'Then you can point to what you want changed.',
        ],
        [
          'If a past trim left you unhappy, work out why before you book.',
          'Was it the length, the neckline or the cheek line?',
          'Telling your barber the answer helps avoid a repeat.',
        ],
        [
          'Check your beard in daylight before the visit, because indoor lights can hide uneven spots.',
          'Make a note of what you see.',
          'Take that note with you.',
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
          'Tell your barber how often you plan to book a trim, so the shape can fit your routine.',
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
          'Let the beard stay as it is just before the visit, so your barber has length to work with.',
          'You can always go shorter, but you cannot go longer.',
          'Comb your beard on the day, so the length is easy to see.',
          'Leave the edges alone, because the cheek line and neckline are the first things your barber will set.',
        ],
        [
          'Say what you want in plain words, such as short and tidy, full and soft, or a bit shorter than now.',
          'Ask your barber to check the length with a number two guard before cutting.',
          'Say if you would like a finishing touch at the end, and ask whether that is possible.',
          'Ask for a mirror check before the trim ends.',
        ],
        [
          'Think about the occasion, whether it is a photo, an event or an ordinary outing.',
          'A special day often calls for clean edges and a fresh neckline.',
          'Tell your barber what is coming up, so the trim fits the date.',
          'Ask how long the shape will hold before it needs another tidy.',
        ],
      ],
      pool: [
        'Decide on the length for the cheeks and the chin before you sit down.',
        'Say how you want the neckline to sit, whether high and tight or lower and softer.',
        'Tell your barber how you want the moustache to end at the lip.',
        'Bring a photo of a beard you like and say what appeals to you.',
        'Bring a photo of your own beard on a good day.',
        'Mention any swirl or patch in the hair that always seems to stick out.',
        'Say whether you want to follow the natural shape or a stronger outline.',
        'Ask what is realistic for your beard before you commit to a shape.',
        'Comb your beard in good light so the true length is easy to see.',
        'Tell your barber how often you want to come in for a trim.',
        'Ask your barber to check the length with a number two guard before any hair is cut.',
        'Ask for a mirror check before the trim ends.',
        'Say what you do not want, such as a cheek line that sits too high.',
        'Mention an occasion coming up, such as a party or an event.',
        'Say whether you want a small tidy or a bigger change.',
        'Describe the look in plain words, such as short and tidy or full and soft.',
        'Ask how long the shape should hold before another tidy.',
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
          'Decide the length and the neckline you want.',
          'Bring your photo and a few words about the shape.',
          'Ask for a check in the mirror once the trim is done.',
        ],
        [
          'Think about how you wear your beard day to day.',
          'Decide whether you want the same shape or a fresh start.',
          'Choose which point matters most, whether it is the length, the edges or the neckline.',
          'Say it when you sit down, and keep the photo to hand.',
        ],
        [
          'Sit down, and tell your barber how the beard feels right now.',
          'Describe what you want in a few words and show the photo.',
          'Agree on the length before any hair is cut.',
          'Look in the mirror at the end and say if you want anything adjusted.',
        ],
        [
          'Brush the beard downward in good light.',
          'Decide how short you want the cheeks, the chin and the moustache.',
          'Find a photo of a beard with the shape you like.',
          'In the chair, describe the look and show the photo.',
          'Ask your barber to repeat the plan back before any hair is cut.',
        ],
        [
          'Look at your beard in daylight before you book.',
          'Make a short note about the length and the neckline.',
          'Take a photo from the front and the side.',
          'Sit down and describe the look in a few words.',
          'Check the result in the mirror and ask for a small change if needed.',
        ],
        [
          'Think about the occasion and how tidy the beard needs to look.',
          'Choose the length and the neckline you want.',
          'Save a photo on your phone.',
          'Tell your barber about the occasion when you sit down.',
          'Ask for a mirror check before you leave the chair.',
        ],
        [
          'Pick the part of your beard that bothers you most.',
          'Take a close photo of that part.',
          'Write a few words about how you want it to look.',
          'Show the photo and read the words before any hair is cut.',
          'Check that part in the mirror when the trim ends.',
        ],
        [
          'Sit down and describe the length you want on the cheeks and the chin.',
          'Agree on the neckline before any hair is cut.',
          'Ask your barber to pause halfway for a quick check.',
          'Look at the finished shape from the front and the side.',
        ],
        [
          'Comb the beard so the length shows.',
          'Hold a hand mirror up and look at the sides and the back of the jaw.',
          'Decide on one thing to keep and one thing to change.',
          'Share both at the start of the visit.',
          'Ask for a last check in the mirror.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'See the {svc:beard-trim} page before you decide what to ask for.',
          'Look at the {link:hours} page to choose a time that suits you.',
          'Plan to arrive a few minutes early so you can talk through the plan.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Bring your photo and any notes about the shape you want.',
          'Plan a little time at the end for a check in the mirror.',
        ],
        [
          'Use {phone} if you have a question about the trim before you come in.',
          'Tell your barber what you decided when you sit down.',
          'Ask whether a hair and beard visit suits your plan.',
        ],
        [
          'Look for {shop} at {address}.',
          'Bring a photo of the beard you want, and one of your own on a good day.',
          'Say how you want the neckline to sit.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before the visit.',
          'Plan the trip to {shop} in {place}.',
          'Ask what to expect, and say what you hope to leave with.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Think about how the beard should look after the trim, and tell your barber.',
          'Mention how often you want to come back.',
        ],
        [
          'Once you know the look you want, plan the trip to {shop} in {place}.',
          'Check the {link:hours} page for a time that gives you room.',
          'Say the length first, then the neckline.',
        ],
        [
          'Read the {svc:beard-trim} page and think about what you would ask for.',
          'Write the length and the neckline on your phone.',
          'Say both at the start of the visit.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Allow a few minutes at the start to talk through the shape.',
          'Keep your photo ready on your phone.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Pick a time that leaves room for a mirror check at the end.',
          'Bring a short note about the length.',
        ],
        [
          'Use {phone} if you want to ask about the shape before you come in.',
          'Have a photo and a few words ready.',
          'Mention any patch or swirl you want your barber to know about.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take a photo of the finished beard.',
          'Use the photo as a starting point at the next trim.',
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
          'A gesture works just as well as a measurement.',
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
          'Be honest about how much effort you want to put in between visits.',
          'A shape that suits a full schedule is better than one that needs constant work.',
          'Your barber can adjust the trim to match your routine.',
        ],
        [
          'A beard is easy to shorten and hard to lengthen, so go in steps.',
          'Ask your barber to start longer than your target and check the mirror.',
          'You can always ask for a bit more off.',
        ],
        [
          'Look at the beard from the side as well as from the front.',
          'The side view shows the length at the chin and the line along the jaw.',
          'Ask your barber to turn the chair so you can see both views.',
        ],
        [
          'Speak up early if the length looks different from the plan.',
          'A quick word at the start is easier than a correction later.',
          'Your barber can adjust the plan while there is still length to work with.',
        ],
        [
          'A written note on your phone beats trying to remember every detail.',
          'Put the length, the neckline and the moustache on three short lines.',
          'Read the lines out when you sit down.',
        ],
        [
          'If you cannot find the words, point to the spot on your own face.',
          'Pointing at the cheek line or the neckline is easy to understand.',
          'Add a photo if you have one.',
        ],
        [
          'Think about the next few visits as well as this one.',
          'A shape you can keep going is easier to live with than a dramatic change.',
          'Tell your barber how often you plan to come in.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do before a beard trim?',
      variants: [
        [
          'Decide what you want to change, and look at your beard in good light to find out.',
          'Bring a photo if you have one.',
          'Comb the beard on the day so the length is easy to see.',
        ],
        [
          'Think about the length and the neckline, and plan a few words to describe the look.',
          'Leave the beard as it is, so your barber has something to work with.',
          'Arrive a few minutes early to talk through the plan.',
        ],
        [
          'Decide whether you want a small tidy or a bigger change.',
          'That tells your barber which approach to take.',
          'Say it first when you sit down.',
        ],
        [
          'Take a photo of your beard from the front and the side.',
          'The photo shows your barber how the beard looks when it needs work.',
          'Add a photo of a beard you like for comparison.',
        ],
        [
          'Think about how often you want to book a trim.',
          'A shorter beard needs visits more often.',
          'Mention that at the start so the shape can match.',
        ],
        [
          'Pick a time that gives you room, and arrive a little early to talk through the look.',
          'Bring any notes you have made.',
          'Have your photo ready on your phone.',
        ],
        [
          'Write down the length, the neckline and the moustache in a few words.',
          'A short note keeps you from forgetting a detail once you sit down.',
          'Read the note out at the start.',
        ],
        [
          'Check the calendar for the occasion, if there is one.',
          'A photo day or an event may call for clean edges and a fresh neckline.',
          'Tell your barber the date, so the trim fits the day.',
        ],
      ],
    },
    {
      q: 'Should you trim your beard before a visit?',
      variants: [
        [
          'Usually not, because your barber needs length to work with.',
          'A rushed trim before a visit can leave uneven spots.',
          'Comb the beard and leave the rest to the chair.',
        ],
        [
          'It is better to arrive with the beard as it is.',
          'A beard with a little extra length gives your barber more options.',
          'You can always go shorter, but you cannot go longer.',
        ],
        [
          'No, in most cases the beard is easier to shape when you leave it alone beforehand.',
          'Your barber can set the neckline and the cheek line from the natural outline.',
          'A comb is all you need on the day.',
        ],
        [
          'Usually not, but if you already did, say so when you sit down.',
          'Your barber can often shape the beard so it looks intentional.',
          'Bring a photo of what you were aiming for.',
        ],
        [
          'It is usually better not to.',
          'A beard that is a little overgrown is easier to shape than one that was cut unevenly.',
          'Wait for the chair, and describe what you want.',
        ],
        [
          'It depends on how much time has passed since your last trim.',
          'If the beard is very long, a barber may want to shorten the length first.',
          'Ask your barber what they prefer when you book.',
        ],
        [
          'Usually not, because the shape is easier to plan from the full length.',
          'Let your barber see the beard as it sits.',
          'Describe what bothers you, and point to the spot.',
        ],
        [
          'Not usually, since a barber sets the neckline and the cheek line from the natural outline.',
          'Changing those lines beforehand makes the plan harder.',
          'Tell your barber if anything has already changed.',
        ],
      ],
    },
    {
      q: 'What should you say to your barber about your beard?',
      variants: [
        [
          'Say how long you want it, and describe the neckline and the cheek line.',
          'Show a photo if you can.',
          'Add how often you plan to come back.',
        ],
        [
          'Start with what you like, then say what you want to change.',
          'Be clear about the length at the sides and at the chin.',
          'Ask for a mirror check before the end.',
        ],
        [
          'Use plain words, such as short and tidy, full and natural, or sharp and defined.',
          'Add what you do not want.',
          'A short note on your routine helps too.',
        ],
        [
          'Mention any patches or swirls you want to work around.',
          'Ask what shape suits the way your beard comes in.',
          'Say if you want a change or just a tidy.',
        ],
        [
          'Describe the occasion, if there is one.',
          'A special day may call for clean edges.',
          'Tell your barber, so the trim fits the date.',
        ],
        [
          'Say what you hope the beard will look like in a few days, not just right after the trim.',
          'That helps your barber plan the shape.',
          'Ask how long the shape will hold.',
        ],
        [
          'Begin with the part you care about most, such as the neckline or the length.',
          'Your barber can then plan the rest around it.',
          'Check the plan together before the trim begins.',
        ],
        [
          'Tell your barber how you wear your beard on a normal day.',
          'A beard that sits well after a quick brush needs a different shape from one that needs styling.',
          'Say how much effort you want to put in.',
        ],
      ],
    },
    {
      q: 'Should you bring a photo to a beard trim?',
      variants: [
        [
          'Yes, a photo is the quickest way to show the look you want.',
          'Words like short or tidy mean different things to different people.',
          'A picture gives your barber a clear target.',
        ],
        [
          'Yes, bring one of a beard you like and one of your own on a good day.',
          'The first shows the goal and the second shows your starting point.',
          'Say what you like about each.',
        ],
        [
          'It helps a lot, so bring one if you can.',
          'If you do not have a photo, hold your finger and thumb apart to show the length.',
          'A gesture works almost as well.',
        ],
        [
          'Yes, and save the photo on your phone before the visit.',
          'Choose a photo that shows the beard from the front and the side.',
          'Add a short note about what you like.',
        ],
        [
          'A photo is a good idea, though not required.',
          'Plain words work too, such as short and tidy, or full and soft.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'Yes, because a photo shows details that are hard to describe.',
          'The neckline height, the cheek line and the moustache length all show up clearly.',
          'Point to the part you care about most.',
        ],
        [
          'Yes, and make it a recent photo.',
          'An old photo may not match how your beard comes in today.',
          'Tell your barber what you would change from the picture.',
        ],
        [
          'Yes, a photo is one of the most useful things to bring.',
          'Compare the photo with your own beard and note the differences.',
          'Mention what is realistic for your hair.',
        ],
      ],
    },
    {
      q: 'Does the length of your beard matter before a trim?',
      variants: [
        [
          'Yes, because your barber needs enough length to shape the beard.',
          'A beard that is already very short leaves little room for change.',
          'Tell your barber the shape you hope for, so you hear what is possible.',
        ],
        [
          'It matters somewhat, since longer hair gives your barber more options.',
          'You can always go shorter, but not longer.',
          'Arrive with the beard as it is.',
        ],
        [
          'Yes, a little, and a very long beard may be shortened before the shape is set.',
          'A barber often works in stages for a big change.',
          'Ask how many stages the plan needs.',
        ],
        [
          'Yes, and so does the length you hope to end up with.',
          'A big gap between the two means a bigger change.',
          'Ask your barber how to get there in steps.',
        ],
        [
          'It matters, but you do not have to match any particular length.',
          'Arrive as you are and let your barber see how the hair lies.',
          'Describe the look you want and take the plan from there.',
        ],
        [
          'Yes, since the starting length decides what shapes are possible.',
          'A short beard allows a close tidy, and a fuller beard allows more shaping.',
          'Ask your barber what your beard can do.',
        ],
        [
          'Somewhat, and the thickness matters as well as the length.',
          'A thick beard can look very different from a thin beard at the same length.',
          'Show your barber the thick and thin spots.',
        ],
        [
          'Yes, a bit, so avoid changing the length right before the visit.',
          'Your barber can set the lines more easily on a full beard.',
          'Bring a photo of the finished look you want.',
        ],
      ],
    },
  ],
};

export default def;
