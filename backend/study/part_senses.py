"""
What a part of a line is, where nothing else says it (plan 362).

A line lights every part that has a card (study/card_lookup), a point
written on it (study/grammar_detect) or a line of its own
(study/particle_glosses). What was left over was short and common: the
な of 全体的な, a と no lesson's construction claims, a verb in kana two
cards are spelled as (つけて), a word the dictionary lacks (便数). Each
stood dark with nothing to press, and a learner could not tell a gap of
the app's from a part they should have known.

This is the last reader, asked of a part only when every other has said
nothing, and it answers what is true of the part WHATEVER the line means:

- a particle or an ending by what it does, all its uses named at once
  where nothing says which this one is, never one of them picked;
- a verb in kana by every deck verb it could be spelled for
  (`candidates`), each a door to its card: the line decides, and the
  learner reads it;
- a word in kanji that no dictionary here holds, by its kanji;
- a word in kana, by what such a word most often is.

So a line here is never a guess at the sentence. The token says so
(`broad`), and scripts/breakdown_gaps goes on listing it as a gap to
close with a card, a point or a line of its own.
"""
from content import kanji_pool_data
from study import card_lookup, morphology

LANGS = ("en", "fr", "es")

# ── Particles, by the kana the page writes ───────────────────────
_PARTICLES = {
    "は": ("the topic: as for …", "le thème : quant à …", "el tema: en cuanto a …"),
    "が": ("the subject, who or what does it; or, joining two clauses, but", "le sujet, qui ou ce qui agit ; ou, entre deux propositions, mais",
          "el sujeto, quién o qué lo hace; o, entre dos oraciones, pero"),
    "を": ("what the verb acts on (the object)", "ce sur quoi porte le verbe (le complément d'objet)", "aquello sobre lo que recae el verbo (el objeto)"),
    "に": ("to, at, in, for, or by: where, when or to whom", "à, dans, pour ou par : où, quand ou à qui", "a, en, para o por: dónde, cuándo o a quién"),
    "へ": ("toward, to", "vers, à", "hacia, a"),
    "で": ("at, with or by: where it happens, or by what means", "à, avec ou par : le lieu de l'action, ou le moyen", "en, con o por: dónde sucede, o con qué medio"),
    "と": ("with, and; or it marks what is said, thought or called", "avec, et ; ou il marque ce qui est dit, pensé ou nommé", "con, y; o marca lo que se dice, se piensa o se nombra"),
    "も": ("also, too; or even", "aussi ; ou même", "también; o incluso"),
    "の": ("joins a word to the noun after it (of), or stands for a thing or a fact (the one, the fact that)",
          "relie un mot au nom qui suit (de), ou tient lieu d'une chose ou d'un fait (celui, le fait que)",
          "une una palabra al sustantivo que sigue (de), o hace las veces de una cosa o un hecho (el, el hecho de que)"),
    "や": ("and, among other things; or, closing a sentence, a familiar emphasis", "et, entre autres ; ou, en fin de phrase, une insistance familière",
          "y, entre otras cosas; o, al final de la frase, un énfasis familiar"),
    "か": ("makes a question, or says or between two things", "forme une question, ou dit « ou » entre deux choses", "forma una pregunta, o dice «o» entre dos cosas"),
    "から": ("from, since; or because", "de, depuis ; ou parce que", "desde; o porque"),
    "まで": ("until, as far as; or even", "jusqu'à ; ou même", "hasta; o incluso"),
    "より": ("than; or, formal, from", "que (dans une comparaison) ; ou, formel, de", "que (en una comparación); o, formal, desde"),
    "ね": ("asks the listener to agree: isn't it?, right?", "demande l'accord de l'autre : n'est-ce pas ?, hein ?", "busca el acuerdo del otro: ¿verdad?, ¿no?"),
    "よ": ("tells the listener something: you know, I tell you", "apprend quelque chose à l'autre : tu sais, je te dis", "informa al otro: ¿sabes?, te digo"),
    "な": ("feeling, or a wish for agreement: isn't it; after a plain verb, don't", "un sentiment ou une demande d'accord : hein ; après un verbe neutre, une défense : ne … pas",
          "un sentimiento o busca acuerdo: ¿no?; tras un verbo en forma llana, una prohibición: no …"),
    "わ": ("closes the sentence with feeling", "termine la phrase avec sentiment", "cierra la frase con sentimiento"),
    "さ": ("a light touch: you know, you see", "une touche légère : tu sais, tu vois", "un toque ligero: ¿sabes?, mira"),
    "ぞ": ("a strong assertion: I tell you!", "une affirmation appuyée : je te dis !", "una afirmación enfática: ¡te lo digo!"),
    "ぜ": ("a friendly emphasis: let's!, you know", "une insistance amicale : allez !, tu sais", "un énfasis amistoso: ¡vamos!, ¿sabes?"),
    "て": ("the て form: joins what comes before to what follows, or leaves the sentence open", "la forme en て : relie ce qui précède à la suite, ou laisse la phrase en suspens",
          "la forma て: une lo anterior con lo que sigue, o deja la frase abierta"),
    "って": ("spoken: quotes or names (= と, という), or takes up a topic (= は)", "oral : cite ou nomme (= と, という), ou reprend un thème (= は)",
           "oral: cita o nombra (= と, という), o retoma un tema (= は)"),
    "たって": ("spoken: even if, however much (= ても)", "oral : même si, on a beau (= ても)", "oral: aunque, por más que (= ても)"),
    "だって": ("spoken: even, too (= でも)", "oral : même, aussi (= でも)", "oral: incluso, también (= でも)"),
    "ても": ("even if", "même si", "aunque"),
    "でも": ("even, or something like that", "même, ou quelque chose comme ça", "incluso, o algo así"),
    "ちゃ": ("spoken ては: if one …, by doing", "ては à l'oral : si on …, à force de", "ては en el habla: si uno …, a fuerza de"),
    "じゃ": ("spoken では: with, as for; or, before ない, is (not)", "では à l'oral : avec, quant à ; ou, devant ない, (n')est (pas)", "では en el habla: con, en cuanto a; o, ante ない, (no) es"),
    "ば": ("if", "si", "si"),
    "たら": ("if, when; or, after a name, honestly, that one!", "si, quand ; ou, après un nom, celui-là alors !", "si, cuando; o, tras un nombre, ¡hay que ver con …!"),
    "ったら": ("after a name: honestly, that one!; or, at the end, I'm telling you", "après un nom : celui-là alors ! ; ou, à la fin, puisque je te le dis",
             "tras un nombre: ¡hay que ver con …!; o, al final, te lo estoy diciendo"),
    "ながら": ("while; or though", "tout en ; ou bien que", "mientras; o aunque"),
    "けど": ("but, though", "mais, bien que", "pero, aunque"),
    "けれど": ("but, though", "mais, bien que", "pero, aunque"),
    "けれども": ("but, though", "mais, bien que", "pero, aunque"),
    "し": ("and, what's more: one reason among several", "et puis, en plus : une raison parmi d'autres", "y además: una razón entre varias"),
    "ので": ("because, so", "comme, parce que", "como, porque"),
    "のに": ("although; or in order to", "alors que ; ou pour", "aunque; o para"),
    "だけ": ("only, just", "seulement", "solo"),
    "しか": ("nothing but, only (with a negative)", "rien que, seulement (avec une négation)", "nada más que, solo (con una negación)"),
    "さえ": ("even", "même", "incluso"),
    "すら": ("even (written)", "même (écrit)", "incluso (escrito)"),
    "こそ": ("it is this that …: stresses the word before it", "c'est bien … : met en relief le mot qui précède", "es justamente …: destaca la palabra anterior"),
    "ばかり": ("only, nothing but; or, after a number, about", "rien que, ne faire que ; ou, après un nombre, environ", "solo, no hacer más que; o, tras un número, unos"),
    "など": ("and so on, things like", "et cetera, des choses comme", "etcétera, cosas como"),
    "なんて": ("things like …, such a thing as (said lightly, or with surprise)", "des choses comme …, dire que … (dit avec légèreté ou surprise)", "cosas como …, ¡y decir que …! (con ligereza o sorpresa)"),
    "なんか": ("things like …, such as (said lightly)", "des choses comme …, genre (dit avec légèreté)", "cosas como …, tipo (dicho con ligereza)"),
    "とか": ("things like …, or something", "des choses comme …, ou un truc du genre", "cosas como …, o algo así"),
    "くらい": ("about; or at least, to the point of", "environ ; ou au moins, au point de", "unos; o al menos, hasta el punto de"),
    "ぐらい": ("about; or at least, to the point of", "environ ; ou au moins, au point de", "unos; o al menos, hasta el punto de"),
    "ほど": ("as much as, to the point of; or, after a number, about", "autant que, au point de ; ou, après un nombre, environ", "tanto como, hasta el punto de; o, tras un número, unos"),
    "ずつ": ("each, at a time", "chacun, à la fois", "cada uno, a la vez"),
    "きり": ("only; or since, and that was the last", "seulement ; ou depuis, et ce fut la dernière fois", "solo; o desde que, y fue la última vez"),
    "のみ": ("only (written)", "seulement (écrit)", "solo (escrito)"),
    "やら": ("and what with …; or I wonder", "et puis …, entre … et … ; ou je me demande", "que si …; o me pregunto"),
    "なり": ("either …, … or whatever; or as soon as", "ou …, ou autre chose ; ou dès que", "ya sea … o lo que sea; o en cuanto"),
    "つつ": ("while (written); or though", "tout en (écrit) ; ou bien que", "mientras (escrito); o aunque"),
    "しも": ("stresses the word before it, most often with a negative (必ずしも, not always; 誰しも, anyone at all)",
           "met en relief le mot qui précède, surtout avec une négation (必ずしも, pas toujours ; 誰しも, n'importe qui)",
           "destaca la palabra anterior, casi siempre con negación (必ずしも, no siempre; 誰しも, cualquiera)"),
    "ど": ("although (written, old: = けれど); in いくど, times (= 度)", "bien que (écrit, ancien : = けれど) ; dans いくど, fois (= 度)",
          "aunque (escrito, antiguo: = けれど); en いくど, veces (= 度)"),
    "かな": ("I wonder", "je me demande", "me pregunto"),
    "い": ("a rough or familiar touch after か or だ", "une touche rude ou familière après か ou だ", "un toque brusco o familiar tras か o だ"),
    "え": ("an old, soft ending", "une finale douce d'autrefois", "un final suave de antaño"),
    "ん": ("の said short: explains, or means of", "の abrégé : explique, ou veut dire « de »", "の abreviado: explica, o significa «de»"),
}
_SAME_PARTICLE = {"かぁ": "か", "かあ": "か", "なあ": "な", "なぁ": "な", "ねえ": "ね", "ねぇ": "ね", "よお": "よ", "よぉ": "よ", "のっ": "の",
                  "さあ": "さ", "さぁ": "さ", "わあ": "わ", "ばっかり": "ばかり", "ばっか": "ばかり", "ばっかし": "ばかり", "っきり": "きり",
                  "づつ": "ずつ", "程": "ほど", "迄": "まで", "丈": "だけ", "位": "くらい", "等": "など", "ちゃあ": "ちゃ", "じゃあ": "じゃ",
                  "だけど": "けど", "んで": "ので", "んだ": "の", "っつ": "って", "つって": "って", "たっけ": "かな", "なんぞ": "なんか",
                  "っていう": "って", "ちゅう": "って"}

