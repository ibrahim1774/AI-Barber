// V2 guide topic `beard-care-basics`: what a good beard routine is (brushing, steady shape and length, spotting a soft neckline) and what to ask your barber.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Beard care basics',
    'Keeping a beard looking sharp in {place}',
    'Beard shape and upkeep guide',
    'A simple beard routine',
    'What to ask your barber about your beard',
    'How to keep your beard in shape',
  ],
  blurbs: [
    'Read the basics of a good beard routine.',
    'Learn what to ask your barber about your beard in {place}.',
    'See how brushing, shape and length fit into a simple routine.',
    'Read how to spot a soft neckline and what to say about it.',
    'Learn how to describe the beard you want to your barber.',
    'Find out how often to book a beard trim and what to bring.',
  ],
  descriptions: [
    'Learn the basics of a good beard routine: brushing, a steady shape and length, and what to ask your barber.',
    'Read what to ask your barber about your beard, from the shape to the neckline, in {place}.',
    'A short guide to beard upkeep: what to check in the mirror, what to ask and when to book a trim.',
    'Keep your beard looking deliberate with a few simple habits and a clear idea of the shape you want.',
    'Plan your beard routine: brushing, the outline and the right moment to book a trim in {place}.',
    'Read what a good beard routine involves, and what to say to your barber when the shape starts to drift.',
  ],
  when: 'beard-service',
  allow: ['beard', 'beard-trim'],
  svcGuides: ['beard-trim', 'cut-beard'],
  blocks: {
    intro: {
      variants: [
        [
          'A good beard comes down to three things: the shape, the length and the edges.',
          'Your part is simple, because a brush or a comb keeps the hair lying flat.',
          'The shaping and the trimming belong in the barber chair, and a barber can set them up so the beard stays easy to live with.',
        ],
        [
          'Every beard grows in its own way, so the shape that suits your friend may not suit you.',
          'Look at where the hair is thick, where it is patchy and where it swirls or turns.',
          'Then ask your barber which shape and which length suit your face and those spots.',
        ],
        [
          'If your beard looks messy, the cause is usually the outline and not the length.',
          'A clear line on the cheeks and a clear line under the chin make even a long beard look intentional.',
          'Your barber sets those lines, and your job is to notice when they start to go soft.',
        ],
        [
          'Think of a beard like a hedge in a garden.',
          'It looks right when the length is even, the edges are crisp and the shape stays about the same from one trim to the next.',
          'Regular visits are easier than a big rescue job every few months.',
        ],
        [
          'Brushing and booking are the two habits that matter most.',
          'A brush or a comb keeps the hair lying flat and pointing the same way, and a regular trim from your barber keeps the length even.',
          'This page covers both, plus the questions worth asking in the chair.',
        ],
        [
          'Before your next visit, decide what you want the beard to do.',
          'Do you want it short and close, full and soft, or somewhere in between?',
          'Your answer tells your barber a lot, and it decides how often you will want to come in.',
        ],
        [
          'Beard care is mostly about noticing small things early.',
          'A neckline that has crept up, a cheek line that has gone soft or a length that looks uneven all show up in the mirror before anyone else sees them.',
          'Spot them early, and a quick visit sorts them out.',
        ],
        [
          'A beard looks tidy when it has a plan.',
          'Decide on a length, decide where the neckline sits and decide how the cheeks look.',
          'Your barber can set all three, and a brush keeps the hair lying neatly in between.',
        ],
        [
          'Start with the question of how much time you want to spend on your beard.',
          'A short, close beard needs visits more often, and a fuller one needs a steady brush and a tidy outline.',
          'Tell your barber which kind of routine you prefer, and the shape can be planned around it.',
        ],
        [
          'The shape of your jaw, the way the hair turns on your chin and the thickness on your cheeks all decide what a beard can do.',
          'A barber looks at those details before suggesting a length.',
          'Ask what your own beard can do, and listen to the answer.',
        ],
        [
          'Brush the beard the way the hair lies, and look at it in daylight.',
          'Notice where it is full, where it is thin and where it points in a different direction.',
          'Those notes help your barber plan the shape in a few minutes.',
        ],
        [
          'A beard does not need much to look cared for.',
          'A tidy neckline, an even length and a brushed finish do most of the work.',
          'Ask your barber about each of those the next time you sit down.',
        ],
        [
          'Start with the outline when you think about a beard, because it shapes everything else.',
          'The line on the cheeks and the line under the jaw show whether the beard was planned.',
          'Your barber sets both, and you can check them in the mirror between visits.',
          'If they look soft, that is the moment to book.',
        ],
        [
          'A beard has three zones worth looking at: the cheeks, the chin and the moustache.',
          'Each one can drift at its own pace, so look at them one by one.',
          'Brush the beard flat first, because it makes the differences easier to see.',
          'Then describe what you noticed to your barber.',
        ],
        [
          'Length is the part of a beard people notice first, and it is also the part that changes most slowly.',
          'Edges change faster, so a beard can look tired even when the length is still right.',
          'Ask your barber to reset the edges when that happens.',
          'A short visit can be enough.',
        ],
        [
          'If you are new to keeping a beard, begin with a photo of one you like.',
          'Show it to your barber and ask how close your own hair can get.',
          'Some details, such as the way the hair turns on the chin, are hard to change.',
          'A plain conversation about that saves disappointment.',
        ],
        [
          'A beard routine can be as short as a brush in the morning and a look in the mirror.',
          'The bigger jobs, such as the neckline, the cheek line and an even length, belong in the barber chair.',
          'Know which jobs are which, and the routine feels easy.',
          'Ask your barber to confirm the split for your beard.',
        ],
        [
          'Different beards need different rhythms.',
          'A short, sharp beard shows every small change, while a longer one hides them for a while.',
          'Ask your barber where your beard sits on that scale.',
          'The answer sets how often you will want a visit.',
        ],
      ],
    },
    points: {
      h: 'Habits worth keeping',
      variants: [
        [
          'Comb or brush the beard the way it naturally lies, then check the length in the mirror.',
          'Look at the neckline and see whether it still sits at the line you asked for.',
          'Check the cheek line too, because it is the first place a beard looks untidy.',
          'Look at the beard in daylight once in a while, because bathroom lights hide uneven spots.',
        ],
        [
          'Decide on one length and keep to it, so the beard looks the same from one visit to the next.',
          'Ask which guard length your barber used, and write it down.',
          'Brush the beard downward and then outward, so you can see the full length in the mirror.',
          'Check both sides, because a beard can look longer on one cheek than the other.',
        ],
        [
          'Look at the moustache first, because it is the part people notice first.',
          'Ask your barber how long to keep it and where it should end at the lip.',
          'Match the length of the moustache to the rest of the beard.',
          'Ask how to blend the two if they never quite meet.',
        ],
        [
          'Leave the cheek line to your barber, and mention it when it looks soft.',
          'Say so when the neckline starts to creep upward toward the chin.',
          'Brush through the beard before a visit, so your barber sees where the hair really sits.',
          'Take a photo after a good trim and use it as your guide next time.',
        ],
        [
          'Tell your barber what you like about your beard, and what bothers you.',
          'Point to the spots that swirl or turn and ask how to work with them.',
          'Ask how a different length would change the shape of your face.',
          'Mention how often you want to come in, and plan around that.',
        ],
        [
          'Do not chase a beard that is the same everywhere, because very few are.',
          'Ask for a clean line around the beard and a consistent length, and let the natural shape do the rest.',
          'Pay attention to the chin, where the hair often swirls and turns.',
          'Step back from the mirror now and then to see the shape the way other people do.',
        ],
      ],
      pool: [
        'Brush the beard in the direction the hair lies.',
        'Check the length in the mirror from the front and from each side.',
        'Check that the neckline still sits at the line you asked for.',
        'Look at the cheek line in daylight, because bathroom lights hide uneven spots.',
        'Ask your barber which guard number was used on your beard.',
        'Write down the guard number your barber used for your beard.',
        'Take a photo of your beard after a good trim.',
        'Say how short you want the cheeks and how full you want the chin.',
        'Ask your barber how long to keep the moustache and where the moustache should end at the lip.',
        'Describe the neckline you want, whether high and tight or lower and softer.',
        'Point to any swirl or patch and ask how to work with the hair there.',
        'Tell your barber how much time you want to spend on your beard in the morning.',
        'Ask how often to come in for a tidy of the edges.',
        'Step back from the mirror to see the beard the way other people do.',
        'Mention any spot where the left cheek and the right cheek look uneven.',
        'Say whether you want a short and close beard or a fuller and softer one.',
        'Brush through the beard before you sit down, so the real length shows.',
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Brush or comb the whole beard so it lies flat and neat.',
          'Look in the mirror and check the length from the front and from each side.',
          'Notice whether the edges at the cheeks and under the jaw still look crisp.',
          'Book a visit when the shape has drifted from the one you asked for.',
        ],
        [
          'Look at your beard in good light and decide what looks off.',
          'Check the neckline, because a high and tidy line makes the whole beard look natural.',
          'Look at the cheek line and see whether it is still soft and gently curved.',
          'Finish by checking that the moustache and the beard still blend together.',
        ],
        [
          'Comb the beard downward and look for the longest hairs.',
          'Compare the length at the chin with the length on the cheeks.',
          'Write down what you notice, so you can tell your barber in a few words.',
          'Ask which length and shape would suit your face at the next visit.',
        ],
        [
          'Take a photo of the beard on a good day.',
          'Compare it with the mirror every few days.',
          'When the edges look fuzzy, plan a visit for the neckline and the cheeks.',
          'When the length looks uneven, ask your barber to bring it back to the same guard length.',
          'Book the next one before you leave the chair.',
        ],
        [
          'Start with the part that bothers you most, whether that is the neckline, the cheeks or the moustache.',
          'Take a photo of it, so you can show your barber exactly what you mean.',
          'Describe the shape you want in a few plain words.',
          'Finish with a comb through the whole beard and one last look from the front.',
        ],
        [
          'Brush the beard so the hair lies flat and neat.',
          'Notice the moustache, because it is the easiest part to see.',
          'Check the sides, then the chin, then the neckline.',
          'Compare the left and the right in the mirror, and tell your barber about any difference.',
        ],
        [
          'Brush the beard in the direction the hair lies.',
          'Look in the mirror from the front and then from each side.',
          'Pick the one thing that bothers you most, such as the neckline or the cheeks.',
          'Take a photo of that spot so you can show your barber.',
          'Book a visit and describe what you saw.',
        ],
        [
          'Stand in good light with a hand mirror in one hand.',
          'Check the neckline at the back of the jaw.',
          'Compare the left cheek with the right cheek.',
          'Look at the moustache and the lip line.',
          'Write down what looks uneven and mention it at the next visit.',
        ],
        [
          'Decide how short and how full you want the beard.',
          'Find a photo of the shape you like.',
          'Sit down and describe the length, the neckline and the cheeks.',
          'Ask which guard number your barber plans to use.',
          'Check the result from the front and the side before you stand up.',
        ],
        [
          'Before a visit, brush the beard and look at where the hair points.',
          'In the chair, say what you like and what you would change.',
          'Ask your barber to set the neckline and the cheek line.',
          'Look at the result in the mirror and ask for any small change.',
          'Take a photo for the next visit.',
        ],
        [
          'Look at your beard in daylight and decide whether the length still suits you.',
          'Check the edges at the cheeks and under the jaw.',
          'Book a tidy when the edges look soft.',
          'Take a photo after the tidy and keep the photo for reference.',
        ],
        [
          'Brush the beard downward, then outward.',
          'See where the longest hairs sit.',
          'Compare the chin with the cheeks.',
          'Describe any difference to your barber in a few words.',
          'Agree on one even length before any hair is cut.',
        ],
        [
          'Brush the beard flat in good light.',
          'Look at the neckline first, then the cheek line on each side.',
          'Check the length at the chin from the side.',
          'Take a photo of anything that looks uneven.',
          'Show the photo to your barber and say what you would like changed.',
        ],
        [
          'Before you book, decide whether you want a small tidy or a new shape.',
          'Pick a photo that matches the idea.',
          'In the chair, describe the length, the neckline and the cheeks in plain words.',
          'Ask your barber to check the shape with you in the mirror.',
          'When you are happy, save a photo for the next visit.',
        ],
        [
          'Run a comb through the beard from the cheeks down to the chin.',
          'Notice where the longest hairs sit.',
          'Compare the left side with the right side.',
          'Look at the moustache and see whether it still blends in.',
          'Write down what you saw so you can describe it in a few words.',
        ],
        [
          'Stand by a window and hold a hand mirror behind you.',
          'Check the back of the jaw and the neckline.',
          'Look at the cheeks from the front.',
          'Make a note of any line that looks soft.',
          'Mention the note when you plan the next visit.',
        ],
        [
          'Think about how much time you want to give the beard on a normal morning.',
          'Tell your barber, and ask which shape fits that routine.',
          'Agree on the length, and ask which guard number is planned.',
          'Watch the edges as they are set, and say if a line sits too high or too low.',
          'Last, ask how to keep the shape between visits.',
        ],
        [
          'Take a photo of the beard right after a visit.',
          'A few days later, take a second photo from the same angle.',
          'Compare the two and see which part changed first.',
          'Tell your barber what you found.',
          'Plan the next visit around the part that softened.',
        ],
      ],
    },
    local: {
      h: 'Plan a beard visit',
      variants: [
        [
          'See the {svc:beard-trim} page for what your barber can do with the shape.',
          'Check the {link:hours} page before you pick a time.',
          'Say how you want the neckline and the cheek line to look when you sit down.',
        ],
        [
          'Look for {shop} at {address}.',
          'Bring a photo of a beard you like, so the shape is easy to describe.',
          'Mention how often you want to come back.',
        ],
        [
          'Use {phone} if you have a question about your beard before the visit.',
          'Ask your barber how long a change of shape will take.',
          'Bring a photo of the beard you want.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Tell your barber how short you want the sides and how full you want the chin.',
          'Ask what you can do between visits to keep the lines.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Take a photo of the beard before you go, so you can show how it looks when it needs work.',
          'Ask your barber which guard length was used, so you can ask for that length again.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question about your beard.',
          'Take a photo from your last good trim.',
          'Plan the next visit before the shape drifts too far.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Check the {link:hours} page for a time that suits you.',
          'Say which part of the shape matters most to you.',
        ],
        [
          'See the {svc:cut-beard} page if you want the cut and the beard done together.',
          'Think about the length you want for the beard and for the hair, and say so in the chair.',
          'Bring a photo of the cut and the beard you like.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Arrive a few minutes early so you can talk through the shape.',
          'Have a photo of the shape you want ready on your phone.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Think about the neckline you want before you go.',
          'Write down any questions about the length.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Plan the next beard visit before the shape drifts too far.',
          'Ask how long the shape should hold.',
        ],
        [
          'Read the {link:contact} page if you want to ask about a shape before you book.',
          'Describe the beard in a few words so the answer is clear.',
          'Add a photo if you can.',
        ],
        [
          'Visit {shop}.',
          'Check the {link:hours} page first, so the visit fits your day.',
          'Bring a photo of the beard you want, and say how short you would like the edges.',
        ],
        [
          'Read about {svc:beard-trim} before you decide how much to change.',
          'Think about the length, the neckline and the cheeks.',
          'Write down your answers so you can say them in the chair.',
        ],
        [
          'Open the {link:services} page when you are ready to choose what to ask for.',
          'Pick the option that matches the change you have in mind.',
          'A photo of the shape you like helps.',
        ],
        [
          'Check the {link:hours} page, then choose a time when you can talk through the shape.',
          'Say which part of the beard matters most to you.',
          'Bring a photo of the beard on a good day.',
        ],
        [
          'Use {phone} if you want to ask about a beard shape before you come in.',
          'Describe the beard in plain words, such as short and close or full and soft.',
          'Mention any patches or swirls your barber should know about.',
        ],
        [
          'Find the way to {shop}.',
          'Read the {link:contact} page if a question about the shape comes up first.',
          'Write down your questions about the beard so you remember them in the chair.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Ask for less off than you think you need, because hair does not go back on.',
          'A barber can always go shorter at the next visit if the length is still too long.',
          'A slow change beats a big surprise every time.',
        ],
        [
          'The outline does most of the work, so talk to your barber about the neckline and the cheeks.',
          'A clean edge makes a beard look cared for, whatever the length.',
          'If you are short on time, book a visit for the edges only.',
        ],
        [
          'Remember the guard length your barber used, and write it down.',
          'That way the beard stays the same length from one visit to the next.',
          'It is also a handy thing to tell your barber.',
        ],
        [
          'Beards look different from the side and from the front, so check both.',
          'Hold a hand mirror behind you to see the neckline.',
          'Ask someone you trust to look when you cannot tell.',
        ],
        [
          'If the shape is not working, say so, and ask your barber for a different one.',
          'A change in length or in the cheek line can alter the whole look.',
          'Small changes between visits are easier to judge than big ones.',
        ],
        [
          'A beard does not need a complicated routine.',
          'A comb, a steady brushing habit and a regular visit are enough to start with.',
          'Your barber can tell you which habits suit your beard.',
        ],
        [
          'A beard looks tidy when the lines stay steady from one visit to the next.',
          'Ask your barber to keep the neckline and the cheek line where they were set.',
          'Small drifts are easier to fix than big ones.',
        ],
        [
          'Judge your beard after a brush, not before.',
          'Hair that lies flat shows the real length and the real shape.',
          'Do that before you tell your barber what bothers you.',
        ],
        [
          'Do not copy a shape from a photo without thinking about your own hair.',
          'The way the hair turns on your cheeks and chin may differ from the photo.',
          'Ask your barber what is realistic.',
        ],
        [
          'Tell your barber if the beard looks uneven even when it feels fine.',
          'Your barber can often see what you mean once you point to the spot.',
          'A quick comparison of the left cheek and the right cheek helps.',
        ],
        [
          'Take a quick look at your beard from the side now and then.',
          'The profile shows the length at the chin and the line along the jaw.',
          'Mention anything that looks off at the next visit.',
        ],
        [
          'A good beard routine is one you will actually follow.',
          'Choose a brush habit that fits your morning and a visit rhythm that fits your calendar.',
          'Your barber can help you pick a shape that suits your routine.',
        ],
        [
          'Keep one photo of the beard at its sharpest on your phone.',
          'It shows your barber the length and the outline you want to return to.',
          'Update the photo whenever you settle on a new shape.',
        ],
        [
          'A change to the neckline is easy to see and easy to talk about.',
          'Raise it or lower it a little, and the whole beard looks different.',
          'Ask your barber to show where a new line would sit before it is set.',
        ],
        [
          'Do not judge a beard on a bad morning.',
          'Brush it, give it a moment in good light and look again.',
          'Decide on any change once you have seen it flat and tidy.',
        ],
        [
          'A beard that suits a busy routine is better than a fancy one you cannot keep up.',
          'Tell your barber how much time you really have.',
          'A simple shape often looks neat for longer.',
        ],
        [
          'Compare the two cheeks before you leave the chair.',
          'One side often sits a little higher than the other, and it is easy to adjust while you are still there.',
          'Say so right away, and your barber can balance them.',
        ],
        [
          'If you change barbers, bring a photo and the guard length you were given.',
          'Those two details help a new barber match the beard you already like.',
          'Add a line about how the neckline was set.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How often should you book a beard trim?',
      variants: [
        [
          'It depends on the length and on how quickly your hair comes in.',
          'Short beards lose their shape sooner, while longer ones forgive a little more.',
          'Book when the edges look fuzzy or the length looks uneven.',
        ],
        [
          'Book when the neckline and the cheek line start to look soft.',
          'Those are the first parts to lose their shape.',
          'A quick tidy-up by your barber keeps the beard on track.',
        ],
        [
          'There is no fixed rhythm, and you can settle into one that matches your routine.',
          'A quick tidy-up by your barber now and then, with a fuller trim when the length bothers you, keeps the shape steady.',
          'Ask your barber what suits your beard.',
        ],
        [
          'Use the mirror as your guide and not the calendar.',
          'Take a photo on a good day and compare as the beard changes.',
          'Go back when the shape no longer matches the photo.',
        ],
        [
          'A very short beard needs visits more often than a long one.',
          'A longer beard hides small differences in length but shows a messy neckline.',
          'Pick the rhythm that keeps the edges tidy.',
        ],
        [
          'Ask your barber how long your shape usually holds up.',
          'A barber can see how your hair comes in and how fast the lines blur.',
          'Use that as your starting point and adjust.',
        ],
        [
          'Plan around your calendar as well as your mirror.',
          'If you have an event coming up, book the trim a little before it.',
          'A tidy just ahead of the date looks sharp without a big change.',
        ],
        [
          'Book the next visit before you leave the chair.',
          'Your barber knows how the shape sits and can suggest the timing.',
          'You can move the visit if the beard looks fine when the day comes.',
        ],
        [
          'Book a beard trim when the outline starts to look soft, rather than by a fixed schedule.',
          'The neckline and the cheek line usually go first.',
          'Short beards show that sooner than long ones.',
          'Check the mirror every so often and you will know.',
        ],
        [
          'It depends on how short you keep the beard and how much the edges matter to you.',
          'A close, sharp beard wants visits more often than a full, soft one.',
          'Ask your barber which rhythm fits your shape.',
          'Then change it as you see how the beard behaves.',
        ],
        [
          'Every few weeks is a fair start, and your barber can suggest a rhythm once the shape has settled.',
          'A barber can see how your hair comes in and how quickly the lines blur.',
          'Try that rhythm and note how the beard looks near the end of it.',
          'Move the next visit earlier or later to suit.',
        ],
        [
          'Book it a little before anything you want to look tidy for, such as an event or a photo.',
          'For ordinary stretches, let the mirror decide.',
          'If the edges look fuzzy or the length looks uneven, it is time.',
          'Ask your barber to plan the next visit before you leave.',
        ],
      ],
    },
    {
      q: 'What should you tell your barber about your beard?',
      variants: [
        [
          'Say how long you want it and how it should look at the neckline and the cheeks.',
          'Mention any patches or swirls you want to work around.',
          'Bring a photo if you have one.',
        ],
        [
          'Start with what you want to keep, then say what you want to change.',
          'That helps your barber see the shape you have in mind.',
          'Ask for a quick check in the mirror before you leave.',
        ],
        [
          'Describe the look in simple words, like short and close, full and soft, or tidy and natural.',
          'Add how often you plan to come in.',
          'Ask which guard length your barber used.',
        ],
        [
          'Say what bothers you about the beard right now.',
          'It might be the neckline, the cheek line or the moustache.',
          'Pointing to the spot is often the clearest way.',
        ],
        [
          'Tell your barber how much time you want to spend on the beard between visits.',
          'A barber can suggest a shape that needs less work.',
          'Ask how to keep the lines between visits.',
        ],
        [
          'Share any style you have tried before and what you liked about it.',
          'Say what went wrong last time too.',
          'A photo of the beard on a good day is useful.',
        ],
        [
          'Mention the occasion if there is one, such as a photo or an event.',
          'Your barber can pick a length and a neckline that fit the date.',
          'Ask how long the shape should hold.',
        ],
        [
          'Say whether you want a small tidy or a bigger change.',
          'That tells your barber how much to take off.',
          'Mention the point where you would want your barber to stop and check with you.',
        ],
        [
          'Tell your barber the length you want, and where the neckline and the cheek line should sit.',
          'Add anything unusual about the way your hair comes in, such as a swirl or a thin patch.',
          'Say how much you want to look after the beard on a normal morning.',
          'A photo makes all of this quicker.',
        ],
        [
          'Start with the look you want in a few plain words, such as close and tidy or full and soft.',
          'Then say what you do not want, because that rules things out quickly.',
          'Point to any spot that has bothered you in the past.',
          'Ask your barber to repeat back what you agreed before the work starts.',
        ],
        [
          'Tell your barber what you liked and what you disliked about your last beard trim.',
          'That gives a clear starting point for the next one.',
          'Mention the guard length if you remember it, and the way the neckline sat.',
          'If this is a new barber, a photo of the last result is a useful extra.',
        ],
        [
          'Say whether you want a small tidy or a bigger change, and let your barber pick the approach.',
          'A tidy keeps the length and resets the edges, while a change may alter the length or the outline.',
          'Share any event or photo date that is coming up.',
          'Ask how soon after the visit the shape will look settled.',
        ],
      ],
    },
    {
      q: 'What can you do for your beard between visits?',
      variants: [
        [
          'Brush or comb the beard so the hair lies flat and points the same way.',
          'Leave the shaping and the trimming to your barber.',
          'Check both sides in the mirror now and then.',
        ],
        [
          'Keep an eye on the neckline and the cheek line, because those change first.',
          'When they start to look soft, make a note and tell your barber.',
          'Ask your barber to set the lines, then follow them with your eye.',
        ],
        [
          'Ask your barber which guard length was used, so you can ask for that length again.',
          'A barber often finishes the edges with trimmers, and you can ask how the line is chosen.',
          'Keep a photo of the shape you liked.',
        ],
        [
          'Compare the mirror with a photo of the shape you want.',
          'Hold the photo up next to the mirror and look at the edges.',
          'If you are not sure, ask your barber at the next visit.',
        ],
        [
          'A quick brush fits between visits, and a visit still does the shaping.',
          'A barber can reset the shape and even out uneven spots.',
          'Then you can keep the beard tidy until the next time.',
        ],
        [
          'Check your beard in good light.',
          'Look at the back of the jaw and the chin, where uneven spots hide.',
          'Book a visit when the beard looks close to needing one, because a small tidy is easier than a big fix.',
        ],
        [
          'Brush the beard in the direction the hair lies.',
          'Notice whether the length looks even from the front and the side.',
          'Take a photo when the beard looks right, and keep the photo for your barber.',
        ],
        [
          'Leave the edges to your barber and watch for change.',
          'Notice when a stray hair on the neckline bothers you.',
          'Ask your barber about a quick tidy for the edges only.',
        ],
        [
          'Brush or comb it so the hair lies flat, and leave the shaping to your barber.',
          'Check the neckline and the cheek line in the mirror now and then.',
          'Note anything that looks soft, and take a photo of it.',
          'Show the photo at the next visit.',
        ],
        [
          'The most useful thing between visits is to look, not to cut.',
          'Stand in good light and check each side, the chin and the moustache.',
          'Write down what drifts first, because that tells your barber where to focus.',
          'A short note is enough.',
        ],
        [
          'Keep a steady brushing habit and watch for the first sign of a soft edge.',
          'When the outline loses its crisp look, plan a tidy instead of waiting for the length to bother you.',
          'A small visit is easier than a big reset.',
          'Ask your barber what to watch for on your own beard.',
        ],
        [
          'Brush it in the direction the hair lies, and compare it with a photo from a visit that went well.',
          'If the two have drifted apart, you have your answer.',
          'Leave any reshaping to your barber, who can set the lines again.',
          'Bring the photo to show the target.',
        ],
      ],
    },
    {
      q: 'Should you use a brush or a comb on your beard?',
      variants: [
        [
          'Either works, so choose the one that lies flat on your beard and feels comfortable.',
          'A brush suits a short or medium beard, and a comb helps with a longer one.',
          'Ask your barber which suits your length.',
        ],
        [
          'It depends on the length, so ask your barber which suits your beard.',
          'A brush smooths shorter hair, and a comb separates longer hair.',
          'Use the direction the hair lies in.',
        ],
        [
          'Use whichever helps the hair lie flat, because the goal is a tidy outline.',
          'A comb shows tangles in a longer beard, and a brush gives a quick finish.',
          'Try both and see what looks neater in the mirror.',
        ],
        [
          'A brush is usually enough for a short beard.',
          'A comb is handy once the length passes the cheeks.',
          'Tell your barber what you use, and ask whether the choice suits your shape.',
        ],
        [
          'Both work, and the more important point is to brush with the direction of the hair.',
          'Brushing against the lie can make a beard look uneven.',
          'Check the result in the mirror from the front and the side.',
        ],
        [
          'Choose a soft brush or a wide comb that you will actually use.',
          'A tool kept in plain sight gets used more.',
          'Keep the tool where you get ready in the morning.',
        ],
        [
          'Either works, but pick one and stay with it.',
          'Switching around makes it harder to see how the beard really sits.',
          'Ask your barber to show you how the brushing is done before the finish.',
        ],
        [
          'You can use both, a brush first and a comb to check the lines.',
          'Brush with the lie of the hair, then comb the edges.',
          'Show your barber what you do, and ask for any tweak.',
        ],
        [
          'Choose the one you will pick up without thinking, because steady use matters more than the tool.',
          'A soft brush suits a short beard, and a wide comb is useful once the length passes the cheeks.',
          'Check the result in the mirror from the front and the side.',
          'Your barber can tell you which suits your length.',
        ],
        [
          'Both are fine, and the direction matters more than the tool.',
          'Follow the way the hair lies from the cheeks down to the chin.',
          'Brush until the beard looks flat and even.',
          'If it keeps pointing the wrong way, mention that to your barber, who can shape around it.',
        ],
        [
          'A comb is handy when you want to check the lines, and a brush is handy for a quick finish.',
          'You can keep one of each.',
          'Use the comb to look for the longest hairs and the brush to smooth the top.',
          'Ask your barber to suggest the pair that suits your beard.',
        ],
        [
          'Try a brush first if you are unsure, because it is gentle and quick.',
          'Move to a comb if tangles show up or the beard gets longer.',
          'Whichever you choose, check the result in good light.',
          'Tell your barber what you use so the advice fits.',
        ],
      ],
    },
    {
      q: 'Does your face shape matter when choosing a beard?',
      variants: [
        [
          'Yes, a little, because a beard changes how the jaw and the chin look.',
          'A barber can suggest a length and a neckline that suit your face.',
          'Ask for a few ideas, and look at them in the mirror.',
        ],
        [
          'It can, and it is one of several things to think about.',
          'The way the hair turns on your cheeks and chin matters just as much.',
          'Ask your barber what suits your face and your hair together.',
        ],
        [
          'Somewhat, but the way your hair comes in matters more.',
          'Patches, swirls and thick spots decide what a shape can do.',
          'Your barber can look at those spots and suggest a length.',
        ],
        [
          'Yes, as one factor among a few.',
          'A fuller chin and tidier cheeks change the look of the jaw.',
          'Describe the look you want and ask how it fits your face.',
        ],
        [
          'It matters, but you do not have to decide alone.',
          'Bring a photo of a beard you like and ask whether the shape suits your face.',
          'A barber can often suggest a small change to make the shape work.',
        ],
        [
          'It can matter, so ask your barber for an opinion on length and outline.',
          'A short, close beard and a fuller beard frame the face differently.',
          'Pick the one you are happy to look after.',
        ],
        [
          'Yes, a little, and the neckline and the cheek line are the easiest places to change.',
          'A higher neckline or a softer cheek line changes the look.',
          'Ask your barber for a small change first and see how it feels.',
        ],
        [
          'Face shape is one clue, not a rule.',
          'Your own hair, your routine and your taste count as much.',
          'Talk the options over with your barber and choose a shape you can keep tidy.',
        ],
        [
          'It can, because a beard adds shape to the jaw and the chin.',
          'A barber looks at your face and at your hair and suggests a length.',
          'Ask for a few ideas and look at them in the mirror.',
        ],
        [
          'Face shape is a helpful starting point, but it is not a rule.',
          'Your taste and your routine count too.',
          'Tell your barber what you like and what you can keep up, and the shape can be built around both.',
        ],
        [
          'Yes, a little, since the outline of a beard changes how the jaw and the chin read.',
          'A longer chin with shorter cheeks looks different from an even length all round.',
          'Ask your barber to describe what each option would do for your face.',
          'Choose the one you like looking at.',
        ],
        [
          'Less than you might think, because the way your hair comes in sets the limits first.',
          'Thick spots and thin spots decide which shapes are possible.',
          'After that, your barber can use the shape of your face to pick between them.',
          'Ask which shapes your hair can manage.',
        ],
      ],
    },
  ],
};

export default def;
