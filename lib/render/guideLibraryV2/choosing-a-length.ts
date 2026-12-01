// V2 guide topic `choosing-a-length`: advice on deciding the length of the sides, the back and the top. No claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'How to choose a length',
    'Choosing a length in {place}',
    'Short, medium or long: picking a length',
    'A guide to haircut length',
    'Length for the sides, back and top',
    'Deciding on a length before you sit down',
  ],
  blurbs: [
    'Read ideas for deciding between short, medium and long.',
    'Learn how to choose a length before a visit in {place}.',
    'See how the sides, the back and the top each shape a cut.',
    'Read how to describe a length in plain words.',
    'Plan the length you want before you sit down.',
    'Learn how length changes the shape of a cut.',
  ],
  descriptions: [
    'Read how to choose a length for the sides, the back and the top, and how to say it in the chair.',
    'Learn how to decide between short, medium and long before a visit in {place}.',
    'Read how to settle on short, medium or long, and say it clearly before the cut starts.',
    'Read how length changes the shape of a cut, and what to say to get the one you have in mind.',
    'Choose a length for each part of the cut, then say it in plain words when you sit down.',
    'Learn how to pick a length, with advice on photos, the mirror and what to ask your barber.',
  ],
  allow: [],
  blocks: {
    intro: {
      variants: [
        // 0: the parts
        [
          'A haircut is really three lengths put together: the sides, the back and the top.',
          'You probably care about one of them more than the others, so start there and let the rest follow.',
          'Your barber can help you match the other two once you say what matters most.',
        ],
        // 1: length changes the shape
        [
          'Length does more than anything else to change the shape of a cut.',
          'Think about how much you want to keep and where you would like to take it off.',
          'Write the answers down in a few plain words, and bring them to the chair.',
        ],
        // 2: the mirror
        [
          'If you are not sure where to begin, stand in front of the mirror and look at your hair as it is.',
          'Notice where it sits well and where it gets in your way.',
          'That tells you what to keep and what to change, and a photo helps you show it.',
          'Short, medium and long are only the start of the conversation.',
        ],
        // 3: trade-off
        [
          'Every length is a trade between the look you like and the effort you put in.',
          'Shorter usually means more visits to keep the shape, and longer usually means more time styling at home.',
          'Pick the side of the trade that fits your week.',
        ],
        // 4: daily life
        [
          'Think about how you wear your hair at work, at home and when you go out.',
          'Decide whether it should stay out of your face, sit under a cap or hold a style.',
          'Tell your barber the answers and ask what length fits them.',
        ],
        // 5: shared words
        [
          'Short, medium and long mean different things to different people, and your barber cannot read your mind.',
          'Show a photo, or use your fingers to mark the length you have in mind.',
          'Describe each part of the cut, then ask your barber to say the length back to you.',
        ],
        [
          'Picking a length starts with one question: what bothers you about your hair as it is?',
          'Maybe it falls in your eyes, or the sides feel heavy, or the top will not sit down.',
          'Name the problem, and the right length is much easier to find.',
        ],
        [
          'Hair length is a set of small choices, not one big one.',
          'The sides can be short while the top stays long, and the back can sit somewhere between.',
          'Think about each part on its own, then check how they work together.',
        ],
        [
          'A good length depends on how you wear your hair from morning to night.',
          'A cap, a helmet, glasses or a collar can all change what sits well.',
          'Think about your routine first, and let the length follow.',
        ],
        [
          'Photos are the quickest way to talk about length.',
          'Find a few cuts you like, and look at the sides, the back and the top in each.',
          'Then say which one is closest to what you want, and what you would change.',
        ],
        [
          'Hair looks longer wet than dry, and curly hair springs up when it is cut.',
          'Because of that, the length you see in the mirror is not always the length you get.',
          'Ask your barber to check the length when your hair is dry.',
        ],
        [
          'Choosing a length is easier when you know there is room to change it.',
          'A cut that is a little long can be taken shorter at any visit, but a short cut has to grow out.',
          'When you are unsure, say so, and start on the longer side.',
        ],
        [
          'The easiest way to choose a length is to decide how much hair you are happy to see in the mirror.',
          'Some people like to see their ears, and others like a full outline.',
          'Work out which you are, and the rest follows.',
        ],
        [
          'Length is partly about looks and partly about habit.',
          'You might love a long top and still wear a cap most of the time.',
          'Be honest about your habits when you choose, and the cut will suit your real days.',
        ],
        [
          'A length can be too short for the shape of your head, or too long for the way your hair grows.',
          'You cannot know that in advance, but your barber can see it.',
          'Describe the look you want, then ask whether your hair will cooperate.',
        ],
        [
          'Before you pick a length, look at the cut you have right now and decide whether you like it.',
          'If you do, ask for the same again, tidied up.',
          'If you do not, name the one thing you would change first.',
        ],
        [
          'Length also changes how a cut looks as it grows out.',
          'A short cut can look sharp at first and plain a little later, while a longer cut changes more slowly.',
          'Think about how you want the cut to look as time goes on, and pick the length to match.',
        ],
        [
          'Not every length has to be a big decision.',
          'If you like your hair as it is, a small trim keeps everything in place.',
          'If you want a fresh look, choose one part to change and leave the others alone.',
        ],
      ],
    },
    points: {
      h: 'How to decide on a length',
      variants: [
        // 0: sides, back, top in order
        [
          'Decide on the sides first, because they set the outline of the cut.',
          'Pick the back next, and say how it should meet the neckline.',
          'Choose the top last, so it works with the sides and the back.',
          'Ask your barber how the three lengths sit together.',
        ],
        // 1: photo
        [
          'Find a photo of a cut you like and work out which part you want to copy.',
          'Say whether it is the sides, the top or both.',
          'If the photo shows hair that is thicker, finer or curlier than yours, point that out.',
          'Ask what length would give you the same shape on your own hair.',
        ],
        // 2: wet vs dry
        [
          'Hair sits differently when it is wet and when it is dry, so a length that looks right in the mirror can change by the time you get home.',
          'Ask your barber to keep that in mind when they set the length.',
          'It also helps to arrive with your hair dry and styled your usual way.',
        ],
        // 3: thick/fine/curl
        [
          'Thick hair holds its length differently than fine hair, and it can need a little more or a little less on top to sit well.',
          'If your hair curls or waves as it gets longer, tell your barber.',
          'Curls spring up when they are cut, so a short length can end up shorter than it looks when it is wet.',
        ],
        // 4: err on long
        [
          'If you are not sure, ask your barber to start a little longer than you think you want.',
          'It is easy for a barber to take more off and impossible to put it back.',
          'Ask your barber to show you the length in the mirror before the cut is finished.',
        ],
        // 5: frame
        [
          'The ears and the neck frame whatever length you pick, so decide how you want them to look.',
          'Mention any glasses, cap or helmet you wear, because gear can change what works.',
          'Say how you style your hair, and ask whether the length supports it.',
          'Ask what length sits well with your hair type.',
          'Leave room to adjust at the next visit.',
        ],
      ],
      pool: [
        'Decide the length of the sides first, because the sides set the outline of the cut.',
        'Pick the length of the back and say how it should meet the neckline.',
        'Choose the length on top so it works with the sides and the back.',
        'Find a photo of a cut you like and work out which part you want to copy.',
        'Say whether you want to copy the sides, the top or the whole shape.',
        'Point out when your hair is thicker, finer or curlier than the hair in a photo.',
        'Arrive with dry hair styled your usual way, so the length is easy to judge.',
        'Tell your barber if your hair curls or waves as it gets longer.',
        'Curly hair springs up when cut, so wet hair can look longer than the finished length.',
        'Ask your barber to start a little longer than you think you want, because more can always come off.',
        'Ask to see the length in the mirror before the cut is finished.',
        'Decide how you want the ears and the neck to look, since they frame any length.',
        'Mention any glasses, cap or helmet you wear, because gear can change what works.',
        'Say how you style your hair, and ask whether the length supports the style.',
        'Ask which length sits well with your hair type.',
        'Leave room to ask for a change in length at a later visit.',
        'Say what you want to keep as well as what you want to change.',
        'Think about work, sport and nights out when you pick a length.',
      ],
    },
    steps: {
      h: 'Steps to a clear length',
      variants: [
        [
          'Look at your hair in the mirror and see where it sits well.',
          'Choose a photo that shows the length you want.',
          'Describe the sides, the back and the top in plain words.',
          'Ask your barber to repeat the length before the clippers come out.',
        ],
        [
          'Decide whether you want a small change or a big one, and say that first.',
          'Then go through the cut one part at a time.',
          'When the shape starts to show, check the length in the mirror.',
          'Ask for an adjustment if something looks off.',
        ],
        [
          'Pick the length you want on top.',
          'Work out how the sides and the back should blend into it.',
          'Show the length with a photo and a few plain words.',
          'Ask to see the length before the cut is finished, and say so if you want a change.',
        ],
        [
          'Think about how you style your hair in the morning.',
          'Choose a length that works with that routine.',
          'Tell your barber about the routine when you sit down.',
          'Ask what the length will need from you at home.',
        ],
        [
          'Start with the neckline and around the ears, and say how you want them finished.',
          'Move on to the sides and the back.',
          'Decide on the top and the way it falls.',
          'Take a look at the whole shape in the mirror before you stand up.',
        ],
        [
          'Take a few photos of your hair from the front, the side and the back before the visit.',
          'Mark on the photos where you want the length to change.',
          'Show them when you sit down, and say the length for each part.',
          'Ask for a check in the mirror before your barber finishes.',
        ],
        [
          'Notice what bothers you about your hair as it is, such as the sides, the top or the neckline.',
          'Decide which of those parts you want to change.',
          'Choose a length for each part, using plain words or a photo.',
          'Tell your barber the length as soon as you sit down.',
          'Check the length in the mirror before the cut is finished.',
        ],
        [
          'Dry and style your hair your usual way before the visit.',
          'Take a photo of how it sits today, from the front and the side.',
          'Show the photo and say what you want to keep.',
          'Describe the length you want, one part at a time.',
          'Ask for a check in the mirror as the shape comes together.',
        ],
        [
          'Think about the gear you wear, such as a cap, a helmet or glasses.',
          'Decide what length sits well with that gear.',
          'Tell your barber about the gear when you describe the cut.',
          'Ask whether the length works with it, and ask your barber to change it if it does not.',
        ],
        [
          'Pick a cut in a photo that is close to what you want.',
          'Work out which part of the photo you like most, such as the sides or the top.',
          'Say how your hair is different from the hair in the photo, if it is.',
          'Ask your barber what length would give you the same shape on your hair.',
          'Confirm the length before the cutting starts.',
        ],
        [
          'If you are unsure, plan to ask your barber to start a little longer.',
          'Tell your barber about that plan when you sit down.',
          'Ask to see the length in the mirror during the cut.',
          'Say whether to go shorter once you see it.',
          'Check the sides and the back before you stand up.',
        ],
        [
          'Look at the sides and the back and decide how short they should be.',
          'Think about how the top will sit against them.',
          'Describe the top length in plain words.',
          'Ask your barber to blend the top into the sides and the back.',
          'Look at the blend in the mirror from the front, the side and the back.',
        ],
        [
          'Look at yourself in the mirror with your hair dry and styled your usual way.',
          'Pick one thing you would like to keep and one thing you would like to change.',
          'Find a photo that shows the change.',
          'Show the photo when you sit down, and say the two things out loud.',
          'Ask your barber how the length will look on your hair.',
        ],
        [
          'Think about how long you want to spend on your hair each morning.',
          'Choose a length that matches that amount of time.',
          'Write the length down for the sides, the back and the top.',
          'Read your note to your barber as you sit down.',
          'Ask whether the length fits your hair type.',
        ],
        [
          'Run your fingers through your hair and notice how long it feels at the front, the sides and the back.',
          'Decide which part feels too long and which part feels right.',
          'Tell your barber which part to leave alone.',
          'Then describe the change you want in plain words.',
          'Check the result in the mirror before you stand up.',
        ],
        [
          'Save a few photos of cuts you like.',
          'Pick the one that is closest to the length you want.',
          'Note one thing you would change about it.',
          'Show both the photo and the note when you sit down.',
          'Ask your barber to explain how the length will look on your hair.',
        ],
        [
          'Decide on a mood for the cut, such as tidy, relaxed or bold.',
          'Choose lengths that match that mood.',
          'Tell your barber the mood first, then the lengths.',
          'Look at the first result in the mirror.',
          'Ask for a small change if the mood is not there yet.',
        ],
        [
          'Notice where your hair gets in the way, for example at the eyes, the ears or the collar.',
          'Decide how much shorter those spots should be.',
          'Describe each spot to your barber in plain words.',
          'Watch the length take shape in the mirror.',
          'Ask to stop and check before the last pass.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Settle on a length for each part before you set out.',
          'A photo on your phone makes it easier to show what you mean.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Decide on the length you want, and keep the plan simple.',
          'Save a photo that shows the sides and the top.',
        ],
        [
          'Look for {shop} at {address} when you plan the trip.',
          'Choose the length before you arrive, so the time in the chair goes on the details.',
          'If a question comes up, ask it while your barber is still working on the sides.',
        ],
        [
          'Use {phone} if you have a question about length before the visit.',
          'Decide what you want to keep and what you want to change.',
          'Say the length for each part in plain words.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Think about the length on the way there, and keep a photo ready on your phone.',
          'Say the length in plain words as soon as you sit down.',
        ],
        [
          'Look at the {svc:haircut} page before you choose a length.',
          'Once the length is settled, plan the trip to {shop} in {place}.',
          'Keep a photo of the cut on your phone.',
        ],
        [
          'Read the {link:contact} page if you want to ask about a length before the visit.',
          'Write down the length you want for the sides, the back and the top.',
          'Keep the note on your phone, so it is ready when you sit down.',
        ],
        [
          'Look at the {link:hours} page before you choose a time for the cut.',
          'Think about the length on the day, and keep the request short.',
          'Keep a photo of the cut you like on your phone.',
        ],
        [
          'Look for {shop} at {address}.',
          'Open the {svc:haircut} page if you want to see the cuts you can ask for.',
          'Decide on a length first, and the rest of the visit is easier.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Use the trip to think over the length, and keep a photo ready.',
          'Say the length out loud as soon as you sit down.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Use {phone} if you need to ask about a length before you set out.',
          'Choose the sides, the back and the top, and you are ready.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'After the cut, note the length you liked for each part.',
          'Use the same words at the next visit, and adjust from there.',
        ],
        [
          'Open the {link:services} page to see the cuts on offer, then decide which length fits the one you like.',
          'Write the length down for each part.',
          'Read the note aloud in the chair.',
        ],
        [
          'Visit {shop}.',
          'Bring a photo of the length you want, and a few plain words for each part.',
          'A clear plan saves time in the chair.',
          'Check the {link:hours} page to choose a time.',
        ],
        [
          'Pick a time from the {link:hours} page that leaves room to talk through the length.',
          'A calm visit makes it easier to check the sides in the mirror.',
          'Bring a photo to help.',
        ],
        [
          'Plan a first visit to {shop}.',
          'Choose the length for the sides, the back and the top beforehand.',
          'If you are unsure, say so, and ask for a cut that stays a little long and can be shortened later.',
          'Read the {link:services} page to see the cuts you can ask for.',
        ],
        [
          'Ask by {phone} whether a length suits your hair type before you set out.',
          'Describe how you wear your hair, and listen to the answer.',
          'Write the answer next to any photo you are bringing.',
        ],
        [
          'Find the way to {shop}.',
          'Use the trip to settle the length for each part.',
          'Say it in plain words, and show a photo to back it up.',
          'Use {phone} if you want to ask a question on the day.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Plain words work fine for length, such as short, medium or long.',
          'Show a photo and point at the part you mean.',
          'Ask your barber to repeat the length before the cutting starts.',
        ],
        [
          'Hair is easy to take off and hard to put back.',
          'If you are unsure, ask for a little more length and see how it sits.',
          'You can always ask your barber to go shorter at the end.',
        ],
        [
          'Say what you want to keep as well as what you want to change.',
          'If there is a part you like the way it is, mention it.',
          'Check the shape in the mirror from the front, the sides and the back.',
        ],
        [
          'Ask your barber what length suits your hair type before you decide.',
          'Mention how you style your hair.',
          'Jot the length down on your phone, so you can say the same thing next time.',
        ],
        [
          'A length is only a starting point, and you can change it at any visit.',
          'Wear the cut for a while, then note what you would change.',
          'Say it at your next visit, and ask your barber to make a note of the details.',
        ],
        [
          'Think about the whole shape, not just one part.',
          'Describe how the sides, the back and the top meet.',
          'Speak up early if the length is heading somewhere you did not expect.',
        ],
        [
          'Length is easier to judge when your hair is dry and styled your usual way.',
          'Ask your barber to check the length again at the end, once the hair has settled.',
          'A cut can look different after a little time, so give it a chance before you decide.',
        ],
        [
          'Describe length with your hands or a photo, because words mean different things to different people.',
          'A phrase like a little off can be a big change or a tiny one.',
          'Say how much you want to keep, and the request becomes clear.',
        ],
        [
          'Keep a note of the length you liked, such as the guard used on the sides.',
          'Ask your barber which guard was used, and write it down.',
          'Say the same thing at your next visit, and adjust from there.',
        ],
        [
          'Your hair type changes what a length looks like.',
          'Thick hair can sit differently from fine hair, and curls can look shorter once they spring up.',
          'Ask your barber what to expect for your hair type and what length would suit it.',
        ],
        [
          'A length is a choice you can change at any visit.',
          'If you want a fresh look, ask for something shorter or let the top grow out.',
          'Tell your barber what you have in mind, and ask how to get there.',
        ],
        [
          'Think about the edges as well as the length.',
          'A tidy neckline and tidy sides frame any length you pick.',
          'Ask your barber how to finish the edges for the cut you chose.',
        ],
        [
          'A photo of the back is a good idea, because you cannot see it in the chair.',
          'Ask a friend or your barber to take one after the cut.',
          'Use it to describe the back length next time.',
        ],
        [
          'Say the length by comparing it with something you can point at, such as the top of the ears or the collar.',
          'That is clearer than a word like short.',
          'Your barber can see exactly where you mean.',
        ],
        [
          'The first look in the mirror can feel too short, because a fresh cut is at its tightest.',
          'Hair relaxes as it settles.',
          'Give it a little time before you decide.',
        ],
        [
          'Length is easier to decide when you know what you want to do with it.',
          'If you plan to push it back, ask for more on top.',
          'If you plan to leave it natural, ask for less.',
        ],
        [
          'Different parts can carry different lengths without clashing, as long as they meet in a smooth blend.',
          'Ask your barber how to link the lengths you have chosen.',
          'That keeps a bold choice from looking odd.',
        ],
        [
          'If a friend has a cut you like, ask where the length sits on them, then compare your hair with theirs.',
          'A similar cut can land differently on different hair.',
          'Show your barber a photo and say how your hair differs.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you choose between short, medium and long?',
      variants: [
        [
          'Think about how much time you want to spend on your hair as the weeks go by.',
          'If you want little styling, ask for a short cut, and if you like to style more, ask for a longer one.',
          'Ask your barber which one suits your hair type.',
        ],
        [
          'Start with a photo of a cut you like.',
          'Say whether you want that length, or a little more or less.',
          'Check the sides and the back in the mirror before the cut is finished.',
        ],
        [
          'Look at how your hair sits at its current length.',
          'If it gets in your way, a change might be worth trying.',
          'If it sits well, ask for a small trim to keep the shape.',
        ],
        [
          'Choose medium if you are unsure, because you can go either way at the next visit.',
          'A medium length is flexible and easy to change.',
          'Tell your barber you might want to change it later, and ask them to leave room for that.',
        ],
        [
          'Think about your routine, such as a cap, a helmet or a rule at work.',
          'Choose the length that sits well with it.',
          'Mention the routine when you describe the cut.',
        ],
        [
          'Picture the cut at work and on a night out.',
          'Ask yourself whether you would style it, comb it or just leave it.',
          'Pick the length that matches the answer.',
        ],
        [
          'Choose short if you want little styling, medium if you want room to change your mind, and long if you like to shape your hair each time.',
          'Medium is the flexible middle, and it can go either way at the next visit.',
          'Tell your barber which way you lean, and ask what suits your hair type.',
        ],
        [
          'Pick the length that fits the time you want to spend on your hair, not just the one that looks good in a photo.',
          'Short asks for less styling and more visits, and long asks for more styling and fewer visits.',
          'Say which trade you prefer, and let your barber suggest a length.',
        ],
        [
          'Choose the length that looks good on an ordinary day and still works when you want to look sharp.',
          'Picture both days in the mirror before you decide.',
          'If you cannot decide, medium is an easy place to start.',
        ],
        [
          'Choose by the problem you want to solve.',
          'If your hair gets in your eyes, ask for less on top, and if short hair looks flat on you, ask for a little more length.',
          'Tell your barber the problem, and let them suggest the length.',
        ],
        [
          'Look at the cuts you save in photos and see which length shows up most.',
          'Whichever one shows up most tells you what you like.',
          'Pick that length, and ask your barber how it would look on your hair.',
        ],
        [
          'Choose by how big a change you want from your hair as it is now.',
          'A small change means a barber takes a little off, and a big change means moving to the next length.',
          'Say which kind of change you want, and your barber can suggest short, medium or long.',
        ],
      ],
    },
    {
      q: 'How should you describe a length to your barber?',
      variants: [
        [
          'Use plain words, such as short, medium or long, for each part of the cut.',
          'Show a photo to back them up.',
          'Ask your barber to repeat the length before the cutting starts.',
        ],
        [
          'Use your fingers to show the length if that helps.',
          'Point to the spot on your head where you want the change to start.',
          'Tell your barber early if the cut is heading somewhere you did not expect.',
        ],
        [
          'Go through the sides, the back and the top, one at a time.',
          'Give each one a plain word for its length.',
          'Mention how you want the neckline finished.',
        ],
        [
          'Say what you want to keep and what you want to change.',
          'Say whether the change is a small step or a big one.',
          'Check that your barber has understood the length.',
        ],
        [
          'Use the mirror and describe what you see.',
          'Point at the part that bothers you, and say what you would like instead.',
          'Pay attention to the cut in the mirror as it goes.',
        ],
        [
          'If you know a guard number, say it, such as a number two guard on the sides.',
          'If you do not, say the length in plain words and let your barber pick the guard.',
          'Ask which guard was used, so you can say it next time.',
        ],
        [
          'Name the length for each part of the cut, one part at a time, and back the words up with a photo.',
          'Say short, medium or long for the sides, the back and the top.',
          'Ask your barber to repeat the length so you both hear the same thing.',
        ],
        [
          'Describe the length by showing how much hair you want to keep, using your fingers or a photo.',
          'Point to the spot where the change should start, such as above the ears or at the neckline.',
          'Tell your barber early if the cut starts to go somewhere you did not expect.',
        ],
        [
          'Describe a length by pointing at where it should end.',
          'For example, the top of the ears, the middle of the neck or just above the collar.',
          'Pair the spot with a word like short or long.',
        ],
        [
          'Say what you want to be able to do with the hair, because that tells your barber the length.',
          'For example, comb it back, tuck it behind the ears or keep it off the collar.',
          'Add short, medium or long to confirm.',
        ],
        [
          'Start with the overall shape, and then give the details.',
          'For example, short on the sides, a bit longer on top and tidy at the neck.',
          'Keep each part to a few plain words.',
        ],
        [
          'Compare the length with your current cut.',
          'Say shorter than this, about the same, or a little longer.',
          'A comparison is easy to judge because both of you can see the starting point.',
        ],
      ],
    },
    {
      q: 'What should you do if the length is not what you pictured?',
      variants: [
        [
          'Tell your barber before you stand up.',
          'Describe the part that is off, and say what you wanted instead.',
          'Ask your barber to adjust it.',
        ],
        [
          'Look at the cut in the mirror from the front, the sides and the back.',
          'Point at the part you would like to change.',
          'Ask whether it can be fixed now or whether it is better to wait for the next visit.',
        ],
        [
          'Give the cut a little time before you judge it, because hair often looks different once it settles.',
          'Note what bothers you, and take that note to your next visit.',
          'Ask your barber to adjust the length then.',
        ],
        [
          'Work out whether the problem is the length or the shape.',
          'Say which one it is, and show a photo of what you meant.',
          'Ask your barber what can be done.',
        ],
        [
          'Tell your barber as soon as you notice, while the cut is still in progress and the length can be changed.',
          'Ask your barber to show you the length in the mirror, and point at the part that is off.',
          'Write the length down, so it is clear at the next visit.',
        ],
        [
          'Stay calm and say what you see.',
          'Ask whether a small adjustment would get closer to the cut you pictured.',
          'Remember the words that worked, and use them again.',
        ],
        [
          'Tell your barber straight away, before the cut is finished, and point at the part that looks off.',
          'Describe what you wanted instead, and show a photo if you have one.',
          'Ask whether the length can be adjusted now or is better left to the next visit.',
        ],
        [
          'Tell your barber what you see, using plain words such as too short on the sides or too long on top.',
          'Ask what can be done, and listen to the options.',
          'If hair has to grow out, ask how to style it in the meantime.',
        ],
        [
          'Speak up early, because small corrections are easiest during the cut.',
          'Say which part looks too short or too long and what you would like instead.',
          'Your barber can often blend the other parts to match.',
        ],
        [
          'Ask your barber to explain what happened, then listen to the answer.',
          'Sometimes the length is right and the shape is the issue, and sometimes it is the other way around.',
          'Once you both agree on the problem, the fix is clearer.',
        ],
        [
          'Take a photo of the cut as it is, and compare it with the photo you brought.',
          'Point at the differences when you talk it over.',
          'A side-by-side look makes the next adjustment easier to plan.',
        ],
        [
          'Ask for the shape to be tidied before you leave, even if the length stays.',
          'Edges and blends can make a cut look shorter or longer than it is.',
          'Then wear it for a while, and note what you would change at the next visit.',
        ],
      ],
    },
    {
      q: 'How much length should you keep on top?',
      variants: [
        [
          'Keep enough length on top to style the way you like, and choose the sides to match.',
          'Hold a finger against your hair in the mirror to show how much you want to keep.',
          'Ask your barber whether the top will sit well at that length.',
        ],
        [
          'It depends on how you style your hair, so start from the style you want.',
          'A short top needs little work, a medium top can be combed or pushed back, and a long top needs more time.',
          'Say which of those you prefer, and ask for a length to match.',
        ],
        [
          'Keep as much as you need to be able to change your mind later.',
          'Length on top can always be taken shorter at a later visit, but it takes time to return.',
          'Tell your barber you want room to move, and ask for a length that leaves options open.',
        ],
        [
          'It depends on your hairline and the way the front falls.',
          'If the front keeps falling in your face, ask for a little less, and if it sits well, ask for a little trim.',
          'Show a photo so the amount is clear.',
        ],
        [
          'It depends on where the top sits against the sides.',
          'A big difference between the two gives a bold shape, and a small difference gives a soft one.',
          'Say which look you want, and ask how much to keep on top to get it.',
        ],
        [
          'Keep enough on top to frame the sides, and pick the top length last, once the sides and the back are settled.',
          'The sides and the back set the frame, and the top fills it.',
          'Ask your barber to check the top against the sides in the mirror.',
        ],
        [
          'Keep a length you can style in a few minutes on a normal morning.',
          'If you plan to wear a cap or a helmet, ask for a length that works under it.',
          'Say how you wear your hair, and ask for a suggestion.',
        ],
        [
          'Ask for a medium length on top if you are unsure, because it can go either way.',
          'Your barber can take it shorter at the next visit, once you have lived with the cut for a while.',
          'Describe how you wear it now, and ask what length will fit.',
        ],
        [
          'Keep the length that lets you do what you want with the top, whether that is combing it, pushing it back or leaving it natural.',
          'Then match the sides so the top does not look heavy.',
          'Ask your barber to check the balance in the mirror.',
        ],
        [
          'A little more than you think you need is a sensible choice, because it leaves options.',
          'A short top is a firm commitment, and a medium top gives you room to change.',
          'Tell your barber which way you lean.',
        ],
        [
          'It depends on the shape of your face and your hair, so ask your barber to look at both.',
          'A longer top can add height, and a shorter top can add a tidy look.',
          'Show a photo of a top you like, and ask how it would sit on you.',
        ],
        [
          'Keep the length where the top stays in place without constant fixing.',
          'If it keeps falling forward, it may be too long, and if it will not lie flat, it may be too short.',
          'Describe the problem, and ask for the length that solves it.',
        ],
      ],
    },
    {
      q: 'Does hair type change which length suits you?',
      variants: [
        [
          'Yes, hair type changes how a length looks, because thick, fine, straight and curly hair all sit differently.',
          'Tell your barber your hair type, and ask what length gives you the shape you want.',
          'Show a photo, and say how your hair is different from the hair in it.',
        ],
        [
          'Yes, curly and wavy hair can look much shorter once it is cut and dry.',
          'Ask for a little more length than you think you need, and check it in the mirror.',
          'Say that you want to see the length as the cut goes on.',
        ],
        [
          'Yes, thick hair can build volume at a length where fine hair lies flat.',
          'Mention how your hair behaves, and ask what length gives you the shape you want.',
          'Ask how the length will change as the hair grows out.',
        ],
        [
          'Usually yes, because the way hair falls decides whether a length looks neat or loose.',
          'Straight hair shows the line of the cut, and curls hide it.',
          'Ask your barber how your hair is likely to sit at the length you have in mind.',
        ],
        [
          'Yes, but your style matters just as much as your hair type.',
          'Describe the cut you want and how you wear it, then ask for a length that fits both.',
          'Write the answer down for the next visit.',
        ],
        [
          'Yes, it does, so be ready to say whether your hair is thick, fine, straight, wavy or curly.',
          'A short note on your phone works well for that.',
          'Ask your barber for a length that suits that type.',
        ],
        [
          'Yes, and the effect shows most on top, where length changes the shape.',
          'Tell your barber if your hair stands up, falls flat or curls as it gets longer.',
          'Ask for a length that works with that habit.',
        ],
        [
          'Yes, hair type changes the length you need to get the same look.',
          'A photo of a cut you like may show hair that is straighter or curlier than yours.',
          'Say how it differs, and ask your barber to adjust the length.',
        ],
        [
          'Yes, and the biggest effect is how the hair springs back after a cut.',
          'Curly hair shrinks up, wavy hair lifts, and straight hair stays where it falls.',
          'Ask your barber to plan the length for how your hair behaves when dry.',
        ],
        [
          'Yes, because fine hair can look flat at a length that gives thick hair a lot of body.',
          'Tell your barber how your hair feels and behaves.',
          'Ask which length gives you the shape in a photo.',
        ],
        [
          'Usually yes, so say what your hair does as it grows out.',
          'Some hair gets wider and some gets longer, and the right cut for each is different.',
          'Describe what you notice, and ask for a length to suit.',
        ],
        [
          'Yes, in two ways: how the hair falls, and how much it grows out into volume.',
          'Both change which length looks neat.',
          'Show a photo, say what is different about your hair, and ask for a suggestion.',
        ],
      ],
    },
  ],
};

export default def;