# ── Endings, by the word UniDic files them under ─────────────────
_ENDINGS = {
    "た": ("the past, or something now done: did, has …", "le passé, ou une chose faite : a fait, est …", "el pasado, o algo ya hecho: hizo, ha …"),
    "ます": ("makes the verb polite", "rend le verbe poli", "hace cortés el verbo"),
    "です": ("is, are: the polite copula", "est, sont : la copule polie", "es, son: la cópula cortés"),
    "だ": ("is, are: the plain copula, in one of its forms", "est, sont : la copule neutre, sous une de ses formes", "es, son: la cópula llana, en una de sus formas"),
    "な_noun": ("links the word before it to the noun after it, as a な-adjective does: 静かな町, a quiet town",
              "relie le mot qui précède au nom qui suit, comme un adjectif en な : 静かな町, une ville calme",
              "une la palabra anterior con el sustantivo que sigue, como un adjetivo en な: 静かな町, un pueblo tranquilo"),
    "な_open": ("the な of a な-adjective, whose noun is left unsaid", "le な d'un adjectif en な, dont le nom reste sous-entendu", "el な de un adjetivo en な, cuyo sustantivo queda sin decir"),
    "で_even": ("the copula's て form; with も: even, even if it is", "la forme en て de la copule ; avec も : même, même si c'est", "la forma て de la cópula; con も: incluso, aunque sea"),
    "で_is": ("is …, and: the copula joined to what follows", "est …, et : la copule reliée à la suite", "es …, y: la cópula unida a lo que sigue"),
    "に_copula": ("in that way, as: makes the word before it say how", "de cette façon, en tant que : le mot qui précède dit comment", "de ese modo, como: la palabra anterior dice cómo"),
    "ない": ("not", "ne … pas", "no"),
    "ず": ("not (written, or cut short)", "ne … pas (écrit, ou abrégé)", "no (escrito, o abreviado)"),
    "れる": ("is …ed (the passive); or can; or respect for who does it", "est …é (le passif) ; ou pouvoir ; ou le respect envers celui qui agit",
           "es …ado (la pasiva); o poder; o respeto hacia quien lo hace"),
    "られる": ("is …ed (the passive); or can; or respect for who does it", "est …é (le passif) ; ou pouvoir ; ou le respect envers celui qui agit",
            "es …ado (la pasiva); o poder; o respeto hacia quien lo hace"),
    "せる": ("makes or lets someone do it", "fait faire, ou laisse faire", "hace que alguien lo haga, o se lo permite"),
    "させる": ("makes or lets someone do it", "fait faire, ou laisse faire", "hace que alguien lo haga, o se lo permite"),
    "しめる": ("makes … do or be (written: = させる)", "fait faire, rend … (écrit : = させる)", "hace que …, vuelve … (escrito: = させる)"),
    "たい": ("want to", "vouloir", "querer"),
    "たがる": ("wants to (said of someone else)", "a envie de (dit de quelqu'un d'autre)", "tiene ganas de (dicho de otra persona)"),
    "てる": ("is …ing, has …: ている said short", "est en train de, a … : ている abrégé", "está …ndo, ha …: ている abreviado"),
    "とく": ("do it ahead, leave it done: ておく said short", "faire d'avance, laisser tel quel : ておく abrégé", "hacer de antemano, dejar hecho: ておく abreviado"),
    "ちゃう": ("ends up …ing, does it for good: てしまう said short", "finir par, faire complètement : てしまう abrégé", "acabar …ndo, del todo: てしまう abreviado"),
    "じまう": ("ends up …ing, does it for good: でしまう said short", "finir par, faire complètement : でしまう abrégé", "acabar …ndo, del todo: でしまう abreviado"),
    "らしい": ("it seems, I hear; or just like a …", "il paraît, on dirait ; ou typique de …", "parece, dicen; o propio de …"),
    "まい": ("will not, surely not (written: a negative will or guess)", "ne … pas, sûrement pas (écrit : volonté ou supposition négative)",
           "no …ré, seguro que no (escrito: voluntad o suposición negativa)"),
    "う": ("let's, I'll; or probably", "faisons, je vais ; ou sans doute", "hagamos, voy a; o probablemente"),
    "よう": ("let's, I'll; or probably", "faisons, je vais ; ou sans doute", "hagamos, voy a; o probablemente"),
    "べし": ("must, should (written, old; its べき is 〜べきだ)", "il faut, on doit (écrit, ancien ; son べき est 〜べきだ)", "hay que, se debe (escrito, antiguo; su べき es 〜べきだ)"),
    "たり": ("being, worthy of: the classical copula たる (主たる, main; 学生たる者, one who is a student)",
           "étant, digne de : la copule classique たる (主たる, principal ; 学生たる者, qui est étudiant)",
           "siendo, digno de: la cópula clásica たる (主たる, principal; 学生たる者, quien es estudiante)"),
    "なり": ("is, that is: the classical copula (勇敢なる, brave; 〜なり, it is so)", "est, qui est : la copule classique (勇敢なる, brave ; 〜なり, il en est ainsi)",
           "es, que es: la cópula clásica (勇敢なる, valiente; 〜なり, así es)"),
    "り": ("has …ed, is done: a classical ending (至れり尽くせり, every need seen to)", "a …, est fait : une finale classique (至れり尽くせり, aux petits soins)",
          "ha …, está hecho: un final clásico (至れり尽くせり, con toda clase de atenciones)"),
    "けり": ("was so, one realizes: a classical past (よりけり, it depends)", "était ainsi, on s'en rend compte : un passé classique (よりけり, cela dépend)",
           "era así, uno se da cuenta: un pasado clásico (よりけり, depende)"),
    "き": ("a classical ending: the past, or an adjective's form before a noun (良き友, a good friend)",
          "une finale classique : le passé, ou la forme d'un adjectif devant un nom (良き友, un bon ami)",
          "un final clásico: el pasado, o la forma de un adjetivo ante un sustantivo (良き友, un buen amigo)"),
    "む": ("shall, will: the classical volitional (= う, よう)", "volonté ou futur classique (= う, よう)", "voluntad o futuro clásico (= う, よう)"),
    "じ": ("will not, so as not to: the classical negative will (負けじと, not to be outdone)",
          "ne … pas, pour ne pas : la volonté négative classique (負けじと, pour ne pas être en reste)",
          "no …, para no: la voluntad negativa clásica (負けじと, para no quedarse atrás)"),
    "ごとし": ("like, as if (written, old: = ようだ)", "comme, tel (écrit, ancien : = ようだ)", "como, igual que (escrito, antiguo: = ようだ)"),
    "じゃ": ("is: the copula だ, in old or western speech", "est : la copule だ, dans un parler ancien ou de l'ouest", "es: la cópula だ, en el habla antigua o del oeste"),
    "や": ("is: the copula だ, in Kansai speech", "est : la copule だ, dans le parler du Kansai", "es: la cópula だ, en el habla de Kansai"),
    "なんだ": ("did not (Kansai or old: = なかった)", "n'a pas (Kansai ou ancien : = なかった)", "no … (Kansai o antiguo: = なかった)"),
    "ざます": ("is: です in the affected speech of a rich lady", "est : です dans le parler affecté d'une dame riche", "es: です en el habla afectada de una señora rica"),
    "やがる": ("has the nerve to … (rude)", "a le culot de … (grossier)", "tiene el descaro de … (grosero)"),
    "つう": ("says, is called: という said short (なんつーか, how shall I put it)", "dit, s'appelle : という abrégé (なんつーか, comment dire)",
           "dice, se llama: という abreviado (なんつーか, cómo decirlo)"),
    "へん": ("not (Kansai: = ない)", "ne … pas (Kansai : = ない)", "no (Kansai: = ない)"),
    "ちまう": ("ends up …ing, does it for good (rough: = てしまう)", "finir par, faire complètement (rude : = てしまう)", "acabar …ndo, del todo (brusco: = てしまう)"),
}
_SAME_ENDING = {"ぬ": "ず", "じゃん": "じゃ", "どす": "です", "やす": "ます", "ござんす": "です", "でげす": "です", "っす": "です", "す": "です",
                "られ": "られる", "無い": "ない", "だら": "だ", "たろう": "た", "だろう": "だ", "でしょう": "です", "ちゃる": "てる", "とる": "てる",
                "どく": "とく", "ござる": "です", "ん": "ず"}

