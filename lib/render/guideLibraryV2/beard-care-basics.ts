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
    'Read what to ask your barber about your beard before a visit to {shop} in {place}, from shape to neckline.',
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
          'Check the neckline first, because a high and tidy line makes the whole beard look natural.',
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
          'Brush the beard often so the hair lies flat and neat.',
          'Notice the moustache first, because it is the easiest part to see.',
          'Check the sides, then the chin, then the neckline.',
          'Compare the left and the right in the mirror, and tell your barber about any difference.',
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
          'Look for {shop} at {address} when you head in for a trim.',
          'Bring a photo of a beard you like, so the shape is easy to describe.',
          'Mention how often you want to come back.',
        ],
        [
          'Use {phone} if you have a question about your beard before the visit.',
          'See the {svc:cut-beard} page if you want the cut and the beard done together.',
          'Ask your barber how long a change of shape will take.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Tell your barber in {place} how short you want the sides and how full you want the chin.',
          'Ask what you can do between visits to keep the lines.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Take a photo of the beard before you go, so you can show how it looks when it needs work.',
          'Ask your barber which guard length they used, so you can ask for it again.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question about your beard.',
          'Take the photo you saved after your last good trim.',
          'Plan the next visit before the shape drifts too far.',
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
      ],
    },
  },
  faq: [
    {
      q: 'How often should you book a beard trim?',
      variants: [
        ['It depends on the length and on how quickly your hair comes in.', 'Short beards lose their shape sooner, while longer ones forgive a little more.', 'Book when the edges look fuzzy or the length looks uneven.'],
        ['Watch the neckline and the cheek line, because they change first.', 'When they look soft, ask your barber for a quick tidy.', 'Leave the full trim for when the length starts to bother you.'],
        ['Most people settle into a rhythm that matches their routine.', 'A quick tidy often, and a full trim now and then, keeps things steady.', 'Ask your barber what suits your beard.'],
        ['Use the mirror as your guide and not the calendar.', 'Take a photo on a good day and compare as the beard changes.', 'Go back when the shape no longer matches the photo.'],
        ['A very short beard needs more frequent visits than a long one.', 'A longer beard hides small differences in length but shows a messy neckline.', 'Pick the rhythm that keeps the edges tidy.'],
        ['Ask your barber how long your shape holds up.', 'A barber can see how your hair grows in and how fast the lines blur.', 'Use that as your starting point and adjust.'],
      ],
    },
    {
      q: 'What should you tell your barber about your beard?',
      variants: [
        ['Say how long you want it and how it should look at the neckline and the cheeks.', 'Mention any patches or swirls you want to work around.', 'Bring a photo if you have one.'],
        ['Start with what you want to keep, then what you want to change.', 'That helps your barber see the shape you have in mind.', 'Ask for a quick check in the mirror before you leave.'],
        ['Describe the look in simple words, like short and close, full and soft, or tidy and natural.', 'Add how often you plan to come in.', 'Ask which guard length they used.'],
        ['Say what bothers you about the beard right now.', 'It might be the neckline, the cheek line or the moustache.', 'Pointing to the spot is often the clearest way.'],
        ['Mention how much time you want to spend on it between visits.', 'A barber can suggest a shape that needs less work.', 'Ask how to keep the lines between visits.'],
        ['Tell your barber about any style you have tried before and what you liked.', 'It helps to say what went wrong last time too.', 'A photo of the beard on a good day is useful.'],
      ],
    },
    {
      q: 'What can you do for your beard between visits?',
      variants: [
        ['Brush or comb it so the hair lies flat and the same way.', 'Leave the shaping and the trimming to your barber.', 'Check both sides in the mirror now and then.'],
        ['The neckline and the cheek line are the easiest places to keep an eye on.', 'When they start to look soft, make a note and tell your barber.', 'Ask your barber to set the lines first, then follow them with your eye.'],
        ['Ask your barber which guard length they used, so you can ask for it again.', 'A barber often finishes the edges with trimmers, and you can ask how they decide where the line goes.', 'Keep the photo of the shape you liked.'],
        ['It helps to have a photo of the shape you want.', 'Hold it up next to the mirror and compare.', 'If you are not sure, ask your barber at the next visit.'],
        ['A quick brush fits between visits and does not replace a visit.', 'A barber can reset the shape and even out any uneven spots.', 'Then you can keep it tidy until the next time.'],
        ['Check your beard in good light.', 'Look at the back of the jaw and the chin, where uneven spots hide.', 'Book a visit when it looks close to needing one, because a small tidy is easier than a big fix.'],
      ],
    },
  ],
};

export default def;
