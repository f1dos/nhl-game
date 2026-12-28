import type { NhlRosterIdentity } from "./nhl-2026-27";

// Barzal is on injured reserve and was absent from the roster feed.
export const barzal: NhlRosterIdentity = {
  id: 8478445,
  firstName: "Mathew",
  lastName: "Barzal",

  number: 13,
  position: "C",
  age: 29,
  nation: "CAN",
  birthDate: "1997-05-26",

  headshot: "https://assets.nhle.com/mugs/nhl/20262027/NYI/8478445.png",
};

/** Opening 2026/27 database adjustments keyed by NHL identity. */
const previousOpeningRatings: Record<
  number,
  { overall?: number; potential?: [number, number]; revision2?: "overall" | "potential" | "both" }
> = {
  8478048: { overall: 89 }, // Igor Shesterkin
  8478009: { overall: 89 }, // Ilya Sorokin
  8484170: { overall: 83, potential: [87, 93], revision2: "potential" }, // Jacob Fowler
  8481540: { overall: 89, potential: [90, 92] }, // Cole Caufield
  8471675: { overall: 86 }, // Sidney Crosby
  8471215: { overall: 83 }, // Evgeni Malkin
  8477986: { overall: 85 }, // Brandon Montour
  8475831: { overall: 75 }, // Philipp Grubauer
  8480843: { overall: 70, potential: [72, 74] }, // Lukas Dostal
  8486103: { potential: [83, 89] }, // Ivar Stenberg
  8482137: { overall: 70, potential: [75, 78] }, // Yaroslav Askarov
  8476883: { overall: 89 }, // Andrei Vasilevskiy
  8479318: { overall: 90 }, // Auston Matthews
  8480893: { overall: 86, potential: [87, 88] }, // Kirill Marchenko
  8475683: { overall: 75 }, // Sergei Bobrovsky
  8476932: { overall: 75 }, // Anthony Stolarz
  8478872: { overall: 73 }, // Karel Vejmelka
  8478498: { overall: 78 }, // Jake DeBrusk
  8477507: { overall: 78 }, // Nikita Zadorov
  8482511: { potential: [77, 79] }, // Mason Lohrei
  8478483: { overall: 89 }, // Mitch Marner
  8478499: { overall: 74, revision2: "overall" }, // Adin Hill
  8476460: { overall: 88 }, // Mark Scheifele
  8480014: { overall: 81 }, // Gabriel Vilardi
  8476480: { overall: 69 }, // Vladislav Namestnikov
  8482076: { overall: 65, potential: [69, 74] }, // Nico Daws
  8479345: { overall: 86 }, // Jakob Chychrun
  8477949: { overall: 87 }, // Alex Tuch
  8480313: { overall: 80 }, // Logan Thompson
  8480873: { overall: 78 }, // Rasmus Sandin
  8481030: { overall: 65, revision2: "overall" }, // Jack St. Ivany
  8480796: { overall: 75 }, // Martin Fehérváry
  8479292: { overall: 67 }, // Charlie Lindgren
  8480045: { overall: 75, potential: [76, 77] }, // Ukko-Pekka Luukkonen
  8476891: { overall: 68 }, // Matt Grzelcyk
  8482896: { overall: 65, potential: [67, 71] }, // Tyson Kozak
  8483548: { overall: 80 }, // Brandon Bussi
  8480829: { overall: 67 }, // Jesperi Kotkaniemi
  8478970: { overall: 77 }, // Jalen Chatfield
  8482100: { overall: 80, potential: [82, 86] }, // Alexander Nikishin
  8480817: { overall: 82, potential: [83, 84] }, // K'Andre Miller
  8477497: { overall: 75 }, // Sean Monahan
  8482705: { overall: 73, potential: [75, 78] }, // Cole Sillinger
  8475660: { overall: 65 }, // Cam Talbot
  8481692: { overall: 68, potential: [69, 73] }, // Dustin Wolf
  8476456: { overall: 75 }, // Jonathan Huberdeau
  8484390: { overall: 78, potential: [82, 86] }, // Roman Kantserov
  8484783: { overall: 75, potential: [81, 86] }, // Artyom Levshunov
  8470613: { overall: 70 }, // Brent Burns
  8479979: { overall: 85, potential: [86, 87] }, // Jake Oettinger
  8480027: { potential: [90, 92] }, // Jason Robertson
  8481542: { potential: [86, 87] }, // Moritz Seider
  8477934: { overall: 95 }, // Leon Draisaitl
  8482221: { overall: 70, potential: [74, 78] }, // Devon Levi
  8477953: { overall: 71 }, // Kasperi Kapanen
  8481617: { overall: 79, potential: [80, 82] }, // Vasily Podkolzin
  8477935: { overall: 80 }, // Sam Bennett
  8477932: { overall: 79 }, // Aaron Ekblad
  8477493: { overall: 89 }, // Aleksander Barkov
  8475179: { overall: 78, revision2: "overall" }, // Dmitry Kulikov
  8474593: { overall: 78 }, // Jacob Markstrom
  8478859: { overall: 71 }, // Niko Mikkola
  8475311: { overall: 67, revision2: "overall" }, // Darcy Kuemper
  8481532: { overall: 65, potential: [67, 70] }, // Alex Turcotte
  8470621: { overall: 70 }, // Corey Perry
  8478550: { overall: 89 }, // Artemi Panarin
  8478864: { overall: 94 }, // Kirill Kaprizov
  8480800: { overall: 93 }, // Quinn Hughes
  8482661: { overall: 88, potential: [89, 92], revision2: "both" }, // Jesper Wallstedt
  8481557: { potential: [89, 91], revision2: "potential" }, // Matt Boldy
  8485702: { overall: 76, potential: [79, 81] }, // Maxim Shabanov
  8481553: { overall: 73, potential: [75, 78] }, // Bobby Brink
  8483525: { overall: 72, potential: [76, 80] }, // Danila Yurov
  8481523: { overall: 70, potential: [73, 76] }, // Kirby Dach
  8481559: { potential: [93, 94] }, // Jack Hughes
  8481721: { potential: [81, 84] }, // Arseny Gritsyuk
  8482146: { potential: [80, 83] }, // Luke Evangelista
  8484987: { overall: 63, potential: [73, 79] }, // Anton Silaev
  8479996: { overall: 70, potential: [71, 72] }, // Cody Glass
  8480002: { potential: [82, 84], revision2: "potential" }, // Nico Hischier
  8477424: { overall: 81 }, // Juuse Saros
  8476539: { overall: 75 }, // Jonathan Marchessault
  8485366: { potential: [92, 94] }, // Matthew Schaefer
  8485388: { potential: [80, 86] }, // Victor Eklund
  8478445: { overall: 83 }, // Mathew Barzal
  8481014: { overall: 73, potential: [75, 77] }, // Alexander Romanov
  8476292: { overall: 70 }, // Ondrej Palat
  8482193: { overall: 75, potential: [83, 87] }, // Dylan Garand
  8481604: { overall: 80, potential: [82, 84] }, // Pavel Dorofeyev
  8482157: { overall: 75, potential: [76, 79] }, // Will Cuylle
  8482073: { overall: 75, potential: [76, 78] }, // Braden Schneider
  8483669: { potential: [69, 73] }, // Adam Sykora
  8482877: { overall: 66, potential: [69, 73] }, // Jaroslav Chmelar
  8481525: { overall: 61, potential: [62, 64] }, // Matthew Robertson
  8481528: { potential: [80, 82] }, // Dylan Cozens
  8477444: { overall: 69 }, // Andre Burakovsky
  8484148: { potential: [79, 84] }, // Oliver Bonk
  8485406: { potential: [79, 85] }, // Porter Martone
  8482159: { overall: 73, potential: [74, 76] }, // Tyson Foerster
  8478435: { overall: 71, revision2: "overall" }, // Dan Vladar
  8479361: { overall: 70, revision2: "overall" }, // Joseph Woll
  8481546: { overall: 72, potential: [74, 76] }, // Cam York
  8481668: { overall: 65, potential: [67, 71] }, // Arturs Silovs
  8483703: { overall: 61, potential: [71, 75] }, // Sergei Murashov
  8477498: { overall: 77 }, // Darnell Nurse
  8476412: { overall: 69 }, // Jordan Binnington
  8480981: { overall: 84, potential: [85, 87] }, // Joel Hofer
  8477402: { overall: 77 }, // Pavel Buchnevich
  8483710: { overall: 67, potential: [72, 77], revision2: "overall" }, // Dennis Hildeby
  8482655: { overall: 75, potential: [76, 77] }, // J.J. Moser
  8478416: { overall: 75 }, // Erik Cernak
  8475167: { overall: 79 }, // Victor Hedman
  8480426: { overall: 77 }, // Charle-Edouard D'Astous
  8475690: { overall: 69 }, // Chris Tanev
  8480022: { overall: 66, potential: [68, 70], revision2: "both" }, // Michael DiPietro
  8485395: { overall: 76, potential: [84, 89], revision2: "both" }, // James Hagens
  8479371: { overall: 73, revision2: "overall" }, // Dante Fabbro
  8478856: { overall: 73, revision2: "overall" }, // Conor Garland
  8483485: { overall: 76, potential: [81, 85], revision2: "both" }, // Denton Mateychuk
  8478500: { overall: 78, revision2: "overall" }, // Ivan Provorov
  8475790: { overall: 63, revision2: "overall" }, // Erik Gudbranson
  8483482: { overall: 75, potential: [79, 84], revision2: "both" }, // Tristan Luneau
  8483490: { overall: 76, potential: [79, 83], revision2: "both" }, // Pavel Mintyukov
  8484471: { potential: [81, 87], revision2: "potential" }, // Emmitt Finnie
  8478854: { overall: 75, revision2: "overall" }, // Ryan Shea
  8473419: { overall: 79, revision2: "overall" }, // Brad Marchand
  8476341: { overall: 71, revision2: "overall" }, // Anton Forsberg
  8474600: { overall: 88, revision2: "overall" }, // Roman Josi
  8483524: { potential: [79, 84], revision2: "potential" }, // Shane Wright
  8476461: { overall: 72, revision2: "overall" }, // Sean Couturier
  8479324: { overall: 74, revision2: "overall" }, // Ryan Lindgren
  8477404: { overall: 89, revision2: "overall" }, // Jake Guentzel
  8479542: { overall: 89, revision2: "overall" }, // Brandon Hagel
  8482657: { overall: 65, revision2: "overall" }, // Sebastian Cossa
  8474568: { overall: 63, revision2: "overall" }, // Luke Schenn
  8480078: { overall: 67, revision2: "overall" }, // Filip Chytil
  8478468: { overall: 67, revision2: "overall" }, // Jeremy Lauzon
  8475718: { overall: 63, revision2: "overall" }, // Justin Holl
  8478463: { overall: 68, revision2: "overall" }, // Anthony Beauvillier
};