# ── What hangs off a word: suffixes and prefixes with no card ────
_SUFFIXES = {
    "人": ("person, people: … who, from …", "personne(s) : qui …, de …", "persona(s): que …, de …"),
    "者": ("one who …, person", "celui qui …, personne", "el que …, persona"),
    "家": ("house; or one whose trade it is (作家, a writer)", "maison ; ou celui dont c'est le métier (作家, un écrivain)", "casa; o quien lo tiene por oficio (作家, un escritor)"),
    "屋": ("shop or trade; or one given to it (頑張り屋, a hard worker)", "boutique ou métier ; ou celui qui y est enclin (頑張り屋, un bosseur)", "tienda u oficio; o quien es dado a ello (頑張り屋, un trabajador)"),
    "ら": ("and the others, plural", "et les autres, pluriel", "y los demás, plural"),
    "っこ": ("the doing of it: with ない, no way it could; or a game of", "le fait de : avec ない, aucune chance que ; ou un jeu de", "el hacerlo: con ない, imposible que; o un juego de"),
    "まくり": ("doing it over and over, like mad", "sans arrêt, à tout-va", "sin parar, a lo loco"),
    "まぎれ": ("out of (a feeling), in a fit of", "sous le coup de, par (un sentiment)", "en un arranque de, por (un sentimiento)"),
    "ぶり": ("the way it is done; or the first time in …", "la façon dont on le fait ; ou pour la première fois depuis …", "la manera de hacerlo; o por primera vez en …"),
    "なり": ("in keeping with, as suits; or doing as told (言いなり)", "à la mesure de, selon ; ou à la merci de (言いなり, qui obéit en tout)", "a la medida de, según; o a merced de (言いなり, que obedece en todo)"),
    "ごと": ("every …; or … and all", "chaque … ; ou … compris, avec", "cada …; o … y todo"),
    "さ": ("makes a noun of the word before it: …ness", "fait un nom du mot qui précède : le caractère …", "hace un sustantivo de la palabra anterior: lo …"),
    "み": ("makes a noun of the word before it: a feel of …", "fait un nom du mot qui précède : une impression de …", "hace un sustantivo de la palabra anterior: un aire …"),
    "的": ("makes an adjective of a noun: …al, …ic, in terms of", "fait un adjectif d'un nom : …el, …ique, du point de vue de", "hace un adjetivo de un sustantivo: …al, …ico, en términos de"),
    "らしい": ("just like a …, typical of", "typique de, digne de", "propio de, típico de"),
    "ぽい": ("…ish, looks or tends to be", "un peu …, qui tend à", "medio …, que tira a"),
    "ぽっち": ("a mere …, no more than", "à peine …, pas plus de", "apenas …, no más de"),
    "がる": ("shows signs of (a feeling), of someone else", "montre qu'il ressent …, dit d'un autre", "muestra que siente …, dicho de otro"),
    "ぶる": ("puts on airs of, plays the …", "se donne des airs de, joue les …", "se da aires de, se las da de …"),
    "がかる": ("tinged with, bordering on", "teinté de, à la limite de", "teñido de, rayano en"),
    "あて": ("addressed to, for", "adressé à, pour", "dirigido a, para"),
    "つけ": ("the regular …, the one one goes to (かかりつけ)", "habituel, celui où l'on va (かかりつけ)", "habitual, al que uno acude (かかりつけ)"),
    "付け": ("attached; or dated (本日付け)", "joint ; ou daté du (本日付け)", "adjunto; o con fecha de (本日付け)"),
    "売り": ("selling, a sale", "vente", "venta"),
    "乗り": ("riding, or seats for (二人乗り, two on one bike)", "à bord, ou à … places (二人乗り, à deux sur un vélo)", "a bordo, o de … plazas (二人乗り, dos en una bici)"),
    "殺し": ("the killing of, a killer", "le meurtre de, un tueur", "la muerte de, un asesino"),
}
_SAME_SUFFIX = {"等": "ら", "共": "ら", "捲り": "まくり", "紛れ": "まぎれ", "振り": "ぶり", "形": "なり", "毎": "ごと", "っぽっち": "ぽっち", "っぽい": "ぽい",
                "宛": "あて", "宛て": "あて", "振る": "ぶる", "や": "屋", "っぷり": "ぶり", "がかっ": "がかる"}
