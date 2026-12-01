// V2 guide topic `wavy-and-curly`: asking for and living with a cut on wavy and curly hair.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  allow: [],
  titles: [
    'Cuts for wavy and curly hair',
    'What to ask for with waves and curls',
    'Wavy and curly hair in the barber chair',
    'Getting a good cut on curly hair',
    'A plain guide to waves and curls',
    'Asking for a cut that suits curls in {place}',
  ],
  blurbs: [
    'Read ideas for asking for a cut that suits waves and curls.',
    'Learn what to say and what to avoid when your hair bends or curls.',
    'See how length, shape and timing change a cut on wavy and curly hair.',
    'Once you know the cut you want for waves or curls, plan the trip to {shop} in {place}.',
    'Read what to tell a barber in {place} about the way your hair curls.',
    'Find simple ways to keep waves and curls in shape between visits.',
  ],
  descriptions: [
    'Ideas for asking for a cut that suits wavy and curly hair, including length, shape, what to say and what to avoid.',
    'Read how to describe your waves or curls to a barber, and which questions to ask before the first cut.',
    'A short guide to cutting wavy and curly hair: how length changes the shape and how to keep it tidy as it grows.',
    'Once you know what to ask for with waves or curls, plan the trip to {shop} in {place}.',
    'Waves and curls shrink as they dry. Read why that matters and how to ask for the length you want.',
    'Learn what to bring, what to say and how to spot when waves and curls need a trim in {place}.',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'Waves and curls behave differently from straight hair, and a good cut works with that.',
          'The hair shrinks up as it dries, so the length you see wet is not the length you will wear.',
          'It also changes shape as it grows, which is why the timing of a trim matters.',
          'Tell your barber about those two things first.',
        ],
        [
          'If you have ever left a barber with a cut that looked fine wet and odd dry, you know the problem.',
          'Curly and wavy hair needs to be judged dry, or at least with the curl in mind.',
          'Ask your barber how they plan to check the length before they start.',
        ],
        [
          'A cut for waves and curls is mostly about shape and weight.',
          'Hair that sits heavy at the bottom can look wide and flat, while hair with the right shape can bounce.',
          'Say what you like about your hair, and ask what can be done with the rest.',
        ],
        [
          'Curls are not a problem to be fixed, they are a feature to be shaped.',
          'The right cut leaves the curl room to spring and keeps a clean line around the edge.',
          'Use the ideas below to describe what you want and ask for it.',
        ],
        [
          'Start with how you wear your hair on a normal day.',
          'Maybe you leave it natural, or maybe you dry it a certain way.',
          'That tells your barber more than a name for the hair type, and it helps them plan the cut around how you live.',
        ],
        [
          'Many wavy and curly cuts look good on the day but get unruly as they grow out.',
          'That is usually a question of shape, not length.',
          'A barber can cut in a way that grows out evenly, and you can ask for exactly that.',
        ],
        [
          'A good cut for waves and curls leaves room for the hair to move.',
          'That means judging the length with the curl in mind, and shaping the outline so it sits evenly all around.',
          'Say how you wear your hair, and ask your barber how they plan to cut it.',
        ],
        [
          'Wavy hair and curly hair ask for slightly different things from a cut.',
          'Waves need enough length to show the bend, while curls need a shape that gives each spring room.',
          'Tell your barber which you have, and say what you like about it.',
        ],
        [
          'Before you sit down, think about three things: how long you want the hair to look dry, how much shape you want to keep and how you style it.',
          'Those three answers cover most of what a barber needs to know.',
          'Add a photo of a similar curl if you have one.',
        ],
        [
          'The shape of a curl changes with the length, so a trim can change more than the length alone.',
          'A little off the bottom can make curls spring up and sit higher.',
          'Ask your barber what to expect before the cutting starts.',
        ],
        [
          'If your hair has ever puffed out wide after a cut, the shape was probably the problem and not the length.',
          'Curls and waves need weight and length spread evenly, so the outline stays rounded.',
          'Describe the result you want, and ask how to get it.',
        ],
        [
          'Some days waves look like curls, and some days curls look like waves.',
          'The weather and the way the hair dried both change the shape.',
          'Tell your barber what your hair does on a typical day, and ask for a cut that works across the range.',
        ],
      ],
    },
    points: {
      h: 'What to say',
      variants: [
        [
          'Say that you want the cut checked dry, or ask how they plan to allow for shrinkage.',
          'Tell your barber how much of the curl you want to keep.',
          'Ask for the sides and back to be shaped to match the top, so the outline sits together.',
          'Bring a photo of hair with a similar curl, not just a similar cut.',
        ],
        [
          'Name your curl type if you know it, and say how it changes with the weather.',
          'Say how long the hair is now, and how long you want it to look when it is dry.',
          'Ask about layers if the hair feels heavy or wide at the bottom.',
          'Mention whether you want to wear it natural or style it.',
        ],
        [
          'Ask your barber to cut in small sections and to check as they go.',
          'Curls can jump up a lot once a bit of length is gone, so go slowly if you are unsure.',
          'It is easy to take more off, and impossible to put it back.',
          'You can always say a little shorter at the end.',
        ],
        [
          'Say where the hair feels too heavy, and where it feels too flat.',
          'A barber can take weight out in one area and leave it in another.',
          'That keeps the shape while changing how the curl sits.',
          'Point to the spots in the mirror as you talk.',
        ],
        [
          'Wavy hair often looks good with some length on top, because the length lets the wave show.',
          'Curly hair often suits a shape that follows the head and keeps the outline round.',
          'If you want shorter sides and back, ask how they will blend into the curls on top.',
          'A photo of the back and the side helps a lot.',
        ],
        [
          'Ask whether your barber prefers to cut wet or dry, and why.',
          'Both can work, but the main thing is that the length gets checked in the way you will wear it.',
          'If you plan to style the hair, show your usual routine.',
          'If you leave it natural, say so.',
        ],
      ],
      pool: [
        'Ask for the length to be checked with the hair dry.',
        'Curls shrink as they dry, so a wet length looks longer than the dry length.',
        'Say how much of the curl you want to keep.',
        'Ask your barber to cut in small sections and check as the cut goes.',
        'Bring a photo of hair with a similar curl, not only a similar cut.',
        'Wavy hair often suits some length on top, because the length lets the wave show.',
        'Curly hair often suits a shape that follows the head and keeps a rounded outline.',
        'Ask about layers if the hair feels heavy or wide at the bottom.',
        'Point to the spots in the mirror where the hair feels too heavy or too flat.',
        'A wide comb or your fingers usually keep the shape better than a fine brush.',
        'Avoid asking for a sleek, flat finish if your hair curls.',
        'A rounded outline sits better on curls than a hard line at the bottom.',
        'Ask how your barber plans to allow for shrinkage.',
        'Say whether you plan to wear the hair natural or styled.',
        'Taking weight out in stages shows you how the curl behaves.',
        'Go a little longer on the first trim, and go shorter at the next visit.',
        'Ask for a shape that grows out evenly.',
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Read the {svc:haircut} page if you are choosing a cut.',
          'Come with your hair the way you wear it day to day.',
          'That lets your barber see what the curl really does.',
        ],
        [
          'Look for {shop} at {address}.',
          'Bring a photo of a curl that looks like yours.',
          'Plan a few minutes at the start to talk about shape and length.',
        ],
        [
          'The {link:hours} page lists the times to choose from.',
          'A cut for waves or curls usually goes better when nobody rushes it.',
          'Pick a time that leaves room for the chat.',
        ],
        [
          'Use {phone} if you have a question about your hair before you come.',
          'Describe your curl and the length you want in a couple of lines.',
          'Then add a photo when you arrive.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Say whether you want to keep the curl full or want a clean line around the edge.',
          'Check the {link:hours} page for a time that leaves room to talk.',
        ],
        [
          'The {link:services} page has the full list to look through.',
          'Pick the cut that is closest to what you want, and mention how your hair curls.',
          'Ask your barber what they would do differently for waves and curls.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Come with your hair the way you normally wear it, so your barber sees the real curl.',
          'The {link:hours} page lists the times to pick from.',
        ],
        [
          'Use {phone} if you want to ask about a cut for waves or curls before you come.',
          'Say how tight the curl is and how long the hair is now.',
          'Add a photo of hair with a similar curl when you arrive.',
        ],
        [
          'Read the {svc:haircut} page before you choose a cut.',
          'Ask whether the cut is done wet or dry, and say which you prefer.',
          'Wait for the answer before the cutting starts.',
        ],
        [
          'Find the way to {shop}.',
          'Check the {link:contact} page for ways to ask a question first.',
          'Write down your questions about shape, length and shrinkage, so they are ready.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Take a photo of the finished cut in good light, and another once the hair has dried.',
          'Compare the two photos at the next visit and tell your barber what changed.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Come to the next visit with a photo from a good hair day.',
          'Say what you liked about the shape, and ask for the same plan again.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Curls shrink up as they dry, so a cut that feels long wet will look shorter dry.',
          'Plan for that, and ask your barber to leave a little extra if you are unsure.',
          'You can always go shorter on the next visit.',
        ],
        [
          'Avoid asking for a style that depends on straight hair.',
          'A sleek, flat look will fight your curl every morning.',
          'Choose a cut that works with the way your hair already moves.',
        ],
        [
          'Do not comb or brush curls when they are dry, unless your barber says it suits your type.',
          'A wide comb or your fingers usually work better for keeping the shape, and a frizz-free finish often starts there.',
          'Ask your barber what they suggest.',
        ],
        [
          'Shape matters more than length with waves and curls.',
          'A good shape grows out evenly, while an uneven one looks messy quickly.',
          'Say that you want the cut to grow out well.',
        ],
        [
          'Hair with curl can look different on different days, so do not judge a cut on the first morning only.',
          'Give it a few days to settle.',
          'If something bothers you after that, tell your barber at the next visit.',
        ],
        [
          'Be wary of taking a lot of weight out in one go.',
          'Taking weight out in stages lets you see how the curl behaves.',
          'Ask for a little at a time.',
        ],
        [
          'Bring a photo of the back and the sides as well as the front.',
          'Curls can look very different from behind, and the outline there matters a lot.',
          'Point to the shape you like, and ask how to get it.',
        ],
        [
          'Say how you dry your hair on a normal morning, with a towel or in the air.',
          'Your barber can cut with that routine in mind.',
          'A cut that suits one routine can look different with another.',
        ],
        [
          'A blunt line at the bottom can look heavy on curls, and a softer, rounded edge often sits better.',
          'If you want a sharp outline, say so, and ask how it will look as the hair grows out.',
          'Your barber can show you the difference with a few sections.',
        ],
        [
          'Waves and curls often need a little more length than you expect to show their shape.',
          'If you are unsure, start longer and go shorter later.',
          'You can always go shorter, but you cannot go longer.',
        ],
        [
          'Hair with curl changes shape as it grows, and the same cut looks different from one visit to the next.',
          'Take a photo when you like the shape.',
          'Compare it with the mirror later, and tell your barber what changed.',
        ],
        [
          'Say what you do when the hair feels too big, and what you do when it feels too flat.',
          'That tells your barber where to leave weight and where to take it out.',
          'Be specific about the area, such as the crown or the sides.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'Should wavy and curly hair be cut wet or dry?',
      variants: [
        ['It depends on your barber and your hair.', 'Some cut dry so they can see the curl, and others cut wet and check dry.', 'Ask which they prefer and why.'],
        ['Both can work, as long as the length is checked dry.', 'Curls shrink as they dry, so a wet cut can come out shorter than expected.', 'Ask your barber to allow for that.'],
        ['If your curl is tight, dry cutting can help the barber see the real shape.', 'If your hair is wavy, a wet cut is often fine.', 'Tell your barber how your hair behaves and let them choose.'],
        ['Either can work, so say how you wear your hair day to day.', 'If you leave it natural, a dry cut often matches the result better.', 'If you style it, show your routine.'],
        ['Either way, check the finished cut dry before you leave the chair.', 'That is the version you will see tomorrow.', 'Ask for small changes if anything looks off.'],
        ['It depends on the barber, so ask how they work with your type.', 'Barbers each have a method they prefer, so ask what it is.', 'Listen to the answer, and tell them what you want.'],
        ['Either way can work, as long as the length is checked dry.', 'Wet cutting makes the sections easy to control, and dry cutting shows exactly where each curl sits.', 'Ask which your barber prefers for your hair, and why.'],
        ['It depends on how tight the curl is.', 'Looser waves are often cut wet and checked dry, while tight curls are often cut dry or in a mix of both.', 'Say what your hair does, and let your barber choose the method.'],
      ],
    },
    {
      q: 'How often should you trim waves and curls?',
      variants: [
        ['Trim when the shape starts to lose its outline.', 'Look for a wide or uneven bottom, or curls that sit heavy on one side.', 'Ask your barber what rhythm suits your style.'],
        ['Short cuts need a refresh sooner than longer ones.', 'Longer waves can go longer between visits as long as the ends look tidy.', 'Ask what to watch in the mirror.'],
        ['Trim when the outline looks wider than you like, and check the back and the sides first.', 'Look for a wide or uneven bottom, or curls that sit heavy on one side.', 'Take a photo on a good day to compare.'],
        ['There is no single answer, because every head is different.', 'Your barber can suggest a rhythm after a visit or two.', 'Write it down and adjust as the hair changes.'],
        ['Often enough to keep the shape, so plan the next trim before you leave.', 'That way the cut gets a refresh before it gets unruly.', 'You can always move the visit if the hair is still looking good.'],
        ['Go by the shape, not the calendar.', 'If it still sits the way you like, wait a bit longer.', 'If it starts to bother you, book in.'],
        ['Trim when the ends look uneven or the shape looks wider than before.', 'Waves and curls hide small changes for a while, so the shape can slip before you notice.', 'Look at photos from a good day and compare.'],
        ['Often enough to keep the outline, and your barber can suggest a rhythm.', 'Longer waves and curls can go longer between trims than a short, sharp shape.', 'Ask what to watch for, such as a wider bottom or a flat top.'],
      ],
    },
    {
      q: 'What should you avoid asking for with curly hair?',
      variants: [
        ['Avoid styles that depend on very straight hair, like a sleek, flat finish.', 'They fight the curl and take effort every morning.', 'Ask for a cut that works with the natural shape.'],
        ['Avoid asking for a length from a photo without checking the curl.', 'Curls shrink, so the same length looks different on you.', 'Ask your barber how it will sit once dry.'],
        ['Avoid going much shorter than you want in one visit.', 'Curls spring up when the weight comes off, and it is hard to go back.', 'Try a little shorter and judge it dry.'],
        ['Avoid taking a lot of weight out in one go.', 'Taking out a little at a time shows you how the curl responds.', 'Ask your barber to work in stages.'],
        ['Avoid a hard line at the bottom if you want a soft look.', 'Curls tend to look better with a rounded outline.', 'Ask for a shape that follows the head.'],
        ['Avoid skipping the chat.', 'A short talk about what you want saves a lot of fixing later.', 'Describe the finish you picture, not just the length.'],
        ['Avoid asking for the same length all over if your curls differ from one area to another.', 'The crown, the sides and the back often spring up by different amounts.', 'Ask your barber to set the length for each area.'],
        ['Avoid leaving out how you style your hair.', 'A cut for hair worn natural differs from a cut for hair that gets dried straight.', 'Tell your barber your routine before the cutting starts, and ask how the cut works with it.'],
      ],
    },
    {
      q: 'Can curly hair be cut short?',
      variants: [
        ['Yes, curly hair can be cut short, and many short styles suit curls.', 'Short curls sit close and show the spring on top, while the sides can go closer still.', 'Ask your barber how short the hair will look once it dries.'],
        ['Yes, but expect the dry length to look shorter than the wet length.', 'Curls spring up as weight comes off, so a short cut can look shorter than planned.', 'Ask for a little extra length the first time, and go shorter later.'],
        ['Yes, and a taper or a fade on the sides works well with curls on top.', 'The contrast keeps the shape neat while the curl shows on top.', 'Show your barber a photo and say how much curl you want to keep.'],
        ['Yes, as long as you say how you want the hair to behave.', 'A barber can leave enough length for the curl to show, or cut closer for a tidy look.', 'Decide which look you want before you sit down.'],
        ['Yes, and a shorter cut leaves less length to pull the curl down.', 'The shape tends to spring up and sit closer to the head.', 'Ask your barber how soon the outline will need a refresh.'],
        ['Yes, and the decision comes down to the shape you want.', 'A very short cut shows less curl, while a medium length shows more.', 'Ask your barber to explain what each length will look like on your hair.'],
        ['Yes, curls can go short, and going in stages is a sensible way to start.', 'Take a little off, judge the result dry, and ask for more if you want.', 'It is easy to cut more and impossible to put hair back.'],
        ['Yes, so say how short you want the sides, the back and the top.', 'Curls on top and a closer finish at the sides give a clear, tidy outline.', 'Ask your barber how the two parts will blend.'],
      ],
    },
    {
      q: 'How do you describe your curl to a barber?',
      variants: [
        ['Use plain words for what your hair does when you leave it alone.', 'Say whether it waves, loops or coils, and how tight the curl is.', 'A photo of the curl when you like how it looks helps a lot.'],
        ['Start with the shape: wavy, curly or coily.', 'Add whether the curl is loose or tight, and whether the shape changes from the front to the back.', 'Your barber can add details from there.'],
        ['Describe your hair the way you would to a friend.', 'Say whether it springs up, hangs down or goes wide when it dries.', 'Those words tell a barber more than a label.'],
        ['Say how the hair behaves wet and how it behaves dry.', 'The difference between the two shows how much the curl shrinks.', 'Add how you usually style it.'],
        ['Show a photo of the curl on a good day.', 'Point to the part you like and the part that bothers you.', 'Say what you do with your hair on a normal morning.'],
        ['Name the type if you know it, and say how tight the curl is.', 'A short phrase such as loose waves on top and tight curls at the back is plenty.', 'Your barber will ask follow-up questions if needed.'],
        ['Talk about the shape, not just the length.', 'Say where the curl sits heavy, where it sits flat and where it springs up.', 'Pointing to those spots in the mirror helps.'],
        ['Say what you want the curl to do.', 'You might want it to spring up, sit close to the head or hang in loose waves.', 'A barber can plan the length and the shape around that.'],
      ],
    },
  ],
  svcGuides: ['haircut'],
};
export default def;