export const rosterUpdate: Record<number, { overall?: number; potential?: [number, number] }> = {
  8478024: { overall: 63 }, // Ville Husso
  8478873: { overall: 82, potential: [83, 84] }, // Troy Terry
  8478366: { overall: 66 }, // Frank Vatrano
  8481605: { overall: 87 }, // Jackson LaCombe
  8484153: { potential: [90, 94] }, // Leo Carlsson
  8480022: { overall: 64, potential: [65, 67] }, // Michael DiPietro
  8478401: { overall: 84 }, // Pavel Zacha
  8479325: { overall: 87, potential: [88, 89] }, // Charlie McAvoy
  8481611: { overall: 89, potential: [90, 92] }, // Pyotr Kochetkov
  8483548: { overall: 79 }, // Brandon Bussi
  8478856: { overall: 69 }, // Conor Garland
  8482660: { overall: 77 }, // Kent Johnson
  8484768: { overall: 72, potential: [77, 83] }, // Zayne Parekh
  8480727: { overall: 69 }, // Zach Whitecloud
  8478136: { overall: 68 }, // Jake Middleton
  8483609: { overall: 65, potential: [66, 68] }, // Adam Klapka
  8481028: { overall: 64, potential: [65, 67] }, // Martin Pospisil
  8484144: { overall: 88 }, // Connor Bedard
  8481568: { overall: 74, potential: [75, 78] }, // Alex Vlasic
  8477479: { overall: 77 }, // Tyler Bertuzzi
  8480039: { overall: 90, potential: [91, 92] }, // Martin Necas
  8480069: { overall: 91, potential: [92, 94] }, // Cale Makar
  8475809: { overall: 81 }, // Scott Wedgewood
  8480027: { overall: 90, potential: [91, 92] }, // Jason Robertson
  8478420: { overall: 90 }, // Mikko Rantanen
  8479193: { overall: 67 }, // Casey DeSmith
  8476902: { overall: 83 }, // Esa Lindell
  8475168: { overall: 81 }, // Matt Duchene
  8473994: { overall: 74 }, // Jamie Benn
  8475794: { overall: 73 }, // Tyler Seguin
  8479979: { potential: [86, 88] }, // Jake Oettinger
  8482740: { potential: [88, 91] }, // Wyatt Johnston
  8480193: { overall: 73, potential: [74, 76] }, // Daniil Tarasov
  8476434: { overall: 74 }, // John Gibson
  8475753: { overall: 80 }, // Justin Faulk
  8478042: { overall: 79 }, // Viktor Arvidsson
  8482078: { overall: 87, potential: [88, 91] }, // Lucas Raymond
  8479337: { overall: 87 }, // Alex DeBrincat
  8475279: { overall: 70 }, // Ben Chiarot
  8477934: { overall: 94 }, // Leon Draisaitl
  8476473: { overall: 79 }, // Connor Murphy
  8478013: { overall: 80 }, // Jake Walman
  8481617: { potential: [80, 85] }, // Vasily Podkolzin
  8477933: { overall: 88 }, // Sam Reinhart
  8477409: { overall: 84 }, // Carter Verhaeghe
  8473419: { overall: 84 }, // Brad Marchand
  8478055: { overall: 85 }, // Gustav Forsling
  8477495: { overall: 86 }, // Seth Jones
  8482113: { overall: 78 }, // Anton Lundell
  8475179: { overall: 77 }, // Dmitry Kulikov
  8477932: { overall: 86 }, // Aaron Ekblad
  8477935: { overall: 83 }, // Sam Bennett
  8478859: { overall: 81 }, // Niko Mikkola
  8474593: { overall: 80 }, // Jacob Markstrom
  8475462: { overall: 77 }, // Radko Gudas
  8480185: { overall: 75 }, // Eetu Luostarinen
  8481033: { overall: 71, potential: [73, 75] }, // Akira Schmid
  8478147: { overall: 64 }, // Bokondji Imama
};