_PREFIXES = {
    "お": ("makes the word polite or gentle", "rend le mot poli ou doux", "hace la palabra cortés o suave"),
    "ご": ("makes the word polite", "rend le mot poli", "hace la palabra cortés"),
    "御": ("makes the word polite", "rend le mot poli", "hace la palabra cortés"),
    "おん": ("makes the word very polite (written)", "rend le mot très poli (écrit)", "hace la palabra muy cortés (escrito)"),
    "親": ("parent; or, before a country, pro-", "parent ; ou, devant un pays, pro-", "padre o madre; o, ante un país, pro-"),
    "最": ("the most …", "le plus …", "el más …"),
}

# ── Words that no card is behind ─────────────────────────────────
_WORDS = {
    "interjection": ("an exclamation: a feeling, a call or a hesitation, said as a sound", "une exclamation : un sentiment, un appel ou une hésitation, dit comme un son",
                     "una exclamación: un sentimiento, una llamada o una vacilación, dicha como un sonido"),
    "scream": ("a scream: eek!, aah!", "un cri : ah !, iiih !", "un grito: ¡ay!, ¡aaah!"),
    "hmm": ("hmm…, um…: thinking it over", "hmm…, euh… : on réfléchit", "mmm…, eh…: uno lo piensa"),
    "giggle": ("a laugh: heh heh, hee hee", "un rire : hé hé, hi hi", "una risa: je je, ji ji"),
    "sigh": ("phew, ah: relief, a breath let out", "ouf, ah : un soulagement, un souffle", "uf, ah: alivio, un respiro"),
    "piece": ("a piece of the word beside it, which the page spells in kana", "un morceau du mot voisin, que la page écrit en kana",
              "un trozo de la palabra vecina, que la página escribe en kana"),
    "え": ("eh?, what?; or, in the middle of speech, er…", "hein ?, quoi ? ; ou, au fil de la parole, euh…", "¿eh?, ¿qué?; o, al hablar, eh…"),
    "あ": ("ah!, oh!; or, in the middle of speech, er…", "ah !, oh ! ; ou, au fil de la parole, euh…", "¡ah!, ¡oh!; o, al hablar, eh…"),
    "は": ("huh?, what?; or a servant's yes", "hein ?, quoi ? ; ou le oui d'un subordonné", "¿eh?, ¿qué?; o el sí de un subordinado"),
    "な": ("hey, look; or what?!, cut short", "hé, dis ; ou quoi ?!, coupé court", "oye, mira; o ¡¿qué?!, cortado"),
    "ねえ": ("hey, say (calling for attention)", "hé, dis (pour attirer l'attention)", "oye, mira (para llamar la atención)"),
    "sound": ("a sound or manner word: it says how something sounds, moves or feels", "un mot de son ou de manière : il dit comment une chose sonne, bouge ou se ressent",
              "una palabra de sonido o de manera: dice cómo algo suena, se mueve o se siente"),
    "katakana": ("a word in katakana the app's dictionary does not have: most often one borrowed from another language, or a name",
                 "un mot en katakana absent du dictionnaire de l'app : le plus souvent un emprunt à une autre langue, ou un nom",
                 "una palabra en katakana que no está en el diccionario de la app: casi siempre un préstamo de otra lengua, o un nombre"),
    "kana": ("a word the app's dictionary does not have, written in kana", "un mot absent du dictionnaire de l'app, écrit en kana", "una palabra que no está en el diccionario de la app, escrita en kana"),
    "conjunction": ("links this sentence to the one before", "relie cette phrase à la précédente", "enlaza esta frase con la anterior"),
    "が": ("(opening a sentence, written) but, however", "(en tête de phrase, écrit) mais, toutefois", "(al inicio de la frase, escrito) pero, sin embargo"),
    "で": ("(spoken) so, and then (= それで)", "(oral) alors, et puis (= それで)", "(oral) así que, y entonces (= それで)"),
    "adnominal": ("says which, or what kind of: a word that stands only before a noun", "dit lequel, ou quel genre de : un mot qui ne va que devant un nom",
                  "dice cuál, o qué tipo de: una palabra que solo va ante un sustantivo"),
    "ending": ("an ending, in a spoken or regional form", "une terminaison, sous une forme orale ou régionale", "una terminación, en una forma oral o regional"),
    "particle": ("a particle, in a spoken or regional form", "une particule, sous une forme orale ou régionale", "una partícula, en una forma oral o regional"),
    "pronoun": ("a word that stands for a person, a thing or a place", "un mot qui tient lieu d'une personne, d'une chose ou d'un lieu", "una palabra que hace las veces de una persona, una cosa o un lugar"),
}
_KIND = {"suffix": ("(suffix) ", "(suffixe) ", "(sufijo) "), "prefix": ("(prefix) ", "(préfixe) ", "(prefijo) ")}
_ONE_OF = ("one of: ", "l'un de : ", "uno de: ")
_BY_KANJI = ("by its kanji: ", "par ses kanji : ", "por sus kanji: ")

