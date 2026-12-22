// Idiomas del juego. El texto original (español) es la clave; se traduce según el idioma del navegador.
// Idiomas: es, en, pt, fr, de, it, tr, pl, nl, ru. Si el idioma del navegador no está, se usa inglés.
// Para agregar un texto: una fila más en DICT con las 9 traducciones en el orden de LANGS (sin "es").
// Probar otro idioma: agregar ?lang=en (o pt, fr, de, it, tr, pl, nl, ru) a la URL.

export const LANGS = ["es", "en", "pt", "fr", "de", "it", "tr", "pl", "nl", "ru"] as const;
export type Lang = typeof LANGS[number];

function detect(): Lang {
	try {
		const forced = new URLSearchParams(location.search).get("lang");
		const list = [forced, ...(navigator.languages ?? []), navigator.language].filter(Boolean) as string[];
		for (const l of list) {
			const code = l.toLowerCase().split(/[-_]/)[0] as Lang;
			if ((LANGS as readonly string[]).includes(code)) return code;
		}
	} catch { /* */ }
	return "en";
}

export const LANG: Lang = detect();

const DICT: Record<string, string[]> = {
	"Cargando…": ["Loading…", "Carregando…", "Chargement…", "Lädt…", "Caricamento…", "Yükleniyor…", "Ładowanie…", "Laden…", "Загрузка…"],
	"Mundo {0}": ["World {0}", "Mundo {0}", "Monde {0}", "Welt {0}", "Mondo {0}", "Dünya {0}", "Świat {0}", "Wereld {0}", "Мир {0}"],
	"MUNDO {0}": ["WORLD {0}", "MUNDO {0}", "MONDE {0}", "WELT {0}", "MONDO {0}", "DÜNYA {0}", "ŚWIAT {0}", "WERELD {0}", "МИР {0}"],
	"Excavar": ["Dig!", "Cavar", "Creuser", "Graben", "Scava", "Kaz", "Kop", "Graaf", "Копать"],
	"Reiniciar juego": ["Restart game", "Reiniciar jogo", "Recommencer", "Neu starten", "Ricomincia", "Oyunu sıfırla", "Od nowa", "Opnieuw", "Сброс"],
	"¿Seguro?": ["Are you sure?", "Tem certeza?", "Tu es sûr ?", "Bist du sicher?", "Sei sicuro?", "Emin misin?", "Na pewno?", "Weet je het zeker?", "Вы уверены?"],
	"Se borra todo: monedas, mejoras,\nbrocas, pinturas y mundos.": ["Everything will be erased: coins,\nupgrades, drills, paints and worlds.", "Tudo será apagado: moedas, melhorias,\nbrocas, pinturas e mundos.", "Tout sera effacé : pièces, améliorations,\nforets, peintures et mondes.", "Alles wird gelöscht: Münzen, Upgrades,\nBohrer, Lackierungen und Welten.", "Verrà cancellato tutto: monete,\npotenziamenti, punte, vernici e mondi.", "Her şey silinecek: altınlar, geliştirmeler,\nmatkaplar, boyalar ve dünyalar.", "Wszystko zostanie usunięte: monety,\nulepszenia, wiertła, lakiery i światy.", "Alles wordt gewist: munten, upgrades,\nboren, verf en werelden.", "Всё будет удалено: монеты, улучшения,\nбуры, краски и миры."],
	"No": ["No", "Não", "Non", "Nein", "No", "Hayır", "Nie", "Nee", "Нет"],
	"Sí": ["Yes", "Sim", "Oui", "Ja", "Sì", "Evet", "Tak", "Ja", "Да"],
	"Efectos": ["Sounds", "Efeitos", "Effets", "Effekte", "Effetti", "Efektler", "Efekty", "Effecten", "Звуки"],
	"Salir": ["Quit", "Sair", "Quitter", "Beenden", "Esci", "Çık", "Wyjdź", "Stoppen", "Выйти"],
	"¡UNE PARA MÁS FUERZA!": ["MATCH FOR POWER!", "JUNTE PARA MAIS FORÇA!", "FUSIONNE POUR PLUS DE FORCE !", "VERBINDE FÜR MEHR KRAFT!", "UNISCI PER PIÙ POTENZA!", "GÜÇ İÇİN BİRLEŞTİR!", "ŁĄCZ, BY ZYSKAĆ MOC!", "COMBINEER VOOR KRACHT!", "СОЕДИНЯЙ ДЛЯ СИЛЫ!"],
	"¡UNE PARA ACELERAR!": ["MATCH FOR SPEED!", "JUNTE PARA ACELERAR!", "FUSIONNE POUR ACCÉLÉRER !", "VERBINDE FÜR TEMPO!", "UNISCI PER ACCELERARE!", "HIZ İÇİN BİRLEŞTİR!", "ŁĄCZ, BY PRZYSPIESZYĆ!", "COMBINEER VOOR SNELHEID!", "СОЕДИНЯЙ ДЛЯ СКОРОСТИ!"],
	"¡TOCA PARA REPARAR!": ["TAP TO REPAIR!", "TOQUE PARA CONSERTAR!", "TOUCHE POUR RÉPARER !", "TIPPEN ZUM REPARIEREN!", "TOCCA PER RIPARARE!", "TAMİR İÇİN DOKUN!", "DOTKNIJ, BY NAPRAWIĆ!", "TIK OM TE REPAREREN!", "НАЖМИ, ЧТОБЫ ПОЧИНИТЬ!"],
	"¡MEJORA TU TALADRO!": ["UPGRADE YOUR DRILL!", "MELHORE SUA BROCA!", "AMÉLIORE TA FOREUSE !", "VERBESSERE DEINEN BOHRER!", "POTENZIA LA TRIVELLA!", "MATKABINI GELİŞTİR!", "ULEPSZ WIERTŁO!", "VERBETER JE BOOR!", "УЛУЧШИ БУР!"],
	"Modo fácil": ["Easy mode", "Modo fácil", "Mode facile", "Einfach", "Modalità facile", "Kolay mod", "Tryb łatwy", "Makkelijk", "Лёгкий режим"],
	"¿Modo fácil?": ["Easy mode?", "Modo fácil?", "Mode facile ?", "Einfacher Modus?", "Modalità facile?", "Kolay mod?", "Tryb łatwy?", "Makkelijke modus?", "Лёгкий режим?"],
	"Toca una gema y se une sola": ["Tap a gem and it merges by itself", "Toque uma gema e ela se junta sozinha", "Touche une gemme, elle fusionne toute seule", "Tippe auf ein Juwel, es verbindet sich allein", "Tocca una gemma e si unisce da sola", "Bir mücevhere dokun, kendi birleşsin", "Dotknij klejnot, a połączy się sam", "Tik op een edelsteen, hij voegt zelf samen", "Нажми на камень — он сам соединится"],
	"Música": ["Music", "Música", "Musique", "Musik", "Musica", "Müzik", "Muzyka", "Muziek", "Музыка"],
	"Potencia": ["Power", "Potência", "Puissance", "Kraft", "Potenza", "Güç", "Moc", "Kracht", "Мощность"],
	"Blindaje": ["Armor", "Blindagem", "Blindage", "Panzerung", "Corazza", "Zırh", "Pancerz", "Pantser", "Броня"],
	"Calor": ["Heat", "Calor", "Chaleur", "Hitze", "Calore", "Isı", "Ciepło", "Hitte", "Нагрев"],
	"Láser": ["Laser", "Laser", "Laser", "Laser", "Laser", "Lazer", "Laser", "Laser", "Лазер"],
	"Acero": ["Steel", "Aço", "Acier", "Stahl", "Acciaio", "Çelik", "Stal", "Staal", "Сталь"],
	"Arcoíris": ["Rainbow", "Arco-íris", "Arc-en-ciel", "Regenbogen", "Arcobaleno", "Gökkuşağı", "Tęcza", "Regenboog", "Радуга"],
	"Tigre": ["Tiger", "Tigre", "Tigre", "Tiger", "Tigre", "Kaplan", "Tygrys", "Tijger", "Тигр"],
	"Medianoche": ["Midnight", "Meia-noite", "Minuit", "Mitternacht", "Mezzanotte", "Gece yarısı", "Północ", "Middernacht", "Полночь"],
	"Galaxia": ["Galaxy", "Galáxia", "Galaxie", "Galaxie", "Galassia", "Galaksi", "Galaktyka", "Melkweg", "Галактика"],
	"Oro": ["Gold", "Ouro", "Or", "Gold", "Oro", "Altın", "Złoto", "Goud", "Золото"],
	"Cristal": ["Crystal", "Cristal", "Cristal", "Kristall", "Cristallo", "Kristal", "Kryształ", "Kristal", "Кристалл"],
	"Magma": ["Magma", "Magma", "Magma", "Magma", "Magma", "Magma", "Magma", "Magma", "Магма"],
	"Titanio": ["Titanium", "Titânio", "Titane", "Titan", "Titanio", "Titanyum", "Tytan", "Titanium", "Титан"],
	"Ámbar": ["Amber", "Âmbar", "Ambre", "Bernstein", "Ambra", "Kehribar", "Bursztyn", "Barnsteen", "Янтарь"],
	"Esmeralda": ["Emerald", "Esmeralda", "Émeraude", "Smaragd", "Smeraldo", "Zümrüt", "Szmaragd", "Smaragd", "Изумруд"],
	"Rubí": ["Ruby", "Rubi", "Rubis", "Rubin", "Rubino", "Yakut", "Rubin", "Robijn", "Рубин"],
	"Amarillo": ["Yellow", "Amarelo", "Jaune", "Gelb", "Giallo", "Sarı", "Żółty", "Geel", "Жёлтый"],
	"Rojo": ["Red", "Vermelho", "Rouge", "Rot", "Rosso", "Kırmızı", "Czerwony", "Rood", "Красный"],
	"Naranja": ["Orange", "Laranja", "Orange", "Orange", "Arancione", "Turuncu", "Pomarańczowy", "Oranje", "Оранжевый"],
	"Lima": ["Lime", "Lima", "Citron vert", "Limette", "Lime", "Limon", "Limonkowy", "Limoen", "Лайм"],
	"Azul": ["Blue", "Azul", "Bleu", "Blau", "Blu", "Mavi", "Niebieski", "Blauw", "Синий"],
	"Verde": ["Green", "Verde", "Vert", "Grün", "Verde", "Yeşil", "Zielony", "Groen", "Зелёный"],
	"Rosa": ["Pink", "Rosa", "Rose", "Rosa", "Rosa", "Pembe", "Różowy", "Roze", "Розовый"],
	"Morado": ["Purple", "Roxo", "Violet", "Lila", "Viola", "Mor", "Fioletowy", "Paars", "Фиолетовый"],
	"Cian": ["Cyan", "Ciano", "Cyan", "Cyan", "Ciano", "Camgöbeği", "Cyjan", "Cyaan", "Голубой"],
	"Turquesa": ["Turquoise", "Turquesa", "Turquoise", "Türkis", "Turchese", "Turkuaz", "Turkus", "Turkoois", "Бирюза"],
	"Plata": ["Silver", "Prata", "Argent", "Silber", "Argento", "Gümüş", "Srebrny", "Zilver", "Серебро"],
	"Magenta": ["Magenta", "Magenta", "Magenta", "Magenta", "Magenta", "Macenta", "Magenta", "Magenta", "Маджента"],
	"Gemas": ["Gems", "Gemas", "Gemmes", "Edelsteine", "Gemme", "Taşlar", "Klejnoty", "Edelstenen", "Самоцветы"],
	"Obsidiana": ["Obsidian", "Obsidiana", "Obsidienne", "Obsidian", "Ossidiana", "Obsidyen", "Obsydian", "Obsidiaan", "Обсидиан"],
	"Estelar": ["Stellar", "Estelar", "Stellaire", "Stellar", "Stellare", "Yıldız", "Gwiezdna", "Sterren", "Звёздная"],
	"Marshmallow": ["Marshmallow", "Marshmallow", "Guimauve", "Marshmallow", "Marshmallow", "Marshmallow", "Pianka", "Marshmallow", "Маршмеллоу"],
	"Cake": ["Cake", "Bolo", "Gâteau", "Kuchen", "Torta", "Pasta", "Tort", "Taart", "Торт"],
	"Cuarzo": ["Quartz", "Quartzo", "Quartz", "Quarz", "Quarzo", "Kuvars", "Kwarc", "Kwarts", "Кварц"],
	"Jade": ["Jade", "Jade", "Jade", "Jade", "Giada", "Yeşim", "Jadeit", "Jade", "Нефрит"],
	"Zafiro": ["Sapphire", "Safira", "Saphir", "Saphir", "Zaffiro", "Safir", "Szafir", "Saffier", "Сапфир"],
	"Topacio": ["Topaz", "Topázio", "Topaze", "Topas", "Topazio", "Topaz", "Topaz", "Topaas", "Топаз"],
	"Amatista": ["Amethyst", "Ametista", "Améthyste", "Amethyst", "Ametista", "Ametist", "Ametyst", "Amethist", "Аметист"],
	"Ópalo": ["Opal", "Opala", "Opale", "Opal", "Opale", "Opal", "Opal", "Opaal", "Опал"],
	"Granate": ["Garnet", "Granada", "Grenat", "Granat", "Granato", "Lal", "Granat", "Granaat", "Гранат"],
	"Ónix": ["Onyx", "Ônix", "Onyx", "Onyx", "Onice", "Oniks", "Onyks", "Onyx", "Оникс"],
	"Perla": ["Pearl", "Pérola", "Perle", "Perle", "Perla", "İnci", "Perła", "Parel", "Жемчуг"],
	"Citrino": ["Citrine", "Citrino", "Citrine", "Citrin", "Citrino", "Sitrin", "Cytryn", "Citrien", "Цитрин"],
	"Aguamarina": ["Aquamarine", "Água-marinha", "Aigue-marine", "Aquamarin", "Acquamarina", "Akuamarin", "Akwamaryn", "Aquamarijn", "Аквамарин"],
	"Coral": ["Coral", "Coral", "Corail", "Koralle", "Corallo", "Mercan", "Koral", "Koraal", "Коралл"],
	"Peridoto": ["Peridot", "Peridoto", "Péridot", "Peridot", "Peridoto", "Peridot", "Perydot", "Peridoot", "Перидот"],
	"Tanzanita": ["Tanzanite", "Tanzanita", "Tanzanite", "Tansanit", "Tanzanite", "Tanzanit", "Tanzanit", "Tanzaniet", "Танзанит"],
	"Alejandrita": ["Alexandrite", "Alexandrita", "Alexandrite", "Alexandrit", "Alessandrite", "Aleksandrit", "Aleksandryt", "Alexandriet", "Александрит"],
	"Diamante": ["Diamond", "Diamante", "Diamant", "Diamant", "Diamante", "Elmas", "Diament", "Diamant", "Алмаз"],
	"Tierra": ["Dirt", "Terra", "Terre", "Erde", "Terra", "Toprak", "Ziemia", "Aarde", "Земля"],
	"Arcilla": ["Clay", "Argila", "Argile", "Lehm", "Argilla", "Kil", "Glina", "Klei", "Глина"],
	"Roca": ["Rock", "Rocha", "Roche", "Fels", "Roccia", "Kaya", "Skała", "Rots", "Камень"],
	"Profundo": ["Deep", "Profundo", "Profond", "Tiefe", "Profondo", "Derin", "Głębia", "Diep", "Глубина"],
	"Malvavisco": ["Marshmallow", "Marshmallow", "Guimauve", "Marshmallow", "Marshmallow", "Marshmallow", "Pianka", "Marshmallow", "Зефир"],
	"Nube": ["Cloud", "Nuvem", "Nuage", "Wolke", "Nuvola", "Bulut", "Chmurka", "Wolk", "Облако"],
	"Frambuesa": ["Raspberry", "Framboesa", "Framboise", "Himbeere", "Lampone", "Ahududu", "Malina", "Framboos", "Малина"],
	"Regaliz": ["Licorice", "Alcaçuz", "Réglisse", "Lakritz", "Liquirizia", "Meyan", "Lukrecja", "Drop", "Лакрица"],
	"Algodón": ["Cotton candy", "Algodão-doce", "Barbe à papa", "Zuckerwatte", "Zucchero filato", "Pamuk şeker", "Wata cukrowa", "Suikerspin", "Сахарная вата"],
	"Mora": ["Blackberry", "Amora", "Mûre", "Brombeere", "Mora", "Böğürtlen", "Jeżyna", "Braam", "Ежевика"],
	"Chicle": ["Bubblegum", "Chiclete", "Chewing-gum", "Kaugummi", "Gomma", "Sakız", "Guma", "Kauwgom", "Жвачка"],
	"Caramelo": ["Caramel", "Caramelo", "Caramel", "Karamell", "Caramello", "Karamel", "Karmel", "Karamel", "Карамель"],
	"Frutos rojos": ["Berries", "Frutas vermelhas", "Fruits rouges", "Beeren", "Frutti rossi", "Orman meyvesi", "Owoce leśne", "Bessen", "Ягоды"],
	"Gomita": ["Gummy", "Jujuba", "Bonbon", "Gummibär", "Gommosa", "Jelibon", "Żelek", "Snoepje", "Мармелад"],
	"Uva": ["Grape", "Uva", "Raisin", "Traube", "Uva", "Üzüm", "Winogrono", "Druif", "Виноград"],
	"Crema": ["Cream", "Creme", "Crème", "Sahne", "Panna", "Krema", "Krem", "Room", "Крем"],
	"Bizcocho": ["Sponge", "Pão de ló", "Génoise", "Biskuit", "Pan di Spagna", "Pandispanya", "Biszkopt", "Biscuit", "Бисквит"],
	"Chocolate": ["Chocolate", "Chocolate", "Chocolat", "Schokolade", "Cioccolato", "Çikolata", "Czekolada", "Chocolade", "Шоколад"],
	"Cacao": ["Cocoa", "Cacau", "Cacao", "Kakao", "Cacao", "Kakao", "Kakao", "Cacao", "Какао"],
	"Merengue": ["Meringue", "Merengue", "Meringue", "Baiser", "Meringa", "Beze", "Beza", "Meringue", "Безе"],
	"Frutilla": ["Strawberry", "Morango", "Fraise", "Erdbeere", "Fragola", "Çilek", "Truskawka", "Aardbei", "Клубника"],
	"Mermelada": ["Jam", "Geleia", "Confiture", "Marmelade", "Marmellata", "Reçel", "Dżem", "Jam", "Джем"],
	"Cereza": ["Cherry", "Cereja", "Cerise", "Kirsche", "Ciliegia", "Kiraz", "Wiśnia", "Kers", "Вишня"],
	"Vainilla": ["Vanilla", "Baunilha", "Vanille", "Vanille", "Vaniglia", "Vanilya", "Wanilia", "Vanille", "Ваниль"],
	"Celeste": ["Sky blue", "Azul-claro", "Bleu ciel", "Himmelblau", "Celeste", "Açık mavi", "Błękit", "Hemelsblauw", "Небесный"],
	"Lila": ["Lilac", "Lilás", "Lilas", "Flieder", "Lilla", "Leylak", "Liliowy", "Lila", "Сиреневый"],
	"Tierra Firme": ["Solid Ground", "Terra Firme", "Terre Ferme", "Festland", "Terraferma", "Sağlam Toprak", "Twardy Grunt", "Vaste Grond", "Твёрдая земля"],
	"Valle de Ceniza": ["Ash Valley", "Vale das Cinzas", "Vallée des Cendres", "Aschetal", "Valle di Cenere", "Kül Vadisi", "Dolina Popiołu", "Asvallei", "Пепельная долина"],
	"Cuevas de Cristal": ["Crystal Caves", "Cavernas de Cristal", "Grottes de Cristal", "Kristallhöhlen", "Grotte di Cristallo", "Kristal Mağaraları", "Kryształowe Jaskinie", "Kristalgrotten", "Хрустальные пещеры"],
	"Reino Musgoso": ["Mossy Kingdom", "Reino Musgoso", "Royaume Moussu", "Moosreich", "Regno Muschioso", "Yosunlu Krallık", "Omszałe Królestwo", "Mosrijk", "Моховое царство"],
	"Órbita Lunar": ["Lunar Orbit", "Órbita Lunar", "Orbite Lunaire", "Mondumlaufbahn", "Orbita Lunare", "Ay Yörüngesi", "Orbita Księżyca", "Maanbaan", "Лунная орбита"],
	"Nebulosa Carmesí": ["Crimson Nebula", "Nebulosa Carmesim", "Nébuleuse Pourpre", "Purpurnebel", "Nebulosa Cremisi", "Kızıl Bulutsu", "Karmazynowa Mgławica", "Karmijnnevel", "Багровая туманность"],
	"Cinturón de Asteroides": ["Asteroid Belt", "Cinturão de Asteroides", "Ceinture d'Astéroïdes", "Asteroidengürtel", "Fascia di Asteroidi", "Asteroit Kuşağı", "Pas Planetoid", "Planetoïdengordel", "Пояс астероидов"],
	"Velocidad de la Luz": ["Speed of Light", "Velocidade da Luz", "Vitesse de la Lumière", "Lichtgeschwindigkeit", "Velocità della Luce", "Işık Hızı", "Prędkość Światła", "Lichtsnelheid", "Скорость света"],
	"Polvo lunar": ["Moon dust", "Poeira lunar", "Poussière lunaire", "Mondstaub", "Polvere lunare", "Ay tozu", "Pył księżycowy", "Maanstof", "Лунная пыль"],
	"Órbita": ["Orbit", "Órbita", "Orbite", "Umlaufbahn", "Orbita", "Yörünge", "Orbita", "Baan", "Орбита"],
	"Nebulosa": ["Nebula", "Nebulosa", "Nébuleuse", "Nebel", "Nebulosa", "Bulutsu", "Mgławica", "Nevel", "Туманность"],
	"Vacío": ["Void", "Vazio", "Vide", "Leere", "Vuoto", "Boşluk", "Próżnia", "Leegte", "Пустота"],
	"Gas rosa": ["Pink gas", "Gás rosa", "Gaz rose", "Rosa Gas", "Gas rosa", "Pembe gaz", "Różowy gaz", "Roze gas", "Розовый газ"],
	"Polvo estelar": ["Stardust", "Poeira estelar", "Poussière d'étoiles", "Sternenstaub", "Polvere di stelle", "Yıldız tozu", "Gwiezdny pył", "Sterrenstof", "Звёздная пыль"],
	"Asteroides": ["Asteroids", "Asteroides", "Astéroïdes", "Asteroiden", "Asteroidi", "Asteroitler", "Planetoidy", "Planetoïden", "Астероиды"],
	"Hielo": ["Ice", "Gelo", "Glace", "Eis", "Ghiaccio", "Buz", "Lód", "IJs", "Лёд"],
	"Hierro": ["Iron", "Ferro", "Fer", "Eisen", "Ferro", "Demir", "Żelazo", "IJzer", "Железо"],
	"Hiperespacio": ["Hyperspace", "Hiperespaço", "Hyperespace", "Hyperraum", "Iperspazio", "Hiperuzay", "Nadprzestrzeń", "Hyperruimte", "Гиперпространство"],
	"Túnel de luz": ["Light tunnel", "Túnel de luz", "Tunnel de lumière", "Lichttunnel", "Tunnel di luce", "Işık tüneli", "Tunel światła", "Lichttunnel", "Туннель света"],
	"Púlsar": ["Pulsar", "Pulsar", "Pulsar", "Pulsar", "Pulsar", "Pulsar", "Pulsar", "Pulsar", "Пульсар"],
	"Agujero negro": ["Black hole", "Buraco negro", "Trou noir", "Schwarzes Loch", "Buco nero", "Kara delik", "Czarna dziura", "Zwart gat", "Чёрная дыра"],
	"Nubes de Malvavisco": ["Marshmallow Clouds", "Nuvens de Marshmallow", "Nuages de Guimauve", "Marshmallowwolken", "Nuvole di Marshmallow", "Marshmallow Bulutları", "Piankowe Chmury", "Marshmallowwolken", "Зефирные облака"],
	"Bosque de Algodón": ["Cotton Candy Forest", "Floresta de Algodão-Doce", "Forêt Barbe à Papa", "Zuckerwattewald", "Bosco di Zucchero Filato", "Pamuk Şeker Ormanı", "Las Waty Cukrowej", "Suikerspinbos", "Лес сахарной ваты"],
	"Valle Chicle": ["Bubblegum Valley", "Vale do Chiclete", "Vallée Chewing-gum", "Kaugummital", "Valle della Gomma", "Sakız Vadisi", "Gumowa Dolina", "Kauwgomvallei", "Жвачная долина"],
	"Lago de Gomitas": ["Gummy Lake", "Lago de Jujubas", "Lac des Bonbons", "Gummibärchensee", "Lago delle Gommose", "Jelibon Gölü", "Żelkowe Jezioro", "Snoepjesmeer", "Мармеладное озеро"],
	"Pastel de Chocolate": ["Chocolate Cake", "Bolo de Chocolate", "Gâteau au Chocolat", "Schokoladenkuchen", "Torta al Cioccolato", "Çikolatalı Pasta", "Tort Czekoladowy", "Chocoladetaart", "Шоколадный торт"],
	"Torta de Frutilla": ["Strawberry Cake", "Bolo de Morango", "Gâteau à la Fraise", "Erdbeertorte", "Torta di Fragole", "Çilekli Pasta", "Tort Truskawkowy", "Aardbeientaart", "Клубничный торт"],
	"Selva Negra": ["Black Forest", "Floresta Negra", "Forêt-Noire", "Schwarzwälder", "Foresta Nera", "Kara Orman", "Szwarcwaldzki", "Zwarte Woud", "Шварцвальд"],
	"Torta Arcoíris": ["Rainbow Cake", "Bolo Arco-Íris", "Gâteau Arc-en-ciel", "Regenbogentorte", "Torta Arcobaleno", "Gökkuşağı Pastası", "Tęczowy Tort", "Regenboogtaart", "Радужный торт"],
	"NÚCLEO\nvacío": ["CORE\nempty", "NÚCLEO\nvazio", "NOYAU\nvide", "KERN\nleer", "NUCLEO\nvuoto", "ÇEKİRDEK\nboş", "RDZEŃ\npusty", "KERN\nleeg", "ЯДРО\nпусто"],
	"GEMAS DE {0}": ["{0} GEMS", "GEMAS DE {0}", "GEMMES · {0}", "EDELSTEINE · {0}", "GEMME · {0}", "TAŞLAR · {0}", "KLEJNOTY · {0}", "EDELSTENEN · {0}", "САМОЦВЕТЫ · {0}"],
	"COLECCIÓN DE GEMAS": ["GEM COLLECTION", "COLEÇÃO DE GEMAS", "COLLECTION DE GEMMES", "EDELSTEINSAMMLUNG", "COLLEZIONE DI GEMME", "TAŞ KOLEKSİYONU", "KOLEKCJA KLEJNOTÓW", "EDELSTEENCOLLECTIE", "КОЛЛЕКЦИЯ САМОЦВЕТОВ"],
	"2 gemas iguales → la siguiente gema. Cada gema nueva empieza a caer.": ["2 equal gems → the next gem. Each new gem starts to drop.", "2 gemas iguais → a próxima gema. Cada gema nova começa a cair.", "2 gemmes identiques → la suivante. Chaque nouvelle gemme commence à tomber.", "2 gleiche Steine → der nächste Stein. Jeder neue Stein fällt ab jetzt.", "2 gemme uguali → la successiva. Ogni nuova gemma inizia a cadere.", "2 aynı taş → sonraki taş. Her yeni taş düşmeye başlar.", "2 takie same klejnoty → następny. Każdy nowy zaczyna wypadać.", "2 gelijke stenen → de volgende. Elke nieuwe steen begint te vallen.", "2 одинаковых камня → следующий. Каждый новый начинает выпадать."],
	"GUARDIÁN": ["GUARDIAN", "GUARDIÃO", "GARDIEN", "WÄCHTER", "GUARDIANO", "BEKÇİ", "STRAŻNIK", "BEWAKER", "СТРАЖ"],
	"Común": ["Common", "Comum", "Commune", "Gewöhnlich", "Comune", "Sıradan", "Zwykły", "Gewoon", "Обычный"],
	"Poco común": ["Uncommon", "Incomum", "Peu commune", "Ungewöhnlich", "Non comune", "Nadir", "Niezwykły", "Ongewoon", "Необычный"],
	"Rara": ["Rare", "Rara", "Rare", "Selten", "Rara", "Ender", "Rzadki", "Zeldzaam", "Редкий"],
	"Épica": ["Epic", "Épica", "Épique", "Episch", "Epica", "Destansı", "Epicki", "Episch", "Эпический"],
	"Legendaria": ["Legendary", "Lendária", "Légendaire", "Legendär", "Leggendaria", "Efsanevi", "Legendarny", "Legendarisch", "Легендарный"],
	"Mítica": ["Mythic", "Mítica", "Mythique", "Mythisch", "Mitica", "Mitik", "Mityczny", "Mythisch", "Мифический"],
	"Divina": ["Divine", "Divina", "Divine", "Göttlich", "Divina", "İlahi", "Boski", "Goddelijk", "Божественный"],
};

const COL = LANGS.indexOf(LANG) - 1;   // columna en DICT (-1 = español, el original)

/** Traduce un texto del juego (escrito en español). {0}, {1}… se reemplazan por args. */
export function t(es: string, ...args: (string | number)[]): string {
	let s = es;
	if (COL >= 0) {
		const row = DICT[es];
		if (row) s = row[COL] || row[0];
		else if (process.env.NODE_ENV === "development") console.warn("[i18n] sin traducir:", es);
	}
	return args.length ? s.replace(/\{(\d+)\}/g, (_m, i) => String(args[+i])) : s;
}

/** Mayúsculas según el idioma (en turco i → İ). */
export const upper = (s: string) => s.toLocaleUpperCase(LANG);
