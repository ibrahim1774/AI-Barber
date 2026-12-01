// V2 guide topic `after-a-long-break`: coming back for a cut after a long gap. Advice about what to say and decide; no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Getting a cut after a long break',
    'Coming back for a cut in {place}',
    'A haircut after a long gap',
    'How to start over with a new cut',
    'What to say after a long break',
    'Getting ready for a return visit',
  ],
  blurbs: [
    'Read ideas for a first cut after a long gap.',
    'Learn what to say when you come back after a long break.',
    'See how to plan a cut when your hair has changed a lot.',
    'Read how to start over with a new shape in {place}.',
    'Plan a first visit to {shop} in {place}.',
    'Learn how to describe a cut after a long gap.',
  ],
  descriptions: [
    'Read what to say and what to decide when you return for a cut after a long break.',
    'Learn how to plan a cut after a long gap, from a photo to a plain description of the length you want.',
    'Read what to keep and what to change after a long break, with a plan for the visit in {place}.',
    'See how to start over with a new shape after a long break, and what to ask your barber.',
    'Read a short guide to coming back for a haircut in {place}, with questions to ask in the chair.',
    'Learn how to describe a cut when your hair has changed, with advice on photos, length and the finish.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        [
          'Plenty of people come back after a long break, and barbers see it all the time.',
          'Tell your barber it has been a while, and describe the shape you want.',
          'Start from where your hair is now, not from where it was.',
        ],
        [
          'After a long break, your hair has a lot of length to work with.',
          'That gives you room to try a new shape, so think about what you want to keep and what you are ready to change.',
          'It also helps to look at your hair in the mirror before you go.',
        ],
        [
          'If your hair has changed a lot since your last cut, a photo says more than words.',
          'Bring one of the cut you want and one of your hair as it sits now.',
          'Show both, and ask your barber what is possible.',
        ],
        [
          'Before you sit down, decide whether you want your old cut back or something new.',
          'Say so early, because the plan is different for each.',
          'Ask your barber to run through the plan before the cutting starts.',
        ],
        [
          'Treat the first visit after a long break as a fresh start for your cut.',
          'Say what bothers you about your hair right now.',
          'Then say what you would like instead, in plain words.',
        ],
        [
          'A return visit is a good time to rethink the whole cut.',
          'Look in the mirror and note which parts you like and which you want to change.',
          'Bring that list and talk it through in the chair.',
        ],
        [
          'Coming back to a barber after a long gap is easier than it feels.',
          'A plain sentence like it has been a while is all the opening you need.',
          'From there, describe the cut and let the conversation do the rest.',
        ],
        [
          'Long hair gives a barber more to work with, and short hair gives a barber a fresh start.',
          'Decide which direction you want to go before you leave the house.',
          'A photo of the result you have in mind makes the plan clear in a few seconds.',
        ],
        [
          'Hair that has gone a long time without a cut often loses its shape in a few places at once.',
          'The neckline, the edges and the weight on top may all look different.',
          'Look at each of the three in the mirror, and say which bothers you most.',
          'That gives your barber a place to begin.',
        ],
        [
          'If you wonder what to say after a long break, begin with what you see in the mirror.',
          'Describe the length, the shape and the part that annoys you.',
          'Add what you want instead, and your barber can take it from there.',
        ],
        [
          'A long gap is a chance to try something different, or to bring an old favorite back.',
          'Both plans work, as long as you say which one you want.',
          'Bring a photo of the cut, and add a few words on the length.',
        ],
        [
          'Nerves about a first cut after a long break are common and easy to settle.',
          'Write down two or three plain sentences about the cut you want, and read them out when you sit down.',
          'A barber can work from a short plan far better than from a vague hope.',
        ],
      ],
    },
    points: {
      h: 'What to say and decide',
      variants: [
        [
          'Say it has been a long gap, then keep the rest in plain words.',
          'Describe the cut you had before, and say whether you want it back.',
          'Mention anything that has changed, like the length or the way it sits.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Bring a photo of the cut you want.',
          'Bring another of your hair as it sits now, from the front and the back.',
          'Point at the parts of the photo you want to copy.',
          'Say which parts you would rather skip.',
        ],
        [
          'Decide how much length you want to keep.',
          'Choose between one big change now or a gradual change over a few visits.',
          'Ask your barber which plan suits your hair and the cut you have in mind.',
          'If you want to keep the top long while the sides come in, say so.',
        ],
        [
          'Your hair may sit differently than it used to, so look at it with fresh eyes.',
          'Point out any spot where it falls in a new way.',
          'Ask your barber what the extra length is doing and how to work with it.',
        ],
        [
          'Start with the outline, like the neckline and the edges around the ears.',
          'Pick the length for the sides and the back next.',
          'Leave the top until last, once you can see the new outline in the mirror.',
          'If you would like to take it step by step, say that too.',
        ],
        [
          'Tell your barber how you plan to style your hair now.',
          'Ask what the cut needs from you each morning.',
          'Ask when to book the next visit and what signs to watch for.',
          'Write the answers down, so the next visit is easy.',
        ],
      ],
      pool: [
        'Bring a photo of the cut you have in mind.',
        'Take a photo of your hair from the front, the side and the back.',
        'Say plainly that it has been a long time since your last haircut.',
        'Decide whether you want your old cut back or a new shape.',
        'Describe the length you want on the sides, the back and the top.',
        'Ask your barber what extra length makes possible.',
        'Choose between one big change and a gradual change over several visits.',
        'Mention any cap, helmet or work rule that shapes the cut you can wear.',
        'Say how you plan to style your hair every morning.',
        'Tell your barber what bothers you most about your hair right now.',
        'Look in the mirror and name the part of your hair you like most.',
        'Ask your barber to repeat the plan before the cutting starts.',
        'Speak up during the cut if the length looks shorter than you pictured.',
        'Ask which neckline finish suits your hair.',
        'Write down the length and the finish you liked, so a future visit starts easily.',
        'Ask how soon a tidy would help after a big change.',
        'Point out any spot where your hair sits differently than it used to.',
      ],
    },
    steps: {
      h: 'How a return visit goes',
      variants: [
        [
          'Pick a photo of the cut you want.',
          'Tell your barber it has been a long gap between cuts.',
          'Describe the sides, the back and the top, one at a time.',
          'Go over the plan together before the cutting starts.',
        ],
        [
          'Sit down and take a look at your hair in the mirror.',
          'Say what you like and what you want to change.',
          'Ask your barber what shape would suit your hair.',
          'Watch the cut in the mirror as it takes shape.',
        ],
        [
          'Decide whether you want a big change or a gradual one.',
          'Say so before the first cut.',
          'Look at the length in the mirror after the first stage.',
          'Ask for a change if it is not what you pictured.',
        ],
        [
          'If you want your old cut back, show a photo of how it used to look.',
          'If you want something different now, show a photo of that cut.',
          'Ask your barber how to get from one to the other.',
          'Ask questions as the cut goes on.',
        ],
        [
          'The outline around the ears and the neckline usually comes first.',
          'After that, a barber works on the sides and the back.',
          'The top is often last, once the rest is set.',
          'Look at the whole shape before you stand up, and ask for any change.',
        ],
        [
          'Take photos of your hair from the front, the side and the back before you go.',
          'Point out what you want to keep and what you want to change.',
          'Show the photos when you sit down and give the plan in order.',
          'Ask for a look in the mirror before the cut is finished.',
        ],
        [
          'Look at your hair in good light, and note what bothers you.',
          'Save a photo of a cut you like.',
          'Sit down, say it has been a long time, and show the photo.',
          'Describe the length you want for the sides, the back and the top.',
          'Check the finish in the mirror before you stand up.',
        ],
        [
          'Write two or three plain sentences about the cut you want.',
          'Read them out when you sit down.',
          'Answer any question your barber asks about your style.',
          'Watch the mirror as the shape comes together, and speak up if you want a change.',
        ],
        [
          'Choose the part you want to change most, such as the length, the neckline or the sides.',
          'Say that part first when you sit down.',
          'Ask your barber how the rest of the cut should follow.',
          'Look at the sides and the back in the mirror at the end.',
        ],
        [
          'Think about how you styled your hair before the long break.',
          'Decide whether you want to style it the same way now.',
          'Tell your barber your decision when you sit down.',
          'Ask what the cut needs each morning, and write the answer down.',
        ],
        [
          'Show your barber a photo of your hair as it sits now.',
          'Describe the shape you want instead, in plain words.',
          'Ask whether the shape is possible in one visit.',
          'Agree the plan before the cutting starts.',
          'Check the result in the mirror, and ask for any final change.',
        ],
        [
          'Decide whether you would like a long change or a short one.',
          'Tell your barber the length you want to keep.',
          'Take a look in the mirror partway through the cut.',
          'Ask for the last pass only when the shape looks right to you.',
          'Ask how to plan a tidy for your following visit.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Pick a time that leaves room for a full cut.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Pick a time when you are not in a rush.',
          'Keep a photo on your phone as a backup.',
        ],
        [
          'Read the {link:services} page to see what you can ask for in {place}.',
          'Decide which service is closest to the cut you have in mind.',
          'Say your choice in plain words when you sit down.',
        ],
        [
          'Use {phone} if you have a question before the visit.',
          'Describe the length you have now and the cut you want.',
          'Plan the trip to {shop} in {place}.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Leave a little time to spare.',
          'Think about the cut on the way, and keep the plan simple.',
        ],
        [
          'Read the {link:contact} page if you want to ask something before you come in.',
          'Look at the {svc:haircut} page to see what a full cut covers.',
          'Go when you have room for a big change.',
        ],
        [
          'Look at the {link:hours} page before you choose a time for the return visit.',
          'Choose a time when you can sit through a full cut without watching the clock.',
          'Bring photos of your hair from the front and the back.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Decide what you want to keep and what you want to change before you set out.',
          'Read the {link:services} page to see the cuts you can ask for.',
          'Take a photo of the cut you like.',
        ],
        [
          'Open the {svc:haircut} page if you want a full change.',
          'Say what you want to keep, and what you want to lose.',
          'Show a photo of your hair as it sits now.',
        ],
        [
          'Use {phone} to ask any question about the plan before you arrive.',
          'Describe how long it has been, and what you would like to change.',
          'Bring a photo of the cut you picture.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Plan the return visit for a time when you are relaxed.',
          'Write the plan on your phone, so you can read it out in the chair.',
        ],
        [
          'Read the {link:services} page to see the cuts and finishes you can ask for.',
          'Choose the cut that matches the shape you want.',
          'Say your choice when you sit down, and show a photo.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Say plainly that it has been a long gap.',
          'Start with the plan, then fill in the details.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'A big change is easy to start and hard to undo, so describe it with care.',
          'Show a photo and say which part you like.',
          'You can ask for a change at any point.',
        ],
        [
          'Your hair may sit differently after a long break.',
          'Ask your barber what the length is doing.',
          'Describe the finish you want and check it in the mirror.',
        ],
        [
          'Think about the next visit before you stand up from the chair.',
          'Ask what to watch for and when a quick edge-up would help.',
          'Write the answer down, so you do not wait so long next time.',
        ],
        [
          'Pick a cut that fits the way you live now.',
          'Mention your routine, your work and your style.',
          'Ask whether the cut suits all three.',
        ],
        [
          'A gradual change is a fine request.',
          'Say you would like to see the shape come together over a few visits.',
          'Ask your barber how to plan the steps.',
        ],
        [
          'A long gap does not need an apology.',
          'Say how long it has been, and move straight on to the cut you want.',
          'Barbers care more about the plan than about the gap.',
        ],
        [
          'Look at your hair in the mirror before the cutting starts.',
          'Point to the parts that bother you, and say what you want instead.',
          'A barber can only plan around what you say, so name the details.',
        ],
        [
          'Start with a little more length than you think you want.',
          'Hair is easy to shorten and impossible to put back.',
          'Ask for a second pass if the first leaves the length too long.',
        ],
        [
          'Bring your old favorite and your new idea in photos.',
          'Say which one you lean toward, and why.',
          'Ask your barber how each would look on your hair.',
        ],
        [
          'Keep notes on what you liked about the cut.',
          'Bring the notes to your following visit, so the plan starts from there.',
          'A short list of what worked saves time in the chair.',
        ],
        [
          'Ask for the cut by what you see, not by a name you are unsure of.',
          'Words like short sides and longer top work in any chair.',
          'Check the result in the mirror from every angle before you stand up.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What should you say after a long break?',
      variants: [
        [
          'Say it has been a long gap between cuts.',
          'Describe the cut you want and show a photo.',
          'Ask your barber what is possible in one visit.',
        ],
        [
          'Start with the plan, a big change or a gradual one.',
          'Mention what bothers you about your hair right now.',
          'Go over the plan before the cutting starts.',
        ],
        [
          'Tell your barber if you want your old cut back or something new.',
          'Bring a photo of whichever it is.',
          'If you are unsure, ask for a suggestion.',
        ],
        [
          'Describe how your hair sits now and what you would like to change.',
          'Use plain words for length, like short, medium or long.',
          'Ask your barber to repeat the plan back to you.',
        ],
        [
          'Mention your routine, like a cap, a helmet or a simple style.',
          'Say how you want to style the cut each morning.',
          'Ask what the cut needs from you.',
        ],
        [
          'Keep it simple and say the things that matter most to you.',
          'Show a photo and point at the parts you mean.',
          'Ask your barber to note the details, so the next visit is easy.',
        ],
        [
          'Say how long it has been since your last cut, and say what you want next.',
          'A sentence like that gives your barber the whole picture.',
          'Add a photo, and answer any question about your style.',
        ],
        [
          'Name the length you want on the sides, the back and the top.',
          'Add what you want to do with the neckline.',
          'Ask your barber to say the plan back before the cutting starts.',
        ],
      ],
    },
    {
      q: 'Should you ask for a big change or a gradual one?',
      variants: [
        [
          'Think about how you want the finished cut to sit.',
          'If you are ready for a new shape, ask for a big change.',
          'If you would rather adjust bit by bit, ask for a gradual plan.',
        ],
        [
          'A big change gets you the new shape in one visit.',
          'A gradual change lets you watch the shape form and adjust as you go.',
          'Ask your barber which suits your hair.',
        ],
        [
          'If your hair has a lot of length, a big change is usually possible.',
          'Describe the shape you want and show a photo.',
          'Ask your barber what the length allows.',
        ],
        [
          'If you are unsure, start with a moderate change.',
          'Look at it in the mirror and ask for more if you want it.',
          'Remember what you liked, and use it next time.',
        ],
        [
          'It depends on your routine and any events coming up, so think about both.',
          'After a big change, it helps to leave a little time for the cut to settle.',
          'Ask your barber how the cut looks as it settles.',
        ],
        [
          'Say what you picture and ask your barber how to get there.',
          'Decide whether the plan takes one visit or a few.',
          'Go over the steps before the cutting starts.',
        ],
        [
          'Go gradual if you feel unsure, and big if you feel ready.',
          'A gradual plan is easy to change after each visit.',
          'A big change is easier to judge from a photo, so bring one.',
        ],
        [
          'Ask for a big change when the old shape no longer works for you.',
          'Ask for a gradual change when you like parts of the old shape.',
          'Tell your barber which parts you like, and the plan follows from that.',
        ],
      ],
    },
    {
      q: 'What should you bring to a return visit?',
      variants: [
        [
          'Bring a photo of the cut you want.',
          'Bring another of your hair as it sits now.',
          'Bring any question you have about the cut.',
        ],
        [
          'If you want your old cut back, bring a photo of it.',
          'If you want a change, bring a photo of the new cut.',
          'Bring both if you are unsure.',
        ],
        [
          'Bring a clear idea of the length you want on the sides, the back and the top.',
          'Make a note of how you style your hair now.',
          'Ask your barber what else would help next time.',
        ],
        [
          'Bring a short note of what you like and what you want to change.',
          'Say it in plain words when you sit down.',
          'Ask for the plan to be repeated back.',
        ],
        [
          'Think about your routine and bring a note of it.',
          'Mention any cap, helmet or work rule that shapes the cut.',
          'Ask what suits it.',
        ],
        [
          'The short answer is a photo and a plan.',
          'Bring a photo of a cut you like.',
          'Think through the sides, the back and the top, and bring any question you want to ask.',
        ],
        [
          'Bring a photo of your hair from the back, since a mirror hides that view.',
          'Add a photo of the cut you want.',
          'Show both when you sit down.',
        ],
        [
          'Bring yourself, a photo and a few plain sentences about the cut.',
          'A note on your phone works as well as a printed page.',
          'Add the questions you want to ask about styling.',
        ],
      ],
    },
    {
      q: 'Will your barber know what to do with hair that has grown out a lot?',
      variants: [
        [
          'Usually yes, because a barber works with all kinds of length.',
          'Say what you want to keep and what you want to lose.',
          'Show a photo, and ask what the length allows.',
        ],
        [
          'Yes, a barber can work from the length you have, as long as you describe the goal.',
          'Say the shape you want, and point out the parts that bother you.',
          'Ask for the plan to be repeated back.',
        ],
        [
          'It helps to give clear guidance, so say what you want from the cut.',
          'Describe the outline, the sides and the top.',
          'Bring photos of your hair now and of the cut you like.',
        ],
        [
          'Usually yes, and the extra length often gives more choice.',
          'Say whether you want a big change or a gradual one.',
          'Ask which shapes suit your hair.',
        ],
        [
          'A barber can plan from your photo and your words, so give both.',
          'Mention where the hair sits oddly, such as the neckline or the crown.',
          'Ask for changes during the cut if the shape drifts.',
        ],
        [
          'Yes, but the plan works well only when you say what you want.',
          'Name the length, the shape and the finish.',
          'Check the sides in the mirror before the last pass.',
        ],
        [
          'Usually yes, and a quick chat at the start helps.',
          'Say how long it has been, and say what you want next.',
          'Ask your barber what the cut involves before it starts.',
        ],
        [
          'It depends on your hair, so ask your barber what is possible in one visit.',
          'A long gap may call for a gradual plan, and you can ask for one.',
          'Bring a photo, and say how you want the finish to look.',
        ],
      ],
    },
    {
      q: 'How do you start over with a new cut?',
      variants: [
        [
          'Start with a photo of the cut you want, and say what you want to change.',
          'Describe the sides, the back and the top.',
          'Ask your barber how to get from your hair now to the new shape.',
        ],
        [
          'Decide what you want to keep from your old cut, and what you want to drop.',
          'Say both when you sit down.',
          'Ask your barber what the new shape needs from you each morning.',
        ],
        [
          'Pick one idea for the new cut, such as shorter sides or a longer top.',
          'Use that idea to start the conversation.',
          'Let your barber suggest the finish.',
        ],
        [
          'Begin with the length, then add the shape, then add the finish.',
          'Say each one in plain words.',
          'Look at the cut in the mirror as it takes shape.',
        ],
        [
          'Bring a photo, and say what you like about the cut in it.',
          'Mention what you disliked about your old cut.',
          'Ask your barber if the new shape suits your hair type.',
        ],
        [
          'Treat the visit as a fresh start and say so.',
          'Ask your barber for ideas, and add what you do not want.',
          'Ask for the finish you like, such as a neat neckline.',
        ],
        [
          'Think about how you live now, and pick a cut to match.',
          'Mention your work, any cap or helmet, and how you style your hair.',
          'Ask which cut suits all three.',
        ],
        [
          'Choose the first change you want to see, and ask for that one.',
          'Ask your barber how the rest can follow at later visits.',
          'Write the plan down, so you can pick it up again.',
        ],
      ],
    },
  ],
};

export default def;
