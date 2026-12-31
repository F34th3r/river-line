// Die 365 Gegenstände, die das Netz kennt: Nummer|Name|weitere Wörter|übliche Größe der langen Seite in Metern.
// Aus der Größe im Bild und dieser Größe wird die Entfernung geschätzt.
const LIST = `1|Person|Mensch,Leute,Mann,Frau,Kind,Freund,Gegner|1.7
2|Turnschuh|Sneaker,Schuh,Schuhe,Turnschuhe,Sportschuh|.3
3|Stuhl|Stühle,Bürostuhl,Sessel,Drehstuhl,Gamingstuhl,Gaming Stuhl,Esszimmerstuhl|.95
4|Schuh|Schuhe,Halbschuh|.29
5|Hut|Mütze,Kappe,Cap,Basecap|.28
6|Auto|Wagen,PKW,Autos,Karre|4.3
7|Lampe|Lampen,Leuchte,Licht,Deckenlampe,Stehlampe,Tischlampe,Nachttischlampe,Schreibtischlampe,Kronleuchter,Glühbirne,Deckenleuchte,Hängelampe,LED|.45
8|Brille|Sonnenbrille,Brillen|.15
9|Flasche|Flaschen,Wasserflasche,Trinkflasche,PET Flasche|.26
10|Schreibtisch|Tisch,Arbeitstisch,Pult|1.3
11|Tasse|Becher,Kaffeetasse,Glas,Trinkglas,Kaffeebecher,Tassen|.11
12|Straßenlaterne|Laterne,Straßenlampe,Lampe|5
13|Schrank|Regal,Schränke,Kommode,Bücherregal,Kleiderschrank,Küchenschrank,Sideboard,Wandregal|1.5
14|Tasche|Handtasche,Einkaufstasche,Beutel,Umhängetasche,Tüte|.38
15|Armband|Armreif,Armkette|.08
16|Teller|Untertasse|.25
17|Bild|Bilderrahmen,Poster,Foto,Gemälde,Rahmen|.5
18|Helm|Fahrradhelm,Motorradhelm|.3
19|Buch|Bücher,Heft|.24
20|Handschuhe|Handschuh|.25
21|Kiste|Karton,Box,Schachtel,Aufbewahrungsbox,Paket,Pappkarton|.4
22|Boot|Ruderboot|4
23|Lederschuh|Lederschuhe,Schuh,Schuhe|.3
24|Blume|Blumen,Blumenstrauß,Rose,Tulpe|.2
25|Bank|Sitzbank,Parkbank|1.5
26|Pflanze|Zimmerpflanze,Topfpflanze,Blumentopf,Kaktus,Pflanzen|.5
27|Schüssel|Schale,Müslischale,Becken|.2
28|Fahne|Flagge|1
29|Kissen|Kopfkissen,Sofakissen|.45
30|Stiefel|Boots,Winterschuhe,Schuh,Schuhe|.35
31|Vase|Blumenvase|.28
32|Mikrofon|Mikro|.2
33|Halskette|Kette|.2
34|Ring|Ringe|.022
35|Geländewagen|SUV,Auto|4.6
36|Weinglas|Glas,Sektglas,Gläser|.2
37|Gürtel||.4
38|Fernseher|Monitor,Bildschirm,TV,Computerbildschirm,Fernsehen,Glotze|.9
39|Rucksack|Schulranzen,Ranzen,Schultasche|.45
40|Regenschirm|Schirm,Sonnenschirm|.9
41|Ampel||.9
42|Lautsprecher|Box,Boxen,Bluetooth Box,Musikbox,Lautsprecherbox|.3
43|Uhr|Armbanduhr,Smartwatch|.05
44|Krawatte|Schlips|.45
45|Mülleimer|Papierkorb,Mülltonne,Abfalleimer,Tonne,Eimer|.5
46|Hausschuhe|Pantoffeln,Latschen,Schlappen,Badelatschen,Schuhe|.28
47|Fahrrad|Rad,Mountainbike,Bike|1.7
48|Hocker|Barhocker,Schemel|.5
49|Eimer|Fass|.35
50|Transporter|Van,Bus|5
51|Sofa|Couch,Schlafsofa|2
52|Sandalen|Sandale,Schuhe|.28
53|Korb|Wäschekorb,Brotkorb|.4
54|Trommel|Schlagzeug|.5
55|Stift|Kugelschreiber,Bleistift,Füller,Stifte,Kuli|.14
56|Bus|Linienbus|11
57|Vogel|Vögel|.25
58|Stöckelschuhe|High Heels,Pumps,Schuhe|.25
59|Motorrad|Moped,Mofa|2
60|Gitarre|E Gitarre,Ukulele|1
61|Teppich|Läufer,Teppiche|2
62|Handy|Smartphone,Telefon,iPhone|.15
63|Brot|Brötchen,Toast|.25
64|Kamera|Fotoapparat|.14
65|Dose|Konserve,Getränkedose,Coladose,Büchse|.12
66|Lastwagen|LKW,Laster|7
67|Verkehrshütchen|Hütchen,Pylone,Leitkegel|.5
68|Becken|Schlagzeugbecken|.4
69|Rettungsring||.7
70|Handtuch|Handtücher,Geschirrtuch,Badetuch,Tuch|.7
71|Kuscheltier|Stofftier,Teddy,Teddybär,Plüschtier,Kuscheltiere|.3
72|Kerze|Kerzen,Teelicht|.12
73|Segelboot||8
74|Laptop|Notebook,Macbook|.35
75|Markise||3
76|Bett|Hochbett,Matratze|2
77|Wasserhahn|Hahn,Armatur|.2
78|Zelt||2.5
79|Pferd|Pony|2.2
80|Spiegel|Wandspiegel,Badspiegel|.7
81|Steckdose|Steckdosen|.08
82|Waschbecken|Spüle,Spülbecken|.55
83|Apfel|Äpfel|.08
84|Klimaanlage||.8
85|Messer|Küchenmesser|.25
86|Hockeyschläger||1.4
87|Paddel|Ruder|1.5
88|Pickup|Pritschenwagen,Auto|5.2
89|Gabel|Gabeln|.19
90|Verkehrsschild|Schild,Straßenschild,Schilder|.7
91|Luftballon|Ballon,Luftballons|.3
92|Stativ||1.2
93|Hund|Welpe|.7
94|Löffel|Teelöffel|.18
95|Wanduhr|Uhr,Wecker|.28
96|Topf|Kochtopf,Pfanne,Töpfe|.3
97|Kuh|Kühe,Rind|2.3
98|Kuchen|Torte|.25
99|Esstisch|Tisch,Küchentisch,Tische|1.6
100|Schaf|Schafe|1.2
101|Kleiderbügel|Bügel|.42
102|Tafel|Whiteboard,Pinnwand|1.5
103|Serviette|Servietten|.2
104|Fisch|Fische|.3
105|Orange|Mandarine,Apfelsine|.075
106|Kosmetikflasche|Shampoo,Duschgel,Creme,Deo|.18
107|Tastatur|Keyboard|.43
108|Tomate|Tomaten|.07
109|Laterne|Windlicht,Lampe|.3
110|Baumaschine|Bagger,Traktor|5
111|Ventilator|Deckenventilator|.45
112|Gemüse|Salat|.25
113|Banane|Bananen|.19
114|Baseballhandschuh||.3
115|Flugzeug|Flieger|30
116|Maus|Computermaus,Mäuse|.11
117|Zug|Bahn,Straßenbahn,Lok|20
118|Kürbis||.3
119|Fußball|Ball,Bälle|.22
120|Ski|Skier|1.7
121|Koffer|Reisekoffer,Trolley|.65
122|Nachttisch|Nachtschrank,Nachtkästchen,Tisch|.55
123|Teekanne|Kanne|.22
124|Telefon|Festnetztelefon|.2
125|Einkaufswagen|Wagen,Rollwagen|1
126|Kopfhörer|Headset|.19
127|Sportwagen|Auto|4.4
128|Stoppschild|Schild|.75
129|Nachtisch|Dessert,Pudding|.1
130|Roller|Scooter,E Scooter,Tretroller,Motorroller|1.2
131|Kinderwagen|Buggy|1
132|Kran||20
133|Fernbedienung|Controller,Gamepad|.17
134|Kühlschrank|Gefrierschrank|1.7
135|Backofen|Ofen,Herd|.6
136|Zitrone|Zitronen,Limette|.08
137|Ente|Enten|.45
138|Baseballschläger|Schläger|.85
139|Überwachungskamera||.18
140|Katze|Kater,Katzen|.45
141|Krug|Kanne,Karaffe|.25
142|Brokkoli||.15
143|Klavier|Flügel,E Piano,Piano|1.4
144|Pizza||.3
145|Elefant||4
146|Skateboard|Longboard|.8
147|Surfbrett||2
148|Spielzeugpistole|Wasserpistole,Nerf|.3
149|Schlittschuhe|Rollschuhe,Inliner,Skischuhe|.35
150|Gasherd|Herd,Kochfeld|.6
151|Donut||.09
152|Fliege|Schleife|.12
153|Karotte|Möhre,Karotten,Möhren|.17
154|Toilette|Klo,WC|.7
155|Drachen|Lenkdrachen|1
156|Erdbeere|Erdbeeren|.035
157|Ball|Bälle,Gymnastikball,Wasserball|.22
158|Schaufel|Spaten|1
159|Paprika||.09
160|PC|Computer,Rechner,Gaming PC,PC Gehäuse|.48
161|Klopapier|Toilettenpapier,Klorolle|.11
162|Putzmittel|Reiniger,Sprühflasche,Reinigungsmittel|.27
163|Essstäbchen|Stäbchen|.23
164|Mikrowelle||.5
165|Taube|Tauben,Vogel|.32
166|Baseball|Ball|.073
167|Schneidebrett|Brettchen,Brett|.35
168|Couchtisch|Sofatisch,Wohnzimmertisch,Tisch|1
169|Beistelltisch|Tisch|.55
170|Schere||.19
171|Filzstift|Marker,Edding,Textmarker,Stift|.14
172|Pastete||.25
173|Leiter|Trittleiter|1.9
174|Snowboard||1.5
175|Keks|Kekse,Plätzchen|.06
176|Heizung|Heizkörper|1
177|Hydrant||.8
178|Basketball|Ball|.24
179|Zebra||2.3
180|Trauben|Weintrauben|.18
181|Giraffe||4.5
182|Kartoffel|Kartoffeln|.09
183|Wurst|Würstchen|.15
184|Dreirad||.7
185|Geige|Violine|.6
186|Ei|Eier|.06
187|Feuerlöscher||.55
188|Süßigkeiten|Bonbon,Bonbons,Schokolade|.05
189|Feuerwehrauto|Feuerwehr|8
190|Billardkugel|Billard|.057
191|Adapter|Netzteil,Ladegerät|.07
192|Badewanne|Wanne|1.7
193|Rollstuhl||1
194|Golfschläger||1
195|Aktenkoffer||.45
196|Gurke||.3
197|Zigarette|Zigarre|.085
198|Pinsel||.2
199|Birne||.1
200|Sattelschlepper|LKW|12
201|Burger|Hamburger,Cheeseburger|.11
202|Dunstabzugshaube|Abzugshaube|.7
203|Mehrfachsteckdose|Verlängerungskabel,Steckerleiste|.35
204|Zange|Grillzange|.28
205|Tennisschläger|Schläger,Federballschläger|.68
206|Ordner|Aktenordner,Mappe|.32
207|Football||.28
208|Ohrhörer|AirPods,In Ears,Earbuds,Ohrstöpsel|.035
209|Maske|Mundschutz|.18
210|Wasserkocher|Kessel|.25
211|Tennisball|Ball|.067
212|Schiff||60
213|Schaukel||2
214|Kaffeemaschine|Kaffeevollautomat,Espressomaschine|.38
215|Rutsche||3
216|Kutsche||3
217|Zwiebel|Zwiebeln|.075
218|Bohnen|Grüne Bohnen|.12
219|Beamer|Projektor|.32
220|Frisbee|Wurfscheibe|.27
221|Waschmaschine|Trockner,Wäschetrockner|.85
222|Huhn|Hahn,Henne,Hähnchen|.4
223|Drucker||.43
224|Wassermelone|Melone|.3
225|Saxofon|Saxophon|.7
226|Taschentücher|Taschentuch,Kleenex|.2
227|Zahnbürste|Zahnbürsten|.19
228|Eis|Eiscreme,Eistüte|.15
229|Heißluftballon||20
230|Cello||1.2
231|Pommes||.15
232|Waage|Personenwaage,Küchenwaage|.3
233|Pokal|Trophäe|.3
234|Kohl||.2
235|Hotdog|Hot Dog|.17
236|Mixer|Standmixer,Pürierstab|.4
237|Pfirsich||.07
238|Reis||.13
239|Geldbeutel|Portemonnaie,Portmonee,Geldbörse,Brieftasche|.12
240|Volleyball|Ball|.21
241|Hirsch|Reh|1.6
242|Gans||.8
243|Klebeband|Tesafilm,Tape|.09
244|Tablet|iPad|.25
245|Schminke|Kosmetik,Make up|.09
246|Trompete||.5
247|Ananas||.3
248|Golfball|Ball|.043
249|Krankenwagen|Rettungswagen|6
250|Parkuhr||1.3
251|Mango||.11
252|Schlüssel|Schlüsselbund|.07
253|Hürde||1
254|Angel|Angelrute|2.2
255|Medaille||.07
256|Flöte|Querflöte|.5
257|Bürste|Haarbürste,Klobürste|.23
258|Pinguin||.7
259|Megafon|Megaphon|.3
260|Mais|Maiskolben|.2
261|Kopfsalat|Salat|.2
262|Knoblauch||.05
263|Schwan||1.2
264|Hubschrauber|Helikopter|12
265|Frühlingszwiebel|Lauch|.35
266|Sandwich|Butterbrot|.14
267|Nüsse|Nuss|.03
268|Tempolimitschild|Schild|.6
269|Induktionskochfeld|Kochplatte,Herd|.45
270|Besen||1.2
271|Posaune||1.1
272|Pflaume||.045
273|Rikscha||2.4
274|Goldfisch|Fisch|.08
275|Kiwi||.065
276|Router|WLAN Router,Fritzbox,Modem|.22
277|Spielkarte|Karte,Karten,Spielkarten|.09
278|Toaster||.3
279|Garnele|Garnelen|.09
280|Sushi||.05
281|Käse||.12
282|Zettel|Notizzettel,Papier,Blatt,Post It|.15
283|Kirsche|Kirschen|.03
284|Kombizange|Zange|.18
285|CD|DVD,Schallplatte|.12
286|Nudeln|Pasta,Spaghetti|.22
287|Hammer||.32
288|Queue|Billardqueue|1.45
289|Avocado||.11
290|Honigmelone|Melone|.2
291|Thermosflasche|Thermoskanne|.27
292|Pilz|Pilze,Champignon|.06
293|Schraubenzieher|Schraubendreher|.22
294|Seife|Seifenspender|.1
295|Blockflöte|Flöte|.33
296|Bär||1.6
297|Aubergine||.22
298|Tafelschwamm|Schwamm|.13
299|Kokosnuss||.14
300|Lineal|Maßband,Zollstock|.3
301|Schwein||1.2
302|Duschkopf|Dusche,Brause|.2
303|Globus|Weltkugel|.32
304|Chips||.05
305|Steak||.18
306|Zebrastreifenschild|Schild|.6
307|Tacker|Hefter|.15
308|Kamel||2.8
309|Rennwagen|Formel 1|5
310|Granatapfel||.09
311|Spülmaschine|Geschirrspüler|.85
312|Krabbe|Krebs|.15
313|Hoverboard||.6
314|Frikadelle|Bulette,Fleischbällchen|.05
315|Reiskocher||.3
316|Tuba||.9
317|Taschenrechner||.15
318|Papaya||.2
319|Antilope||1.5
320|Papagei|Wellensittich,Vogel|.3
321|Robbe|Seehund|1.6
322|Schmetterling||.07
323|Hantel|Kurzhantel,Hanteln|.32
324|Esel||1.8
325|Löwe||2.2
326|Pissoir|Urinal|.6
327|Delfin||2.4
328|Bohrmaschine|Akkuschrauber|.24
329|Föhn|Haartrockner,Fön|.24
330|Eiertörtchen||.08
331|Qualle||.25
332|Laufband||1.7
333|Feuerzeug||.08
334|Grapefruit||.11
335|Brettspiel|Schach,Schachbrett,Spielbrett|.4
336|Wischmopp|Mopp|1.2
337|Radieschen|Rettich|.05
338|Dampfbrötchen||.08
339|Zielscheibe|Dartscheibe|.45
340|Horn||.5
341|Frühlingsrolle||.1
342|Affe||.6
343|Kaninchen|Hase|.35
344|Federmäppchen|Mäppchen,Federmappe,Etui|.21
345|Yak||2.4
346|Rotkohl||.18
347|Fernglas||.16
348|Spargel||.22
349|Langhantel||1.8
350|Muschel||.09
351|Nudelsuppe|Ramen|.2
352|Kamm||.18
353|Teigtasche||.06
354|Auster||.1
355|Tischtennisschläger|Schläger|.26
356|Schminkpinsel||.16
357|Kettensäge||.8
358|Radiergummi||.05
359|Hummer||.35
360|Durian||.28
361|Okra||.1
362|Lippenstift||.075
363|Schminkspiegel|Spiegel|.2
364|Curlingstein||.28
365|Tischtennisplatte||2.7`;