export const revisionThreeRatings = { ...previousOpeningRatings };
for (const [id, update] of Object.entries(rosterUpdate)) {
  revisionThreeRatings[Number(id)] = { ...revisionThreeRatings[Number(id)], ...update };
}

// NHL identities on Florida's opening roster, excluding Barkov and Matthew Tkachuk.
export const floridaRatings: Record<number, number> = {
  8477935: 82, // Sam Bennett
  8474189: 68, // Lars Eller
  8479981: 60, // Jonah Gadjovich
  8477903: 59, // Garnet Hathaway
  8478147: 63, // Bokondji Imama
  8482113: 77, // Anton Lundell
  8480185: 74, // Eetu Luostarinen
  8473419: 83, // Brad Marchand
  8481133: 61, // Cole Reinhardt
  8477933: 87, // Sam Reinhart
  8481655: 60, // Cole Schwindt
  8480801: 85, // Brady Tkachuk
  8477409: 83, // Carter Verhaeghe
  8483771: 67, // Sandis Vilmanis
  8484304: 63, // Uvis Balinskis
  8477932: 85, // Aaron Ekblad
  8478055: 84, // Gustav Forsling
  8475462: 76, // Radko Gudas
  8477495: 85, // Seth Jones
  8475179: 76, // Dmitry Kulikov
  8478859: 80, // Niko Mikkola
  8474593: 79, // Jacob Markstrom
  8481033: 70, // Akira Schmid
};

const previousRatings = { ...revisionThreeRatings };
for (const [id, overall] of Object.entries(floridaRatings)) {
  previousRatings[Number(id)] = { ...previousRatings[Number(id)], overall };
}

