// V2 guide topic `between-visits`: keeping a cut tidy between visits, and what to leave to the barber. Advice about the cut only; no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Between visits',
    'How to keep a cut in shape between visits',
    'Between haircuts in {place}',
    'Habits for the time between cuts',
    'What to do and what to avoid between visits',
    'Looking after your cut until the next visit',
  ],
  blurbs: [
    'Read ideas for keeping a cut tidy between visits.',
    'Learn which habits help a cut hold its shape between visits.',
    'See what to do between visits, and what to ask your barber to do.',
    'Read how to style, comb and check a cut between visits in {place}.',
    'Plan a first visit to {shop} in {place}.',
    'Learn what to leave alone between haircuts.',
  ],
  descriptions: [
    'Read simple habits for keeping a haircut tidy between visits, and what to ask your barber to do.',
    'Learn how to comb, style and check your cut so the shape holds between visits in {place}.',
    'See what to do and what to avoid between haircuts in {place}, and what to ask your barber for.',
    'Read a short guide to the habits that help a cut keep its outline between visits.',
    'Learn why shaping a cut yourself is easy to get wrong, and what to try instead between visits.',
    'Read advice on styling and checking your cut between visits, with questions to ask your barber.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A cut starts to soften as soon as you leave the chair, because hair grows out unevenly.',
          'You can slow that down with a comb, a mirror and the same routine every morning.',
          'Leave the cutting itself to your barber.',
        ],
        [
          'Before you leave the chair, ask your barber what to do between visits and what to leave alone.',
          'Barbers get this question often, and the answer depends on your hair and your cut.',
          'Jot the answer down, so you can follow it later.',
        ],
        [
          'If your cut looks a little loose lately, you are not doing anything wrong.',
          'Check the neckline and the sides in the mirror, and style the top the same way each time.',
          'When the shape has drifted too far, it is time to book the next visit.',
        ],
        [
          'Keeping a cut tidy comes down to two jobs, a steady habit and a regular look in the mirror.',
          'The habit is how you comb and dry the hair, and the look tells you which part moves first.',
          'The sections below cover both.',
        ],
        [
          'A quick fix at the edges is tempting, but a line that looks small in the mirror is hard to put right.',
          'A barber has to work around it at the next visit, and that limits the shape.',
          'Use these ideas to hold the cut steady until then.',
        ],
        [
          'Right after a haircut in {place}, the cut has its sharpest finish.',
          'From there you are holding on to the shape for as long as you can.',
          'A good comb, a quick check in the mirror and a photo from the first morning go a long way.',
        ],
        [
          'Between visits your job is small: hold the shape, spot the changes and let your barber do the rest.',
          'Style the hair the same way each time, so the outline stays easy to read.',
          'A look from the front, the sides and the back shows what moved first.',
          'Write that down, and the next visit starts with a clear plan.',
        ],
        [
          'A fresh cut softens with time, and that is normal.',
          'As the hair grows out, the neckline and the edges around the ears often go soft first.',
          'A steady morning routine keeps the top looking the way you planned.',
          'When the outline looks loose, a quick word with your barber sorts out what to do next.',
        ],
        [
          'Think of the time between visits as a test of the cut you picked.',
          'If the shape holds up, ask for the same cut again.',
          'If a part slips early, mention it, so your barber can adjust the length or the blend.',
          'Either way, you learn something about the cut.',
        ],
        [
          'A small habit beats a big fix.',
          'Combing the hair the same way each morning keeps the parting and the top in place.',
          'A hand mirror shows the back, which a look from the front always misses.',
          'Anything bigger than that is a job for the chair.',
        ],
        [
          'Some changes between visits are normal, and some are a sign to plan a haircut.',
          'A softer neckline and a looser outline come with the hair growing out.',
          'A top that no longer sits where you comb it means the length has changed.',
          'Decide which of the two you are looking at before you plan the visit.',
        ],
        [
          'Ask yourself three plain questions in the mirror.',
          'Does the neckline still look neat, do the sides sit close to the head, and does the top fall the way you comb it?',
          'The answers tell you when to plan a visit, and what to say when you sit down.',
        ],
      ],
    },
    points: {
      h: 'Habits that help a cut hold its shape',
      variants: [
        [
          'Comb or brush your hair the same way every time you style it.',
          'Dry it the way your barber showed you.',
          'Check the neckline and the sides in the mirror, and use a hand mirror for the back.',
          'Ask your barber for one simple way to style the cut each morning.',
        ],
        [
          'Leave the shaping of the edges to your barber, even when a stray bit looks like a quick fix.',
          'Do not pull at the hairs on your neck, because the edge is easy to spoil.',
          'Ask what to do about strays between visits.',
        ],
        [
          'Towel dry your hair, comb it once, then let it fall where it wants to.',
          'If you style it damp, the shape sets as it dries.',
          'Stick to the same routine, and any change in the shape stands out sooner.',
        ],
        [
          'Snap a photo the moment you leave the chair.',
          'Take another from the back every now and then.',
          'Look at them side by side to see which part moves first.',
          'Show them at your next visit and say what you noticed.',
        ],
        [
          'A cap or a helmet pushes the hair around, so check the shape after you take it off.',
          'Comb it back into place before you head out.',
          'Ask your barber how to set the cut after a long day under a hat.',
        ],
        [
          'Work out which part bothers you most as the cut grows out, the neckline, the sides or the top.',
          'Mention that part at your next visit.',
          'Ask if a quick edge-up between full cuts would suit you better.',
          'Book the next visit for the point where that part starts to slip.',
        ],
      ],
      pool: [
        'Comb your hair in one direction every time you style it.',
        'Check the neckline in the mirror whenever you dry your hair.',
        'Use a hand mirror to look at the back of your head.',
        'Take a photo from the back right after a haircut.',
        'Ask your barber how to set the top after a shower.',
        'Ask your barber which part of a cut moves first on your hair type.',
        'Leave the edges around the ears to your barber.',
        'Write down what bothers you about the shape before your visit.',
        'Ask whether a quick edge-up between full cuts suits your style.',
        'Style the top in one direction every morning.',
        'Check the sides in the mirror from the front and from each angle.',
        'Comb the hair back into place after a cap or a helmet.',
        'Tell your barber which part of the cut slipped first.',
        'Keep a photo taken right after a haircut on your phone.',
        'Set your parting in a fixed spot each time you comb.',
        'Ask your barber to show you the comb direction that suits your hair.',
        'Notice whether the left and right sides of your cut look even.',
      ],
    },
    steps: {
      h: 'How to set up a simple routine',
      variants: [
        [
          'Wash and dry your hair the way your barber suggested.',
          'Comb it into the shape of the cut.',
          'Look at the sides, the neckline and the top in the mirror.',
          'Notice what has moved, and plan your next visit around it.',
        ],
        [
          'Stand in front of the mirror and look at the cut from the front and the sides.',
          'Hold up a hand mirror to see the back.',
          'Set the hair with your hands and a comb.',
          'Take a photo to show at your next visit.',
        ],
        [
          'Begin with the neckline, since that is where a cut shows its age first.',
          'Style the top the same way every time.',
          'Look at your parting and set it where it belongs.',
          'Leave the shaping to your barber.',
        ],
        [
          'Ask your barber which styling routine suits your hair type.',
          'Pick the routine and try it for a while.',
          'Stick with it, so the cut sits the same way each time.',
          'Mention any change you notice at your next visit.',
        ],
        [
          'Look at the edges every so often, and see where the outline has gone soft.',
          'If only the edges have moved, ask for a quick edge-up.',
          'If the length and the shape have both moved, book a full cut.',
          'Tell your barber which you want when you sit down.',
        ],
        [
          'Take photos of the cut from the front, the side and the back.',
          'Set the shape with a comb and your hands each time you style it.',
          'Go back to the photos when the cut starts to slip.',
          'Show them at your next visit and say what you would like to change.',
        ],
        [
          'Dry your hair after a wash, in the same direction each time.',
          'Comb the top into its usual place.',
          'Check the parting and the neckline in the mirror.',
          'Leave anything that needs cutting for your barber.',
        ],
        [
          'Take a photo of the cut from the back as soon as you leave the chair.',
          'Style the hair the same way on the following mornings.',
          'Compare a new photo with the first one when the outline looks soft.',
          'Write down which part changed most.',
          'Bring the notes and the photos to the chair.',
        ],
        [
          'Notice how the cut sits when you wake up.',
          'Wet the hair lightly and comb it into shape.',
          'Let it dry in that shape.',
          'Check the sides and the back in a hand mirror.',
          'Decide whether the shape still pleases you, and plan a visit if it does not.',
        ],
        [
          'Look at the hairline around the ears and the forehead.',
          'Look at the neckline at the back with a hand mirror.',
          'Ask yourself which area looks softer.',
          'Tell your barber which area moved first when you sit down.',
        ],
        [
          'Pick a spot in good light to check your cut.',
          'Face the mirror and look at the top, the sides and the front.',
          'Turn to the side, then use a hand mirror for the back.',
          'Make a short note of what looks different.',
        ],
        [
          'Ask your barber which signs mean it is time for a tidy.',
          'Look for those signs in the mirror as the hair grows out.',
          'Take a photo when you spot a sign.',
          'Plan a visit and show the photo when you sit down.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Bring the photos you took between visits.',
          'Say which part of the cut moved first.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Pick a time that suits your routine.',
          'Ask for an edge-up if that is all you need.',
        ],
        [
          'Read the {link:services} page to see what you can ask for in {place}.',
          'Decide whether you want a full cut or a quick edge-up.',
          'Say your choice when you sit down.',
        ],
        [
          'Use {phone} if you have a question about what to do between visits.',
          'Describe the part of the cut that bothers you.',
          'Plan the trip to {shop} in {place}.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Plan the trip before the shape has slipped too far.',
          'Keep a photo of the cut on your phone.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before the visit.',
          'Look at the {svc:haircut} page to see what a full cut covers.',
          'Take your notes along when you go.',
        ],
        [
          'Look at the {link:hours} page before you choose a time for the visit.',
          'Aim for a time when the outline has started to soften.',
          'Bring a photo taken right after your last cut.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Choose a time when you can talk through the plan without a rush.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Bring your notes on what changed first.',
        ],
        [
          'Open the {svc:haircut} page if you want a full cut.',
          'Ask for an edge-up instead if only the outline has moved.',
          'Say what you noticed in the mirror.',
        ],
        [
          'Use {phone} to ask whether a quick edge-up is possible.',
          'Describe the outline you have now and the outline you want.',
          'Plan the visit for when the shape starts to slip.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Plan the trip for a time when the cut has started to look loose.',
          'Bring photos from the front, the side and the back.',
        ],
        [
          'Read the {link:services} page to see the cuts and finishes you can ask for.',
          'Choose between a full cut and a quick edge-up before you sit down.',
          'Write your choice in a note on your phone.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A cut is a shape, and a barber has the tools and the angles to put it right.',
          'Let your barber do the cutting.',
          'Ask for styling advice, and follow it.',
        ],
        [
          'Treat the time between visits as practice for your next haircut.',
          'Notice what worked and what did not.',
          'Tell your barber at your next visit.',
        ],
        [
          'A photo shows the change better than memory does.',
          'Look at the back of your head as well as the front.',
          'Describe what you see in plain words next time you sit down.',
        ],
        [
          'If a stray hair bothers you, mention it at your next visit.',
          'Pulling at it usually makes the edge look worse.',
          'A quick edge-up is often all the edges need.',
        ],
        [
          'Style your hair the same way every time.',
          'A steady routine makes it easier to spot when the shape changes.',
          'Ask your barber to look over your routine at the next visit.',
        ],
        [
          'Before you change your routine, ask your barber.',
          'Mention your hair type and the cut you wear.',
          'Write the advice down, so you can follow it.',
        ],
        [
          'A photo from the back is the most useful picture you can take.',
          'You cannot see the back of your head in a mirror, so a hand mirror or a photo fills the gap.',
          'Show your barber what you saw.',
        ],
        [
          'Small changes in the outline are easy to miss when you see them every morning.',
          'A photo taken right after a cut makes the changes easier to notice.',
          'Compare the photos, then decide whether to plan a visit.',
        ],
        [
          'Keep your routine steady before you judge the cut.',
          'A cut looks different on a rushed morning than on a calm morning.',
          'Judge the shape when you have time to style it.',
        ],
        [
          'If you plan to change the cut, say so early in the visit.',
          'A new length or a new shape is easier to plan from a photo.',
          'Ask your barber what the change means for the time between visits.',
        ],
        [
          'Long gaps between visits make the shape harder to read.',
          'Short gaps keep the edges tidy and the plan simple.',
          'Pick the rhythm that suits your style, and tell your barber what it is.',
        ],
        [
          'Edges often soften first, and the top changes last.',
          'That order is why a quick edge-up can refresh a cut that is otherwise fine.',
          'Ask your barber whether that suits your hair.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you do about stray hairs between visits?',
      variants: [
        [
          'Leave stray hairs to your barber, because they are easy to notice and hard to fix well.',
          'Note where each stray sits, and show your barber at the next visit.',
          'Ask for a quick edge-up if the shape is bothering you.',
        ],
        [
          'Work out which part bothers you, then bring it up at your visit.',
          'If the neckline or the edges look loose, ask for a tidy of those areas.',
          'If the length is the problem, plan a full cut.',
        ],
        [
          'Leave the shaping to your barber, because a cut is easy to spoil and hard to put back.',
          'Show a photo and say which part bothers you.',
          'Ask for an edge-up if a spot keeps catching your eye.',
        ],
        [
          'Mention strays when you sit down, so your barber can start there.',
          'Say which part of the outline has changed since the last visit.',
          'Ask what to expect as the cut grows out.',
        ],
        [
          'Between visits, style the hair instead of reshaping it.',
          'A comb, your hands and a mirror hold the shape for a while.',
          'Ask your barber which styling steps suit your hair.',
        ],
        [
          'Make a note of the part that bothers you before the visit.',
          'If only a small stray bothers you, ask whether a tidy would help.',
          'A photo helps you explain what you mean.',
        ],
        [
          'Comb the hair into place and see whether the stray still shows.',
          'Some strays settle once the hair is combed in its usual direction.',
          'If a stray keeps showing, take a photo and show your barber.',
          'Ask whether a small tidy of the edge would help.',
        ],
        [
          'Do not pull or tug at stray hairs, because the edge is easy to spoil.',
          'Wait for the visit, and take a photo from the back to show the spot.',
          'Ask your barber whether strays will settle or need a tidy.',
        ],
      ],
    },
    {
      q: 'How do you keep a haircut tidy between visits?',
      variants: [
        [
          'Style the hair the same way every time.',
          'Check the neckline, the sides and the top in the mirror.',
          'Ask your barber to show you how to set the cut.',
        ],
        [
          'After you dry your hair, comb it into the shape of the cut.',
          'Use a hand mirror to check the back.',
          'When the outline starts to blur, plan your visit.',
        ],
        [
          'Take a photo when the cut is new and another as the shape moves.',
          'Compare the two to see what changes first.',
          'Tell your barber, and ask if a quick edge-up would help.',
        ],
        [
          'Pick a simple habit that suits your hair type.',
          'Ask your barber which habit suits your hair.',
          'Try it for a while, and say how it went at the next visit.',
        ],
        [
          'Keep the routine simple, and stick with it.',
          'A steady routine tells you when the cut needs attention.',
          'Plan your visit for that point.',
        ],
        [
          'Think about what your cut needs most, like the neckline or the sides.',
          'Give that part a little attention in the mirror.',
          'Mention it at your next visit.',
        ],
        [
          'Comb and dry the hair in the same direction every time, because the cut was shaped for that direction.',
          'Ask your barber which direction suits the top.',
          'Check the parting too.',
        ],
        [
          'Check the cut in good light and from every side.',
          'A hand mirror shows the back, and a photo shows the whole shape.',
          'Keep the photos, so you can see how the shape changes.',
        ],
      ],
    },
    {
      q: 'What should you ask your barber about home care?',
      variants: [
        [
          'Ask how to style the cut and which way to dry the hair.',
          'Ask which part moves first.',
          'Ask how to tell when it is time for a tidy.',
        ],
        [
          'Ask which habits suit your hair type.',
          'Ask what to avoid between visits.',
          'Write the answers down.',
        ],
        [
          'Ask how to set the cut after a cap or a helmet.',
          'Ask how to check the back with a hand mirror.',
          'Ask what to say when you come back.',
        ],
        [
          'Ask the question that matters most to you before you sit down, so the answer shapes the plan.',
          'Ask about home care again at the end of the visit.',
          'Write down what you hear.',
        ],
        [
          'Ask whether a small tidy between full cuts would suit you.',
          'Ask how to describe the edges you like.',
          'Ask your barber to note the details for your following visit.',
        ],
        [
          'Ask for a short routine you can repeat.',
          'Ask how you will know when the routine needs a change.',
          'Ask which signs mean a visit is due.',
        ],
        [
          'Ask which part of the cut moves first on your hair type.',
          'Ask how to style the top so the shape holds.',
          'Ask what your barber would change about your routine.',
        ],
        [
          'Ask how to tell when the cut needs a tidy and when it needs a full visit.',
          'Ask whether an edge-up is enough for your style.',
          'Ask what to look at in the mirror to decide.',
        ],
      ],
    },
    {
      q: 'How do you know when it is time for the next haircut?',
      variants: [
        [
          'It is time when the outline looks loose in the mirror, especially at the neckline and around the ears.',
          'Check the top as well, and see whether the style still sits where you comb it.',
          'Plan a visit when the shape no longer looks the way you like.',
        ],
        [
          'Compare your cut with a photo taken right after your last haircut.',
          'If the shape looks softer, plan a visit.',
          'A barber can tell you what to expect for your hair type.',
        ],
        [
          'It depends on your style and your hair type, so watch the mirror rather than the calendar.',
          'Short sides and sharp edges show change sooner than longer styles.',
          'Ask your barber which signs to watch for.',
        ],
        [
          'It is time when you notice yourself fixing the same spot every morning.',
          'That spot is often the neckline, the sides or the parting.',
          'Mention it at the visit, so your barber can plan around it.',
        ],
        [
          'Look at the sides first, since the edges around the ears often show the change before the top does.',
          'If the sides look fuller, the cut is due.',
          'Take a photo from the back, and compare it with an older photo.',
        ],
        [
          'Ask your barber how long a cut like yours usually looks tidy, and plan around the answer.',
          'A barber can explain which signs matter for your style.',
          'Write the signs down and watch for them.',
        ],
        [
          'Trust the mirror: if you keep noticing the shape, it is probably time.',
          'A cut you stop thinking about is still doing its job.',
          'Plan the visit before the outline gets hard to read.',
        ],
        [
          'Pick a signal that matters to you, such as a soft neckline or a heavy top.',
          'Check for that signal in good light.',
          'Plan your visit as soon as the signal shows up.',
        ],
      ],
    },
    {
      q: 'Is a quick edge-up enough between full cuts?',
      variants: [
        [
          'Yes, if only the edges have moved and the length still suits you.',
          'An edge-up tidies the neckline and the hairline around the ears and the forehead.',
          'If the top or the sides have grown out, ask for a full cut instead.',
        ],
        [
          'It depends on what moved, so check the length first.',
          'If the length still looks right, an edge-up often covers the job.',
          'If the top feels heavy, a full cut is the better call.',
        ],
        [
          'Often yes, when the shape is still good and only the outline has softened.',
          'Ask your barber whether an edge-up suits your style.',
          'Some cuts need the full shape reset each time.',
        ],
        [
          'Usually not if the sides have lost their blend, because an edge-up only works on the outline.',
          'Look at the sides in the mirror to see how much they changed.',
          'Ask your barber to confirm which service fits.',
        ],
        [
          'Yes for a tidy outline, and no for a change of length.',
          'An edge-up refreshes the lines, but it does not shorten the top or the sides.',
          'Decide what you want to change before you sit down.',
        ],
        [
          'It can be, and a barber can often tell when you sit down.',
          'Show a photo and say what bothers you.',
          'Ask which option fits your cut.',
        ],
        [
          'An edge-up is enough when the cut still looks balanced and only the lines look soft.',
          'Check the balance in the mirror from the front and the side.',
          'If the shape has lost its balance, plan a full cut.',
        ],
        [
          'Ask for an edge-up if the hairline and the neckline are the only parts that bother you.',
          'Ask for a full cut if the weight on top or at the sides has changed.',
          'Say your choice when you sit down.',
        ],
      ],
    },
  ],
};

export default def;
