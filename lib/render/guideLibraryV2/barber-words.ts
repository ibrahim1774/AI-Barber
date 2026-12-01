// V2 guide topic `barber-words`: a plain-English glossary. Every definition is generic advice about words, with no claim about any shop.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  titles: [
    'Barber words explained',
    'Barber words for {place}',
    'A plain guide to barber words',
    'Haircut words to know before a visit',
    'Barber words and what they mean',
    'Barber words to use in {place}',
  ],
  blurbs: [
    'Read short definitions of the words barbers use.',
    'Learn the barber words you may hear in {place}.',
    'See what the common haircut words mean before you sit down.',
    'Read a plain glossary of cut, edge and length words.',
    'Learn the terms to use when you describe a cut.',
    'Read what taper, blend, guard and neckline mean.',
  ],
  descriptions: [
    'Read plain definitions of the words barbers use, from taper and blend to guard and neckline.',
    'Learn the barber words you may hear in {place}, each explained in one sentence.',
    'Barber words made simple: a short list of terms, each with a plain meaning and an example of how to say it.',
    'Learn what blend, guard, neckline and line-up mean, so you can describe the cut you want.',
    'Read a plain list of barber terms, with advice on how to use them in the chair.',
    'Read what common barber words mean, then use them in the chair in {place}.',
  ],
  allow: ['fade', 'taper', 'line-up'],
  blocks: {
    intro: {
      variants: [
        [
          'Barber words are shorthand for the shape of a cut.',
          'Learn a handful of them, and you can describe what you want in a sentence or two.',
          'Pick the words that matter to you, and ask the barber to explain any other word you hear.',
        ],
        [
          'If a word in the chair sounds new, you are not alone.',
          'This page is a plain guide to the common words.',
          'Read these words before a visit, then use the ones that fit your cut.',
        ],
        [
          'A list of words only helps if it changes what you say in the chair.',
          'Most of them name a part of the cut, such as the sides, the edges or the length.',
          'Choose the ones that match your cut, and say them in order.',
        ],
        [
          'Barbers usually think of a cut in four parts: the sides, the back, the top and the finish at the edges.',
          'Describe what you want in the same order, and the words below fall into place.',
          'Keep this page on your phone if that helps.',
        ],
        [
          'When a word will not come, a photo is a good backup.',
          'Show the photo, then use the words on this page to point at the parts you like.',
          'If a word still sounds odd, ask for a plain explanation.',
        ],
        [
          'This short set covers the words you are most likely to hear in the chair.',
          'Each word gets one sentence.',
          'Read a list once, then come back to it before your next visit.',
        ],
        [
          'A barber word is a short name for a part of a cut, a length or a finish.',
          'Knowing even a few saves time in the chair, because you can point instead of explain.',
          'Start with the words for the sides and the neckline, and add more as you go.',
        ],
        [
          'Walking into a shop with no words for what you want can feel awkward.',
          'The fix is small: learn the names of the parts of a cut, and use plain words for everything else.',
          'This page gives you both, so you can talk about your hair with confidence.',
        ],
        [
          'Some words describe a length, some describe an edge, and some describe the way hair blends from one part to another.',
          'Sorting them into those three groups makes the words easy to remember.',
          'Read each definition once, and use the ones that match the cut you have in mind.',
        ],
        [
          'You do not need to talk like a barber to get a good haircut.',
          'Plain words such as short, medium and long work well, and a few terms make the details sharper.',
          'Use the words below as a toolkit, and leave the rest to your barber.',
        ],
        [
          'Two people can use the same word and picture different cuts.',
          'That is why this guide pairs each term with a plain description of what it means.',
          'Read a definition, then check it against a photo of the cut you want.',
        ],
        [
          'Think of this page as a small dictionary for your next haircut.',
          'Look up a word before you sit down, or keep this page on your phone in the chair.',
          'The more of these words you know, the less you have to explain.',
        ],
        [
          'Every trade has its own shorthand, and haircuts are no exception.',
          'The words are short because they save time in the chair.',
          'Once you know the handful that match your cut, a request takes one breath.',
        ],
        [
          'A photo shows the shape, and a word names it.',
          'Together they leave very little room for a mix-up.',
          'Learn the word for the part you care about most, and let the photo cover the rest.',
        ],
        [
          'Imagine describing a house without the words for door, roof or window.',
          'That is what asking for a cut feels like without a few terms.',
          'Here are the main ones, one plain sentence each.',
        ],
        [
          'Some barber words sound fancy, but most of them are plain ideas with a short name.',
          'A fade is a gradual change, and a line-up is a clean edge.',
          'Read through the words below and you will see how simple they are.',
        ],
        [
          'It is common to ask for a cut by saying one name, such as a fade or a taper, and then wait to see what comes out.',
          'A name alone leaves gaps, because each word covers a range of looks.',
          'Use the words below to say what you mean, and add where the length starts and stops.',
        ],
        [
          'Reading about a cut is one thing, and saying it out loud is another.',
          'Try the words quietly before the visit, so they feel natural when you sit down.',
          'A few you can say with confidence beat a long list you have half learned.',
        ],
      ],
    },
    points: {
      h: 'Words and what they mean',
      variants: [
        [
          'A taper is a cut where the hair gets shorter toward the neckline and around the ears.',
          'A fade goes further, blending from very short at the bottom of the sides up into more length above.',
          'A line-up is the clean edge a barber cuts along the hairline.',
          'A blend is the smooth change from one length to the next.',
        ],
        [
          'A guard is the plastic comb that clips onto the clippers and sets how long the hair stays.',
          'The neckline is the edge of the hair at the back of the neck.',
          'Sideburns are the strips of hair in front of the ears.',
          'The temples are the spots on either side of the forehead, where the hairline turns.',
        ],
        [
          'The part is the line where the hair divides, and it can sit on the left, the right or the middle.',
          'Texture is how the hair sits, whether straight, wavy or curly.',
          'Layers are different lengths cut on top of each other, so the hair moves instead of hanging in one piece.',
          'Weight is where most of the length and bulk sits in a cut.',
        ],
        [
          'The crown is the spot at the back of the head where the hair swirls.',
          'The nape is the back of the neck, just below the hairline.',
          'The hairline is the edge where the hair meets the forehead.',
          'The outline is the edge of the whole cut around the ears, the forehead and the neck.',
          'The top is the hair above the ears, and it is usually the part that stays longest.',
        ],
        [
          'A low fade starts the change in length just above the ears.',
          'A high fade starts it much higher up the sides.',
          'A blunt cut means the ends are cut straight across, with no layers.',
          'A fringe is the hair that falls over the forehead.',
        ],
        [
          'If a word is not on this page, ask your barber what it means.',
          'Say short, medium or long when the right word escapes you.',
          'Point at a photo to show what you mean, and ask for the name so you can use it next time.',
          'Write down the words that fit your cut, so you can repeat them at your next visit.',
        ],
      ],
      pool: [
        'A taper is a cut where the hair gets shorter toward the neckline and around the ears.',
        'A fade blends from very short at the bottom of the sides up into more length above.',
        'A line-up is the crisp edge a barber cuts along the hairline.',
        'A blend is a smooth change in length between two parts of a cut.',
        'A guard is a plastic comb attached to the clippers to set how much hair stays.',
        'The neckline is the edge of the hair at the back of the neck.',
        'Sideburns are the strips of hair in front of the ears.',
        'The temples are the spots on either side of the forehead, where the hairline turns.',
        'The part is the line where the hair divides, on the left, the right or the middle.',
        'Texture describes how hair sits, whether straight, wavy or curly.',
        'Layers are different lengths cut on top of each other, so hair moves instead of hanging in a single piece.',
        'Weight is the place where most of the length and bulk sits in a cut.',
        'The crown is the spot at the back of the head where the hair swirls.',
        'The nape is the back of the neck, just below the hairline.',
        'The hairline is the edge where the hair meets the forehead.',
        'The outline is the edge of the whole cut around the ears, the forehead and the neck.',
        'A low fade starts the change in length just above the ears.',
        'A high fade starts the change in length much higher up the sides.',
      ],
    },
    local: {
      h: 'Use the words in the chair',
      variants: [
        [
          'Read the {link:services} page to see the cuts you can ask for.',
          'Pick the words that match your cut before you set out.',
          'In the chair, go through the sides, the back, the top and the finish, in that order.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Keep these words on your phone, and point at the ones you mean.',
          'Ask your barber to confirm each word before the cutting starts.',
        ],
        [
          'Use {phone} if you have a question about a word before the visit.',
          'Learn the words for the sides and the neckline first.',
          'You can pick up the rest one visit at a time.',
        ],
        [
          'Find the way to {shop} on the {link:location} page.',
          'Say the words out loud on the way, and keep a photo ready as a backup.',
          'If you miss a word in the chair, ask your barber to slow down and explain it.',
        ],
        [
          'Look at the {svc:fade} page if that is the cut you have in mind.',
          'Use the words on this page to describe the finish you want.',
          'Look for {shop} at {address}.',
        ],
        [
          'Read the {link:contact} page if you want to send a question about the cut before you visit.',
          'Once you know the words you want, plan the trip to {shop} in {place}.',
          'Keep these words handy on the day.',
        ],
        [
          'Look for {shop} at {address}.',
          'Learn two or three words before you go, such as taper and neckline.',
          'Plain words fill the gaps, so there is no need to know them all.',
        ],
        [
          'Look at the {link:hours} page before you choose a time for the visit.',
          'Pick the words for the sides and the top.',
          'A quick look at a photo of the cut helps you pick the right ones.',
        ],
        [
          'Plan the trip to {shop} in {place}.',
          'Decide which words describe the sides, the back and the top.',
          'Use {phone} if you want to ask about a word before you go.',
        ],
        [
          'Use the {link:contact} page to send a question about a word you do not know.',
          'A short message before the visit is easier than a long chat in the chair.',
          'Keep the answer in a note on your phone for next time.',
        ],
        [
          'Open the {svc:taper} page if a taper is the cut you want.',
          'Compare the words there with the ones on this page.',
          'Check the {link:hours} page before you choose a time.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'After the cut, note the words your barber used for each part.',
          'Use them again at the next visit, and the cut will come out the same.',
        ],
        [
          'Browse the {link:services} page for the cut closest to the one you have in mind.',
          'Note the one or two words that describe it well.',
          'Your barber can fill in the rest as the work goes on.',
        ],
        [
          'Visit {shop}.',
          'Bring two or three words you are sure of, and a photo for the rest.',
          'Plain words are enough, so there is no need to prepare a speech.',
          'Check the {link:hours} page to choose a time.',
        ],
        [
          'Find the way to {shop}.',
          'Read the words once more on the way, and keep a photo ready.',
          'Once you are in the chair, say the sides first and the top last.',
          'Use {phone} if a word is still unclear on the day.',
        ],
        [
          'Use {phone} if you want to check what a word means before you go.',
          'Write the answer next to the word in your notes.',
          'You will have it ready the next time you sit down.',
        ],
        [
          'Look for {shop} at {address}.',
          'Spend the trip picking the three words that matter most for your cut.',
          'Your barber will help with the others in the chair.',
        ],
        [
          'Plan a first visit to {shop}.',
          'Learn the words for the sides and the neckline beforehand.',
          'Everything else can be said in plain terms, so you do not need to know every term.',
          'Read the {link:services} page to see the cuts you can ask for.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'A word can mean a slightly different thing from one barber to the next.',
          'Go over the cut in plain terms before the cutting starts.',
          'Ask your barber to repeat your request back to you.',
        ],
        [
          'A photo and a word work well together, because each backs up the other.',
          'Show the photo, then say the word that names the part you like.',
          'Ask for a change at any point if the cut is not what you pictured.',
        ],
        [
          'Plain words for length, such as short, medium or long, are always fine.',
          'Use a barber word only when you know what it means.',
          'If a term is new to you, say so.',
        ],
        [
          'Learn the words one cut at a time.',
          'After each visit, note one word you used and one word you picked up.',
          'Say them again next time, and ask for the same cut.',
        ],
        [
          'Plain words are a fine way to ask for a cut.',
          'If the right word does not come, describe what you see in the mirror.',
          'Ask the barber to name the part, then use that name next time.',
        ],
        [
          'Think of these words as a list of parts, not a test.',
          'Point at the sides, the back and the top, and describe each one in turn.',
          'Check the finish at the end, and say what you would like to change.',
        ],
        [
          'Nobody expects you to know every term.',
          'A plain description is easier to work from than a guess at a word.',
          'Say what you see in the mirror, and let the barber supply the name.',
        ],
        [
          'Use a word only if you are sure of the meaning, and describe the shape when you are not.',
          'Saying a taper when you mean a fade can change the cut a lot.',
          'A photo clears up any mix-up in a few seconds.',
        ],
        [
          'Ask your barber to point out each part of the cut in the mirror as the work goes on.',
          'Seeing a word next to the shape it names is the quickest way to learn it.',
          'You will have the words ready for the next visit.',
        ],
        [
          'Terms for length, edges and blends cover most requests.',
          'Learn those three groups first, and the remaining words are a bonus.',
          'Keep a short note on your phone with your own favourites.',
        ],
        [
          'Say the part first, then the word: the sides, a low fade.',
          'That order keeps the request clear and short.',
          'Add the top and the neckline in the same way, and confirm the whole cut before the clippers start.',
        ],
        [
          'If your barber uses a word you do not know, ask about it straight away.',
          'A short question is easy to ask, and a wrong guess can shape the whole cut.',
          'Write the word down afterwards, so it is yours for the next visit.',
        ],
        [
          'The names of the parts are the easiest words to learn: sides, back, top and neckline.',
          'Those mean the same thing to everyone.',
          'Add the fancier words once those four feel natural.',
        ],
        [
          'Say the result you want, then the word, such as soft at the neckline, so a taper.',
          'That pairing teaches you the word and keeps the request clear.',
          'Your barber can correct the word without changing the cut.',
        ],
        [
          'Take one new word from each visit.',
          'After a few visits, you will have a small vocabulary that is all your own.',
          'Nobody needs the whole list at once.',
        ],
        [
          'Words are a way to save time, not a test you can fail.',
          'If you use one wrongly, your barber will simply ask what you meant.',
          'Then you both get on with the cut.',
        ],
        [
          'Short words for length and barber words for edges make a good split.',
          'Use short, medium or long for the length.',
          'Save the technical terms for the edges and the blend, where plain words are harder to find.',
        ],
        [
          'A glossary is easier to learn with a mirror in front of you.',
          'Look at your own head, and find the nape, the temples and the crown.',
          'Knowing where they are makes every word easier to picture.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'What is the difference between a fade and a taper?',
      variants: [
        [
          'A taper is a change in length that stays low, around the neckline and the ears, while a fade climbs further up the sides.',
          'Ask your barber which one suits your hair and the cut you have in mind.',
          'Say how high you want the change to start, and check it in the mirror.',
        ],
        [
          'Think of a taper as a small step down in length and a fade as a long slope.',
          'Show a photo, and say which part of the sides you want to change.',
          'Ask your barber how high the change should start.',
        ],
        [
          'A taper is the lighter change, and a fade is the bolder one, though both mean hair that gets shorter toward the neck.',
          'Say how much of the sides you want to change, and ask for a suggestion.',
          'A photo of the shape you like settles most questions.',
        ],
        [
          'The main difference is how high the change goes.',
          'A taper stays low, at the edges, and a fade climbs the sides.',
          'Look at your sides in the mirror and say where the change should end.',
        ],
        [
          'A taper is the usual pick for a small change at the neckline, and a fade is the usual pick for a clear change in length up the sides.',
          'Both can be soft or sharp, depending on how you ask.',
          'Check the cut with your barber before the cutting starts.',
        ],
        [
          'A taper keeps most of the length and trims the edges, and a fade shortens the hair much further.',
          'If you are not sure which fits, bring a photo and point at the place where you want the length to change.',
          'Ask your barber what the cut in the photo is called.',
        ],
        [
          'A taper changes the length gently at the edges, and a fade changes it quickly and goes higher.',
          'A fade is often described as a short bottom that blends into more length above.',
          'If you want a cut that grows out softly, say so, and ask which option fits.',
        ],
        [
          'A taper is the gentler change and a fade the bolder one, though the two words overlap and barbers use them slightly differently.',
          'Describe the length you want at the bottom of the sides and how high it should blend.',
          'That description works with either word, and it keeps the request clear.',
        ],
        [
          'A taper stops sooner and a fade goes further, and that is the plain difference.',
          'In both, the hair gets shorter toward the neck and the ears.',
          'Ask your barber which word fits the look in a photo, and say it back at the next visit.',
        ],
        [
          'A fade usually goes down to very short hair at the bottom, while a taper usually leaves some length there.',
          'That bottom length is the easiest thing to check in a photo.',
          'Point at it, and say whether you want it very short or with a little hair left.',
        ],
        [
          'A fade goes shorter and higher than a taper, though both mean short sides that blend into more length above.',
          'The difference is how far the shortening goes, with a fade reaching further.',
          'Describe how high you want the change to climb, and the right word follows.',
        ],
        [
          'A fade tends to make a strong, visible change across the sides, and a taper tends to look neat and soft.',
          'Choose by how noticeable you want the change to be.',
          'If you are unsure, ask for a taper first, since it is easy to go bolder at a later visit.',
        ],
      ],
    },
    {
      q: 'What does a line-up mean?',
      variants: [
        [
          'A line-up is a clean edge cut along the hairline.',
          'Ask for one if you want the outline of the cut to have a crisp line.',
          'Say how sharp you want the edges, from soft to bold.',
        ],
        [
          'A line-up is all about the outline of a cut.',
          'That means the forehead, the temples and the edge around the ears.',
          'Show a photo to explain how much of the outline you want shaped.',
        ],
        [
          'A line-up is the edge work a barber does along the hairline, and you may also hear it called a shape-up or an edge-up.',
          'The job is the same whatever the word: to define the edges.',
          'Ask your barber which word they use, and use it too.',
        ],
        [
          'A line-up is a trim of the edges along the hairline, and it is the usual request when the outline loses its shape between visits.',
          'Say whether you want it with a full cut or on its own.',
          'Ask how to keep a clean line between visits.',
        ],
        [
          'A line-up shapes the outline, not the length of the cut.',
          'Describe the hairline you want, such as straight or curved.',
          'Check the edges in the mirror at the end.',
        ],
        [
          'A line-up defines the edges of the hairline, and a barber often works from the front to the temples, then the neckline.',
          'Describe what you want in that same order.',
          'Ask for a change before you stand up if an edge needs adjusting.',
        ],
        [
          'A line-up is a sharp frame for the cut, drawn along the hairline and around the ears.',
          'Ask for a soft frame if you prefer a natural look.',
          'Show a photo to make the shape clear.',
        ],
        [
          'A line-up is the part of a cut that sets the edges, so it changes the look more than you might expect.',
          'Tell your barber how straight you want the hairline and how far to go at the temples.',
          'A small request at the start beats a big change at the end.',
        ],
        [
          'A line-up is a crisp, straight edge drawn along the front hairline and the temples.',
          'It gives the cut a defined border, like the outline of a drawing.',
          'Say how straight and how far back you want the edge to sit.',
        ],
        [
          'A line-up is the finishing touch that sharpens the edges of a cut.',
          'It makes sense at the end, once the length is settled.',
          'Ask for it when you want the cut to look finished, and skip it when you prefer a natural edge.',
        ],
        [
          'A line-up means your barber tidies the hairline so it has a clear, even edge.',
          'You can ask for it with a haircut or by itself.',
          'Describe the shape you like, such as a straight line across the front or a softer curve.',
        ],
        [
          'A line-up is the word for tidying the edges, and it works on the forehead, the temples and the sideburns.',
          'Ask for it if the edges look ragged and the rest of the cut still looks good.',
          'Check each side in the mirror to see that both match.',
        ],
      ],
    },
    {
      q: 'What does a guard number mean?',
      variants: [
        [
          'A guard clips onto the clippers a barber uses and sets how much hair is left.',
          'A bigger number means more length, and a smaller number means less.',
          'If you do not know the number, say the length in plain words.',
        ],
        [
          'A guard number is a handy way to name a length.',
          'If you know yours, say it for the sides and the back.',
          'If you do not, point at a photo and ask your barber which guard to use.',
        ],
        [
          'A guard number tells a barber how long the hair will be, though it is not exact for every head of hair.',
          'Show the same photo to two barbers, and each may pick a different guard.',
          'Describe the cut you want, and let your barber choose the guard.',
        ],
        [
          'A guard number sets the length, but the blend matters too.',
          'Ask your barber how the sides change from the bottom up to the top.',
          'Confirm the length before the cutting starts.',
        ],
        [
          'A guard number is only one way to name a length, and plain words work just as well.',
          'Say short, medium or long, and bring a photo.',
          'Ask your barber to pick the guard that fits, and write down the number afterwards.',
        ],
        [
          'A guard is a length setting, and a number two guard leaves a little length.',
          'Choose one for the sides and one for the back, and say both.',
          'A barber can always go shorter, so ask for a different guard if the first pass is not what you pictured.',
        ],
        [
          'A guard number is a code for a length, and a higher number leaves more hair.',
          'Ask which guard was used, so you can ask for the same one at the next visit.',
          'A photo of the cut goes well with the number.',
        ],
        [
          'A guard number is a starting point, and the barber may adjust the length by hand.',
          'Say how short you want the sides at the bottom, and where the length should start to grow.',
          'Check the sides in the mirror before the work is finished.',
        ],
        [
          'A guard number is a size on the comb attachment, and each size leaves a different amount of hair.',
          'Low numbers leave very little, and high numbers leave more.',
          'If a number is on your mind, say it, and add a plain description to go with it.',
        ],
        [
          'A guard number names how short the hair will be, and it is most useful for the sides and the back.',
          'The top is often described in plain words instead.',
          'Say a number for the sides if you know one, and describe the top in your own words.',
        ],
        [
          'A guard number stands for a set length, and the same number can look different on thick and fine hair.',
          'That is why a photo and a plain description help.',
          'Say the number, then say what you want it to look like.',
        ],
        [
          'A guard number names the length the guard leaves, so a higher number means longer hair.',
          'You do not need to memorize any of it.',
          'After a cut you like, ask which guard went on the sides and the back, and save the numbers in your phone.',
        ],
      ],
    },
    {
      q: 'Do you need to know barber words to ask for a haircut?',
      variants: [
        [
          'No, plain words and a photo are enough to ask for a haircut.',
          'Say how short you want the sides, the back and the top.',
          'Ask your barber to name the cut, and learn the word for next time.',
        ],
        [
          'No, a barber will understand a clear description of what you want.',
          'Point at the part of a photo you like, and say what you would change.',
          'Barber words are a bonus, because they make the details quicker to say.',
        ],
        [
          'Not at all, because short, medium and long cover most of a request.',
          'Add a few words for the edges, such as neckline and sideburns, and the request is clear.',
          'Ask about any word you hear and do not know.',
        ],
        [
          'No, but a handful of words makes a visit smoother.',
          'Learn the names of the parts, such as the sides, the back and the top, and describe each one.',
          'Leave the technical terms to your barber.',
        ],
        [
          'No, and you can ask for a cut without a single term.',
          'A photo and a short description do the job.',
          'If a word comes up that you do not know, ask for a plain explanation.',
        ],
        [
          'You do not need them, though a few words help you ask for the same cut again.',
          'After the visit, note the words your barber used for each part.',
          'Use those words at the next visit, and the cut stays steady.',
        ],
        [
          'No, because a calm chat covers what a list of terms would.',
          'Start with the cut you want in a photo, and say how it should be styled.',
          'Let your barber supply the names as the work goes on.',
        ],
        [
          'No, though guessing a word can lead to the wrong cut.',
          'Describe the shape in plain terms when you are not sure of a word.',
          'Check the shape in the mirror before the cutting starts.',
        ],
        [
          'No, a clear picture in words works as well as a technical term.',
          'Say where the hair should be short, where it should be long, and how smooth the change should look.',
          'Your barber turns that into the right cut.',
        ],
        [
          'No, and a few words you already know can do the job.',
          'Short, long, a little off and the same as a photo all work.',
          'Learn extra words slowly, and only if you enjoy it.',
        ],
        [
          'No, though a few words make you feel more at ease in the chair.',
          'Start with fade, taper and line-up, since those names are easy to remember.',
          'Learn what each one means, and the remaining words can wait.',
        ],
        [
          'No, you can ask for a cut by saying what you want to see in the mirror.',
          'Describe the sides, the top and the edges in plain terms, and your barber will do the translating.',
          'Ask for the word afterwards, if you are curious.',
        ],
      ],
    },
    {
      q: 'What does a blend mean in a haircut?',
      variants: [
        [
          'A blend is the smooth change in length from one part of a cut to the next.',
          'It is what keeps the sides from looking like a step down to the top.',
          'Ask your barber to blend the sides into the top if you want a soft change.',
        ],
        [
          'A blend is how two lengths meet, so there is no hard line between them.',
          'You can ask for a soft blend or a short, sharp one.',
          'Show a photo to make clear how gentle the change should be.',
        ],
        [
          'A blend joins the short hair on the sides to the longer hair on top.',
          'The word matters most in fades and tapers, where the change in length is the whole point.',
          'Say how far up the sides the blend should go.',
        ],
        [
          'A blend is the part of a cut that makes two lengths look like one shape.',
          'If you can see a line between the sides and the top, the blend needs more work.',
          'Ask your barber to check it in the mirror before the cut is finished.',
        ],
        [
          'A blend means the length changes gradually instead of in one jump.',
          'Say whether you want a long, slow change or a quick one.',
          'A photo of the shape you like shows it clearly.',
        ],
        [
          'A blend is the smooth link between the sides and the top of a cut.',
          'Ask for a bit more blending if the cut feels uneven as it grows out.',
          'Mention it at the next visit, and the barber can adjust it.',
        ],
        [
          'A blend is a gentle slope in length, and it matters in any cut with short sides.',
          'Say how short the bottom of the sides should be, and where the blend should end.',
          'Check the sides from the front and the back at the end.',
        ],
        [
          'A blend is the way a barber links one length to another so the join does not show.',
          'Tell your barber whether you want the join to stay low or to climb higher.',
          'Ask for a change at any point if the shape is not what you pictured.',
        ],
        [
          'A blend is where two lengths meet, and a good one is hard to spot because there is no visible line.',
          'Ask for a smooth blend if you want the cut to look natural.',
          'Say where you would like it to start and end.',
        ],
        [
          'A blend is the transition between a short part and a longer part of the hair.',
          'In a fade it covers a long stretch, and in a classic short back and sides it covers a small one.',
          'Tell your barber how gradual you want it.',
        ],
        [
          'In a haircut, a blend is the part that makes the change in length look smooth rather than abrupt.',
          'Without it, short sides sit next to a long top with a visible step.',
          'Ask your barber to blend if you want a softer look.',
        ],
        [
          'A blend is how the length moves from one area to another, and you can ask for it tighter or looser.',
          'Tighter means a quick change, and looser means a slow one.',
          'Pick the one that suits the shape in a photo.',
        ],
      ],
    },
  ],
};

export default def;