export const revisionFiveRatings: typeof rosterUpdate = {
  8477960: { overall: 87 }, // Adrian Kempe
  8477942: { overall: 84 }, // Kevin Fiala
  8475287: { overall: 73 }, // Erik Haula
  8479675: { overall: 72 }, // Trevor Moore
  8470621: { overall: 71 }, // Corey Perry
  8476469: { overall: 71 }, // Joel Armia
  8482122: { overall: 87, potential: [88, 91] }, // Brock Faber
  8478493: { overall: 85 }, // Joel Eriksson Ek
  8479406: { overall: 83, potential: [84, 85] }, // Filip Gustavsson
  8476463: { overall: 83 }, // Jonas Brodin
  8476399: { overall: 75 }, // Blake Coleman
  8484984: { overall: 82, potential: [84, 90] }, // Ivan Demidov
  8482087: { overall: 80 }, // Kaiden Guhle
  8482487: { overall: 76, potential: [77, 81] }, // Jakub Dobes
  8479407: { overall: 87, potential: [88, 89] }, // Jesper Bratt
  8480002: { overall: 85, potential: [86, 87] }, // Nico Hischier
  8477488: { overall: 81 }, // Brett Pesce
  8482684: { overall: 83, potential: [85, 91] }, // Luke Hughes
  8478414: { overall: 78 }, // Timo Meier
  8478399: { overall: 77 }, // Jonas Siegenthaler
  8475455: { overall: 73 }, // Brenden Dillon
  8480192: { overall: 73, potential: [74, 74] }, // Johnathan Kovacevic
  8481721: { potential: [81, 85] }, // Arseny Gritsyuk
  8482146: { potential: [81, 86] }, // Luke Evangelista
  8474600: { overall: 89 }, // Roman Josi
  8477424: { overall: 84 }, // Juuse Saros
  8476869: { overall: 81 }, // Brady Skjei
  8479980: { overall: 77 }, // Nicolas Hague
  8478445: { overall: 85, potential: [86, 86] }, // Mathew Barzal
  8477506: { overall: 82 }, // Ryan Pulock
  8476917: { overall: 80 }, // Adam Pelech
  8477950: { overall: 75 }, // Tony DeAngelo
  8476292: { overall: 71 }, // Ondrej Palat
  8482476: { overall: 72, potential: [73, 77] }, // Emil Heineman
  8479323: { overall: 88, potential: [89, 90] }, // Adam Fox
  8481604: { overall: 83, potential: [84, 87] }, // Pavel Dorofeyev
  8482109: { potential: [85, 88] }, // Alexis Lafrenière
  8476468: { overall: 82 }, // J.T. Miller
  8478882: { overall: 82 }, // Vladislav Gavrikov
  8480434: { overall: 77, potential: [78, 80] }, // Sean Durzi
  8477969: { overall: 77 }, // Marcus Pettersson
  8482105: { overall: 86, potential: [87, 90] }, // Jake Sanderson
  8478469: { potential: [84, 84] }, // Thomas Chabot
  8481596: { overall: 80, potential: [81, 84] }, // Shane Pinto
  8481528: { overall: 80, potential: [81, 84] }, // Dylan Cozens
  8482667: { overall: 79, potential: [81, 86] }, // William Eklund
  8482245: { overall: 80 }, // Artem Zub
};

for (const [id, update] of Object.entries(revisionFiveRatings)) {
  previousRatings[Number(id)] = { ...previousRatings[Number(id)], ...update };
}

export const revisionSixRatings: typeof rosterUpdate = {
  8477948: { overall: 83 }, // Travis Sanheim
  8478439: { overall: 84, potential: [85, 85] }, // Travis Konecny
  8481533: { overall: 83, potential: [84, 86] }, // Trevor Zegras
  8482142: { overall: 79, potential: [81, 84] }, // Jamie Drysdale
  8484387: { overall: 82, potential: [83, 90] }, // Matvei Michkov
  8480015: { overall: 78, potential: [80, 83] }, // Owen Tippett
  8477989: { overall: 78 }, // Christian Dvorak
  8482159: { overall: 76, potential: [77, 82] }, // Tyson Foerster
  8481546: { overall: 77, potential: [78, 82] }, // Cam York
  8480220: { overall: 74, potential: [75, 77] }, // Noah Cates
  8477499: { overall: 75 }, // Rasmus Ristolainen
  8478435: { overall: 75 }, // Dan Vladar
  8471675: { overall: 89 }, // Sidney Crosby
  8471215: { overall: 86 }, // Evgeni Malkin
  8474578: { overall: 85 }, // Erik Karlsson
  8476483: { overall: 82 }, // Rickard Rakell
  8475810: { overall: 83 }, // Bryan Rust
  8471724: { overall: 80 }, // Kris Letang
  8479398: { overall: 79, potential: [80, 82] }, // Samuel Girard
  8481668: { overall: 73, potential: [74, 79] }, // Arturs Silovs
  8478407: { overall: 84 }, // Vince Dunn
  8477955: { overall: 81 }, // Jared McCann
  8482665: { overall: 79, potential: [81, 86] }, // Matty Beniers
  8476457: { overall: 79 }, // Adam Larsson
  8484800: { potential: [79, 87] }, // Berkly Catton
  8475831: { overall: 78 }, // Philipp Grubauer
  8477498: { overall: 80 }, // Darnell Nurse
  8478975: { overall: 78 }, // Mason Marchment
  8477505: { overall: 78 }, // Alexander Wennberg
  8475200: { overall: 77 }, // Dmitry Orlov
  8482137: { overall: 75, potential: [78, 85] }, // Yaroslav Askarov
  8477968: { overall: 71 }, // Alex Nedeljkovic
  8480023: { overall: 86, potential: [87, 89] }, // Robert Thomas
  8482077: { overall: 84, potential: [85, 89] }, // Dylan Holloway
  8476892: { overall: 85 }, // Colton Parayko
  8483516: { potential: [83, 88] }, // Jimmy Snuggerud
  8482745: { overall: 79, potential: [81, 86] }, // Mason McTavish
  8482089: { overall: 75, potential: [76, 80] }, // Jake Neighbours
  8481598: { potential: [83, 86] }, // Philip Broberg
  8477402: { overall: 81 }, // Pavel Buchnevich
  8481580: { overall: 80, potential: [81, 84] }, // Connor McMichael
  8476412: { overall: 73 }, // Jordan Binnington
  8476453: { overall: 95 }, // Nikita Kucherov
  8475167: { overall: 85 }, // Victor Hedman
};

