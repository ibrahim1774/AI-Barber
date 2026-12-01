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
      ],
    },
    local: {
      h: 'Plan a beard visit',
      variants: [
        [
          'See the {svc:beard-trim} page if you want a barber to set the shape for you.',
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
          'Take the photo you saved after your last good trim.',
          'Plan the next visit before the shape drifts too far.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Check the {link:hours} page for a time that suits you.',
          'Say which part of the shape matters most to you.',
        ],
        [
          'See the {svc:cut-beard} page if you want the cut and the beard done together.',
          'Think about how much of each you want, and say so in the chair.',
          'Bring a photo of the cut and the beard you like.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Arrive a few minutes early so you can talk through the shape.',
          'Have your photo ready on your phone.',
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
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Ask for less off than you think you need, because hair does not go back on.',
          'You can always go shorter at the next visit if the length is still too long.',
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
          'A comb, a steady brushing habit and a regular visit are enough for most people.',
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
          'A quick tidy keeps the beard on track.',
        ],
        [
          'There is no fixed rhythm, and most people settle into one that matches their routine.',
          'A quick tidy now and then, with a fuller trim when the length bothers you, keeps the shape steady.',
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
          'Keep the photo of the shape you liked.',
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
          'Yes, a little, and the neckline and the cheek line are the easiest places to adjust.',
          'A higher neckline or a softer cheek line changes the look.',
          'Try a small change first and see how it feels.',
        ],
        [
          'Face shape is one clue, not a rule.',
          'Your own hair, your routine and your taste count as much.',
          'Talk the options over with your barber and choose a shape you can keep tidy.',
        ],
      ],
    },
  ],
};

export default def;
