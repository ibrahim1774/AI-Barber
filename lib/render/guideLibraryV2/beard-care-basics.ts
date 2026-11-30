// V2 guide topic `beard-care-basics`: the basics of keeping a beard tidy: shape, length, brushing and a trimming rhythm.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Beard care basics',
    'Keeping a beard tidy in {place}',
    'Beard shape and upkeep guide',
    'A simple beard routine',
    'Beard basics from {shop}',
    'How to keep your beard in shape',
  ],
  blurbs: [
    'Read the basics of keeping a beard tidy.',
    'Learn how to keep a beard in shape in {place}.',
    'See how shape, length and brushing fit into a simple routine.',
    'Read what to do between trims to keep the outline neat.',
    'Learn what to tell your barber at {shop} about your beard.',
    'Find out how often a beard needs a tidy and what to look for.',
  ],
  descriptions: [
    'Learn the basics of keeping a beard tidy: the shape, the length, a little brushing and a steady trimming rhythm.',
    'Read how to keep a beard in shape between visits to {shop} in {place}, from the cheeks to the neckline.',
    'A short guide to beard upkeep: what to check in the mirror, what to leave alone and when to go back.',
    'Keep your beard looking deliberate with a few simple habits and a clear idea of the shape you want.',
    'Plan your beard routine: brushing, the outline and the right moment for a trim in {place}.',
    'Read what a tidy beard needs, and what to say to your barber when the shape starts to drift.',
  ],
  when: 'beard-service',
  allow: ['beard', 'beard-trim'],
  svcGuides: ['beard-trim', 'cut-beard'],
  blocks: {
    intro: {
      variants: [
        [
          'A tidy beard comes down to three things: the shape, the length and the edges.',
          'Get those right and the rest of the routine is easy.',
          'Most beards only need a few minutes of attention a few times a week.',
        ],
        [
          'Every beard comes in its own way, so the shape that suits your friend may not suit you.',
          'Start by looking at where the hair is thick, where it is patchy and where it swirls or turns.',
          'Then decide how much of that you want to show and how much you want to shape.',
        ],
        [
          'If your beard looks messy, the cause is usually the outline and not the length.',
          'A clear line on the cheeks and a clear line under the chin make even a long beard look intentional.',
          'The rest is a comb or a brush and a steady rhythm.',
          'Your barber can set those lines for you, and you can keep them tidy afterwards.',
        ],
        [
          'Think of a beard like a hedge in a garden.',
          'It looks right when the length is even, it has clean edges and the shape stays about the same from one trim to the next.',
          'A little regular attention is easier than a big fix every few months.',
        ],
        [
          'Brushing and trimming are the two habits that matter most.',
          'A brush or a comb keeps the hair lying flat and the same way, and a trim keeps the length even.',
          'Between the two, the beard keeps its shape much longer.',
          'This page covers both, plus the questions worth asking at {shop}.',
        ],
        [
          'Before you pick up any tool, decide what you want the beard to do.',
          'Decide whether you want it short and close, full and soft, or somewhere in between.',
          'Your answer decides how often you need a trim and how much work the edges need.',
        ],
      ],
    },
    points: {
      h: 'Habits worth keeping',
      variants: [
        [
          'Comb or brush the beard the way it naturally lies, then check the length in the mirror.',
          'Keep the neckline straight and clear of the jaw, so the beard does not run into the neck.',
          'Trim the cheek line a little at a time, because you can always take more off.',
          'Look at the beard in daylight once in a while, because bathroom lights hide uneven spots.',
        ],
        [
          'Decide on one length and keep to it, so the beard looks the same from week to week.',
          'Use a guard on the clippers for an even result, then switch to trimmers for the edges.',
          'Brush the beard upward before trimming so every hair stands at its full length.',
          'Stop and check both sides, because most people trim one side a little shorter than the other.',
        ],
        [
          'Look at the moustache first, because it is the part people notice first.',
          'Keep it clear of the lip so it does not get in the way at mealtimes.',
          'Match the length of the moustache to the rest of the beard.',
          'Ask your barber how to blend the two if they never quite meet.',
        ],
        [
          'Leave the cheek line alone until it is clearly out of shape.',
          'Trim the neckline when it starts to creep upward toward the chin.',
          'Brush out any tangles before you trim, so the clippers do not catch.',
          'Take a photo after a good trim and use it as your guide next time.',
        ],
        [
          'Tell your barber what you like about your beard, and what bothers you.',
          'Point to the spots that swirl or turn and ask how to work with them.',
          'Ask which guard length your barber used, so you can match it at home.',
          'Mention how often you want to come in, and plan around that.',
        ],
        [
          'Do not chase a beard that is the same everywhere, because very few are.',
          'Aim for a clean line around the beard and a consistent length, and let the natural shape do the rest.',
          'Go slowly around the chin, where the hair often swirls and turns.',
          'Step back from the mirror now and then to see the shape the way other people do.',
        ],
      ],
    },
    steps: {
      h: 'A simple routine',
      variants: [
        [
          'Brush or comb the whole beard so it lies flat and neat.',
          'Trim the length with a guard, working from the sides toward the chin.',
          'Tidy the edges with trimmers along the cheeks and under the jaw.',
          'Check both sides in the mirror, then fix anything uneven.',
        ],
        [
          'Look at your beard in good light and decide what looks off.',
          'Start with the neckline, and set it a little above the jaw hinge so it looks natural.',
          'Move to the cheek line and keep it soft and gently curved.',
          'Finish by checking that the moustache and the beard blend well.',
        ],
        [
          'Comb the beard downward and look for the longest hairs.',
          'Trim those first, so you know how much length you are working with.',
          'Work through the rest at one guard setting, always moving with the hair.',
          'Check the shape from the front and from each side before you stop.',
        ],
        [
          'Take a photo of the beard on a good day.',
          'Compare it with the mirror every few days.',
          'When the edges look fuzzy, tidy the neckline and the cheeks.',
          'When the length looks uneven, run the clippers through again at the same setting.',
          'Book a visit when you want the shape reset.',
        ],
        [
          'Start with the part that bothers you most, whether that is the neckline, the cheeks or the moustache.',
          'Work in small passes and look in the mirror after each one.',
          'Move on to the next area only when the first one looks even.',
          'Finish with a comb through the whole beard and one last look from the front.',
        ],
        [
          'Brush the beard every day so the hair lies flat and neat.',
          'Tidy the moustache first, because it is the easiest part to see.',
          'Trim the sides, then the chin, then the neckline.',
          'Look in the mirror and compare the left and the right.',
        ],
      ],
    },
    local: {
      h: 'Plan a beard visit',
      variants: [
        [
          'Read about {svc:beard-trim} on its own page if you want a barber to set the shape for you.',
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
          'Read about {svc:cut-beard} on its own page if you want both jobs done in a single visit.',
          'Plan a little extra time if you want the shape changed.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Tell your barber in {place} how short you want the sides and how full you want the chin.',
          'Ask what you can do at home to keep the lines in between.',
        ],
        [
          'Look at the {link:services} page to see what you can ask for.',
          'Take a photo of the beard before you go, so you can show how it looks when it needs work.',
          'Ask your barber to show you the guard length for your next trim.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question about your beard.',
          'Take the photo you saved after your last good trim.',
          'Plan the next visit to {shop} before the shape drifts too far.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Take less off than you think you need, because hair does not go back on.',
          'You can always trim again tomorrow if the length is still too long.',
          'A slow trim beats a quick fix every time.',
        ],
        [
          'The outline does most of the work, so spend your time on the neckline and the cheeks.',
          'A clean edge makes a beard look cared for, whatever the length.',
          'If you only have a minute, tidy the edges.',
        ],
        [
          'Use the same guard setting each time, and write it down.',
          'That way the beard stays the same length from one trim to the next.',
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
          'Small changes between trims are easier to judge than big ones.',
        ],
        [
          'A beard does not need a complicated routine.',
          'A comb, a steady hand and a regular tidy are enough for most people.',
          'Your barber can show you which habits suit your beard.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How often should you trim a beard?',
      variants: [
        ['It depends on the length and on how quickly your hair comes in.', 'Short beards lose their shape sooner, while longer ones forgive a little more.', 'Trim when the edges look fuzzy or the length looks uneven.'],
        ['Watch the neckline and the cheek line, because they change first.', 'When they look soft, give them a quick tidy.', 'Leave the full trim for when the length starts to bother you.'],
        ['Most people settle into a rhythm that matches their routine.', 'A quick tidy often, and a full trim now and then, keeps things steady.', 'Ask your barber what suits your beard.'],
        ['Use the mirror as your guide and not the calendar.', 'Take a photo on a good day and compare as the beard changes.', 'Go back when the shape no longer matches the photo.'],
        ['A very short beard needs more frequent attention than a long one.', 'A longer beard hides small differences in length but shows a messy neckline.', 'Pick the rhythm that keeps the edges tidy.'],
        ['Ask your barber how long your shape holds up.', 'They can see how your hair grows in and how fast the lines blur.', 'Use that as your starting point and adjust.'],
      ],
    },
    {
      q: 'What should you tell your barber about your beard?',
      variants: [
        ['Say how long you want it and how it should look at the neckline and the cheeks.', 'Mention any patches or swirls you want to work around.', 'Bring a photo if you have one.'],
        ['Start with what you want to keep, then what you want to change.', 'That helps your barber see the shape you have in mind.', 'Ask for a quick check in the mirror before you leave.'],
        ['Describe the look in simple words, like short and close, full and soft, or tidy and natural.', 'Add how often you plan to come in.', 'Ask which guard length they used.'],
        ['Say what bothers you about the beard right now.', 'It might be the neckline, the cheek line or the moustache.', 'Pointing to the spot is often the clearest way.'],
        ['Mention how much time you want to spend on it at home.', 'A barber can suggest a shape that needs less work.', 'Ask how to keep the lines between visits.'],
        ['Tell your barber about any style you have tried before and what you liked.', 'It helps to say what went wrong last time too.', 'A photo of the beard on a good day is useful.'],
      ],
    },
    {
      q: 'Can you shape a beard at home?',
      variants: [
        ['Yes, most people can keep a beard tidy at home with a comb and a pair of trimmers.', 'Leave the bigger shape changes to your barber.', 'Go slowly and check both sides as you work.'],
        ['The neckline and the cheek line are the easiest places to start.', 'Make small passes and look often, because mistakes show up quickly.', 'Ask your barber to set the lines first, then follow them.'],
        ['A guard on the clippers helps you keep the length even.', 'Trimmers handle the edges better than clippers do.', 'Work with the grain direction of the hair.'],
        ['It helps to have a photo of the shape you want.', 'Hold it up next to the mirror and compare.', 'If you are not sure, stop and ask your barber.'],
        ['Home trims fit between visits and do not replace them.', 'A barber can reset the shape and fix any uneven spots.', 'Then you can keep it tidy until the next time.'],
        ['Take your time and use good light.', 'Check the back of the jaw and the chin, where uneven spots hide.', 'Stop when it looks close, because a little extra length is easy to fix and too little is not.'],
      ],
    },
  ],
};

export default def;