for (const [id, update] of Object.entries(revisionSixRatings)) {
  previousRatings[Number(id)] = { ...previousRatings[Number(id)], ...update };
}

export const revisionSevenRatings: typeof rosterUpdate = {
  8482720: { overall: 84, potential: [86, 90] }, // Matthew Knies
  8484166: { overall: 81, potential: [84, 90] }, // Adam Fantilli
  8482982: { overall: 77, potential: [78, 83] }, // Jet Greaves
  8475660: { overall: 69 }, // Cam Talbot
  8483485: { overall: 78, potential: [79, 83] }, // Denton Mateychuk
  8478856: { overall: 74 }, // Conor Garland
  8481716: { overall: 74, potential: [75, 79] }, // Dmitri Voronkov
  8479318: { potential: [91, 92] }, // Auston Matthews
  8477939: { overall: 89 }, // William Nylander
  8480893: { overall: 87, potential: [88, 90] }, // Kirill Marchenko
  8478178: { overall: 84 }, // Darren Raddysh
  8475166: { overall: 84 }, // John Tavares
  8476931: { overall: 83 }, // Jake McCabe
  8475171: { overall: 81 }, // Oliver Ekman-Larsson
  8475690: { overall: 75 }, // Chris Tanev
  8486067: { overall: 76, potential: [83, 89] }, // Gavin McKenna
  8476389: { overall: 84 }, // Vincent Trocheck
  8482699: { overall: 85, potential: [86, 90] }, // Dylan Guenther
  8479343: { potential: [89, 90] }, // Clayton Keller
  8479410: { potential: [88, 89] }, // Mikhail Sergachev
  8477346: { overall: 83 }, // MacKenzie Weegar
  8478872: { overall: 79 }, // Karel Vejmelka
  8480855: { overall: 69, potential: [70, 74] }, // Jack McBain
  8484388: { potential: [74, 82] }, // Daniil But
  8484386: { overall: 70, potential: [76, 84] }, // Dmitri Simashev
  8482447: { overall: 65, potential: [74, 78] }, // Leevi Meriläinen
  8484240: { overall: 75 }, // Tom Willander
  8484798: { overall: 75 }, // Zeev Buium
  8482079: { overall: 76, potential: [77, 80] }, // Marco Rossi
  8480012: { overall: 86, potential: [87, 89] }, // Elias Pettersson
  8477447: { overall: 86 }, // Shea Theodore
  8478396: { overall: 84, potential: [85, 85] }, // Noah Hanifin
  8478397: { overall: 83 }, // Rasmus Andersson
  8477964: { overall: 83 }, // Ivan Barbashev
  8475188: { overall: 78 }, // Brayden McNabb
  8476448: { overall: 75 }, // William Karlsson
  8478398: { overall: 89, potential: [90, 91] }, // Kyle Connor
  8476460: { overall: 89 }, // Mark Scheifele
  8477504: { overall: 86 }, // Josh Morrissey
  8480014: { overall: 83, potential: [84, 86] }, // Gabriel Vilardi
  8480049: { overall: 79, potential: [80, 83] }, // Dylan Samberg
  8476331: { overall: 78 }, // Dylan DeMelo
  8479973: { overall: 73, potential: [74, 76] }, // Stuart Skinner
  8482076: { overall: 71, potential: [73, 79] }, // Nico Daws
  8486025: { overall: 65, potential: [75, 83] }, // Viggo Björck
  8471214: { overall: 84 }, // Alex Ovechkin
  8480313: { overall: 84, potential: [85, 86] }, // Logan Thompson
  8478440: { overall: 85, potential: [86, 87] }, // Dylan Strome
  8476880: { overall: 84 }, // Tom Wilson
  8479385: { overall: 83, potential: [83, 84] }, // Jordan Kyrou
  8479400: { overall: 82, potential: [83, 84] }, // Pierre-Luc Dubois
  8481656: { overall: 82, potential: [83, 87] }, // Aliaksei Protas
  8484873: { overall: 77, potential: [85, 91] }, // Cole Hutson
  8480796: { overall: 79, potential: [80, 83] }, // Martin Fehérváry
  8480873: { potential: [79, 82] }, // Rasmus Sandin
  8478911: { overall: 76 }, // Matt Roy
};

for (const [id, update] of Object.entries(revisionSevenRatings)) {
  previousRatings[Number(id)] = { ...previousRatings[Number(id)], ...update };
}

export const revisionEightRatings: typeof rosterUpdate = {
  8484153: { overall: 87 }, // Leo Carlsson
  8483445: { overall: 87 }, // Cutter Gauthier
  8480843: { overall: 77, potential: [78, 83] }, // Lukas Dostal
  8473986: { overall: 75 }, // Alex Killorn
  8478873: { overall: 83, potential: [84, 85] }, // Troy Terry
  8485400: { overall: 67, potential: [75, 82] }, // Roger McQueen
  8483468: { overall: 71, potential: [75, 82] }, // Jiri Kulich
  8480839: { overall: 88, potential: [89, 91] }, // Rasmus Dahlin
  8482659: { overall: 83, potential: [84, 87] }, // Josh Doan
  8480802: { overall: 77, potential: [78, 81] }, // Ryan McLeod
  8480064: { potential: [75, 77] }, // Josh Norris
  8482803: { overall: 77, potential: [78, 83] }, // Olen Zellweger
  8481611: { overall: 88, potential: [89, 91] }, // Pyotr Kochetkov
  8476958: { overall: 88 }, // Jaccob Slavin
  8482093: { overall: 86, potential: [87, 91] }, // Seth Jarvis
  8477940: { overall: 86 }, // Nikolaj Ehlers
  8480830: { overall: 85, potential: [86, 89] }, // Andrei Svechnikov
  8480817: { overall: 83, potential: [84, 87] }, // K'Andre Miller
  8476906: { overall: 83 }, // Shayne Gostisbehere
  8483548: { overall: 82, potential: [83, 85] }, // Brandon Bussi
  8482809: { potential: [84, 88] }, // Jackson Blake
  8482702: { overall: 83, potential: [84, 88] }, // Logan Stankoven
  8482100: { overall: 81, potential: [83, 86] }, // Alexander Nikishin
  8475791: { overall: 82 }, // Taylor Hall
  8473533: { overall: 75 }, // Jordan Staal
  8481692: { overall: 79, potential: [80, 84] }, // Dustin Wolf
  8482679: { potential: [79, 85] }, // Matt Coronato
  8480028: { overall: 76, potential: [77, 79] }, // Morgan Frost
  8483495: { overall: 77, potential: [78, 84] }, // Simon Nemec
  8474150: { overall: 75 }, // Mikael Backlund
  8478136: { overall: 77 }, // Jake Middleton
  8480797: { potential: [79, 82] }, // Joel Farabee
};