_MOST_CANDIDATES = 4


def _line(row: tuple, before: tuple = ("", "", "")) -> dict:
    return {lang: head + text for lang, head, text in zip(LANGS, before, row)}


def _hira(text: str) -> str:
    return morphology.kata_to_hira(text or "")


def _only(text: str, low: str, high: str) -> bool:
    return bool(text) and all(low <= c <= high or c in "ー〜～" for c in text)


def _particle(morphemes, i: int) -> dict | None:
    said = _hira(morphemes[i].surface).rstrip("ーっ〜～")
    row = _PARTICLES.get(_SAME_PARTICLE.get(said, said)) or _PARTICLES.get(morphemes[i].lemma)
    return _line(row) if row else None


def _ending(morphemes, i: int) -> dict | None:
    m = morphemes[i]
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    if m.lemma == "だ":
        if m.surface == "な" and i > 0 and (nxt is None or nxt.pos == "symbol") \
                and (morphemes[i - 1].pos in ("verb", "adjective", "interjection") or morphemes[i - 1].surface in ("せや", "そや")):
            return _line(_PARTICLES["な"])      # (ありがとな, せやな: no な-adjective stands there)
        if m.surface == "な":
            noun = nxt is not None and nxt.pos != "symbol" and not (nxt.pos == "particle" and nxt.surface not in ("の", "ん"))
            return _line(_ENDINGS["な_noun" if noun else "な_open"])
        if m.surface == "で":
            return _line(_ENDINGS["で_even" if nxt is not None and nxt.surface == "も" else "で_is"])
        if m.surface == "に":
            return _line(_ENDINGS["に_copula"])
    row = next((_ENDINGS[k] for k in (m.lemma, _SAME_ENDING.get(m.lemma), _SAME_ENDING.get(m.surface), m.surface) if k in _ENDINGS), None)
    return _line(row) if row else None


