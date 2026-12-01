// V2 guide topic `gap-between-haircuts`: how to judge in the mirror when it is time for the next cut. No numbers, no counted durations, no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'When to get your next haircut',
    'Timing your next haircut in {place}',
    'How to tell it is time for a cut',
    'Signs your haircut needs a visit',
    'How to plan the gap between haircuts',
    'Spotting when a cut needs a visit',
  ],
  blurbs: [
    'Learn what shapes the gap between haircuts.',
    'Read how to tell in the mirror that it is time for a cut.',
    'See the signs that a cut has lost its shape.',
    'Learn how style and hair type change the gap between visits.',
    'Find out what a cut looks like when it is ready for a tidy.',
    'Read how to time a haircut in {place}.',
  ],
  descriptions: [
    'Learn how to tell when it is time for another cut, with signs to look for in the mirror and no set rule.',
    'Read what shapes the gap between haircuts, from the style you wear to the way your hair sits.',
    'See what a cut looks like when it is ready for a tidy, and what to say at the next visit.',
    'See how style and hair type shape the gap between cuts, and what to say at the next visit.',
    'Read a short guide to timing a haircut in {place}, based on what you see in the mirror.',
    'Learn how to judge the gap between haircuts by looking at the sides, the neckline and the top.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: mirror
        [
          'There is no single right gap between haircuts, because every cut loses its shape in its own way.',
          'Look in the mirror and let the cut tell you.',
          'Check the sides, the neckline and the top, then decide how you feel about them.',
        ],
        // 1: gradual change
        [
          'A haircut starts to change the moment you leave the chair, but you only notice it after a while.',
          'Notice the point where you first think the cut looks a little off.',
          'That is your cue to plan the next visit, and it is good to remember for next time.',
        ],
        // 2: question
        [
          'If you are wondering whether it is time for a cut, start with the mirror.',
          'Look at the sides, the neckline and the top, one at a time.',
          'Each one is a clue to how the whole cut is holding up.',
        ],
        // 3: style rule of thumb
        [
          'A style with clean edges usually needs a visit sooner, while a looser style can go longer between cuts.',
          'That is only a rule of thumb, and your hair type adds its own twist.',
          'Read the signs below, then pick a rhythm that fits your routine.',
        ],
        // 4: before and after photos
        [
          'Some cuts hold their shape for a long time, and others slip early.',
          'To find out which kind you have, put a photo from the day of your cut next to a photo of your hair now.',
          'The difference tells you how often you will want to come back.',
        ],
        // 5: it is a choice
        [
          'How often you get a haircut is up to you, and you can change it at any visit.',
          'Think about how much change you are happy to live with as it grows out.',
          'Your barber can tell you what to watch for with your cut.',
        ],
        [
          'Your hair keeps moving after a haircut, and the speed is different for everyone.',
          'Fine, thick, straight and curly hair each change in their own way.',
          'Watching your own cut is a better guide than any rule.',
        ],
        [
          'You can usually name the moment a cut stops feeling right.',
          'Maybe the neckline fuzzes up, or the sides sit out over the ears, or the top will not hold its shape.',
          'Note which sign shows up first for you, and plan around it.',
        ],
        [
          'Do you like a sharp, tidy look, or a relaxed one?',
          'The answer decides how often a visit makes sense.',
          'A sharp style asks for a shorter gap, and a relaxed style can wait longer.',
        ],
        [
          'A calendar can help you set a gap.',
          'Think about the dates when you want your hair looking sharp, and count back from them.',
          'Leave a little room for the cut to settle before the big day arrives.',
        ],
        [
          'Between visits, look at your hair in the mirror from the front, the side and the back.',
          'Each angle shows a different sign of change.',
          'Check now and then, and you will learn your own rhythm.',
        ],
        [
          'There are two good reasons for another visit: the shape has slipped, or you want a change.',
          'Look for those two signs in the mirror.',
          'If neither shows up, the cut is still doing its job.',
        ],
        [
          'Some people book the next cut before they leave the chair, and others wait until the mirror tells them.',
          'Both ways work, as long as the cut looks the way you want.',
          'Pick the habit that suits you, and change it when your life changes.',
        ],
        [
          'A cut has a good moment and a tired moment, and the gap between them is different for each style.',
          'A crisp fade shows tired edges early, while a long, relaxed top hides them.',
          'Find where your style sits, and you will know what to watch.',
        ],
        [
          'Think of a haircut as a shape that slowly relaxes.',
          'At first everything sits where it was cut, and later the edges drift.',
          'Your task is to notice when the drift starts to bother you.',
        ],
        [
          'Friends will give you different answers about how often to get a cut, and they are all right for their own hair.',
          'Yours depends on your style, your hair and what you see in the mirror.',
          'Trust your own checks over anyone else\'s rule.',
        ],
        [
          'Catching the signs early lets you choose the moment instead of being surprised.',
          'Learn what a cut looks like when it starts to slip.',
          'Then you can plan the visit around your week.',
        ],
        [
          'A quick check each time you style your hair tells you plenty.',
          'Look at how it falls, where the edges sit and whether the shape needs effort.',
          'Those few seconds of attention make the right gap easy to spot.',
        ],
      ],
    },
    points: {
      h: 'Signs it is time for a cut',
      variants: [
        // 0: neckline, ears, sides
        [
          'Check the neckline and see whether the edge has gone soft.',
          'Look at the hair around your ears and see whether it is starting to flop over them.',
          'Take a look at the sides and see whether they have lost their shape.',
          'Ask your barber what the first sign is for your kind of cut.',
        ],
        // 1: top
        [
          'Run a comb through the top and see whether it falls the way it did at the start.',
          'Check your part and see whether it still sits where you set it.',
          'Look at the front and see whether the hair keeps falling in your face.',
          'Take a photo, and set it beside the one from your last visit.',
        ],
        // 2: style and hair type
        [
          'A neat outline shows change early, and a loose style hides it for longer.',
          'Curls and waves change shape in their own way, so watch the volume as well as the length.',
          'Pick a rhythm that suits your cut, and change it after each visit if needed.',
        ],
        // 3: effort
        [
          'Notice how much effort it takes to style the cut.',
          'If you are working harder to get the shape you want, that is a clue.',
          'If you have started to hide the cut under a cap, that is another one.',
          'At your next visit, say when you first noticed it slipping.',
        ],
        // 4: back view
        [
          'Check the back with a hand mirror, or ask a friend to take a photo of it.',
          'Look at the lines at the neck and the shape across the back.',
          'Hold the photo up beside the one from your last visit.',
          'Decide whether the shape is still what you want.',
        ],
        // 5: no rush
        [
          'A small change is not a reason to rush in.',
          'You can let the shape move until you really want it back.',
          'Plan the visit for that point, rather than for the very first sign.',
          'Ask your barber how your cut changes as it grows out.',
        ],
      ],
      pool: [
        'Check the neckline and see whether the edge has gone soft.',
        'Look at the hair around your ears and see whether the edge is starting to flop over.',
        'Look at the sides in the mirror and see whether the shape has gone.',
        'Run a comb through the top and see whether the hair still falls where you want.',
        'Check where your part sits and say if the line has moved.',
        'Look at the front and see whether the hair keeps falling in your face.',
        'Take a photo right after a cut and compare with a mirror check later.',
        'Notice how much effort the style takes, because more effort is a sign of change.',
        'Notice when you first start hiding your hair under a cap.',
        'Check the back with a hand mirror, or ask a friend to take a photo of the back.',
        'Look at the lines at the neck and the shape across the back.',
        'Curls and waves change shape in their own way, so watch the volume as well as the length.',
        'A neat outline shows change early, and a loose style hides change for longer.',
        'Ask your barber what the first sign is for your kind of cut.',
        'Plan the visit for the point where you want the shape back, not for the very first sign.',
        'Ask your barber how your cut changes as the hair grows out.',
        'Look at your calendar for any event where your hair matters, and plan around the date.',
        'Think about how tidy you want the cut to stay, and set the gap to match.',
      ],
    },
    steps: {
      h: 'How to set your own gap',
      variants: [
        [
          'Take a photo of the cut as you step out of the chair.',
          'Take another when you start to notice a change.',
          'Hold the two photos side by side and see what moved.',
          'Show both at your next visit, and ask what to do about it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Work out which part changes first, such as the neckline or the sides.',
          'Plan the next visit for when that part loses its shape.',
        ],
        [
          'Decide how tidy you want the cut to stay.',
          'Choose a gap that matches that level of tidy.',
          'Tell your barber about it, and ask whether it suits your hair type.',
          'After the next visit, think about it again and see how it went.',
        ],
        [
          'Look at your calendar for any event where the cut matters.',
          'Plan the visit for a little before it.',
          'Leave some room in case the cut needs a few days to settle.',
        ],
        [
          'Ask your barber when your cut usually starts to lose its shape.',
          'Remember the answer, and watch for the sign in the mirror.',
          'Plan the next visit around it.',
          'Next time, tell your barber whether the guess was too early or too late.',
        ],
        [
          'Start with the style you want to keep.',
          'List the parts that matter for that style, such as the edges or the top.',
          'Watch those parts in the mirror as the cut grows out.',
          'Plan the visit when they slip.',
        ],
        [
          'Decide which style you want to keep, such as a sharp fade or a relaxed top.',
          'Work out which part of that style shows change first.',
          'Check that part in the mirror now and then.',
          'Plan the next visit for when that part slips.',
          'Tell your barber how it went, so the gap can be adjusted.',
        ],
        [
          'Take photos from the front, the side and the back right after the cut.',
          'Take photos from the same angles when you start to notice a change.',
          'Compare the two sets in good light.',
          'Pick the angle where the change shows most.',
          'Show that angle at your next visit, and say it is the sign you watch.',
        ],
        [
          'Think about how you feel about your hair on a normal morning.',
          'Notice whether the style takes more effort than it used to.',
          'Decide how much extra effort you are willing to put up with.',
          'Plan the visit for the point where the effort starts to feel too much.',
          'Ask your barber to suggest a cut that asks for less effort.',
        ],
        [
          'Look at the edges first: the neckline, the sideburns and the hair around the ears.',
          'Decide how soft you are willing to let those edges get.',
          'Check the edges in the mirror at regular intervals.',
          'Plan the visit when the edges get to that point.',
          'Ask for a light edge-up if only the edges have slipped.',
        ],
        [
          'Think about your next big date, such as an event or an interview.',
          'Decide how fresh you want the cut to look then.',
          'Plan the visit a little before the date, not on it.',
          'Leave room for the cut to settle.',
          'Ask your barber how the cut will look at the event.',
        ],
        [
          'Check the top first: comb it and see where the hair falls.',
          'Check the sides next, and look for any hair over the ears.',
          'Check the back after that, using a hand mirror or a photo.',
          'Decide which of the three bothers you most.',
          'Plan the visit around that part.',
        ],
        [
          'Pick a time when the light is good and look at your hair.',
          'Check the neckline, the sides and the top in turn.',
          'Note which part looks most tired.',
          'Repeat the same check now and then as the cut grows out.',
          'Plan the visit for when the same part slips again.',
        ],
        [
          'Decide whether you want a sharp look or a relaxed one.',
          'Look at your cut in the mirror and find the parts that matter most for that look.',
          'Pick the sign you will watch, such as soft edges or a heavy top.',
          'Plan the visit for when the sign appears.',
          'Tell your barber which sign you picked, so you can compare notes.',
        ],
        [
          'Ask yourself what you want from the next cut, such as a tidy-up or a change.',
          'Look in the mirror and see whether your hair is ready for it.',
          'If the shape is still good, wait a little longer.',
          'If it has slipped, plan the visit.',
          'Tell your barber which kind of visit you are after.',
        ],
        [
          'Take a close-up photo of the neckline right after a cut.',
          'Take another when you think the edge has changed.',
          'Compare the two side by side.',
          'Decide whether the difference bothers you.',
          'Plan the visit for the point when it does.',
        ],
        [
          'Think about how your hair behaves at the start of the day.',
          'Notice whether it still sits well without much effort.',
          'If it does, the cut has more time in it.',
          'If you are struggling, plan a visit.',
          'Tell your barber what you noticed.',
        ],
        [
          'Think about the people who will see you soon, such as colleagues, family or friends.',
          'Decide how fresh you want to look for them.',
          'Plan the visit a little ahead, so the cut has time to settle.',
          'After the visit, note how the cut felt.',
          'Use the note when you plan the next visit.',
        ],
      ],
    },
    local: {
      h: 'Plan the next visit',
      variants: [
        [
          'Check the {link:hours} page when you pick a time for the next visit.',
          'Once you notice the shape slipping, plan the trip to {shop} in {place}.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Pick a time that fits around your week.',
          'Make a note of it, so the gap stays steady from one cut to the next.',
        ],
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Decide between a full cut and a quick edge-up before you set out.',
          'Say which one you want as soon as you sit down.',
        ],
        [
          'Use {phone} if you have a question about when to book the next visit.',
          'Describe the signs you have noticed in the mirror.',
          'Once you have decided what you want, plan the trip to {shop} in {place}.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Leave yourself a little room to spare.',
          'Keep any photo from your last visit handy on your phone.',
        ],
        [
          'Read the {link:contact} page if you want to ask a question before you choose a time.',
          'Look at the {svc:haircut} page, then decide how much change you want.',
          'Plan the visit for when the shape has slipped.',
        ],
        [
          'Read the {link:contact} page if you want to ask when a visit makes sense.',
          'Describe how the cut looks now, and what bothers you about it.',
          'Add a photo of your last cut if you have one.',
        ],
        [
          'Look at the {link:hours} page before you pick a time for the next cut.',
          'Choose a time with a little room around it.',
          'Decide beforehand whether you want a full cut or a light tidy-up.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Use {phone} to ask whether a lighter visit is an option.',
          'Describe the signs you have noticed, so the plan is clear.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Make a note of when each cut happens, so the gap stays steady from one cut to the next.',
          'Bring a photo of the cut you want.',
        ],
        [
          'Open the {svc:haircut} page to see what you can ask for.',
          'Use {phone} if you want to ask whether a full cut or a lighter visit suits your hair.',
          'Say what you have noticed in the mirror, and ask for a plan.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Before you leave the chair, ask what to watch for before the next visit.',
          'Plan the next visit around the first sign you named.',
        ],
        [
          'See the {link:services} page to find a visit that matches the change you want.',
          'Bring a photo of your last cut to show how it has moved.',
          'Describe the part that slipped first.',
        ],
        [
          'Visit {shop}.',
          'Bring a photo of how the cut looked right after your last visit.',
          'Point out which part has changed most.',
          'Check the {link:hours} page to choose a time.',
        ],
        [
          'Check the {link:hours} page for a time when you are not in a hurry.',
          'A calm visit leaves room to talk about how the cut has held up.',
          'Plan the next one while you are there.',
        ],
        [
          'Find the way to {shop}.',
          'Use the trip to think about which part of the cut bothers you most.',
          'Say it as soon as you sit down.',
          'Check the {link:hours} page to choose a time.',
        ],
        [
          'Use {phone} to ask whether a quick tidy-up is possible before you set out.',
          'Describe what you have noticed in the mirror.',
          'Ask what else to watch for.',
        ],
        [
          'Look for {shop} at {address}.',
          'Leave a little spare time, so you arrive without rushing.',
          'A relaxed start makes it easier to explain the changes you noticed.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'The gap is yours to set.',
          'Think about it again after each visit, using what you saw in the mirror.',
          'Ask your barber to note the cut, so your next visit starts from the same place.',
        ],
        [
          'A neat style shows change early, and a loose one hides it.',
          'Choose the gap that suits the style you wear.',
          'If you would like fewer visits, ask about a style that holds its shape longer.',
        ],
        [
          'Trust a photo more than your memory.',
          'Hold it up beside the mirror and see what changed.',
          'At the next visit, describe the change in plain words.',
        ],
        [
          'Think of the cut as a shape that keeps moving.',
          'Plan the visit for the point where you want the shape back.',
          'If only the edges need work, ask for a quick edge-up instead of a full cut.',
        ],
        [
          'If your routine changes, say so at the next visit.',
          'A new job, a new sport or a new cap can all change how often you want a cut.',
          'Ask your barber how the cut fits the change.',
        ],
        [
          'Before you stand up from the chair, think about the next visit.',
          'Ask what to watch for, and how to describe it.',
          'Remember the answer the next time you plan.',
        ],
        [
          'Take a photo right after each cut, and keep it on your phone.',
          'Compare the photo with the mirror when you wonder whether it is time.',
          'Describe the difference in plain words at the next visit.',
        ],
        [
          'On a neat style, the edges usually show change before the top does.',
          'Watch the neckline and the sides first.',
          'Ask for a light edge-up if the rest of the cut still looks good.',
        ],
        [
          'A longer gap is fine if you like the shape, and a shorter gap is fine if you like it sharp.',
          'Neither is wrong.',
          'Pick the rhythm that matches how you want to look, and change it when your routine changes.',
        ],
        [
          'Tell your barber how you felt about the gap last time.',
          'Say whether the cut held its shape too long or not long enough.',
          'A short note like that helps your barber suggest a better rhythm.',
        ],
        [
          'A cap, a helmet or a collar can change how fast a cut looks tired.',
          'If your routine changes, say so at the next visit.',
          'Ask your barber how to adjust the gap.',
        ],
        [
          'Decide whether you are growing a style out or keeping a sharp one.',
          'The answer sets the gap.',
          'Tell your barber which way you are heading, and ask for a plan to match.',
        ],
        [
          'Keep your last visit in mind when you look in the mirror.',
          'Ask yourself what looked right on the day of the cut.',
          'That memory is the target, and the gap is how long you want to keep close to it.',
        ],
        [
          'A cut that has only just slipped usually keeps most of its shape.',
          'If you are on the edge, an earlier visit keeps the job simple.',
          'A later visit works too, but ask your barber how much has to change.',
        ],
        [
          'Your own hair habits matter more than a calendar.',
          'If you run your hands through your hair a lot, or wear a hat often, the shape may change sooner.',
          'Tell your barber about those habits, and ask how they affect your cut.',
        ],
        [
          'Weather can change how your hair sits, so a cut that looks different on a damp day may not have lost its shape.',
          'Check again on another day before you decide it is time.',
          'Trust several looks, not a single one.',
        ],
        [
          'A short chat with your barber at the end of the visit sets up the next one.',
          'Ask what the first sign will be, and what to do if it shows early.',
          'Write the answer on your phone.',
        ],
        [
          'Do not let a single bad hair day set the gap.',
          'Look at the cut across several mornings, and see whether the problem stays.',
          'If it does, plan the visit.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know it is time for a haircut?',
      variants: [
        [
          'Look at the neckline, the sides and the top in the mirror.',
          'If the outline has gone soft, the cut has lost its shape.',
          'Plan a visit before the change starts to bother you.',
        ],
        [
          'Take a photo of the cut when you get it, and another when you start to notice a change.',
          'Look at which part moved first.',
          'Plan the visit around that part.',
        ],
        [
          'It is time when the hair no longer falls the way it does when you style it.',
          'If it takes more effort to hold the shape, a visit is probably due.',
          'Tell your barber what you noticed.',
        ],
        [
          'Check the hair around your ears and over your collar.',
          'If it has crept over them, the sides have moved past the shape you chose.',
          'Ask for a cut that sets them right again.',
        ],
        [
          'One good sign is the day you start to hide the cut under a cap.',
          'Plan the next visit for around that point.',
          'Mention it to your barber, and ask how to time it.',
        ],
        [
          'The answer is personal, so start from how you want the cut to sit.',
          'Look in the mirror, then decide how much change you can live with.',
          'Ask your barber for a suggestion based on your cut.',
        ],
        [
          'Look in the mirror at the neckline, the sides and the top, and book when the outline stops matching the cut you chose.',
          'A cut that slips slowly may need a visit later, and a cut with sharp edges may need one sooner.',
          'Ask your barber for a sign that fits your cut.',
        ],
        [
          'You know it is time when the cut stops looking the way you picked it.',
          'Compare a photo from the day you left the chair with how your hair looks now.',
          'Say which part moved most, and plan the visit around it.',
        ],
        [
          'It is time when styling your hair starts to take more thought than it used to.',
          'Check whether the shape still falls into place, or whether you keep fixing it.',
          'If you do, plan a visit and describe what you have been fighting.',
        ],
        [
          'It is time when the part of the cut that you care about most has changed.',
          'That might be the neckline, the sides or the top.',
          'Pick your part, watch it in the mirror, and plan a visit when it slips.',
        ],
        [
          'A simple test is to look at your hair from the back, the side and the front, using a second mirror or a photo.',
          'If any angle makes you want to fix something, it is time.',
          'If all three look fine, the cut still has room.',
        ],
        [
          'Ask yourself whether you would be happy to have a photo taken today.',
          'If the answer is no, the cut has probably slipped.',
          'Look at what bothers you, and tell your barber when you sit down.',
        ],
      ],
    },
    {
      q: 'Does hair type change when you need a cut?',
      variants: [
        [
          'Yes, every hair type holds its shape in its own way.',
          'With curls and waves, watch the outline, and with straight hair, watch the neckline.',
          'Ask your barber what to look for with your hair type.',
        ],
        [
          'Yes, because hair type decides where you see the first change.',
          'If your hair is thick, look at the top, and if it is fine, look at the neckline.',
          'Check both in the mirror and say what you see.',
        ],
        [
          'Partly, because the style you wear matters as much as the hair type.',
          'Describe your current cut, and ask for a suggestion.',
          'Make a note of the answer for next time.',
        ],
        [
          'Yes, so watch the outline if your hair is straight.',
          'If it is wavy or curly, watch the volume and the shape.',
          'Ask your barber how to read the signs for your own hair.',
        ],
        [
          'Yes, because hair type decides where your cut changes first, so plan around that part.',
          'Mention your hair type when you describe the cut.',
          'Ask whether a different style would need fewer visits.',
        ],
        [
          'Yes, so start with a photo of your hair as it sits now.',
          'Ask your barber what changes first for your hair type.',
          'Use the answer as your guide for the next gap.',
        ],
        [
          'Yes, because thick hair tends to show change on top and fine hair shows it at the neckline.',
          'Check both places in the mirror, and say what you see.',
          'Ask your barber what to watch for.',
        ],
        [
          'Yes, because curls and waves gain volume as they grow out, so a visit may come when the shape changes rather than the length.',
          'Watch the outline and the way the curls sit.',
          'Ask your barber when to plan the next visit for your hair.',
        ],
        [
          'Yes, because the way hair grows and falls changes how a cut ages.',
          'Straight hair shows a soft edge clearly, while curly hair hides it and shows volume instead.',
          'Ask your barber which signs to watch for your hair.',
        ],
        [
          'Yes, since every hair type sends a different message when a cut is tired.',
          'Fine hair may look limp, thick hair may look bulky and curly hair may look wide.',
          'Look for your own sign in the mirror.',
        ],
        [
          'It can, so pay attention to how your own hair behaves, not to what works for someone else.',
          'If your hair grows fast or slow, the gap will look different.',
          'Tell your barber what you have noticed, and ask for a plan.',
        ],
        [
          'Yes, and the style matters alongside it.',
          'A close cut on wavy hair shows change in a different way than a close cut on straight hair.',
          'Describe both your hair and your cut when you ask for advice.',
        ],
      ],
    },
    {
      q: 'Should you let the cut grow out before the next visit?',
      variants: [
        [
          'It depends on the style you wear.',
          'A neat style is better off with an early visit, and a loose style can wait longer.',
          'Decide how much change you are happy to live with, and plan the visit for that point.',
        ],
        [
          'Not necessarily, because there is no need to rush and no need to stretch the gap either.',
          'Look in the mirror and pick the point where you want the shape back.',
          'Ask your barber what suits your cut.',
        ],
        [
          'It depends: if you like a clean line, go in before the edges go soft.',
          'If you prefer a looser shape, allow more time.',
          'Say which one you want when you sit down.',
        ],
        [
          'Usually not for long, because a cut that has grown out a lot takes more work to reshape.',
          'Describe the cut you want, and ask your barber for a plan.',
          'Keep the plan in mind for the next visit.',
        ],
        [
          'Yes, if you want to try a longer style, but make it a plan rather than an accident.',
          'Tell your barber at the start.',
          'Ask how to keep the shape tidy along the way.',
        ],
        [
          'It depends on what you want from the cut.',
          'If you want a steady shape, keep a steady gap.',
          'If you want a change, tell your barber which way you would like to go.',
        ],
        [
          'It depends on how tidy you want to look, so decide that first.',
          'A neat style loses its shape early, and a soft style can wait.',
          'Tell your barber which way you lean, and ask for a plan.',
        ],
        [
          'Sometimes, but only if you like the way the cut looks as it grows out.',
          'Check the sides and the neckline for the first sign of trouble.',
          'Plan the visit for that point, and ask your barber to reshape the cut.',
        ],
        [
          'Only if you like the look as it changes and have a plan for the shape.',
          'Letting a cut grow out without a plan can leave an awkward in-between stage.',
          'Tell your barber you want to grow it, and ask for visits that keep it tidy.',
        ],
        [
          'Sometimes, if the style suits a longer look.',
          'Longer hair on top can forgive a soft neckline, while a sharp fade cannot.',
          'Look at your style and decide which kind of cut you are keeping.',
        ],
        [
          'It depends on whether you want a change, so decide that first.',
          'If you are happy with the shape, a visit before it grows out keeps it.',
          'If you want a new look, letting it grow can be a plan.',
        ],
        [
          'Yes, if you want to see how the cut looks with more length and you can live with the in-between look.',
          'Take photos along the way, and compare them in good light.',
          'Ask your barber to guide you from there.',
        ],
      ],
    },
    {
      q: 'Is there a right gap between haircuts?',
      variants: [
        [
          'No, there is no single right gap, because every cut and every head of hair behaves in its own way.',
          'Look in the mirror and let the cut tell you.',
          'Ask your barber which part of your cut changes first.',
        ],
        [
          'No, the right gap is the one that matches how you want the cut to look.',
          'A neat style needs a shorter gap, and a relaxed style can wait longer.',
          'Decide how tidy you like to be, and plan the visit to match.',
        ],
        [
          'There is no fixed answer, so base the gap on what you see in the mirror.',
          'Check the neckline, the sides and the top.',
          'Plan the visit when one of them bothers you.',
        ],
        [
          'No, and the gap can change from visit to visit.',
          'A busy month with events may call for a tidier cut, and a calm month may not.',
          'Tell your barber what is coming up, and ask for a plan.',
        ],
        [
          'No single gap fits everyone, and your own rhythm is the one that counts.',
          'Note how your cut looks at the point you start to feel unsure.',
          'Use that point as your guide next time.',
        ],
        [
          'The right gap depends on your style, your hair type and your routine.',
          'Think about all three, and pick a rhythm you can keep.',
          'Change the rhythm at any visit.',
        ],
        [
          'No, and a rule that works for a friend may not work for you.',
          'Compare your cut with a photo of the day you got it.',
          'Plan the visit for the point where the shape has changed enough to bother you.',
        ],
        [
          'There is no rule, but there is a method: watch the mirror and trust what you see.',
          'Pick the first sign that appears, such as soft edges or a heavy top.',
          'Plan the visit around that sign, and adjust as you learn.',
        ],
        [
          'No, because the right gap is whichever one keeps you happy with what you see in the mirror.',
          'Some styles hold well and others slip early.',
          'Learn which kind you have, and set your own rhythm.',
        ],
        [
          'There is no single answer, but you can build your own.',
          'Write down when each cut happened, and when you first noticed it slipping.',
          'After a few visits, you will see a rhythm you can plan around.',
        ],
        [
          'Not one that fits everyone, but your barber can tell you what to watch for with a cut like yours.',
          'Ask at the end of your visit.',
          'Use the answer as a starting point, then change it by what you see.',
        ],
        [
          'No, and the gap may change with the season, your job or your style.',
          'Treat it as a habit you can adjust.',
          'Check the mirror before you book, and trust it over any rule.',
        ],
      ],
    },
    {
      q: 'Can you ask for just an edge-up between full cuts?',
      variants: [
        [
          'Often you can ask, because an edge-up works on the outline alone.',
          'Ask your barber whether a lighter visit like that is an option.',
          'Say which edges you want shaped, such as the hairline or the neckline.',
        ],
        [
          'Yes, you can ask, and it suits a cut that is still good except for the edges.',
          'Describe what has slipped, and ask for a suggestion.',
          'Check the edges in the mirror at the end.',
        ],
        [
          'It is fine to ask, since an edge-up can bring back the outline without a full cut.',
          'Tell your barber how long ago your last full cut was, in plain words.',
          'Let your barber decide whether the sides and the top need work too.',
        ],
        [
          'Usually yes, if the main change is at the neckline and the hairline.',
          'A photo of how it looks now helps your barber judge.',
          'Ask what an edge-up will leave untouched.',
        ],
        [
          'You can ask, and your barber will tell you whether it is enough.',
          'If the sides and the top have also moved, a full cut may be the better choice.',
          'Describe the whole shape, and let your barber advise.',
        ],
        [
          'Yes, it is a fair request when only the outline has gone soft.',
          'Say which parts look untidy, and which parts still look right.',
          'Ask when a full cut should come next.',
        ],
        [
          'Often, and it can help you keep a sharp style between full cuts.',
          'Ask whether your style suits a lighter visit.',
          'Make a note of how it worked, and plan the next one around it.',
        ],
        [
          'It depends on your style and how much has changed, so ask your barber.',
          'An edge-up suits a style with a firm outline.',
          'A looser style may need a full cut instead.',
        ],
        [
          'Yes, you can ask, and it works well when the main body of the cut still looks good.',
          'Check the top and the sides in the mirror first.',
          'If they still hold their shape, say you only want the edges tidied.',
        ],
        [
          'You can, and your barber will say whether it is a good fit for your cut.',
          'A short style may need more than an edge-up, and a longer style may be fine with one.',
          'Describe what you see, and let your barber advise.',
        ],
        [
          'Yes, an edge-up is a lighter visit that brings back a crisp outline.',
          'Ask for it at the neckline, around the ears or along the front hairline, whichever has slipped.',
          'Say that you want to keep the length where it is.',
        ],
        [
          'Yes, it is a good way to keep a neat cut looking fresh.',
          'Point out the edges that have moved, and say you do not want a full cut this time.',
          'Ask what your barber suggests for the next full cut.',
        ],
      ],
    },
  ],
};

export default def;