for (const [id, update] of Object.entries(revisionEightRatings)) {
  previousRatings[Number(id)] = { ...previousRatings[Number(id)], ...update };
}

export const revisionEightSnapshot = previousRatings;
export const revisionNineRatings: Record<number, { delta: number; overall?: number; potential?: [number, number] }> = {
  8482877: { delta: -1, overall: 65, potential: [68, 72] }, // Jaroslav Chmelar
  8478446: { delta: -1, overall: 68 }, // Glenn Gawdin
  8476822: { delta: -1, overall: 60 }, // Luke Glendening
  8483690: { delta: -1, overall: 64 }, // Noah Laba
  8482460: { delta: -1, overall: 57 }, // Matt Rempe
  8483669: { delta: -1, overall: 63, potential: [68, 72] }, // Adam Sykora
  8480009: { delta: -1, overall: 67 }, // Eeli Tolvanen
  8480813: { delta: -1, overall: 59 }, // Joseph Veleno
  8481743: { delta: -1, overall: 61 }, // Marc Del Gaizo
  8482666: { delta: -1, overall: 63 }, // Scott Morrow
  8481525: { delta: -1, overall: 60, potential: [61, 63] }, // Matthew Robertson
  8485957: { delta: -1, overall: 59 }, // Alberts Smits
  8476914: { delta: -1, overall: 72 }, // Joonas Korpisalo
  8479400: { delta: -1, overall: 81, potential: [82, 83] }, // Pierre-Luc Dubois
  8479385: { delta: -1, overall: 82, potential: [82, 83] }, // Jordan Kyrou
  8471214: { delta: -1, overall: 83 }, // Alex Ovechkin
  8476880: { delta: -1, overall: 83 }, // Tom Wilson
  8480313: { delta: -1, overall: 83, potential: [84, 85] }, // Logan Thompson
  8484149: { delta: 1, overall: 64 }, // Gavin Brindley
  8486171: { delta: 1, overall: 71 }, // T.J. Hughes
  8475172: { delta: 1, overall: 80 }, // Nazem Kadri
  8480448: { delta: 1, overall: 72 }, // Parker Kelly
  8482742: { delta: 1, overall: 62 }, // Zachary L'Heureux
  8476455: { delta: 1, overall: 78 }, // Gabriel Landeskog
  8477476: { delta: 1, overall: 84 }, // Artturi Lehkonen
  8475754: { delta: 1, overall: 81 }, // Brock Nelson
  8481186: { delta: 1, overall: 62 }, // Logan O'Connor
  8478462: { delta: 1, overall: 69 }, // Nicolas Roy
  8475768: { delta: 1, overall: 77 }, // Jaden Schwartz
  8482768: { delta: 1, overall: 66 }, // Fedor Svechkov
  8470613: { delta: 1, overall: 71 }, // Brent Burns
  8482942: { delta: 1, overall: 63 }, // Alex Gagne
  8478454: { delta: 1, overall: 62 }, // Noah Juulsen
  8476967: { delta: 1, overall: 68 }, // Brett Kulak
  8484258: { delta: 1, overall: 79 }, // Sam Malinski
  8476312: { delta: 1, overall: 73 }, // Josh Manson
  8478038: { delta: 1, overall: 85 }, // Devon Toews
  8478406: { delta: 1, overall: 81 }, // Mackenzie Blackwood
  8475809: { delta: 1, overall: 82 }, // Scott Wedgewood
  8473994: { delta: 1, overall: 75 }, // Jamie Benn
  8476278: { delta: 1, overall: 62 }, // Colin Blackwell
  8480840: { delta: 1, overall: 62 }, // Oskar Bäck
  8475168: { delta: 1, overall: 82 }, // Matt Duchene
  8476889: { delta: 1, overall: 64 }, // Radek Faksa
  8478449: { delta: 1, overall: 85 }, // Roope Hintz
  8484829: { delta: 1, overall: 65 }, // Justin Hryckowian
  8484938: { delta: 1, overall: 69 }, // Arttu Hyry
  8482740: { delta: 1, overall: 88, potential: [89, 92] }, // Wyatt Johnston
  8481641: { delta: 1, overall: 63 }, // Joel Kiviranta
  8474102: { delta: 1, overall: 69 }, // David Perron
  8478420: { delta: 1, overall: 91 }, // Mikko Rantanen
  8480027: { delta: 1, overall: 91, potential: [92, 93] }, // Jason Robertson
  8475794: { delta: 1, overall: 74 }, // Tyler Seguin
  8479351: { delta: 1, overall: 69 }, // Sam Steel
  8483425: { delta: 1, overall: 63 }, // Lian Bichsel
  8478476: { delta: 1, overall: 61 }, // Kyle Capobianco
  8481581: { delta: 1, overall: 85 }, // Thomas Harley
  8480036: { delta: 1, overall: 87 }, // Miro Heiskanen
  8476902: { delta: 1, overall: 84 }, // Esa Lindell
  8480878: { delta: 1, overall: 70 }, // Nils Lundkvist
  8474574: { delta: 1, overall: 64 }, // Tyler Myers
  8479193: { delta: 1, overall: 68 }, // Casey DeSmith
  8479979: { delta: 1, overall: 86, potential: [87, 89] }, // Jake Oettinger
  8482465: { delta: 1, overall: 71 }, // Rémi Poirier
  8481557: { delta: 1, overall: 89, potential: [90, 94] }, // Matt Boldy
  8481553: { delta: 1, overall: 74, potential: [76, 79] }, // Bobby Brink
  8476399: { delta: 1, overall: 76 }, // Blake Coleman
  8478493: { delta: 1, overall: 86 }, // Joel Eriksson Ek
  8475220: { delta: 1, overall: 62 }, // Marcus Foligno
  8473422: { delta: 1, overall: 65 }, // Nick Foligno
  8477451: { delta: 1, overall: 70 }, // Ryan Hartman
  8478864: { delta: 0, potential: [95, 96] }, // Kirill Kaprizov
  8477446: { delta: 1, overall: 68 }, // Michael McCarron
  8485702: { delta: 1, overall: 77, potential: [80, 82] }, // Maxim Shabanov
  8481477: { delta: 1, overall: 63 }, // Nico Sturm
  8478508: { delta: 1, overall: 63 }, // Yakov Trenin
  8483525: { delta: 1, overall: 73, potential: [77, 81] }, // Danila Yurov
  8474567: { delta: 1, overall: 65 }, // Zach Bogosian
  8476463: { delta: 1, overall: 84 }, // Jonas Brodin
  8482122: { delta: 1, overall: 88, potential: [89, 92] }, // Brock Faber
  8480800: { delta: 0, potential: [95, 97] }, // Quinn Hughes
  8482641: { delta: 1, overall: 61 }, // Matt Kiersted
  8476874: { delta: 1, overall: 76 }, // Olli Maatta
  8483766: { delta: 1, overall: 60 }, // David Spacek
  8474716: { delta: 1, overall: 76 }, // Jared Spurgeon
  8479406: { delta: 1, overall: 84, potential: [85, 86] }, // Filip Gustavsson
  8475717: { delta: 1, overall: 60 }, // Calvin Pickard
  8482703: { delta: 2, overall: 67 }, // Colton Dach
  8477450: { delta: 2, overall: 67 }, // Jason Dickinson
  8480029: { delta: 2, overall: 66 }, // Alex Formenton
  8479365: { delta: 2, overall: 62 }, // Trent Frederic
  8480842: { delta: 2, overall: 64 }, // Filip Hallander
  8483455: { delta: 2, overall: 64 }, // Isaac Howard
  8475786: { delta: 2, overall: 82 }, // Zach Hyman
  8477406: { delta: 2, overall: 62 }, // Mattias Janmark
  8479368: { delta: 2, overall: 63 }, // Max Jones
  8478472: { delta: 2, overall: 68 }, // Mathieu Joseph
  8477953: { delta: 2, overall: 73 }, // Kasperi Kapanen
  8486161: { delta: 2, overall: 64 }, // Owen Michaels
  8476454: { delta: 2, overall: 84 }, // Ryan Nugent-Hopkins
  8481617: { delta: 2, overall: 81, potential: [82, 87] }, // Vasily Podkolzin
  8483512: { delta: 2, overall: 73 }, // Matt Savoie
  8475218: { delta: 2, overall: 84 }, // Mattias Ekholm
  8480834: { delta: 2, overall: 63 }, // Ty Emberson
  8482166: { delta: 2, overall: 65 }, // Shakir Mukhamadullin
  8476473: { delta: 2, overall: 81 }, // Connor Murphy
  8480831: { delta: 2, overall: 63 }, // Alec Regula
  8478854: { delta: 2, overall: 77 }, // Ryan Shea
  8478013: { delta: 2, overall: 82 }, // Jake Walman
  8475883: { delta: 2, overall: 62 }, // Frederik Andersen
  8477465: { delta: 2, overall: 74 }, // Tristan Jarry
  8482221: { delta: 2, overall: 72, potential: [76, 80] }, // Devon Levi
};