export const THINGS = LIST.split('\n').map(l => { const [c, name, more, size] = l.split('|'); return { c: +c, name, more: more ? more.split(',') : [], size: +size }; });
const BY = new Map(THINGS.map(t => [t.c, t]));
export const thing = c => BY.get(c);
/** selbst gezeigtes Ding eintragen */
export const addThing = (c, name, size) => BY.set(c, { c, name, more: [], size });
/* so vergleichbar machen: klein, ohne Umlaute, ohne Leerzeichen und Bindestriche */
export const key = s => s.toLowerCase().normalize('NFC').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/^(der|die|das|ein|eine|einen|mein|meine|meinen|dein|deine)\s+/, '').replace(/[^a-z0-9]/g, '');
const INDEX = new Map(), put = (k, c) => { if (!INDEX.has(k)) INDEX.set(k, []); if (!INDEX.get(k).includes(c)) INDEX.get(k).push(c); };
for (const t of THINGS) { put(key(t.name), t.c); t.more.forEach(m => put(key(m), t.c)); }
/* unterscheidet sich höchstens um einen Buchstaben? */
const near = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return e + (a.length - i) + (b.length - j) <= 1;
};
/** Wort -> Nummern der passenden Arten. Versteht Mehrzahl, Zusammensetzungen („Klemmlampe“) und kleine Tippfehler. */
export function find(word) {
  const k = key(word); if (k.length < 2) return [];
  if (INDEX.has(k)) return INDEX.get(k);
  for (const e of ['en', 'er', 'n', 'e', 's']) if (k.endsWith(e) && k.length > e.length + 2 && INDEX.has(k.slice(0, -e.length))) return INDEX.get(k.slice(0, -e.length));
  let best = ''; for (const i of INDEX.keys()) if (i.length > 3 && k.length > i.length && k.endsWith(i) && i.length > best.length) best = i;
  if (best) return INDEX.get(best);
  if (k.length > 3) for (const i of INDEX.keys()) if (i.length > 3 && near(k, i)) return INDEX.get(i);
  return [];
}
/** Vorschläge beim Tippen */
export function hints(word, n = 5) {
  const k = key(word); if (!k) return []; const a = [], b = [];
  for (const t of THINGS) for (const w of [t.name, ...t.more]) { const q = key(w); if (q.startsWith(k)) { a.push(w); break; } if (k.length > 2 && q.includes(k)) { b.push(w); break; } }
  return [...new Set([...a, ...b])].slice(0, n);
}
