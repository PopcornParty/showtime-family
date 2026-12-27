import type {Question} from "./types";
type C=[string,string,string,string[],string,string];
type N=[string,string,number,number,string,string];
type B=[string,string,string,string,string,string,string];
type P=[string,string,string[]];
type M=[string,string,string,string[],string[]];
const c=(r:C):Question=>({id:r[0],roundId:"big-quiz",category:r[1],prompt:r[2],type:"choice",options:r[3],answer:r[4],explanation:r[5],timeLimit:20});
const n=(r:N):Question=>({id:r[0],roundId:"closest-wins",category:"ESTIMATION",prompt:r[1],type:"number",answer:r[2],sliderMax:r[3],unit:r[4],explanation:r[5],timeLimit:25});
const b=(r:B):Question=>({id:r[0],roundId:"higher-lower",category:r[1],prompt:r[2],type:"binary",options:[r[3],r[4]],answer:r[5],explanation:r[6],timeLimit:20});
const p=(r:P):Question=>({id:r[0],roundId:"prediction-room",category:"HERD MENTALITY",prompt:r[1],type:"prediction",options:r[2],answer:"",explanation:"The most popular answer wins. Try to think like the majority!",timeLimit:25});
const m=(r:M):Question=>({id:r[0],roundId:"mystery-box",category:"MYSTERY",prompt:r[1],type:"mystery",answer:r[2],clues:r[3],answerVariants:r[4],explanation:"The clues point to "+r[2]+".",timeLimit:45});
const f=(r:C):Question=>({id:r[0],roundId:"final-showdown",category:r[1],prompt:r[2],type:"confidence",options:r[3],answer:r[4],explanation:r[5],timeLimit:25});
export const EXTRA_QUESTIONS:Question[]=[
...([
["z001","FOOD","Which fruit is known for having its seeds on the outside?",["Strawberry","Raspberry","Blueberry","Grape"],"Strawberry","The tiny yellow dots on a strawberry are individual fruits, each containing a seed."],
["z002","ANIMALS","What is a baby goat called?",["Kid","Calf","Foal","Cub"],"Kid","A young goat is called a kid."],
["z003","SPORT","In tennis, what word means a score of zero?",["Love","Nil","Blank","Duck"],"Love","Tennis uses the word love for a score of zero."],
["z004","LANGUAGE","What is the dot over a lowercase i or j called?",["A tittle","A fleck","A pointlet","A marker"],"A tittle","The small dot above i or j is called a tittle."],
["z005","FOOD","Which of these is botanically a berry?",["Banana","Strawberry","Raspberry","Blackberry"],"Banana","Botanically, bananas are berries; strawberries and raspberries are not true berries."],
["z006","GEOGRAPHY","Which country is famously shaped like a boot?",["Italy","Greece","Portugal","Croatia"],"Italy","The Italian peninsula is famously described as boot-shaped."],
["z007","FOOD","What is the main ingredient in traditional hummus?",["Chickpeas","Lentils","Peas","Butter beans"],"Chickpeas","Traditional hummus is made mainly from chickpeas and tahini."],
["z008","GAMES","In chess, which piece can jump over other pieces?",["Knight","Bishop","Rook","Queen"],"Knight","The knight is the only chess piece that can jump over intervening pieces."],
["z009","NATURE","What is the transformation from caterpillar to butterfly called?",["Metamorphosis","Pollination","Migration","Hibernation"],"Metamorphosis","Metamorphosis is the transformation from caterpillar to adult butterfly."],
["z010","MUSIC","How many different notes are in a standard major scale before the octave?",["7","5","8","12"],"7","A major scale has seven different notes before the octave repeats."],
["z011","SCIENCE","What is the hardest naturally occurring mineral on the Mohs scale?",["Diamond","Quartz","Topaz","Gypsum"],"Diamond","Diamond is the hardest naturally occurring mineral on the Mohs scale."],
["z012","FOOD","What is tofu traditionally made from?",["Soybeans","Rice","Oats","Potatoes"],"Soybeans","Tofu is made by coagulating soy milk and pressing the curds."],
["z013","ANIMALS","What is a baby swan called?",["Cygnet","Chick","Duckling","Gosling"],"Cygnet","A young swan is called a cygnet."],
["z014","BOOKS","Who wrote Matilda?",["Roald Dahl","J. R. R. Tolkien","C. S. Lewis","Michael Morpurgo"],"Roald Dahl","Matilda was written by Roald Dahl."],
["z015","FILM","What is the name of the kingdom in Frozen?",["Arendelle","Corona","Genovia","Narnia"],"Arendelle","Frozen is set in the fictional kingdom of Arendelle."],
["z016","SCIENCE","Which part of a plant usually absorbs water from soil?",["Roots","Petals","Leaves","Fruit"],"Roots","Roots absorb water and minerals from the soil."],
["z017","SPORT","How many points is a basketball free throw worth?",["1","2","3","4"],"1","A successful free throw is worth one point."],
["z018","TECHNOLOGY","What does USB stand for?",["Universal Serial Bus","United System Board","User Service Bridge","Universal Signal Base"],"Universal Serial Bus","USB stands for Universal Serial Bus."],
["z019","NATURE","Which animal is the only mammal capable of powered flight?",["Bat","Flying squirrel","Sugar glider","Lemur"],"Bat","Bats are the only mammals capable of powered, sustained flight."],
["z020","FOOD","Which herb gives classic Genoese pesto its green colour?",["Basil","Mint","Parsley","Dill"],"Basil","Classic pesto alla genovese is made with basil."],
["z021","HISTORY","What ship carried Charles Darwin on his famous voyage?",["HMS Beagle","HMS Victory","Endeavour","Golden Hind"],"HMS Beagle","Darwin travelled aboard HMS Beagle on its second survey voyage."],
["z022","ANIMALS","Which animal has fingerprints that can resemble human fingerprints?",["Koala","Panda","Otter","Meerkat"],"Koala","Koala fingerprints can look surprisingly similar to human fingerprints."],
["z023","GAMES","Which board game features Colonel Mustard and Miss Scarlet?",["Cluedo","Monopoly","Risk","Scrabble"],"Cluedo","Colonel Mustard and Miss Scarlet are characters in Cluedo."],
["z024","GEOGRAPHY","Which city is famous for canals and gondolas?",["Venice","Prague","Vienna","Lisbon"],"Venice","Venice is built across a lagoon and is famous for its canals."],
["z025","ART","What do you call a painting made on wet plaster?",["Fresco","Mosaic","Etching","Collage"],"Fresco","A fresco is painted onto freshly laid, wet plaster."]
] as C[]).map(c),
...([
["z026","About how many teeth does a typical adult dog have?",42,80,"teeth","Adult dogs usually have 42 permanent teeth."],
["z027","How many squares are on a standard Scrabble board?",225,400,"squares","A standard Scrabble board is 15 squares by 15 squares."],
["z028","How many minutes are in a full week?",10080,20000,"minutes","Seven days contain 10,080 minutes."],
["z029","How many players are on court for one indoor volleyball team?",6,20,"players","Indoor volleyball teams have six players on court."],
["z030","How many stripes are on the flag of the United States?",13,30,"stripes","The flag has thirteen stripes representing the original colonies."],
["z031","How many sides does a standard UK 50p coin have?",7,20,"sides","The 50p coin has seven sides."],
["z032","How many cards are in a standard tarot deck?",78,150,"cards","A standard tarot deck has 78 cards."],
["z033","How many holes make up a typical full golf round?",18,36,"holes","A standard round of golf consists of 18 holes."],
["z034","How many pieces does each player start with in chess?",16,40,"pieces","Each side starts with 16 pieces."],
["z035","How many dots are there altogether on a standard six-sided die?",21,60,"dots","The faces show one through six, which add up to 21."],
["z036","How many players are on court for one basketball team?",5,15,"players","Basketball teams have five players on court."],
["z037","How many squares are on a standard noughts-and-crosses grid?",9,30,"squares","A three-by-three grid contains nine squares."],
["z038","How many legs do three spiders have altogether?",24,60,"legs","Each spider has eight legs, so three have 24."],
["z039","How many months have 31 days?",7,12,"months","January, March, May, July, August, October and December have 31 days."],
["z040","How many points are needed to win a standard table-tennis game?",11,30,"points","A standard table-tennis game is played to 11, with a two-point lead required."],
["z041","How many players are on court for one handball team?",7,20,"players","Indoor handball teams have seven players on court, including the goalkeeper."],
["z042","How many players are on the pitch for one rugby union team?",15,30,"players","A rugby union team has 15 players on the field."],
["z043","How many letters are in the English alphabet?",26,60,"letters","The modern English alphabet has 26 letters."],
["z044","How many colours appear in the traditional rainbow list?",7,15,"colours","The traditional list names red, orange, yellow, green, blue, indigo and violet."],
["z045","How many squares are on a 12 by 12 grid?",144,300,"squares","Twelve multiplied by twelve is 144."]
] as N[]).map(n),
...([
["z046","ANIMALS","Which is generally faster over a short sprint?","Cheetah","Horse","Cheetah","Cheetahs are the fastest land animals over short distances."],
["z047","GEOGRAPHY","Which country has the larger population?","Canada","Australia","Canada","Canada has a larger population than Australia."],
["z048","FOOD","Which is usually sweeter when ripe?","Mango","Avocado","Mango","Ripe mango flesh is sweet, while avocado is usually savoury and mild."],
["z049","SPORT","Which covers a greater distance: a half marathon or a 10K?","Half marathon","10K","Half marathon","A half marathon is about 21.1 km, compared with 10 km."],
["z050","NATURE","Which animal generally lives longer?","African elephant","House mouse","African elephant","Elephants can live for many decades; house mice usually live much shorter lives."],
["z051","GEOGRAPHY","Which country is larger by land area?","Argentina","Metropolitan France","Argentina","Argentina is much larger by land area than metropolitan France."],
["z052","SCIENCE","Which travels faster through air?","Sound","Light","Light","Light travels vastly faster than sound."],
["z053","NATURE","How many legs does a crab have compared with a spider?","Crab","Spider","Crab","A crab has ten legs, while a spider has eight."],
["z054","GEOGRAPHY","Which lies farther north on a map?","Edinburgh","London","Edinburgh","Edinburgh is considerably farther north than London."],
["z055","GAMES","Which chess piece moves diagonally any number of clear squares?","Bishop","Rook","Bishop","The bishop moves diagonally; the rook moves horizontally and vertically."],
["z056","MUSIC","Which instrument usually has more strings?","Harp","Violin","Harp","Concert harps have many strings, while a violin has four."],
["z057","NATURE","Which is generally heavier?","Blue whale","African elephant","Blue whale","The blue whale is the largest animal known to have lived."],
["z058","FOOD","Which is usually hotter in chilli heat?","Jalapeño","Bell pepper","Jalapeño","Jalapeños contain capsaicin; bell peppers are not hot."],
["z059","SCIENCE","Which is denser at room temperature?","Water","Air","Water","Liquid water is far denser than air."],
["z060","ANIMALS","Which animal has the longer pregnancy?","Elephant","Dog","Elephant","Elephant pregnancies last around 22 months; dog pregnancies last about two months."],
["z061","GEOGRAPHY","Which is closer to the equator?","Singapore","Reykjavík","Singapore","Singapore is close to the equator; Reykjavík is far north."],
["z062","FOOD","Which one is made up of a greater percentage of water?","Cucumber","Banana","Cucumber","Cucumber is roughly 95% water, while bananas contain less."],
["z063","SPORT","Which race covers a longer distance?","A marathon","A half marathon","A marathon","A marathon is about 42.2 km; a half marathon is about 21.1 km."],
["z064","ANIMALS","Which has more legs: a centipede or a crab?","Centipede","Crab","Centipede","A centipede has many pairs of legs; a crab has ten."],
["z065","GEOGRAPHY","Which is farther west?","Bristol","Norwich","Bristol","Bristol is farther west than Norwich."]
] as B[]).map(b),
...([
["z066","Which would be the most chaotic thing to find in your fridge?",["A single shoe","A live penguin","A birthday cake for a stranger","A bowl of spaghetti"]],
["z067","What is the most suspicious thing someone can say?",["Trust me","I can explain","Don't look in that bag","This is totally normal"]],
["z068","Which job would be funniest if a dog did it?",["Headteacher","News presenter","Dentist","Air traffic controller"]],
["z069","What is the best thing to find in your pocket?",["A forgotten £10 note","A sweet","A tiny treasure map","The TV remote"]],
["z070","Which animal would be the worst roommate?",["Goose","Skunk","Monkey","Crocodile"]],
["z071","What is the most likely reason someone is late?",["Could not find their shoes","Lost track of time","Stopped for a snack","Blamed traffic"]],
["z072","Which superpower would be least useful?",["Turn invisible only while sneezing","Talk to traffic cones","Teleport one sock at a time","Fly at walking speed"]],
["z073","What would make the worst name for a luxury hotel?",["Damp Carpet Palace","The Slightly Wobbly Inn","Budget Volcano","The Suspicious Pillow"]],
["z074","Which food would be funniest to use as a phone?",["A baguette","A watermelon","A baked potato","A giant cheese wheel"]],
["z075","What is the most dramatic way to enter a room?",["Slow-motion walk","Trip over nothing","Arrive on a tiny scooter","Announce “I have returned”"]],
["z076","Which fictional vehicle would you most want for a road trip?",["The Batmobile","The Mystery Machine","Lightning McQueen","The TARDIS"]],
["z077","What would be the worst thing to hear from your sat-nav?",["Good luck","I have made a mistake","We are being followed","You drive now"]],
["z078","What is the best excuse for eating the last biscuit?",["It was lonely","I was checking it was safe","It looked at me","I thought it was a sample"]],
["z079","Which household object would make the best secret agent?",["Vacuum cleaner","Toaster","Lamp","Washing machine"]],
["z080","What would be the funniest thing to put on a school timetable?",["Nap practice","Advanced sandwich studies","Competitive staring","Sock matching"]],
["z081","Which would be the worst accidental group-chat message?",["A voice note of you singing","A photo of your lunch","A message saying “they are all here”","A 45-minute recording of silence"]],
["z082","What would a pigeon probably complain about?",["Not enough chips","Too many statues","People walking slowly","The price of breadcrumbs"]],
["z083","Which item would be most useful on a deserted island?",["A working phone with no signal","A lifetime supply of socks","A huge inflatable duck","A very polite butler"]],
["z084","What is the most suspicious thing to see in a garden?",["A perfectly straight line of ducks","A tiny door in a tree","A single traffic cone","A potato wearing sunglasses"]],
["z085","Which would make the worst school mascot?",["A confused potato","A grumpy turnip","A giant wet sock","A sleepy snail"]],
["z086","Which animal would win a dance competition?",["Flamingo","Crab","Penguin","Lemur"]],
["z087","What would be the worst prize on a game show?",["A slightly used sponge","A box of air","A coupon for one shoe","A framed photo of the host"]],
["z088","What is the best sound effect for someone entering a room?",["Dramatic orchestra","Boing","Game-show buzzer","Tiny trumpet"]],
["z089","Which thing would be hardest to explain to an alien?",["A self-checkout machine","Why we queue","A family group chat","The rules of cricket"]],
["z090","What would a cat probably think about humans?",["They are unpaid staff","They are strange tall cats","They need more naps","They should open the door again"]]
] as P[]).map(p),
...([
["z091","What piece of furniture fits these clues?","A wardrobe",["I can be tall and stand in a bedroom.","I have doors but I am not a building.","People hang clothes inside me."],["wardrobes","the wardrobe"]],
["z092","What kitchen item fits these clues?","A colander",["I have lots of small holes.","I am used near a sink.","I help separate water from pasta or vegetables."],["the colander","colanders"]],
["z093","What tool helps you observe faraway objects?","A telescope",["I help you see things that are far away.","I often have a long tube.","People use me to observe distant objects."],["telescopes"]],
["z094","What food fits these clues?","A pineapple",["I have a spiky crown.","My outside is rough and patterned.","My inside is sweet and yellow."],["pineapples"]],
["z095","Which clothing fastener has interlocking teeth?","A zip",["I join two edges together.","I have small teeth.","You pull a slider to open or close me."],["zipper","zip fastener","zips"]],
["z096","Which roadside signal controls traffic?","A traffic light",["I help people travel safely.","I usually have three coloured signals.","Red means stop and green means go."],["traffic lights"]],
["z097","What animal fits these clues?","An octopus",["I live in the sea.","I have eight arms.","I can squeeze through surprisingly small gaps."],["octopus","octopuses","octopi"]],
["z098","What flying toy can return to its thrower?","A boomerang",["I am often curved.","I am thrown through the air.","Some designs can return to the person who threw them."],["boomerangs"]],
["z099","What instrument measures temperature?","A thermometer",["I can be digital or contain liquid.","I give a reading using numbers.","I measure how hot or cold something is."],["thermometers"]],
["z100","What kitchen tool fits these clues?","A whisk",["I have a handle and loops of wire.","I move quickly through a bowl.","I help mix air into eggs or cream."],["whisks"]],
["z101","Which security device can lock a gate or box?","A padlock",["I am portable.","I often have a metal loop.","I secure something and open with a key or code."],["padlocks"]],
["z102","What natural feature fits these clues?","A waterfall",["I am made of moving water.","I can be very loud.","A river drops over a steep edge to create me."],["waterfalls"]],
["z103","What object can attract certain metals?","A magnet",["I can attract certain metals.","I have a north and south pole.","I can make paper clips stick without glue."],["magnets"]],
["z104","Which springy surface lets people bounce?","A trampoline",["I am found in gardens and sports centres.","I have a springy surface.","People bounce up and down on me."],["trampolines"]],
["z105","What device captures a voice for a sound system?","A microphone",["I can be handheld or attached to a stand.","I connect to sound equipment.","I capture a person's voice."],["microphones"]],
["z106","What wheeled container carries clothes on a trip?","A suitcase",["I usually have a handle and wheels.","I carry clothes and belongings.","People take me on holiday or business trips."],["suitcases"]],
["z107","Which string toy travels up and down?","A yo-yo",["I am attached to a string.","I travel up and down.","A skilled person can make me sleep at the end of the string."],["yoyo","yo yos"]],
["z108","What natural object fits these clues?","A pine cone",["I can be found beneath certain trees.","I have overlapping scales.","I contain or protect seeds."],["pinecones"]],
["z109","Which safety device helps put out a fire?","A fire extinguisher",["I am often mounted on a wall.","I come in different types for different fires.","I am used to help put out a fire."],["fire extinguishers"]],
["z110","Which desk tool fastens sheets of paper together?","A stapler",["I usually sit on a desk.","I join several sheets of paper together.","You press down to push a small metal fastener through paper."],["staplers","the stapler"]]
] as M[]).map(m),
...([
["z111","FILM","Which film features the song “Let It Go”?",["Moana","Frozen","Encanto","Tangled"],"Frozen","“Let It Go” is from Disney's Frozen."],
["z112","SCIENCE","What is the centre of an atom called?",["Nucleus","Cell","Core shell","Electron"],"Nucleus","An atom has a nucleus containing protons and usually neutrons."],
["z113","GEOGRAPHY","What is the capital of Canada?",["Toronto","Ottawa","Vancouver","Montreal"],"Ottawa","Ottawa is the capital city of Canada."],
["z114","HISTORY","Which ancient civilisation is associated with the Colosseum?",["Roman","Mayan","Persian","Viking"],"Roman","The Colosseum was built in ancient Rome."],
["z115","SPORT","In which sport would you perform a slam dunk?",["Basketball","Netball","Volleyball","Handball"],"Basketball","A slam dunk is a basketball shot scored directly through the hoop."],
["z116","FOOD","Which country is most associated with paella?",["Spain","Mexico","Greece","Japan"],"Spain","Paella originated in the Valencia region of Spain."],
["z117","NATURE","What is a scientist who studies fossils called?",["Palaeontologist","Astronomer","Botanist","Meteorologist"],"Palaeontologist","Palaeontologists study ancient life through fossils."],
["z118","MUSIC","Which family of instruments does a trumpet belong to?",["Brass","Woodwind","Strings","Percussion"],"Brass","The trumpet is a brass instrument."],
["z119","LANGUAGE","Which word is an adjective?",["Bright","Quickly","Run","Happily"],"Bright","Bright describes a noun, so it is an adjective."],
["z120","GAMES","What is the highest possible score with three darts in one turn?",["180","120","150","200"],"180","Three treble 20s score 180, the maximum in one visit."],
["z121","SCIENCE","Which blood cells help the body fight infections?",["White blood cells","Red blood cells","Platelets","Plasma only"],"White blood cells","White blood cells are an important part of the immune system."],
["z122","GEOGRAPHY","Which ocean lies between Africa and Australia?",["Indian Ocean","Atlantic Ocean","Arctic Ocean","Southern Ocean"],"Indian Ocean","The Indian Ocean lies between eastern Africa, southern Asia and Australia."],
["z123","FILM","Which character in Frozen is the cheerful snowman?",["Olaf","Sven","Kristoff","Hans"],"Olaf","Olaf is the friendly snowman in Frozen."],
["z124","HISTORY","Which wall divided a German city during the Cold War?",["Berlin Wall","Hadrian's Wall","Great Wall","Western Wall"],"Berlin Wall","The Berlin Wall divided East and West Berlin from 1961 to 1989."],
["z125","SCIENCE","What force pulls objects towards Earth?",["Gravity","Friction","Magnetism","Buoyancy"],"Gravity","Gravity attracts objects with mass towards one another."],
["z126","SPORT","How many rings are on the Olympic symbol?",["5","4","6","7"],"5","The Olympic symbol has five interlocking rings."],
["z127","ART","Who created the Mona Lisa?",["Leonardo da Vinci","Vincent van Gogh","Claude Monet","Pablo Picasso"],"Leonardo da Vinci","Leonardo da Vinci painted the Mona Lisa during the Renaissance."],
["z128","FOOD","Which ingredient helps baker's yeast make bread dough rise?",["Carbon dioxide gas","Oxygen only","Salt crystals","Vinegar"],"Carbon dioxide gas","Yeast produces carbon dioxide, which forms bubbles in dough."],
["z129","GENERAL KNOWLEDGE","What is a word that reads the same forwards and backwards called?",["Palindrome","Anagram","Acronym","Synonym"],"Palindrome","“Level” and “radar” are examples of palindromes."],
["z130","ANIMALS","What is the largest species of penguin?",["Emperor penguin","King penguin","Adélie penguin","Little penguin"],"Emperor penguin","The emperor penguin is the tallest and heaviest living penguin species."]
] as C[]).map(f),

...([
["z131","SCIENCE","Which part of a plant carries water from its roots to its leaves?",["Stem","Petal","Seed","Fruit"],"Stem","The stem transports water and dissolved minerals from the roots through the plant."],
["z132","FOOD","Which grain is traditionally used to make risotto?",["Rice","Wheat","Oats","Barley"],"Rice","Risotto is made with short-grain rice, often arborio."],
["z133","FILM","Which film features a young boy who finds a golden ticket to a chocolate factory?",["Charlie and the Chocolate Factory","Matilda","Paddington","The BFG"],"Charlie and the Chocolate Factory","Charlie finds one of the golden tickets that allows him to visit Willy Wonka’s factory."]
] as C[]).map(c),
...([
["z134","How many square faces does a standard cube have?",6,10,"faces","A cube has six square faces."],
["z135","How many seconds are there in five minutes?",300,600,"seconds","Five minutes is 5 × 60 seconds."],
["z136","How many degrees are in a right angle?",90,360,"degrees","A right angle measures 90 degrees."]
] as N[]).map(n),
...([
["z137","GEOGRAPHY","Which city is farther east?","Tokyo","Seoul","Tokyo","Tokyo lies east of Seoul."],
["z138","ANIMALS","Between a polar bear and a red fox, which weighs more?","Polar bear","Red fox","Polar bear","Adult polar bears are far heavier than red foxes."],
["z139","SPORT","Which sport uses a shuttlecock?","Badminton","Tennis","Badminton","Badminton is played with a shuttlecock; tennis uses a ball."]
] as B[]).map(b),
...([
["z140","Which attraction would most people queue for first at a theme park?",["A huge roller coaster","A log flume","A dark ride","A giant observation wheel"]],
["z141","Which household item is most likely to go missing?",["TV remote","Pen","Phone charger","Scissors"]],
["z142","Which is the best thing to find in a packed lunch?",["A surprise treat","A handwritten note","Extra snacks","A favourite sandwich"]]
] as P[]).map(p),
...([
["z143","What object fits these clues?","A snow globe",["I am often kept as a souvenir.","I contain a tiny scene inside a clear dome.","When shaken, white flakes swirl around."],["snow globes"]],
["z144","What small office object fits these clues?","A paperclip",["I am usually made of bent wire.","I can hold several sheets together temporarily.","I do not need glue or staples."],["paper clips"]],
["z145","What outdoor timekeeping object fits these clues?","A sundial",["I usually need sunlight to work.","A shadow moves across marked lines.","I can show the time without batteries."],["sundials"]]
] as M[]).map(m),
...([
["z146","MUSIC","Which instrument is played by blowing air through a reed?",["Clarinet","Trumpet","Violin","Drum kit"],"Clarinet","A clarinet is a single-reed woodwind instrument."],
["z147","GEOGRAPHY","Which country is home to the city of Porto?",["Portugal","Spain","Italy","France"],"Portugal","Porto is a major city in northern Portugal."],
["z148","NATURE","Which process lets plants use sunlight to make sugars?",["Photosynthesis","Respiration","Fermentation","Evaporation"],"Photosynthesis","Photosynthesis uses light energy to make sugars from carbon dioxide and water."]
] as C[]).map(f)

];