export const openingRatings = { ...previousRatings };
openingRatings[8477946] = { overall: 88 }; // Dylan Larkin
for (const [id, update] of Object.entries(revisionNineRatings)) {
  openingRatings[Number(id)] = { ...openingRatings[Number(id)], ...update };
}

export const revisionTenRatings: typeof revisionNineRatings = {
  8478010: { overall: 84, delta: 1 }, // Brayden Point
  8478519: { overall: 82, delta: 1 }, // Anthony Cirelli
  8480995: { overall: 74, delta: 1 }, // Pontus Holmberg
  8481624: { overall: 72, delta: 1 }, // Ilya Mikheyev
  8482201: { overall: 69, delta: 1 }, // Gage Goncalves
  8476826: { overall: 69, delta: 1 }, // Yanni Gourde
  8476878: { overall: 66, delta: 1 }, // Zemgus Girgensons
  8483447: { overall: 65, delta: 1 }, // Conor Geekie
  8484770: { overall: 65, delta: 1 }, // Sam O'Reilly
  8474590: { overall: 86, delta: 1 }, // John Carlson
  8475167: { overall: 86, delta: 1 }, // Victor Hedman
  8480426: { overall: 78, delta: 1 }, // Charle-Edouard D'Astous
  8478416: { overall: 76, delta: 1 }, // Erik Cernak
  8482655: { overall: 76, delta: 1 }, // J.J. Moser
  8474151: { overall: 73, delta: 1 }, // Ryan McDonagh
  8483710: { overall: 62, delta: -5 }, // Dennis Hildeby
  8481719: { overall: 70, delta: 1 }, // Max Crozier
  8477149: { overall: 63, delta: 1 }, // Scott Sabourin
  8482929: { overall: 63, delta: 1 }, // Emil Lilleberg
  8479705: { overall: 62, delta: 1 }, // Jeffrey Viel
  8482146: { overall: 80, delta: 2 }, // Luke Evangelista
  8481721: { overall: 79, delta: 1 }, // Arseny Gritsyuk
  8478542: { overall: 72, delta: 1 }, // Evan Rodrigues
  8479996: { overall: 71, delta: 1 }, // Cody Glass
  8476474: { overall: 67, delta: 1 }, // Stefan Noesen
  8480003: { overall: 65, delta: 1 }, // Jesper Boqvist
  8475455: { overall: 74, delta: 1 }, // Brenden Dillon
  8480192: { overall: 74, delta: 1 }, // Johnathan Kovacevic
  8476945: { overall: 89, delta: 1 }, // Connor Hellebuyck
  8474596: { overall: 71, delta: 1 }, // Jake Allen
  8480990: { overall: 68, delta: 1 }, // Declan Chisholm
  8484177: { overall: 64, delta: 1 }, // Lenni Hameenaho
  8483695: { overall: 64, delta: 1 }, // Amadeus Lombardi
  8484987: { overall: 64, delta: 1 }, // Anton Silaev
  8477949: { overall: 86, delta: -1 }, // Alex Tuch
  8471214: { overall: 82, delta: -1 }, // Alex Ovechkin
  8476880: { overall: 82, delta: -1 }, // Tom Wilson
  8479385: { overall: 81, delta: -1 }, // Jordan Kyrou
  8481656: { overall: 81, delta: -1 }, // Aliaksei Protas
  8479400: { overall: 80, delta: -1 }, // Pierre-Luc Dubois
  8484186: { overall: 76, delta: -1 }, // Ryan Leonard
  8476432: { overall: 73, delta: -1 }, // Boone Jenner
  8482088: { overall: 68, delta: -1 }, // Justin Sourdif
  8478463: { overall: 67, delta: -1 }, // Anthony Beauvillier
  8484999: { overall: 67, delta: -1 }, // Ilya Protas
  8480796: { overall: 78, delta: -1 }, // Martin Fehérváry
  8480873: { overall: 77, delta: -1 }, // Rasmus Sandin
  8484873: { overall: 76, delta: -1 }, // Cole Hutson
  8478911: { overall: 75, delta: -1 }, // Matt Roy
  8479576: { overall: 69, delta: -1 }, // Vincent Desharnais
  8480313: { overall: 82, delta: -1 }, // Logan Thompson
  8482465: { overall: 70, delta: -1 }, // Rémi Poirier
  8483573: { overall: 61, delta: -6 }, // Ethen Frank
  8479292: { overall: 63, delta: -4 }, // Charlie Lindgren
  8481030: { overall: 64, delta: -1 }, // Jack St. Ivany
  8480043: { overall: 63, delta: -1 }, // Timothy Liljegren
  8483491: { overall: 61, delta: -1 }, // Ivan Miroshnichenko
  8475718: { overall: 62, delta: -1 }, // Justin Holl
  8485470: { overall: 75, delta: -1 }, // Tyler Kopff
  8485702: { overall: 78, delta: 1 }, // Maxim Shabanov
  8476399: { overall: 77, delta: 1 }, // Blake Coleman
  8481553: { overall: 75, delta: 1 }, // Bobby Brink
  8483525: { overall: 74, delta: 1 }, // Danila Yurov
  8477451: { overall: 71, delta: 1 }, // Ryan Hartman
  8476874: { overall: 77, delta: 1 }, // Olli Maatta
  8474716: { overall: 77, delta: 1 }, // Jared Spurgeon
  8482110: { overall: 77, delta: 2, potential: [78, 83] }, // Dawson Mercer
  8480113: { overall: 72, delta: 3 }, // Alex Iafallo
  8482076: { overall: 72, delta: 1 }, // Nico Daws
  8475799: { overall: 69, delta: 7 }, // Nino Niederreiter
};
for (const [key, change] of Object.entries(revisionTenRatings)) {
  const id = Number(key);
  const prior = openingRatings[id]?.potential;
  if (!change.potential && prior) {
    change.potential = [Math.max(change.overall!, prior[0] + change.delta), Math.min(99, Math.max(change.overall!, prior[1] + change.delta))];
  }
  openingRatings[id] = { ...openingRatings[id], ...change };
}

openingRatings[8475760] = { overall:68 }; // Nick Bjugstad
openingRatings[8481519] = { overall:74, potential:[76,80] }; // Spencer Knight

export const revisionTwelveOveralls: Partial<Record<number, number>> = {
  8484860: 75, // Matvei Gridin
  8483495: 78, // Simon Nemec
  8481068: 71, // Yegor Sharangovich
  8480860: 73, // Kevin Bahl
};
for (const [id, overall] of Object.entries(revisionTwelveOveralls)) {
  openingRatings[Number(id)] = { ...openingRatings[Number(id)], overall };
}

export const revisionFifteenRatings: Partial<Record<number, { previous: number; overall: number }>> = {
  8480800: { previous: 93, overall: 92 }, // Quinn Hughes
  8480069: { previous: 91, overall: 92 }, // Cale Makar
  8477492: { previous: 93, overall: 94 }, // Nathan MacKinnon
};
for (const [id, change] of Object.entries(revisionFifteenRatings)) {
  if (change) openingRatings[Number(id)] = { ...openingRatings[Number(id)], overall: change.overall };
}
