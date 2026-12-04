// V2 guide topic `hairstyle-ideas`: a plain-English tour of the classic styles, one sentence per style, spread across the wordings of `points`.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Classic hairstyle ideas',
    'Hairstyle ideas for {place}',
    'A short tour of classic hairstyles',
    'Hairstyles to ask for in {place}',
    'Hairstyle ideas and what to say',
    'Common men\'s hairstyles explained',
  ],
  blurbs: [
    'Read a short description of each of the common hairstyles.',
    'Browse hairstyle ideas before a visit in {place}.',
    'See what a crew cut, a quiff and a side part really mean.',
    'Pick a style to show your barber.',
    'Learn the names of the classic cuts and how to ask for them.',
    'Read a plain guide to the styles people ask for most.',
  ],
  descriptions: [
    'Read a short description of each of the common hairstyles, from the crew cut to the caesar, before a visit.',
    'Read what a few classic styles mean, so you can pick one and describe it clearly.',
    'Learn what a side part, a quiff and a textured crop look like and how to ask for one.',
    'A plain guide to classic hairstyles, with a sentence on each one.',
    'Pick a style, then show it to your barber in {place}.',
    'If you are not sure what to ask for, read what each classic hairstyle means.',
  ],
  allow: [
    'fade',
    'taper',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'A name like crew cut or quiff is shorthand, and every barber pictures it a little differently.',
          'This page gives each classic style one plain sentence, so you know what the word means before you use it.',
          'Pick the style that sounds closest, then show a photo to make sure you and your barber see the same thing.',
        ],
        [
          'If you cannot decide on a style, start with how much time you want to spend on it each morning.',
          'Some cuts take only a comb, and others need a little more effort with a dryer.',
          'Read the styles below, and keep the ones that match the way you like to get ready.',
        ],
        [
          'Hairstyle names are a shortcut for a bundle of choices: the length on top, the shape of the sides and the way it all blends.',
          'Once you know the names, a chat with your barber gets quicker.',
          'Browse the ideas, then bring a photo along for the visit.',
        ],
        [
          'Maybe you want a fresh cut and are not sure what to call it.',
          'Here is a short tour of the styles people ask for most, from the very short to the long and swept back.',
          'None of them is a rule, so treat each style as a starting point you can adjust.',
          'Your hair type and the way it sits will shape the final look.',
        ],
        [
          'Think of a hairstyle as a pairing: a shape for the sides and a length for the top.',
          'Change either half and you get a different style with a different name.',
          'The ideas below show some of the classic pairings, so you can mix and match when you talk to your barber.',
        ],
        [
          'A photo is a fine start when you do not know the name of the cut.',
          'That works fine, and it works even better when you also know the word for the style.',
          'Read through the styles below, and say the name along with the photo next time you are in the chair.',
        ],
        [
          'Choosing a hairstyle gets easier when you split the choice in two: the sides and the top.',
          'Short sides with a longer top make one family of styles, and an even length all over makes another.',
          'The tour below sorts the classics by those two choices.',
        ],
        [
          'A style name works best with a photo beside it.',
          'The name gives your barber the family, and the photo gives the details.',
          'Read the short descriptions below to find the right name for the cut you picture.',
        ],
        [
          'Not every cut has an everyday name, and some names mean different things to different barbers.',
          'A short description of each classic helps you find the style closest to what you picture.',
          'Use the closest match as a starting point and add any detail you want to change.',
        ],
        [
          'If you are changing your hair for the first time in a while, begin with a style close to your current cut.',
          'Small steps are easier to judge than a big jump.',
          'The styles below run from very short to long and swept back, so pick a neighbour of your current cut.',
        ],
        [
          'Most hairstyles are a mix of three things: the length on top, the shape of the sides and the way the hair is styled.',
          'A buzz cut skips the third, and a pompadour leans on all three.',
          'Read the styles below, then say which parts appeal to you.',
        ],
        [
          'Think about where you will wear the cut: at work, at the gym, out with friends.',
          'Some styles stay neat with little effort, and others want a little styling time.',
          'The styles below show what each one asks for.',
        ],
        [
          'Start with the sides, because they decide most of what a style looks like.',
          'Short and tight gives a sharp look, and longer and softer gives a relaxed one.',
          'The classic styles below each pair a type of sides with a length on top.',
        ],
        [
          'Picking a style is easier when you know the name of what you are looking at.',
          'A photo shows the cut, but a name tells your barber the whole family.',
          'This page explains the classic names in plain words.',
        ],
        [
          'Some styles are about neatness and others are about movement.',
          'A crew cut or a caesar stays tidy with almost no effort, and a quiff or a pompadour has more shape and needs more care.',
          'Decide which kind you want before you read the styles below.',
        ],
        [
          'Your hair is part of the choice, because the same style looks different on straight, wavy and curly hair.',
          'The styles below describe each classic in its simplest form.',
          'Your barber can then change it for the way your hair behaves.',
        ],
        [
          'You may have seen a style on someone else and wondered what it was called.',
          'The short descriptions below help you match a picture to a name.',
          'Once you have the name, the rest of the conversation is much easier.',
        ],
        [
          'Every classic cut began as a plain idea: a length on top and a shape on the sides.',
          'Over time the names stuck, and barbers use them as shorthand.',
          'Read the descriptions, pick the idea that suits you, and add your own details.',
        ],
      ],
    },
    points: {
      h: 'Styles and what they mean',
      variants: [
        [
          'A crew cut is short on the sides and the back, with the top kept a little longer and easy to comb forward.',
          'A buzz cut is one short length all over, and a barber gets it with a single guard on the clippers.',
          'A side part is a classic shape with a clear parting on one side and the hair combed neatly across.',
          'A comb over sweeps the top across to one side, usually with shorter sides to frame it.',
        ],
        [
          'A pompadour is tall and swept up and back at the front, with shorter sides.',
          'A quiff is similar but softer, with the front lifted and pushed up instead of swept straight back.',
          'A slick back combs all the hair backward from the forehead, and needs some length on top to work.',
          'A caesar is a short, even length on top, brushed forward into a straight fringe.',
        ],
        [
          'An undercut keeps the top long and takes the sides and the back very short, with a clear step between the two.',
          'A textured crop is short and choppy on top, often with a fringe, and a fade or taper on the sides.',
          'A mohawk leaves a strip of longer hair down the middle, with the sides cut close.',
          'A mullet is short at the front and the sides and longer at the back.',
        ],
        [
          'A buzz cut is one even length all over the head, so there is nothing to style.',
          'A crew cut stays short on the sides and a little longer on top, so a comb is enough.',
          'A caesar is short and even, with the top brushed forward into a straight fringe.',
          'A textured crop is short on top with a choppy, broken-up finish and often a fringe.',
          'A side part is a neat shape with the hair parted on the left or the right and combed across.',
        ],
        [
          'A quiff lifts the front of the hair up and slightly forward, with shorter sides.',
          'A pompadour lifts the front higher and sweeps it firmly back, with shorter sides.',
          'A slick back combs all the hair backward from the forehead and needs length on top.',
          'An undercut leaves the top long with very short sides and a clear step between the two.',
        ],
        [
          'A comb over sweeps the top across to the left or the right, with a clear parting line and short sides.',
          'A mohawk keeps a strip of longer hair down the middle and cuts the sides very close.',
          'A mullet is short at the front and the sides and longer at the back.',
          'A crew cut is short at the sides, with the top left a little longer and brushed forward.',
        ],
      ],
      pool: [
        'A crew cut is short on the sides and the back, with a little more length on top.',
        'A buzz cut is a short length all over the head, set with a single guard.',
        'A side part has a clear parting on the left or the right, with the hair combed neatly across.',
        'A pompadour is tall at the front, swept up and back, with shorter sides.',
        'A quiff lifts the front of the hair up and slightly forward, with shorter sides.',
        'A slick back combs all the hair straight back from the forehead and works with length on top.',
        'An undercut keeps a long top and very short sides, with a clear step between the two.',
        'A textured crop is short and choppy on top, often with a fringe, and has tidy sides.',
        'A mohawk leaves a strip of longer hair down the middle and cuts the sides close.',
        'A mullet is short at the front and the sides and longer at the back.',
        'A comb over sweeps the top across to the left or the right, usually with shorter sides.',
        'A caesar is a short, even length on top, brushed forward into a straight fringe.',
        'A crew cut can be paired with a taper or a fade on the sides for a cleaner edge.',
        'A buzz cut uses clippers with a single guard everywhere, so no styling is needed.',
        'A side part works on short or medium length and is parted where the hair falls naturally.',
        'A pompadour needs length on top and a firm sweep at the front to hold the height.',
        'An undercut can be worn slicked back or pushed to the side, as long as the top stays long.',
        'A textured crop suits hair with some natural movement, and a fade on the sides sharpens the shape.',
      ],
    },
    steps: {
      h: 'How to choose a style',
      variants: [
        [
          'Collect two or three photos of styles you like.',
          'Look for what they share: the length on top, the shape of the sides, or the way the hair is styled.',
          'Show your barber the photos and say which part you like most.',
          'Ask how the style will sit on your hair type.',
        ],
        [
          'Think about how much time you want to spend on your hair each morning.',
          'Pick the styles on this page that match that time.',
          'Bring one photo, and say the name of the style as well.',
          'Ask your barber what to change so the style suits your hair.',
        ],
        [
          'Decide whether you want the sides short or a little longer.',
          'Decide how much length to keep on top.',
          'Match those two choices to a style on this page.',
          'Tell your barber the name, and describe any difference you want.',
          'Look at the result in the mirror and ask for a small adjustment if you need one.',
        ],
        [
          'Start with a style close to your current cut, so the change is easy to picture.',
          'Move one thing at a time, such as shorter sides or a longer top.',
          'Check the mirror at the end and decide whether to ask for more at the next visit.',
        ],
        [
          'Read through the styles and mark any that sound right.',
          'Narrow them to a few that fit your hair and your routine.',
          'Show a photo of the style when you sit down, and say what you like about it.',
          'Ask how to style the cut at home.',
        ],
        [
          'Pick a style that suits the way your hair grows and sits.',
          'Say if you have a cowlick or a parting that always falls the same way.',
          'Ask your barber how to work with that instead of against it.',
          'Ask what to say next time to get the same cut again.',
        ],
        [
          'Think about the last cut you liked most and what made it work.',
          'Compare that cut with the styles on this page and find the closest match.',
          'Say the name of the style when you sit down, and show a photo of the style.',
          'Ask your barber what to adjust for your hair type.',
        ],
        [
          'Decide whether you want a style you can comb into place or a style that needs lifting and shaping.',
          'Pick the styles on this page that fit that choice.',
          'Ask your barber to describe how the hair will sit when the cut is done.',
          'Check the mirror from the front and the sides before you stand up.',
        ],
        [
          'Pick the style that interests you most from the styles you have read.',
          'Look for a photo that shows the style on hair like yours.',
          'Show the photo and say which parts you like.',
          'Ask your barber to explain any difference between the photo and your hair.',
          'Confirm your request before the cutting starts.',
        ],
        [
          'Write down the style name and a few words that describe the length.',
          'Save a photo of the style on your phone.',
          'Show both the words and the photo when you sit down.',
          'Check the shape in the mirror as the cut takes form, and say if anything looks different from what you pictured.',
        ],
        [
          'Choose between a short, medium or long top.',
          'Choose between close, medium or longer sides.',
          'Find the style that matches both choices.',
          'Say the name, show a photo and add any change you want.',
        ],
        [
          'Ask yourself how the style will look once the hair has grown out for a while.',
          'Prefer a style that softens well if you do not plan frequent visits.',
          'Share your choice with your barber when you describe the cut.',
          'Ask what a tidy would look like later on.',
        ],
        [
          'Start by looking at the way your hair sits today: flat, lifted, wavy or curly.',
          'Read the style descriptions and mark the ones that suit that natural shape.',
          'Pick the one you like most and find a photo of it on hair like yours.',
          'Show the photo to your barber and ask what would need to change.',
        ],
        [
          'Write down what you like about your current cut and what you would change.',
          'Find the style on this page that fixes the change and keeps the part you like.',
          'Save one photo of it on your phone.',
          'Show your barber the photo and explain the change in plain words.',
          'Look at the cut in the mirror as it takes shape and mention anything that looks different from the photo.',
        ],
        [
          'Think about which of your past cuts you wore with the least effort.',
          'Find the styles on this page that ask for the same amount of work.',
          'Pick one and look for a photo of it.',
          'Bring the photo and tell your barber how much time you want to spend each morning.',
        ],
        [
          'Look through the styles and rule out any that need more length than you have.',
          'Choose between the styles that remain, using a photo of each.',
          'Show both photos to your barber and ask which one suits your hair.',
          'Agree on your request before the cut starts.',
        ],
        [
          'Decide which part of a style matters most to you: the sides, the top or the finish.',
          'Look for the styles on this page that match that part.',
          'Use a photo to show that part, and say which parts can change.',
          'Ask your barber how the whole cut will look on your hair.',
          'Finish by checking the sides, the top and the back in the mirror.',
        ],
        [
          'Think about where the style has to work, such as the office, the gym or a night out.',
          'Match that setting to the styles on this page that stay tidy with little effort.',
          'Choose one and save a photo of it.',
          'Describe the length you want in plain words when you sit down, and show the photo.',
        ],
      ],
    },
    local: {
      h: 'Plan the trip',
      variants: [
        [
          'The {link:services} page lists the cuts to look through, so pick a style first.',
          'Plan the trip to {shop} in {place}.',
          'Bring a photo of the style you picked.',
        ],
        [
          'Read the {svc:fade} page if you want shorter sides.',
          'Bring a photo and say the name of the style too.',
          'Choose the length on top before you sit down.',
        ],
        [
          'When you are ready to try a new style, look for {shop} at {address}.',
          'Take a photo with you, so your barber can see the shape.',
          'Ask any question about the style before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about a style before the visit.',
          'The {link:location} page shows the way to {shop}.',
          'Show a photo when you arrive, and say what you like about it.',
        ],
        [
          'The {link:contact} page is the place to ask about a style first.',
          'Choose a style before you set out, so the visit goes smoothly.',
          'Bring a photo, and say the name of the style as well.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Have one photo ready, and a second photo for another angle.',
          'Ask your barber to confirm the plan before the cutting starts.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Read the {svc:taper} page if you want the sides to blend softly.',
          'Bring a photo of the style and say the style name as well.',
          'Choose the length for the top and the sides before you sit down.',
        ],
        [
          'Find the way to {shop}.',
          'The {link:hours} page lists the times to choose from.',
          'Pick the style first, then list the details you want to change.',
          'Ask your barber to confirm your request before the cutting starts.',
        ],
        [
          'Read the {svc:taper} page if you want the sides to blend softly.',
          'Describe how short you want the sides.',
          'Bring a photo of the style you like.',
        ],
        [
          'The {link:services} page lists the cuts, so look through the page before you choose a style.',
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Say the name of the style when you sit down.',
        ],
        [
          'Once the style is chosen, plan the trip to {shop} in {place}.',
          'Read the {svc:fade} page if you want a cleaner edge on the sides.',
          'Ask about the style you picked, and about any change for your hair type.',
          'Keep a photo ready on your phone.',
        ],
        [
          'The {link:hours} page lists the times to choose from.',
          'Leave a few minutes at the start to talk about the style.',
          'Bring a photo, and say how you want the sides and the top.',
        ],
        [
          'Read about {svc:fade} if you want the sides cut very short and blended up.',
          'Choose a style from this page before you go.',
          'Bring a photo and say the name of the style.',
        ],
        [
          'The {link:hours} page lists the times to pick from, so choose one with room to talk through the style.',
          'Have two photos ready, one for the top and one for the sides.',
          'Say the name of the style you want to try.',
        ],
        [
          'Plan a first visit to {shop}.',
          'Look through the {link:services} page to see which cuts are listed.',
          'Pick a style from this page, or two if you cannot decide.',
          'Show your barber a photo of each and ask which suits your hair.',
        ],
        [
          'Look for {shop} at {address}.',
          'Bring a photo of the style, and a photo of a style you do not want.',
          'A clear yes and a clear no make your request quicker.',
        ],
        [
          'Questions about a style can go through the {link:contact} page.',
          'Describe your hair type and the length you have now.',
          'Bring a photo when you visit.',
        ],
        [
          'Read about {svc:taper} if you want a neat, gentle edge around the ears and the neck.',
          'Pick the top first, then decide how short the sides should go.',
          'Show a photo and say the style name.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A photo is the clearest way to show a style, and a name makes it clearer still.',
          'Hair is different from head to head, so treat every picture as a starting point.',
          'Ask your barber what to change for your hair.',
        ],
        [
          'Most styles can be made shorter or longer, so ask your barber to start a little longer if you are unsure.',
          'Your barber can always take more off, but cannot put length back.',
          'Say how you want to style the cut at home.',
        ],
        [
          'Styles mix and match, so you can take the top from one photo and the sides from another.',
          'Say which part of each photo you like.',
          'Ask your barber how the two will work together on your hair.',
        ],
        [
          'Think about the shape of the style as it grows out, not only on the day of the cut.',
          'Some styles soften nicely and others lose their shape quickly.',
          'Ask which kind you are getting.',
        ],
        [
          'Be ready to change your mind once you see the cut taking shape in the mirror.',
          'Small changes are easy to make early on.',
          'Speak up as soon as you notice something you want different.',
        ],
        [
          'Say the name of the style, show a photo, and describe the length in plain words.',
          'Those three together leave very little room for a mix-up.',
          'Ask your barber to repeat your request back to you.',
        ],
        [
          'A style is a starting point, and your hair decides how close you get.',
          'Cowlicks, density and texture all change the result.',
          'Ask your barber what will look different from a photo.',
        ],
        [
          'A style that still looks tidy when you skip the styling is a dependable choice.',
          'Short, even styles forgive a missed comb.',
          'Longer styles need a little more attention.',
        ],
        [
          'A style name can mean two different cuts to two different people, so describe the length too.',
          'Say how short the sides should be and how much to leave on top.',
          'A short description beats a name alone.',
        ],
        [
          'Be ready to talk about upkeep.',
          'Short sides lose their outline sooner than long ones, and tidy edges show wear first.',
          'Ask your barber what the style needs between visits.',
        ],
        [
          'Think about your hair type before you choose, because wavy and curly hair changes the look of a classic style.',
          'A quiff on straight hair and a quiff on curls are not the same.',
          'Ask your barber how the style will behave on your hair.',
        ],
        [
          'If you cannot choose between two styles, pick the style with the longer top.',
          'Length can be taken off at the next visit, but cannot be added back.',
          'That keeps your options open.',
        ],
        [
          'Your parting, your crown and your hairline decide how a style really sits.',
          'A photo cannot show those, so point them out when you describe the cut.',
          'Your barber can then choose a style that works with them.',
        ],
        [
          'Names change from barber to barber, so a quiff for one can be a pompadour for another.',
          'Describe the height and the sides in plain words.',
          'That avoids a surprise when the cut is done.',
        ],
        [
          'Give a new style a little time to feel normal.',
          'A new shape can look odd at first because you are used to the old one.',
          'Check the cut from the side and the back before you decide how you feel.',
        ],
        [
          'Ask what the style will need from you each morning before it is cut.',
          'Some need only a comb, and others need a dryer and some patience.',
          'A plain answer helps you choose a style you will keep up.',
        ],
        [
          'Take a photo of the cut on the day, from the front, the side and the back.',
          'It gives you a clear reference for next time.',
          'Show it to your barber when you want the same cut again.',
        ],
        [
          'Short sides and a long top give a clear contrast, and softer sides give a gentler look.',
          'Choose the contrast you like before you sit down.',
          'A photo shows it better than words can.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is the easiest hairstyle to keep up?',
      variants: [
        [
          'A buzz cut is the easiest, because it is one length all over and needs no styling.',
          'A crew cut comes next, with a little more length on top to comb.',
          'Ask your barber which suits your hair.',
        ],
        [
          'The easiest style is the one you do not have to think about each morning.',
          'That is often a short crew cut or a caesar, with a simple comb through.',
          'Say how much time you want to spend on your hair.',
        ],
        [
          'Short styles tend to need the least work, because there is little hair to move around.',
          'A buzz cut sits at the top of the short styles.',
          'Longer styles need more time with a dryer and a comb.',
        ],
        [
          'A side part or a textured crop is a common low-effort choice, because it works with the natural fall of the hair.',
          'Look for a style that sits well without much effort.',
          'Ask about the options before you decide.',
        ],
        [
          'A short, simple style is the easiest, though how much time you want to spend decides the rest.',
          'A style that takes a quick comb is easier than a style that needs lifting and shaping.',
          'Tell your barber how long you want to spend on it.',
        ],
        [
          'The easiest style to keep up is usually a short, even one.',
          'Even then, the edges look sharper when you visit regularly.',
          'Ask how often to come back for the style you pick.',
        ],
        [
          'A short, even style like a buzz cut or a crew cut asks for the least styling, and that makes it the easiest to keep up.',
          'Ask your barber how the edges look as the hair grows out.',
          'Choose the length that makes you comfortable.',
        ],
        [
          'It depends on your hair type, because the easiest style is the style that works with how your hair falls.',
          'Straight hair suits a caesar or a side part, and curly hair suits a textured crop.',
          'Ask your barber what sits easily on your hair.',
        ],
        [
          'Usually a short crew cut, because it needs little more than a comb.',
          'The sides stay close and the top is long enough to lie flat without effort.',
          'Ask your barber how long to leave the top.',
        ],
        [
          'The one that matches how your hair already falls, because you will not fight it each morning.',
          'Straight hair often suits a side part, and wavy hair suits a textured crop.',
          'Show your barber how your hair sits when it is dry.',
        ],
        [
          'Any short style with a simple shape is easy, and the simpler the shape the easier the upkeep.',
          'A buzz cut, a caesar or a crew cut fit that description.',
          'Tell your barber that low effort matters to you.',
        ],
        [
          'A style with no parting or sweep to maintain is the easiest.',
          'Cuts that stand on their own, like a buzz cut, forgive a missed comb.',
          'Longer styles that need a parting or a sweep ask for a little more attention.',
        ],
      ],
    },
    {
      q: 'What is the difference between a quiff and a pompadour?',
      variants: [
        [
          'A pompadour is taller and swept firmly back from the front.',
          'A quiff is softer, with the front lifted and a little more movement.',
          'Both keep the sides shorter than the top.',
        ],
        [
          'Both styles lift the front, but a pompadour has more height and a smoother sweep.',
          'A quiff is looser and more casual.',
          'Show a photo, so your barber sees which style you mean.',
        ],
        [
          'Think of a quiff as the relaxed version and a pompadour as the dramatic version.',
          'They share a longer top and shorter sides.',
          'Ask your barber how much length you need to try either.',
        ],
        [
          'The shape of the front is the main difference.',
          'A pompadour sweeps up and back in one smooth line, and a quiff pushes up and forward.',
          'Ask your barber to explain how each style sits on your hair.',
        ],
        [
          'A pompadour has more height and a firmer sweep than a quiff, though the two words overlap, so a photo clears up any doubt.',
          'Say which part of the photo you like, such as the height or the sweep.',
          'Ask your barber to describe the difference in the cut.',
        ],
        [
          'A pompadour usually asks for more length and a firmer shape.',
          'A quiff is easier to manage and can be lifted with a dryer and a comb.',
          'Choose the style that matches the time you want to spend on styling.',
        ],
        [
          'A quiff is the casual cousin, and a pompadour is the formal cousin.',
          'Both lift the front, but a pompadour is taller and smoother.',
          'Ask your barber to show the difference against your own hair.',
        ],
        [
          'The main difference is how high and how smooth the front is.',
          'A pompadour sits high and sweeps firmly back, while a quiff sits lower and has more movement.',
          'Both need a longer top and shorter sides.',
        ],
        [
          'The main difference is the height and the smoothness of the front.',
          'A pompadour is taller and sweeps back in one smooth shape, and a quiff is lower and looser.',
          'Show a photo, because the two words overlap.',
        ],
        [
          'A pompadour is the bigger, more formal version, and a quiff is the easier one.',
          'Both keep the sides shorter and the top longer.',
          'Ask your barber how much length each needs on your hair.',
        ],
        [
          'A quiff pushes up and slightly forward, while a pompadour sweeps up and back.',
          'That change in direction changes the whole outline.',
          'Say which direction you picture when you describe the cut.',
        ],
        [
          'A pompadour needs more length and more styling time than a quiff.',
          'A quiff can be done with a quick dry and a comb.',
          'Choose the one that fits the time you have each morning.',
        ],
      ],
    },
    {
      q: 'Can you mix two hairstyles together?',
      variants: [
        [
          'Yes, most styles split into the sides and the top, so you can mix them.',
          'A fade on the sides with a quiff on top is a common pairing.',
          'Show a photo of each part, and say which bit you like.',
        ],
        [
          'You can, and barbers do it all the time.',
          'Take the length on top from one style and the sides from another.',
          'Ask how the mix will work on your hair type.',
        ],
        [
          'Yes, and mixing is easy when you describe each part in plain words.',
          'Say how short the sides should be and how much to keep on top.',
          'Confirm your request before the cutting starts.',
        ],
        [
          'Yes, because a style is really two choices, one for the sides and one for the top.',
          'Change either choice and you get a new look.',
          'Ask your barber what suits the way your hair sits.',
        ],
        [
          'Yes, and a photo of each style helps your barber see the pairing.',
          'Point to the part of each photo you like.',
          'Ask for a small change if the mix is not what you pictured.',
        ],
        [
          'Yes, and a blend of two styles is likely, because no cut matches a photo exactly.',
          'A blend usually fits your hair better than a copy.',
          'Ask your barber to adjust your request as the cut takes shape.',
        ],
        [
          'Yes, and a taper with a textured crop is a common mix.',
          'Ask your barber what blends well with the length you have.',
          'Show a photo of each part.',
        ],
        [
          'Yes, as long as the parts fit together on your hair.',
          'A long top works with a taper, and a buzz cut stands alone.',
          'Ask your barber which pairings suit your hair type.',
        ],
        [
          'Yes, because the sides and the top are separate choices.',
          'You can take the sides from one style and the top from another.',
          'Show a photo of each and explain which part you like.',
        ],
        [
          'Yes, and many cuts are a blend of two ideas anyway.',
          'A crew cut with a longer, textured top is one example.',
          'Describe the blend in plain words, such as short sides with a messy top.',
        ],
        [
          'Usually yes, as long as the length on top suits the shape you want.',
          'A long top works with a taper, and a very short top works with a close edge.',
          'Ask your barber whether the mix works with the length you have now.',
        ],
        [
          'Yes, but check that the mix works on your hair type.',
          'Some combinations rely on straight hair and others suit waves.',
          'Ask your barber to describe how the blend will look on your hair.',
        ],
      ],
    },
    {
      q: 'How do you choose a hairstyle for your hair type?',
      variants: [
        [
          'Start with how your hair behaves, because the style should work with it.',
          'Straight hair holds a sharp line, wavy hair gives movement and curly hair gives volume.',
          'Ask your barber which classic style matches your type.',
        ],
        [
          'Look at photos of hair like yours in the style you like.',
          'If the hair in the photo has the same texture and thickness, the style is likely to work.',
          'Show the photo and ask what would change.',
        ],
        [
          'Think about what your hair does when it dries.',
          'Hair that stands up suits a quiff or a textured crop, and hair that lies flat suits a side part or a slick back.',
          'Tell your barber what you see.',
        ],
        [
          'Let your barber check the hair first.',
          'A look at the crown, the hairline and the texture shows what a style will need.',
          'Then choose the style together.',
        ],
        [
          'Choose between short and long first.',
          'Short styles show the shape of the head, and longer styles show the movement of the hair.',
          'Pick the length you are happier to see in the mirror.',
        ],
        [
          'Think about how much time you want to spend, and match that time to a style.',
          'A buzz cut, a crew cut and a caesar ask for little effort.',
          'A pompadour needs more time with a dryer and a comb.',
        ],
        [
          'If your hair is wavy or curly, look for styles that use the movement, like a textured crop.',
          'Styles that need very flat hair will take more effort.',
          'Tell your barber what you want to do with the natural shape.',
        ],
        [
          'Ask your barber to suggest two styles that suit your hair, and pick between them.',
          'A barber can see the density and the way the hair falls.',
          'Bring a photo of each style to compare.',
        ],
        [
          'Start from how your hair falls when it dries, because that decides which styles take little effort.',
          'Hair that lies flat suits a side part, and hair that lifts suits a quiff.',
          'Show your barber how yours behaves.',
        ],
        [
          'Match the style to the texture.',
          'Straight hair holds sharp lines, wavy hair shows movement and curly hair shows body.',
          'Ask your barber which classic styles use the texture you have.',
        ],
        [
          'Ask your barber, because looking at the hair gives the clearest answer.',
          'The crown, the hairline and the thickness all matter.',
          'Bring a photo or two and let your barber say which one suits you.',
        ],
        [
          'Pick a style that suits your routine and then ask your barber to fit it to your hair.',
          'A photo is only a start, so ask what changes for your type.',
          'A small change often makes the style fit.',
        ],
      ],
    },
    {
      q: 'What should you bring to show a hairstyle you like?',
      variants: [
        [
          'A clear photo of the style is the most useful thing to bring, along with the style name if you know it.',
          'Pick a photo that shows the sides and the top.',
          'Say which part of the photo you like most.',
        ],
        [
          'Bring a photo and a plain description of the length.',
          'A photo shows the shape, and words fill in the details.',
          'Say how short you want the sides and how much to keep on top.',
        ],
        [
          'Bring two or three photos from different angles if you can.',
          'The front, the side and the back each show something different.',
          'Point to the part you like in each photo.',
        ],
        [
          'A photo on your phone is enough.',
          'Find a photo that shows the cut on hair like yours, and say what you like about it.',
          'Add the name of the style if you know it.',
        ],
        [
          'Bring a photo of the style you like, and a photo of a style you do not like.',
          'A clear no is as useful as a clear yes.',
          'Ask your barber to explain any difference between the two.',
        ],
        [
          'Bring the style name, a photo and a few words about how you style your hair.',
          'Those three give your barber a clear picture.',
          'Ask what would change for your hair type.',
        ],
        [
          'Bring a photo of the style, and ask how the cut will look as it grows out.',
          'Some styles soften nicely and others lose their shape.',
          'Ask your barber to explain what to expect.',
        ],
        [
          'Bring a photo taken in daylight, so the length and the shape are easy to see.',
          'Dark or blurry photos hide the details.',
          'Ask your barber to look at the sides and the back in the photo too.',
        ],
        [
          'A photo of the style is the key thing, ideally from the front and the side.',
          'Add the name if you know it.',
          'Mention how much time you want to spend on styling.',
        ],
        [
          'Bring a photo plus a few words about the length you want.',
          'A photo shows the shape and the words give the detail.',
          'Say how short you want the sides and how long the top should stay.',
        ],
        [
          'Bring a photo of how your hair looks on a good day, as well as the style you want.',
          'That shows your barber what the hair does naturally.',
          'Say what you would change about it.',
        ],
        [
          'Bring more than one photo if you are unsure, and say what each one shows.',
          'One may show the top, and another may show the sides.',
          'Your barber can combine them into one cut.',
        ],
      ],
    },
  ],
};

export default def;
