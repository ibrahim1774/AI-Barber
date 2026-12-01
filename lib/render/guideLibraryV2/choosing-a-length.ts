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
    'Once the length is chosen, plan the trip to {shop} in {place}.',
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
          'Most people care about one of them more than the others, so start there and let the rest follow.',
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
          'Describe each part of the cut, then ask your barber to say the plan back to you.',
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
          'If you are not sure, start a little longer than you think you want.',
          'It is easy to take more off and impossible to put it back.',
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
        'Start a little longer than you think you want, because more can always come off.',
        'Ask to see the length in the mirror before the cut is finished.',
        'Decide how you want the ears and the neck to look, since they frame any length.',
        'Mention any glasses, cap or helmet you wear, because gear can change what works.',
        'Say how you style your hair, and ask whether the length supports the style.',
        'Ask which length sits well with your hair type.',
        'Leave room to adjust the length at a later visit.',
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
          'Ask your barber to repeat the plan before the clippers come out.',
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
          'Show the plan with a photo and a few plain words.',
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
          'Say the plan to your barber as soon as you sit down.',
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
          'Ask whether the length works with it, and adjust the plan if it does not.',
        ],
        [
          'Pick a cut in a photo that is close to what you want.',
          'Work out which part of the photo you like most, such as the sides or the top.',
          'Say how your hair is different from the hair in the photo, if it is.',
          'Ask your barber what length would give you the same shape on your hair.',
          'Confirm the plan before the cutting starts.',
        ],
        [
          'Decide to start a little longer than you think you want.',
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
          'Say the plan in plain words as soon as you sit down.',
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
          'Think about the length on the day, and keep the plan short.',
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
          'Say the plan out loud as soon as you sit down.',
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
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Plain words work fine for length, such as short, medium or long.',
          'Show a photo and point at the part you mean.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Hair is easy to take off and hard to put back.',
          'If you are unsure, go a little longer and see how it sits.',
          'You can always ask to go shorter at the end.',
        ],
        [
          'Say what you want to keep as well as what you want to change.',
          'If there is a part you like the way it is, mention it.',
          'Check the shape in the mirror from the front, the sides and the back.',
        ],
        [
          'Ask your barber what length suits your hair type before you decide.',
          'Mention how you style your hair.',
          'Jot the plan down on your phone, so you can say the same thing next time.',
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
          'Say how much you want to keep, and the plan becomes clear.',
        ],
        [
          'Keep a note of the length you liked, such as the guard used on the sides.',
          'Ask your barber which guard was used, and write it down.',
          'Say the same thing at your next visit, and adjust from there.',
        ],
        [
          'Your hair type changes what a length looks like.',
          'Thick hair can sit differently from fine hair, and curls can look shorter once they spring up.',
          'Ask your barber what to expect for your hair type, and adjust the plan.',
        ],
        [
          'A length is a choice you can change at any visit.',
          'If you want a fresh look, go shorter or let the top grow out.',
          'Tell your barber what you have in mind, and ask how to get there.',
        ],
        [
          'Think about the edges as well as the length.',
          'A tidy neckline and tidy sides frame any length you pick.',
          'Ask your barber how to finish the edges for the cut you chose.',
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
          'If you want little styling, go short, and if you like to style more, go longer.',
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
          'A medium length is flexible, and you can go either way at the next visit.',
          'It is an easy choice if you are unsure.',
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
      ],
    },
    {
      q: 'How should you describe a length to your barber?',
      variants: [
        [
          'Use plain words, such as short, medium or long, for each part of the cut.',
          'Show a photo to back them up.',
          'Ask your barber to repeat the plan before the cutting starts.',
        ],
        [
          'Use your fingers to show the length if that helps.',
          'Point to the spot on your head where you want the change to start.',
          'Say so early if the cut is heading somewhere you did not expect.',
        ],
        [
          'Go through the sides, the back and the top, one at a time.',
          'Give each one a plain word for its length.',
          'Mention how you want the neckline finished.',
        ],
        [
          'Say what you want to keep and what you want to change.',
          'Say whether the change is a small step or a big one.',
          'Check that your barber has understood the plan.',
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
          'Ask your barber to repeat the plan so you both hear the same thing.',
        ],
        [
          'Describe the length by showing how much hair you want to keep, using your fingers or a photo.',
          'Point to the spot where the change should start, such as above the ears or at the neckline.',
          'Say so early if the cut starts to go somewhere you did not expect.',
        ],
      ],
    },
    {
      q: 'What should you do if the length is not what you pictured?',
      variants: [
        [
          'Say so before you stand up.',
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
          'Say so as soon as you notice, while the cut is still in progress and the length can be changed.',
          'Ask your barber to show you the length in the mirror, and point at the part that is off.',
          'Write the plan down, so it is clear at the next visit.',
        ],
        [
          'Stay calm and say what you see.',
          'Ask whether a small adjustment would get closer to the photo.',
          'Remember the words that worked, and use them again.',
        ],
        [
          'Say so straight away, before the cut is finished, and point at the part that looks off.',
          'Describe what you wanted instead, and show a photo if you have one.',
          'Ask whether the length can be adjusted now or is better left to the next visit.',
        ],
        [
          'Tell your barber what you see, using plain words such as too short on the sides or too long on top.',
          'Ask what can be done, and listen to the options.',
          'If hair has to grow out, ask how to style it in the meantime.',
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
          'Think about your hairline and the way the front falls.',
          'If the front keeps falling in your face, ask for a little less, and if it sits well, ask for a little trim.',
          'Show a photo so the amount is clear.',
        ],
        [
          'Look at where the top sits against the sides.',
          'A big difference between the two gives a bold shape, and a small difference gives a soft one.',
          'Say which look you want, and ask how much to keep on top to get it.',
        ],
        [
          'Pick the top length last, once the sides and the back are settled.',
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
          'It does, so be ready to say whether your hair is thick, fine, straight, wavy or curly.',
          'A short note on your phone works well for that.',
          'Ask your barber for a length that suits that type.',
        ],
        [
          'Yes, and the effect shows most on top, where length changes the shape.',
          'Tell your barber if your hair stands up, falls flat or curls as it gets longer.',
          'Ask for a length that works with that habit.',
        ],
        [
          'Hair type changes the length you need to get the same look.',
          'A photo of a cut you like may show hair that is straighter or curlier than yours.',
          'Say how it differs, and ask your barber to adjust the plan.',
        ],
      ],
    },
  ],
};

export default def;
