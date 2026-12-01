// V2 guide topic `hair-types`: straight, wavy, curly and coily hair and what each means for a cut.
import type { GuideDefV2 } from '../guideLibraryV2.js';

const def: GuideDefV2 = {
  allow: [],
  titles: [
    'Hair types explained',
    'Straight, wavy, curly and coily hair',
    'What your hair type means for a cut',
    'Know your hair type before you sit down',
    'Choosing a cut for your hair type in {place}',
    'A plain guide to the four hair types',
  ],
  blurbs: [
    'Read short descriptions of straight, wavy, curly and coily hair.',
    'Learn what your hair type means when you ask for a cut.',
    'See how straight, wavy, curly and coily hair each behave in the chair.',
    'Read how to describe your hair to a barber in {place}.',
    'Once you know your hair type, plan the trip to {shop} in {place}.',
    'Check which hair type sounds like yours and what to ask for.',
  ],
  descriptions: [
    'A plain guide to straight, wavy, curly and coily hair, and what each one means when you ask for a cut.',
    'Learn how to describe your hair type to a barber, and which questions to ask before the first cut.',
    'Read how straight, wavy, curly and coily hair each sit, move and grow out, with ideas for what to say in the chair.',
    'Once you know which type is yours, plan the trip to {shop} in {place}.',
    'Hair type shapes how a cut falls. Read what to tell your barber about straight, wavy, curly or coily hair.',
    'Find your hair type, learn the words for it and plan a cut that works with it in {place}.',
  ],
  blocks: {
    intro: {
      variants: [
        [
          'Hair comes in four broad types: straight, wavy, curly and coily.',
          'Most people sit somewhere between two of them, and that is completely normal.',
          'The type matters because it changes how a cut falls, how short the hair can go and how it looks as it grows out.',
          'Knowing which one sounds like yours makes it much easier to ask for what you want.',
        ],
        [
          'Two people can ask for the same cut and end up with different results.',
          'Hair type is usually behind the difference.',
          'Straight hair hangs down, wavy hair bends, curly hair springs into loops and coily hair forms tight coils.',
        ],
        [
          'Before you pick a style from a photo, look at the hair in the picture.',
          'If it is a different type from yours, the cut may sit differently on your head.',
          'Read the short descriptions below, then bring a photo of hair that looks like yours.',
        ],
        [
          'A barber will usually ask about your hair type, so it helps if you can say it too.',
          'Say whether the hair lies flat, bends, curls or coils, and whether that changes when it is wet or dry.',
          'That one detail guides the length, the tools and the shape.',
        ],
        [
          'Think of hair type as the starting point for every cut.',
          'It sets how much the hair shrinks up when dry, how well it holds a line and how long it takes to look different after a visit.',
          'The sections below describe each type in plain words, so you can find yours.',
        ],
        [
          'You do not need to know the technical names to get a good cut.',
          'You only need to say what your hair does when you leave it alone.',
          'If you want a quick way to put it, start with straight, wavy, curly or coily and add a few details.',
        ],
        [
          'Hair type is the first thing worth knowing before you pick a cut.',
          'Straight, wavy, curly and coily hair each take a haircut in their own way, so the same photo can give four different results.',
          'A short think about your hair saves a lot of guessing later.',
        ],
        [
          'If you have ever wondered why a style looks sharp on a friend and strange on you, hair type is often part of the answer.',
          'Each type bends, lifts and settles in its own way once the length is cut.',
          'Learning four plain words for them gives you a way to ask for what you want.',
        ],
        [
          'There are four plain words for hair: straight, wavy, curly and coily.',
          'Together they cover how hair leaves the head, from a flat fall to a tight spring.',
          'You can use them at the chair, and a barber will fill in the finer details.',
        ],
        [
          'Length and type work as a pair.',
          'The same hair can lie flat at one length and curl at another, so your answer can shift when you change the cut.',
          'Say what your hair does now, and ask what it will do shorter or longer.',
        ],
        [
          'Not everyone fits one box, and a barber does not expect you to.',
          'Hair can wave at the back, curl at the front and lie flat at the sides.',
          'Describe what you see in the mirror, and the chat will sort out the rest.',
        ],
        [
          'Choosing a cut begins with a good look at your hair.',
          'Notice how it falls when it is dry and left alone, and where it bends or springs.',
          'Those details matter more than any name, and they give a barber a clear place to begin.',
        ],
      ],
    },
    points: {
      h: 'The four types',
      variants: [
        [
          'Straight hair hangs without a bend, so it shows every line in a cut and tends to look flat if the length is uneven.',
          'Wavy hair has a loose bend that shows up more when it is a little longer.',
          'Curly hair forms loops or springs, and it looks shorter dry than it does wet.',
          'Coily hair forms tight coils or zigzags, and it can shrink up a lot when it dries.',
        ],
        [
          'Straight hair is the easiest to see mistakes in, because a crooked line has nowhere to hide.',
          'Wavy hair sits between straight and curly, so it can lie flat when short and bend when longer.',
          'Curly hair is usually cut dry or with the curl in mind, so the barber can see where it springs.',
          'Coily hair has a lot of natural shape, which makes it great for a clean line and crisp sides.',
        ],
        [
          'If your hair lies flat from root to end, you probably have straight hair.',
          'If it bends in loose waves, especially when it is long enough to show them, you probably have wavy hair.',
          'If it springs into loops, you have curly hair, and if it forms small tight coils, it is coily.',
          'Many people have a mix, with waves at the back and curls on top, and a barber will usually spot that.',
        ],
        [
          'Short hair hides the type, so a buzz cut or a fade can look much the same on everyone.',
          'The difference shows when you leave the length on top.',
          'Straight hair falls, wavy hair lifts into a soft bend, curly hair bounces and coily hair stands up.',
          'Tell your barber how you want the top to behave, and ask how the hair will fall at that length.',
        ],
        [
          'Wet hair can fool you, because it hangs lower and straighter than it will when it dries.',
          'Curly and coily hair shrink the most, so a length that looks long wet can look short dry.',
          'Straight hair changes the least between wet and dry.',
          'Wavy hair falls in between, so ask your barber to check the length with the hair dry.',
        ],
        [
          'Each type has strengths a barber can use.',
          'Straight hair holds a clean line, and wavy hair gives a relaxed, natural shape.',
          'Curly hair gives body and movement on top, and coily hair holds a tight crop and clear edges.',
          'Pick the cut that suits what your hair already does, rather than a cut that fights it.',
        ],
      ],
      pool: [
        'Straight hair hangs without a bend and shows every line in a cut.',
        'Wavy hair has a loose bend that shows up more at a longer length.',
        'Curly hair forms loops or springs and looks shorter dry than wet.',
        'Coily hair forms tight coils and shrinks up a lot during drying.',
        'Say whether your hair lies flat, bends, curls or coils when left alone.',
        'Ask your barber to check the length with the hair dry.',
        'Wet hair hangs lower and straighter than dry hair does.',
        'Many heads have a mix, with waves at the back and curls on top.',
        'Very short hair hides the difference between types.',
        'Describe your hair as it looks on a normal morning, not only when it is styled.',
        'Ask how a cut will look as the hair grows out.',
        'Pick a cut that works with the way your hair already moves.',
        'A photo of hair that looks like yours is more useful than a photo of a cut alone.',
        'Mention any spot where the hair bends or springs in a different way from other areas.',
        'Straight hair holds a crisp line, so a sharp outline is easy to see.',
        'Curly hair gives body and movement on top when the length is left on.',
        'Ask your barber what a longer length will do to the bend of your hair.',
      ],
    },
    local: {
      h: 'Plan the visit',
      variants: [
        [
          'Browse the {link:services} page before you choose a cut.',
          'Allow a few minutes at the start of the visit to talk about your hair.',
          'Say how it behaves wet and how it behaves dry.',
        ],
        [
          'Look for {shop} at {address}.',
          'Bring a photo of hair that looks like yours.',
          'Say the type you think you have, and let your barber add to it.',
        ],
        [
          'Use {phone} if you want to ask a question about your hair before you come.',
          'Plan to describe how it looks wet and how it looks dry.',
          'Check the {link:hours} page to choose a time that is not rushed.',
        ],
        [
          'The {link:location} page shows the way to {shop}.',
          'Tell the barber what you do with your hair on a normal morning.',
          'That tells them more than any label.',
        ],
        [
          'The {link:contact} page lists the ways to get in touch.',
          'Send a photo or ask a question before you arrive if you are unsure about a style.',
          'A short chat at the start of the visit is useful too.',
        ],
        [
          'If you are planning a cut in {place}, choose a time from the {link:hours} page that gives you room to talk.',
          'Ask what the hair will do once it is a little longer.',
          'Take notes on what your barber says, and use them at the next visit.',
        ],
        [
          'Check the {link:hours} page, then plan the trip to {shop}.',
          'Allow time at the start of the visit to describe your hair.',
          'A photo of hair like yours makes the chat quicker.',
        ],
        [
          'Find the way to {shop}.',
          'Check the {link:hours} page, and choose a time that leaves room to talk.',
          'Decide on the length before you sit down, and say how it should look dry.',
        ],
        [
          'Read the {svc:haircut} page before you decide on a cut.',
          'Describe your hair in plain words, such as flat, bent, springy or tightly coiled.',
          'Add where on your head each kind shows up.',
        ],
        [
          'Use {phone} if you want to ask about a cut for your hair type.',
          'Say whether your hair lies flat, waves, curls or coils.',
          'Add how it behaves on a normal morning.',
        ],
        [
          'Keep the {link:location} page handy for the way back to {shop}.',
          'Take a photo of the finished cut in good light.',
          'Compare it with how the hair looks as it settles, and mention the difference at the next visit.',
        ],
        [
          'Once you know the cut you want, plan the trip to {shop} in {place}.',
          'Use {phone} if you want to ask a question about your hair first.',
          'Start the chat with how your hair behaves on a normal morning.',
          'Ask what changes when the hair is a little longer or a little shorter.',
        ],
      ],
    },
    tip: {
      h: 'Keep in mind',
      variants: [
        [
          'Your hair type is not a fixed label, and it can look different from one part of your head to another.',
          'Say what you see, and let your barber decide how to cut each part.',
          'A short chat before the clippers come out saves a lot of guessing.',
        ],
        [
          'Do not ask for a cut just because it looked good on someone else.',
          'Check that their hair is close to yours, then bring the photo.',
          'The same shape on a different type will look different.',
        ],
        [
          'If you are unsure of your type, describe what happens when you wake up.',
          'Ask yourself whether the hair lies flat, bends, curls or coils.',
          'That description is more useful than a name.',
        ],
        [
          'A good cut for your type often works with the way the hair already sits.',
          'Ask your barber what the hair wants to do, then decide how much of that you want.',
          'You can always work with the shape or against it, as long as you know which one you are choosing.',
        ],
        [
          'Hair can change over time, so what suited you a few years ago may not suit you now.',
          'Check the type again whenever you try a new length.',
          'A short chat at the start of each visit keeps things up to date.',
        ],
        [
          'Remember that hair behaves differently wet and dry.',
          'Show your barber how it looks when you style it at home.',
          'That is the version you will live with in real life.',
        ],
        [
          'Pick two words for your hair and use them in the chair, such as wavy on top and straight at the sides.',
          'Two plain words beat a long explanation.',
          'A barber can ask follow-up questions from there.',
        ],
        [
          'If a photo shows hair very different from yours, treat the cut as an idea to adapt.',
          'The length, the layers and the finish all behave differently from type to type.',
          'Ask your barber what changes for your hair.',
        ],
        [
          'Straight hair rewards a steady hand and an even line, while curls reward a shape that leaves room for the spring.',
          'Ask your barber which of the two matters more for your cut.',
          'The answer shapes the whole plan.',
        ],
        [
          'Check the cut in the mirror from the sides and the back before you leave the chair.',
          'Hair type can hide a small difference when you only look from the front.',
          'Say so politely if one side sits differently from the other.',
        ],
        [
          'Say what you like about how your hair behaves, not only what bothers you.',
          'A barber can build a cut around the strengths of your type.',
          'Working with the way the hair falls is easier than fighting it every morning.',
        ],
        [
          'Treat the first cut after a change of length as a test.',
          'Hair type shows up more as the length changes, so you learn what your hair does at each stage.',
          'Tell your barber what you noticed at the next visit.',
        ],
      ],
    },
  },
  faq: [
    {
      q: 'How do you know which hair type you have?',
      variants: [
        ['Look at your hair when it is dry and has not been styled.', 'Straight hair hangs flat, wavy hair bends in loose waves, curly hair forms loops and coily hair forms tight coils.', 'If it looks like a mix, say so.'],
        ['Look at your hair once it has settled, and before you style it.', 'Notice whether it bends, loops or coils, and how the back compares with the front.', 'Describe what you see to your barber.'],
        ['Ask your barber.', 'A barber can usually tell by looking, and will say what they see.', 'You can also compare your hair with photos of each type.'],
        ['Look at the shape of one strand when it is a little longer.', 'A straight line means straight, a gentle wave means wavy and a spring means curly.', 'A tight zigzag or small coil means coily.'],
        ['Start with how the hair acts, not what it is called.', 'Ask whether it hangs, bends, springs or coils.', 'The answer is usually enough for a barber to plan the cut.'],
        ['Look at old photos of your hair at different lengths.', 'The type often shows when the hair is a little longer.', 'Bring one of those photos to your visit.'],
        ['Pull a few strands straight and let go.', 'Hair that stays straight is straight, hair that bends into a soft wave is wavy, and hair that springs back into a loop or a coil is curly or coily.', 'Describe what you saw to your barber.'],
        ['The simplest test is to watch what the hair does as it dries without any styling.', 'Straight hair stays flat, wavy hair bends, curly hair loops and coily hair coils.', 'If the answer changes from one area to the next, mention that too.'],
      ],
    },
    {
      q: 'Does hair type change what you should ask for?',
      variants: [
        ['Yes, because it changes how a cut falls.', 'A style that looks sharp on straight hair may sit softer on wavy hair.', 'Show a photo and say what you like about it.'],
        ['Yes, because it changes the length you pick.', 'Curly and coily hair shrink as they dry, so you may want to ask for a little more length than you think.', 'Straight hair stays close to the length you see.'],
        ['Yes, because it changes how a barber handles the cut.', 'Some types are cut with the curl in mind, and others are cut wet and checked dry.', 'Ask how your barber plans to work with yours.'],
        ['Yes, because it changes how soon the shape needs a refresh.', 'Straight hair shows a crooked line quickly, while curls hide small differences for longer.', 'Ask what to look for in the mirror.'],
        ['Yes, because it changes which styles are easy to wear.', 'Pick one that works with the way your hair already moves.', 'That usually means less effort each morning.'],
        ['Yes, so say your type, even if you only guess.', 'Your barber can correct you, and that starts a useful chat.', 'Then ask how the cut will look as it grows out.'],
        ['Yes, because the same photo can look different on another type.', 'Ask for the length and the shape you want, then ask how a cut like that will sit on your hair.', 'A barber can adjust the plan from there.'],
        ['Yes, so mention your type when you describe the cut.', 'Straight hair suits crisp lines, wavy hair suits a soft shape, and curls and coils suit a rounded outline with room to spring.', 'Ask your barber which direction fits the style you picked.'],
      ],
    },
    {
      q: 'Can hair be a mix of types?',
      variants: [
        ['Yes, and it is common.', 'The front can curl while the back waves, or the sides can lie flat while the top bends.', 'Tell your barber where you see the differences.'],
        ['Many people have a mix.', 'A barber will usually look at each area and adjust the cut so the whole head works together.', 'Point out the spots that behave differently.'],
        ['It happens a lot, especially when the hair is a little longer.', 'The shape can change from one area to the next.', 'Say which part gives you trouble.'],
        ['Yes, and the mix can change as the length changes.', 'Ask your barber how a shorter or longer cut will show it.', 'That helps you decide what to keep.'],
        ['Absolutely, and it is nothing to worry about.', 'Describe the main type, then mention the exceptions.', 'Your barber will plan around them.'],
        ['Hair on one head often has more than one shape.', 'The crown, the sides and the back can each do their own thing.', 'A short check in the mirror shows it clearly.'],
        ['Yes, it is very common to have a mix.', 'The front, the crown and the back of the neck often bend in slightly different ways.', 'A quick look in the mirror shows where the hair changes.'],
        ['Yes, and a barber plans around it.', 'A cut can be shaped so the different areas sit together, even when each area bends in its own way.', 'Say which area you find hardest to manage.'],
      ],
    },
    {
      q: 'Why does hair look shorter when it dries?',
      variants: [
        ['Curls and coils spring back into shape as the water leaves, which pulls the length up.', 'Straight hair changes very little between wet and dry.', 'Ask your barber to check the length dry before the cut is finished.'],
        ['Water pulls the hair down and straight, and drying lets the hair return to its natural bend.', 'The tighter the curl, the bigger the change.', 'Plan for that when you say how long you want the hair to look.'],
        ['Each curl or coil takes up less height than a straight strand of the same length.', 'Wavy hair sits in the middle, with a smaller change.', 'Ask your barber to allow for the shrinkage when choosing the length.'],
        ['The bend or spring in the hair is stretched out while wet.', 'When the hair dries, the bend returns and the visible length drops.', 'Say what length you want to see dry, and bring a photo to show it.'],
        ['It is a normal part of waves, curls and coils.', 'A length that looks long wet can end up much shorter once dry.', 'Say how long you want the hair to look dry, and let your barber plan from there.'],
        ['Wet hair loses part of its bend, so the wet length looks longer than the dry length.', 'The change is biggest on curly and coily types.', 'Ask whether the final check happens with the hair dry.'],
        ['Mostly because wet hair hangs from its own weight.', 'As the water leaves, the hair lifts and the curl returns.', 'Straight hair barely shows the change, while curly and coily hair show it clearly.', 'Tell your barber the finished length you want when dry.'],
        ['Think of a spring that is pulled straight and then let go.', 'Curly and coily hair behave in a similar way when wet and then dry.', 'Ask your barber to cut a little longer if you are unsure, and go shorter later.'],
      ],
    },
    {
      q: 'Does hair type change how often you need a cut?',
      variants: [
        ['Yes, because the type changes how soon the shape starts to look different.', 'Straight hair shows a crooked line quickly, so a sharp outline needs a refresh sooner.', 'Curls and coils hide small differences for longer, so the rhythm can stretch.', 'Ask your barber what to look for in the mirror.'],
        ['It can, mostly through the style you pick.', 'A short, sharp cut changes more visibly than a longer, softer cut, whatever the type.', 'Look at the outline around the ears and the neck, and plan a visit when it looks soft.'],
        ['Yes, to some extent.', 'Curly and coily hair look fuller as the length grows, so the outline can change before the length seems different.', 'Ask your barber how to spot when the shape has gone.'],
        ['Not as much as the cut itself does.', 'Hair type affects how a shape grows out, but a short cut needs attention sooner than a longer one.', 'Ask your barber how your type behaves at the length you picked.'],
        ['Yes, a little, and your barber can suggest a rhythm that suits your hair.', 'Wavy hair often handles the in-between stage well, while straight hair shows a flat, uneven line sooner.', 'Judge by the mirror and not by the calendar.'],
        ['It depends on the cut more than the type, so ask about the style you picked.', 'Straight, wavy, curly and coily hair each grow out in their own way.', 'Take a photo on a good day, and compare it with the mirror later.'],
        ['Yes, since each type loses its shape in a different way.', 'Straight hair drops flat, waves lose their bend and curls lose their outline.', 'Ask your barber which sign to look for.'],
        ['It can, so go by how the hair looks and not by a fixed rhythm.', 'When the outline looks wider, longer or flatter than you like, it is time for a trim.', 'Mention your type, and ask for the rhythm that suits it.'],
      ],
    },
  ],
  svcGuides: ['haircut'],
};
export default def;