def _first_sense(text: str) -> str:
    """The first sense of a card's gloss, its asides left out."""
    depth, out = 0, []
    for c in text or "":
        depth += (c == "(") - (c == ")")
        if depth == 0 and c in ",;/":
            break
        out.append(c)
    return "".join(out).strip() or (text or "")


def _by_kanji(surface: str) -> tuple | None:
    """What each kanji of `surface` means, a language a line: 便 …, 数 …."""
    chars = [c for c in dict.fromkeys(surface) if card_lookup.is_kanji(c)][:4]
    rows = [(c, kanji_pool_data.get(c)) for c in chars]
    if not rows or any(row is None or not row.get("meaning_en") for _, row in rows):
        return None
    return tuple(" + ".join(f"{c} {_first_sense(kanji_pool_data.meaning_of(row, lang))}" for c, row in rows) for lang in LANGS)


def _affix(morphemes, i: int) -> dict | None:
    m = morphemes[i]
    table, same = (_SUFFIXES, _SAME_SUFFIX) if m.pos == "suffix" else (_PREFIXES, {})
    row = next((table[k] for k in (m.surface, same.get(m.surface), m.lemma, same.get(m.lemma)) if k in table), None) or _by_kanji(m.surface)
    return _line(row, _KIND[m.pos]) if row else None


