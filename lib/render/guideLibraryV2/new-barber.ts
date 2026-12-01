// V2 guide topic `new-barber`: trying a new barber: what to say, what to ask, how to judge the first cut fairly.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Trying a new barber',
    'Seeing a new barber in {place}',
    'Your first cut with a new barber',
    'How to start with a new barber',
    'A guide to a new barber in {place}',
    'How to judge a first cut fairly',
  ],
  blurbs: [
    'Read ideas for a first visit with a new barber.',
    'Learn what to say to a new barber in {place}.',
    'See how to judge a first cut fairly.',
    'Read what to ask when you sit down in the chair.',
    'Plan a first visit with a new barber.',
    'Learn how to start a new routine in {place}.',
  ],
  descriptions: [
    'Read ideas for a first visit with a new barber: what to say, what to ask and how to judge the cut fairly.',
    'Read what to say to a new barber in {place}, and what to look at once the cut is done.',
    'Learn how to explain your cut to a new barber, and how to judge a first cut with a fair eye.',
    'Read a short guide to sitting down with a new barber in {place}, with questions to ask and photos to bring.',
    'See what a new barber needs to know about your hair, and what to check before you stand up.',
    'Plan a first cut with a new barber: the photo, the notes and the questions.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'A new barber starts with no history of your hair, so tell the story in a few short lines.',
          'Say what you like about your current cut and what you want to change.',
          'Show a photo, and mention how you style your hair.',
          'Speak up as the cut goes on, and the first one has a fair chance of going well.',
        ],
        [
          'A first visit in a new chair goes smoother with a plan.',
          'Bring a photo, a few notes and any question or doubt you have.',
          'Give yourself a little time to arrive without a rush, so the first few minutes are for talking.',
        ],
        [
          'A first cut is partly a test of how well the two of you talk about hair.',
          'Describe the sides, the back and the top in plain words.',
          'Ask questions, and listen to the answers.',
          'When it is done, look at the cut from the front, the sides and the back.',
        ],
        [
          'If you are trying a new barber, start with the cut you wore before.',
          'Say what you liked, and say what never sat right.',
          'Describe the length you want in plain words, and add a photo if you can.',
        ],
        [
          'Before you sit down with someone new, decide what a fair first cut looks like to you.',
          'Pick two or three things to check at the end.',
          'Say them out loud at the start, so your barber knows what matters.',
        ],
        [
          'A new chair means a new conversation, and the first few minutes set the tone.',
          'Open with the cut you want, a photo and the way you style your hair.',
          'Keep it going with a question or two while the cut takes shape.',
        ],
        [
          'Every barber has a slightly different way of working, so a first cut is partly an introduction.',
          'Share your hair type, your routine and the length you like.',
          'Watch the mirror as the cut goes on, and say so if something is not what you pictured.',
        ],
        [
          'Switching barbers can feel odd after a long run with the same person.',
          'Treat the first visit as a fresh start, and explain your hair as if nobody had seen it before.',
          'Bring a photo of a cut you loved, and say what made it work for you.',
        ],
        [
          'The most helpful thing a new barber can hear is what you want your hair to do.',
          'Say whether you want it short and tidy, or longer and shaped, or somewhere in between.',
          'Add a photo and a word about how you style it each morning.',
        ],
        [
          'You do not owe a new barber a polished description.',
          'A few plain sentences about length and shape are enough to begin with.',
          'Your barber can ask follow-up questions, and you can answer them as the cut goes on.',
        ],
        [
          'Before a visit with a new barber, look at your hair in the mirror with fresh eyes.',
          'Note where it grows out unevenly, where it sits flat and where it sticks up.',
          'Share those notes at the start, and the cut can work with them.',
        ],
        [
          'A good first visit is a two-way chat.',
          'You bring the photo, the length and the routine, and your barber brings suggestions.',
          'Agree on a plan together before the cutting starts, and check it again in the mirror.',
        ],
      ],
    },
    points: {
      h: 'What to say and ask',
      variants: [
        [
          'Say that you are new, so your barber knows to take a little more time.',
          'Describe your hair type in your own words, whether it is straight, wavy, curly or coarse.',
          'Mention any spot where the hair sits oddly.',
          'Tell your barber how you style your hair.',
        ],
        [
          'Show a photo of the cut you want.',
          'If you have a photo of a cut you did not like, show that too.',
          'Say what the difference is, in plain words.',
          'Ask which of the two suits your hair type better.',
        ],
        [
          'Ask what your barber suggests for your hair type.',
          'Ask how the shape will change as the hair grows out.',
          'Ask how to style the cut.',
          'Before you leave, ask what to say next time to get the same cut.',
        ],
        [
          'Say how short you want the sides, the back and the top.',
          'If words are hard, point to a spot on your head to show a length.',
          'Ask your barber to repeat the plan before the cutting starts.',
          'If the cut drifts from the plan, say so early.',
        ],
        [
          'Think about what a good cut means to you, like an even shape or a clean neckline.',
          'Ask whether the plan fits that.',
          'Watch the cut in the mirror as it goes.',
          'If you want a change, ask while it is still easy to make.',
        ],
        [
          'Bring a note with the details you tend to forget in the chair.',
          'Read it out at the start.',
          'Mention anything you want to try, like a shorter top.',
          'Keep the note for your next visit.',
        ],
      ],
      pool: [
        'Say that you are new, so your barber knows to take a little more time.',
        'Describe your hair type in your own words, like straight, wavy, curly or coarse.',
        'Tell your barber how you style your hair on a normal morning.',
        'Show a photo of a cut you like, and say which part you want.',
        'Say what you liked about your last cut and what never sat right.',
        'Ask what your barber suggests for your hair type.',
        'Ask how the shape changes as your hair grows out.',
        'Ask which length suits the way your hair sits.',
        'Ask your barber to repeat the plan before the cutting starts.',
        'Ask for the finish you want at the neckline and around the ears.',
        'Look at the sides and the back in the mirror before you stand up.',
        'Ask for a hand mirror to see the back of your head.',
        'Ask which words describe your cut, so you can repeat them on another visit.',
        'Speak up early if the cut is heading somewhere you did not expect.',
        'Ask your barber to explain any term you do not know.',
        'Ask which guard number your barber used on the sides, and write the number down.',
        'Mention any spot where your hair sits oddly, like a cowlick.',
        'Share a style you want to try, like a shorter top.',
      ],
    },
    steps: {
      h: 'How to handle the first visit',
      variants: [
        [
          'Save a photo of the cut you want, and make a note of how you style your hair.',
          'Sit down and say that you are new.',
          'Describe the cut, and ask your barber to repeat the plan.',
          'Check the cut in the mirror from the front, the sides and the back.',
          'Say what you want to adjust, and ask what to say next time.',
        ],
        [
          'Write down what you liked about your previous cut.',
          'Write down what you would change.',
          'Read the note out when you sit down.',
          'Ask your barber what suits your hair type.',
        ],
        [
          'Have a short chat about the cut before the cutting starts.',
          'Ask the questions that matter to you, like how short to go and how to finish the edges.',
          'Watch the work in the mirror as it goes.',
          'Look at the whole cut when it is done, not just one part.',
        ],
        [
          'Leave with time for a short chat before the cut.',
          'Show the photo when you sit down.',
          'Describe the length you want for each part.',
          'If a term is new to you, ask your barber to explain it.',
          'When the cut is done, check the neckline and the edge around the ears.',
        ],
        [
          'Think about what matters most to you in a cut, like the shape or the neckline.',
          'Tell your barber what that is.',
          'In the mirror, check that part of the cut early.',
          'If it is off, ask for a change.',
        ],
        [
          'Arrive with a plan, and say it in a few short sentences.',
          'Ask what your barber suggests.',
          'Decide which parts of the suggestion to keep.',
          'Confirm the new plan before the cutting starts.',
        ],
        [
          'Look at your hair in the mirror, and note what you like and what bugs you.',
          'Pick a photo that shows the cut you want.',
          'Introduce yourself, and tell your barber that you are new.',
          'Walk through the photo together, part by part.',
          'Ask for a hand mirror when the cut is done, to see the back.',
        ],
        [
          'Decide on the length you want for the sides and the top.',
          'Say the lengths out loud when you sit down.',
          'Ask your barber if the plan suits your hair type.',
          'Adjust the plan together if the answer is no.',
        ],
        [
          'Tell your barber how your hair behaves on a normal day.',
          'Ask which cut works with that.',
          'Choose the cut together, and agree on the length.',
          'Check the result in the mirror, and ask for any small change.',
        ],
        [
          'Pick two things you want to check in the finished cut, like an even shape and a clean neckline.',
          'Tell your barber what they are.',
          'Watch those two parts as the cut takes shape.',
          'Look at them again at the mirror check, and say what you see.',
        ],
        [
          'Say that you are new, and share a photo.',
          'Ask your barber to explain the plan in plain words.',
          'Ask a question whenever one comes up during the cut.',
          'Look at the cut from every side before you stand up.',
          'Ask for a note of the guard numbers used, to repeat the cut later.',
        ],
        [
          'Explain the cut you wore before, and what you liked about it.',
          'Add what you want to change this time.',
          'Listen to what your barber suggests.',
          'Settle on a plan, and say it back in your own words.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Check the {link:hours} page before you set out.',
          'Save your photo and your notes before you go.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Once the cut is chosen, plan the trip to {shop} in {place}.',
          'Take a photo and a note along.',
        ],
        [
          'If you have a question for your new barber, use {phone} before the visit.',
          'The {link:location} page shows the way to {shop}.',
          'Bring your photo and a note.',
        ],
        [
          'If you want to ask something before you arrive, read the {link:contact} page.',
          'Plan the trip to {shop} in {place} before the visit.',
          'Leave a little room to spare.',
        ],
        [
          'Open the {svc:fade} page if a fade is on your list.',
          'Look for {shop} at {address}.',
          'Keep a photo ready on your phone when you arrive.',
        ],
        [
          'The {link:location} page shows the way to {shop} in {place}.',
          'Use the trip to think about the cut you want.',
          'Keep your photo handy.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Think about what you want to say to your new barber.',
          'Take a photo along.',
        ],
        [
          'Open the {svc:haircut} page before you decide on the cut.',
          'Find the way to {shop} before you set out.',
          'Arrive with a little time to talk.',
        ],
        [
          'Call {phone} if you want to ask a question before the first cut.',
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Bring a photo and a short note.',
        ],
        [
          'Read the {link:services} page to see what to ask for.',
          'Plan a first visit to {shop}.',
          'Say that you are new when you sit down.',
        ],
        [
          'Visit {shop}.',
          'Check the {link:hours} page for a time that suits you.',
          'Bring the questions you want answered.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Read the {link:contact} page if a question comes up first.',
          'Keep the plan short, and arrive with a little time to spare.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Give a first cut a fair look: check the shape, the length and the neckline.',
          'Say what you see, in plain words.',
          'If one part is off, ask for a small change.',
        ],
        [
          'A new barber is still learning your hair on the first visit.',
          'Share details early, and add more as the cut goes on.',
          'If the cut suits you, ask for the same one next time.',
        ],
        [
          'Judge the cut in the mirror, not on the first glance.',
          'Turn your head to check the sides and the back.',
          'Ask for a hand mirror to see the back.',
        ],
        [
          'Keep notes on what worked in this cut.',
          'Write down the words that got you the shape you wanted.',
          'Use them on your next visit, wherever it is.',
        ],
        [
          'Pick one thing you want to learn from the visit, like which length suits you.',
          'Ask about it.',
          'Write down the answer for later.',
        ],
        [
          'If the cut is not what you pictured, speak up early.',
          'Describe the gap between the plan and what you see in the mirror.',
          'Ask what can still be adjusted before you stand up.',
        ],
        [
          'Give a new barber a fair chance, and a second cut if the first is close.',
          'Hair keeps changing as it grows out, so a cut often looks different once it settles in.',
          'Note what you would change, and say it on your next visit.',
        ],
        [
          'Compare the cut with the photo you brought.',
          'Check the length, the shape and the finish at the neckline.',
          'Say which parts match and which parts differ.',
        ],
        [
          'A fair judgment looks at the plan, not only at the result.',
          'If the plan was clear and the cut follows it, the barber did the job.',
          'If the plan was vague, fix the words for your next visit.',
        ],
        [
          'Ask your barber how to style the cut before you stand up.',
          'Try the same steps on a normal morning, and see how the cut behaves.',
          'Tell your barber what you notice on your next visit.',
        ],
        [
          'Do not decide in the first minute after the cut.',
          'Look at it in the mirror from several sides, and give it a little time.',
          'Say what you like, so your barber knows what to repeat.',
        ],
        [
          'Ask for the details of the cut before you leave, like the guard numbers and the finish.',
          'Write them in your phone.',
          'Show the note to any barber you visit later.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say to a new barber?',
      variants: [
        ['Say that you are new, and describe the cut you want.', 'Show a photo, and say the length for each part.', 'Mention how you style your hair.'],
        ['Start with what you liked about your last cut.', 'Say what you would change.', 'Ask what your barber suggests for your hair type.'],
        ['A short story is enough: the cut, the length and your routine.', 'Tell it in a few plain sentences.', 'Ask for the plan to be repeated back.'],
        ['Begin with the cut you want.', 'Add a few details about your hair type and the way it sits.', 'Ask questions as the cut goes on.'],
        ['Think about what you want, what you do not want and how you style it.', 'Say each one in turn.', 'Confirm the plan before the cutting starts.'],
        ['Show a photo, then add the details.', 'Say which part of the photo you want.', 'If your hair is different from the hair in the photo, mention that.'],
        ['Say how short you want the sides, the back and the top.', 'Mention any spot where your hair sits oddly.', 'Add that you are new, so your barber takes the time to explain.'],
        ['Tell your barber what a good cut means to you, like an even shape or a clean neckline.', 'Say how you style your hair on a normal morning.', 'Ask whether the plan fits both.'],
      ],
    },
    {
      q: 'How do you judge a first cut fairly?',
      variants: [
        ['Look at the cut from the front, the sides and the back.', 'Check it against the plan you made.', 'Take a fair look in the mirror before you decide.'],
        ['Check the cut against the photo you brought.', 'Look at the length, the shape and the neckline.', 'If one part differs, ask for a small change.'],
        ['A first cut is a starting point, so judge it by the plan you made together.', 'Note what matches and what does not.', 'Use those notes on the next visit.'],
        ['Think about how the cut sits when you style it.', 'Ask how to style it.', 'Decide after you try it on a normal morning.'],
        ['Check the parts that matter most to you, like the sides or the neckline.', 'Say what you see.', 'Ask what can be adjusted.'],
        ['Take a fair look, and ask about the parts you doubt.', 'Ask your barber to explain the choices behind the cut.', 'Say what you would like on your next visit.'],
        ['Compare the finished cut with what you asked for, not with what you imagined.', 'If it follows the plan, that is a good sign.', 'If it does not, say which part differs.'],
        ['Give the cut a little time, because hair settles in as it is styled.', 'Look at it again after a normal morning of styling.', 'Make a note of what to change on your next visit.'],
      ],
    },
    {
      q: 'What should you ask a new barber?',
      variants: [
        ['Ask which length suits your hair type.', 'Ask how to style the cut.', 'Ask what to say next time to get the same cut.'],
        ['If a term is new to you, ask your barber to explain it.', 'Ask what the cut involves before it starts.', 'Ask for a change at any point.'],
        ['Ask about the finish at the neckline and around the ears.', 'Ask if the cut suits the way your hair sits.', 'Ask how the shape changes as it grows out.'],
        ['A question is useful at any point in a visit.', 'Ask before the cut if you are unsure, and during the cut if something changes.', 'Ask at the end how to keep the shape.'],
        ['Ask what your barber suggests, then check it against your photo.', 'Ask if any part needs a change before you stand up.', 'Ask how to describe the cut on another visit.'],
        ['Start with the question that matters most to you.', 'Ask it before you sit down, so the answer shapes the plan.', 'Ask any other question as the cut goes on.'],
        ['Ask which guard numbers were used on the sides and the back.', 'Ask how the cut will look as it grows out.', 'Write the answers in your phone.'],
        ['Ask what your barber likes to know about a new customer.', 'Answer with your hair type, your routine and your photo.', 'Ask how often the cut needs a visit to keep its shape.'],
      ],
    },
    {
      q: 'Should you tell a new barber that you are new?',
      variants: [
        ['Yes, say so as soon as you sit down.', 'A barber who knows you are new will often take more time to ask about your hair.', 'Add a photo and a few words about your routine.'],
        ['Yes, it helps a lot and takes a few seconds.', 'Your barber can then explain the plan in plain words.', 'Ask questions whenever you are unsure.'],
        ['It is a good idea, because the first cut is partly an introduction.', 'Say what you liked about your last cut.', 'Say what you want to change.'],
        ['Yes, a short line is enough, such as saying you are new to the chair.', 'Follow it with the cut you want.', 'Show a photo to remove the guesswork.'],
        ['Say it without worry, because it opens the conversation.', 'Your barber can ask the right questions from the start.', 'Answer in plain words, and ask for an explanation if a question is unclear.'],
        ['Yes, and mention how you style your hair at the same time.', 'Those details tell a new barber where to begin.', 'Ask your barber to repeat the plan before the cutting starts.'],
        ['Usually yes, because it sets an open tone for the visit.', 'It also makes it easier to ask for explanations.', 'Speak up early if the cut drifts from the plan.'],
        ['Yes, say it when you sit down, together with the cut you want.', 'A new barber can then check the plan with you at each step.', 'Look at the cut in the mirror as it goes.'],
      ],
    },
    {
      q: 'Can you ask a new barber to change a cut that is not right?',
      variants: [
        ['Yes, ask early and ask politely.', 'Describe what you see in the mirror and what you expected.', 'Barbers can often adjust a cut while you are still in the chair.'],
        ['Yes, as long as the change is still possible.', 'Shorter is easy to do, and longer is not, so speak up before the length is gone.', 'Ask what can be adjusted.'],
        ['Usually yes, and the right moment is while the cut is under way.', 'Say which part is off.', 'Point to the spot in the mirror.'],
        ['It depends on what needs to change, so ask what is still possible.', 'A small change at the neckline or the sides is often simple.', 'A big change in length may need another visit.'],
        ['Yes, you can ask for a change before you stand up.', 'Look at the cut from every side first.', 'Say what you want in plain words.'],
        ['Yes, and a clear request makes it easier.', 'Say what you asked for, what you see and what you would like.', 'Ask your barber what the options are.'],
        ['You can, and it is a normal part of a first visit.', 'Keep your voice calm, and name the part you want changed.', 'Say thanks, and note the details for your next visit.'],
        ['Yes, and sooner is better, because the work is still under way.', 'Mention it as soon as you notice the difference from the plan.', 'Ask your barber how to avoid it next time.'],
      ],
    },
  ],
};

export default def;