def candidates(morphemes, i: int) -> list[tuple]:
    """(level, entry, raw_id) of the deck verbs a verb in kana may be
    spelled for, the one the tokenizer named first, then by level."""
    m = morphemes[i]
    nxt = morphemes[i + 1] if i + 1 < len(morphemes) else None
    spelled = card_lookup._deck_verbs_spelled(m, nxt)
    spelled.sort(key=lambda hit: ((hit[1].get("kanji") or "") != m.lemma, card_lookup._level_rank(hit[0])))
    return spelled[:_MOST_CANDIDATES]


def _interjection(surface: str) -> dict:
    said = _hira(surface).rstrip("ーっ〜～ぁぃぅぇぉ")
    if said in _WORDS and len(said) <= 2:
        return _line(_WORDS[said])
    if said[:1] == "ん" or said in ("う", "うん", "ふん"):
        return _line(_WORDS["hmm"])
    if said.startswith(("きゃ", "ぎゃ", "ひゃ", "ひい", "うわ", "わ")):
        return _line(_WORDS["scream"])
    if len(said) >= 2 and said[-1] in "へひふほは" and (said[-2] == said[-1] or said[0] in "えうあい"):
        return _line(_WORDS["giggle"])
    if said in ("ほ", "ふ"):
        return _line(_WORDS["sigh"])
    return _line(_WORDS["interjection"])


def say(morphemes, i: int) -> dict | None:
    """The broad line of morphemes[i], or None for a mark or for letters
    that are no Japanese."""
    m = morphemes[i]
    if not any("ぁ" <= c <= "ヿ" or card_lookup.is_kanji(c) or c == "々" for c in m.surface):
        return None
    if m.pos == "particle":
        return _particle(morphemes, i) or _ending(morphemes, i) or _line(_WORDS["particle"])
    if m.pos == "auxiliary":
        return _ending(morphemes, i) or _particle(morphemes, i) or _line(_WORDS["ending"])
    if m.pos in ("suffix", "prefix"):
        said = _affix(morphemes, i)
        if said:
            return said
    if m.pos == "interjection":
        before, after = (morphemes[i - 1] if i else None), (morphemes[i + 1] if i + 1 < len(morphemes) else None)
        if len(m.surface) == 1 and before is not None and after is not None \
                and before.pos not in ("symbol", "particle", "interjection") and after.pos != "symbol":
            return _line(_WORDS["piece"])   # (いまえきついた: the え of 駅, no "eh?")
        return _interjection(m.surface)
    by_kanji = _by_kanji(m.surface)
    if by_kanji:
        return _line(by_kanji, _BY_KANJI)
    if m.pos == "adverb" and (_only(m.surface, "ァ", "ヶ") or len(m.surface) <= 3 or m.surface.endswith(("っと", "ん"))):
        return _line(_WORDS["sound"])
    if m.pos in ("conjunction", "adnominal", "pronoun"):
        return _line(_WORDS[m.surface if m.pos == "conjunction" and m.surface in ("で", "が") else m.pos])
    return _line(_WORDS["katakana" if _only(m.surface, "ァ", "ヶ") else "kana"])


def one_of(hits: list[tuple], glosses: dict) -> dict:
    """The line of a verb in kana, its cards named by their first sense:
    `glosses` is {lang: line of a card}, as a token's card carries them."""
    def name(entry):
        return (entry.get("kanji") or entry.get("kana") or "").split("/")[0]
    return {lang: head + " · ".join(f"{name(entry)} {_first_sense(glosses(entry, lang))}" for _, entry, _ in hits)
            for lang, head in zip(LANGS, _ONE_OF)}
