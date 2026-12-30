// The Rewards program's own words in the languages the rest of the app speaks. What a store owner types (tier names,
// perks, notes, event names) is never translated. English is the key, so the English text lives in one place only.
// Order of every row: es, fr, de, pt, it, nl.
const LANGS = ["es", "fr", "de", "pt", "it", "nl"];

const ROWS = {
  "Rewards": ["Recompensas", "Récompenses", "Prämien", "Recompensas", "Premi", "Beloningen"],
  "Your rewards": ["Tus recompensas", "Vos récompenses", "Ihre Prämien", "Suas recompensas", "I tuoi premi", "Jouw beloningen"],
  "points": ["puntos", "points", "Punkte", "pontos", "punti", "punten"],
  "{n} points": ["{n} puntos", "{n} points", "{n} Punkte", "{n} pontos", "{n} punti", "{n} punten"],
  "{n} points = {x}": ["{n} puntos = {x}", "{n} points = {x}", "{n} Punkte = {x}", "{n} pontos = {x}", "{n} punti = {x}", "{n} punten = {x}"],
  "tier": ["nivel", "niveau", "Stufe", "nível", "livello", "niveau"],
  "{n} points to {x}": ["{n} puntos para {x}", "{n} points avant {x}", "Noch {n} Punkte bis {x}", "{n} pontos para {x}", "{n} punti per {x}", "Nog {n} punten tot {x}"],
  "You're at the top tier": ["Estás en el nivel más alto", "Vous êtes au niveau le plus élevé", "Sie haben die höchste Stufe erreicht", "Você está no nível mais alto", "Sei al livello più alto", "Je hebt het hoogste niveau"],
  "Progress to the next tier": ["Progreso hacia el siguiente nivel", "Progression vers le niveau suivant", "Fortschritt zur nächsten Stufe", "Progresso até o próximo nível", "Progressi verso il livello successivo", "Voortgang naar het volgende niveau"],
  "Earn points on every order": ["Gana puntos con cada pedido", "Gagnez des points à chaque commande", "Sammeln Sie Punkte bei jeder Bestellung", "Ganhe pontos em cada pedido", "Guadagna punti con ogni ordine", "Spaar punten bij elke bestelling"],
  "Turn them into store credit{rate}. Win auctions for bonus points.": ["Conviértelos en crédito de la tienda{rate}. Gana subastas para conseguir puntos extra.", "Échangez-les contre un crédit en boutique{rate}. Remportez des enchères pour des points bonus.", "Tauschen Sie sie in Shop-Guthaben um{rate}. Gewonnene Auktionen bringen Bonuspunkte.", "Troque por crédito na loja{rate}. Ganhe leilões e receba pontos extras.", "Trasformali in credito del negozio{rate}. Vinci le aste per ottenere punti bonus.", "Wissel ze in voor winkeltegoed{rate}. Win veilingen voor bonuspunten."],
  "Sign in or create an account": ["Inicia sesión o crea una cuenta", "Connectez-vous ou créez un compte", "Anmelden oder Konto erstellen", "Entre ou crie uma conta", "Accedi o crea un account", "Log in of maak een account aan"],
  "Hey {x}, you have {n}": ["Hola, {x}. Tienes {n}", "Bonjour {x}, vous avez {n}", "Hallo {x}, Sie haben {n}", "Olá, {x}! Você tem {n}", "Ciao {x}, hai {n}", "Hoi {x}, je hebt {n}"],
  "You have {n}": ["Tienes {n}", "Vous avez {n}", "Sie haben {n}", "Você tem {n}", "Hai {n}", "Je hebt {n}"],
  "Worth {x} in store credit{rate}": ["Equivalen a {x} en crédito de la tienda{rate}", "Soit {x} de crédit en boutique{rate}", "Das sind {x} Shop-Guthaben{rate}", "Valem {x} em crédito na loja{rate}", "Valgono {x} di credito del negozio{rate}", "Goed voor {x} winkeltegoed{rate}"],
  "Worth {x} in store credit{rate}. Use it on anything in the shop or an auction you win.": ["Equivalen a {x} en crédito de la tienda{rate}. Úsalo en cualquier artículo de la tienda o en una subasta que ganes.", "Soit {x} de crédit en boutique{rate}. Utilisez-le sur tous les articles ou sur une enchère remportée.", "Das sind {x} Shop-Guthaben{rate}. Einlösbar für alles im Shop oder für eine gewonnene Auktion.", "Valem {x} em crédito na loja{rate}. Use em qualquer produto da loja ou em um leilão que você ganhar.", "Valgono {x} di credito del negozio{rate}. Usalo per qualsiasi articolo o per un'asta che vinci.", "Goed voor {x} winkeltegoed{rate}. Te gebruiken voor alles in de winkel of voor een veiling die je wint."],
  "{n} points are held for points auctions you're winning.": ["{n} puntos están reservados para subastas por puntos que vas ganando.", "{n} points sont réservés pour des enchères en points que vous êtes en train de remporter.", "{n} Punkte sind für Punkteauktionen reserviert, bei denen Sie vorne liegen.", "{n} pontos estão reservados para leilões por pontos que você está ganhando.", "{n} punti sono bloccati per aste a punti che stai vincendo.", "{n} punten zijn gereserveerd voor puntenveilingen waarin je vooraan staat."],
  "Turn points into credit": ["Convertir puntos en crédito", "Échanger mes points", "Punkte in Guthaben umwandeln", "Trocar pontos por crédito", "Trasforma i punti in credito", "Punten omzetten in tegoed"],
  "See how to earn": ["Ver cómo ganar puntos", "Voir comment en gagner", "So sammeln Sie Punkte", "Ver como ganhar", "Scopri come guadagnarli", "Zo verdien je punten"],
  "Auction streak": ["Racha de subastas", "Série d'enchères", "Auktionsserie", "Sequência de leilões", "Serie di aste", "Veilingreeks"],
  "Bid {g} weeks in a row for {x}.": ["Puja {g} semanas seguidas y consigue {x}.", "Enchérissez {g} semaines de suite pour obtenir {x}.", "Bieten Sie {g} Wochen in Folge und erhalten Sie {x}.", "Dê lances por {g} semanas seguidas e ganhe {x}.", "Fai offerte per {g} settimane di fila e ottieni {x}.", "Bied {g} weken op rij en krijg {x}."],
  "+{n} bonus points": ["+{n} puntos extra", "+{n} points bonus", "+{n} Bonuspunkte", "+{n} pontos extras", "+{n} punti bonus", "+{n} bonuspunten"],
  "Wk {n}": ["Sem. {n}", "Sem. {n}", "Wo. {n}", "Sem. {n}", "Sett. {n}", "Wk {n}"],
  "{n} pt / {x}": ["{n} pt / {x}", "{n} pt / {x}", "{n} Pkt. / {x}", "{n} pt / {x}", "{n} pt / {x}", "{n} pt / {x}"],
  "Any order": ["Cualquier pedido", "Toute commande", "Jede Bestellung", "Qualquer pedido", "Qualsiasi ordine", "Elke bestelling"],
  "Shop or auction, every dollar counts.": ["En la tienda o en subasta, toda compra cuenta.", "En boutique ou aux enchères, chaque achat compte.", "Ob Shop oder Auktion: Jeder Einkauf zählt.", "Na loja ou no leilão, toda compra conta.", "Negozio o asta, ogni acquisto conta.", "Winkel of veiling, elke aankoop telt."],
  "Join": ["Regístrate", "Inscription", "Anmelden", "Cadastre-se", "Iscriviti", "Word lid"],
  "Just for creating an account.": ["Solo por crear una cuenta.", "Simplement en créant un compte.", "Einfach fürs Erstellen eines Kontos.", "Só por criar uma conta.", "Solo per aver creato un account.", "Gewoon voor het aanmaken van een account."],
  "Win an auction": ["Gana una subasta", "Remporter une enchère", "Auktion gewinnen", "Ganhe um leilão", "Vinci un'asta", "Win een veiling"],
  "On top of the points for paying.": ["Además de los puntos por el pago.", "En plus des points liés au paiement.", "Zusätzlich zu den Punkten für die Zahlung.", "Além dos pontos pelo pagamento.", "Oltre ai punti per il pagamento.", "Boven op de punten voor je betaling."],
  "{g}-week bid streak": ["Racha de {g} semanas pujando", "Série de {g} semaines d'enchères", "{g} Wochen in Folge geboten", "Sequência de {g} semanas de lances", "Serie di {g} settimane di offerte", "{g} weken op rij geboden"],
  "Bid {g} weeks in a row.": ["Puja {g} semanas seguidas.", "Enchérissez {g} semaines de suite.", "Bieten Sie {g} Wochen in Folge.", "Dê lances por {g} semanas seguidas.", "Fai offerte per {g} settimane di fila.", "Bied {g} weken op rij."],
  "Refer a friend": ["Recomienda a un amigo", "Parrainez un ami", "Freunde werben", "Indique um amigo", "Invita un amico", "Nodig een vriend uit"],
  "When their first order is paid.": ["Cuando se pague su primer pedido.", "Quand sa première commande est payée.", "Sobald die erste Bestellung bezahlt ist.", "Quando o primeiro pedido for pago.", "Quando il suo primo ordine viene pagato.", "Zodra de eerste bestelling is betaald."],
  "Your birthday": ["Tu cumpleaños", "Votre anniversaire", "Ihr Geburtstag", "Seu aniversário", "Il tuo compleanno", "Je verjaardag"],
  "Every year, in your birthday month.": ["Cada año, en el mes de tu cumpleaños.", "Chaque année, le mois de votre anniversaire.", "Jedes Jahr in Ihrem Geburtstagsmonat.", "Todo ano, no mês do seu aniversário.", "Ogni anno, nel mese del tuo compleanno.", "Elk jaar, in de maand waarin je jarig bent."],
  "Share us": ["Compártenos", "Partagez-nous", "Teilen Sie uns", "Compartilhe a loja", "Condividici", "Deel ons"],
  "Once a day.": ["Una vez al día.", "Une fois par jour.", "Einmal am Tag.", "Uma vez por dia.", "Una volta al giorno.", "Eén keer per dag."],
  "Cash in points": ["Canjear puntos", "Échanger des points", "Punkte einlösen", "Trocar pontos", "Riscatta i punti", "Punten inwisselen"],
  "{n} to go": ["faltan {n}", "encore {n}", "noch {n}", "faltam {n}", "ne mancano {n}", "nog {n}"],
  "Credit lands in your account right away and comes off at checkout.": ["El crédito llega a tu cuenta al momento y se descuenta al pagar.", "Le crédit arrive tout de suite sur votre compte et se déduit au moment du paiement.", "Das Guthaben ist sofort auf Ihrem Konto und wird an der Kasse abgezogen.", "O crédito cai na sua conta na hora e é descontado no checkout.", "Il credito arriva subito sul tuo account e viene scalato al checkout.", "Het tegoed staat meteen op je account en gaat er bij het afrekenen af."],
  "{x}× points on every order.": ["{x}× puntos en cada pedido.", "{x}× points sur chaque commande.", "{x}× Punkte bei jeder Bestellung.", "{x}× pontos em cada pedido.", "{x}× punti su ogni ordine.", "{x}× punten bij elke bestelling."],
  "Everyone starts here. Points on every order.": ["Todos empiezan aquí. Puntos en cada pedido.", "Tout le monde commence ici. Des points sur chaque commande.", "Hier fangen alle an. Punkte bei jeder Bestellung.", "Todos começam aqui. Pontos em cada pedido.", "Tutti iniziano da qui. Punti su ogni ordine.", "Iedereen begint hier. Punten bij elke bestelling."],
  "Points on every order.": ["Puntos en cada pedido.", "Des points sur chaque commande.", "Punkte bei jeder Bestellung.", "Pontos em cada pedido.", "Punti su ogni ordine.", "Punten bij elke bestelling."],
  "Start": ["Inicio", "Départ", "Start", "Início", "Inizio", "Start"],
  "{n}+ pts": ["{n}+ pts", "{n}+ pts", "{n}+ Pkt.", "{n}+ pts", "{n}+ pt", "{n}+ ptn"],
  "you are here": ["estás aquí", "vous êtes ici", "Sie sind hier", "você está aqui", "sei qui", "jij bent hier"],
  "Nothing yet. Your points will show up here after your first order or bid.": ["Aún no hay nada. Tus puntos aparecerán aquí después de tu primer pedido o puja.", "Rien pour l'instant. Vos points apparaîtront ici après votre première commande ou enchère.", "Noch nichts. Ihre Punkte erscheinen hier nach Ihrer ersten Bestellung oder Ihrem ersten Gebot.", "Nada por enquanto. Seus pontos aparecerão aqui depois do seu primeiro pedido ou lance.", "Ancora niente. I tuoi punti compariranno qui dopo il primo ordine o la prima offerta.", "Nog niets. Je punten verschijnen hier na je eerste bestelling of bod."],
  "They get {n} points on their first order, you get {m}.": ["Tu amigo recibe {n} puntos con su primer pedido y tú recibes {m}.", "Votre ami reçoit {n} points sur sa première commande, et vous {m}.", "Ihr Freund erhält {n} Punkte bei der ersten Bestellung, Sie erhalten {m}.", "Seu amigo ganha {n} pontos no primeiro pedido e você ganha {m}.", "Il tuo amico riceve {n} punti con il primo ordine, tu ne ricevi {m}.", "Je vriend krijgt {n} punten bij de eerste bestelling, jij krijgt er {m}."],
  "They get {n} points on their first order.": ["Tu amigo recibe {n} puntos con su primer pedido.", "Votre ami reçoit {n} points sur sa première commande.", "Ihr Freund erhält {n} Punkte bei der ersten Bestellung.", "Seu amigo ganha {n} pontos no primeiro pedido.", "Il tuo amico riceve {n} punti con il primo ordine.", "Je vriend krijgt {n} punten bij de eerste bestelling."],
  "Share your link, you get {m}.": ["Comparte tu enlace y recibe {m}.", "Partagez votre lien et recevez {m}.", "Teilen Sie Ihren Link und erhalten Sie {m}.", "Compartilhe seu link e ganhe {m}.", "Condividi il tuo link e ricevi {m}.", "Deel je link en krijg {m}."],
  "Share your link.": ["Comparte tu enlace.", "Partagez votre lien.", "Teilen Sie Ihren Link.", "Compartilhe seu link.", "Condividi il tuo link.", "Deel je link."],
  "Your referral link": ["Tu enlace de recomendación", "Votre lien de parrainage", "Ihr Empfehlungslink", "Seu link de indicação", "Il tuo link di invito", "Jouw uitnodigingslink"],
  "Copy my link": ["Copiar mi enlace", "Copier mon lien", "Link kopieren", "Copiar meu link", "Copia il mio link", "Mijn link kopiëren"],
  "Copied!": ["¡Copiado!", "Copié !", "Kopiert!", "Copiado!", "Copiato!", "Gekopieerd!"],
  "Share us, get {n} points": ["Compártenos y gana {n} puntos", "Partagez-nous et gagnez {n} points", "Teilen und {n} Punkte erhalten", "Compartilhe e ganhe {n} pontos", "Condividi e ottieni {n} punti", "Deel ons en krijg {n} punten"],
  "Share the store on Instagram, TikTok, Facebook or by text. Once a day. If a friend buys through it, you get the referral bonus too.": ["Comparte la tienda en Instagram, TikTok, Facebook o por mensaje. Una vez al día. Si un amigo compra con tu enlace, también recibes los puntos por recomendación.", "Partagez la boutique sur Instagram, TikTok, Facebook ou par message. Une fois par jour. Si un ami achète grâce à votre lien, vous recevez aussi le bonus de parrainage.", "Teilen Sie den Shop auf Instagram, TikTok, Facebook oder per Nachricht. Einmal am Tag. Kauft ein Freund über Ihren Link, erhalten Sie auch den Empfehlungsbonus.", "Compartilhe a loja no Instagram, TikTok, Facebook ou por mensagem. Uma vez por dia. Se um amigo comprar pelo seu link, você também ganha o bônus de indicação.", "Condividi il negozio su Instagram, TikTok, Facebook o via messaggio. Una volta al giorno. Se un amico acquista dal tuo link, ricevi anche il bonus invito.", "Deel de winkel op Instagram, TikTok, Facebook of via een bericht. Eén keer per dag. Koopt een vriend via jouw link, dan krijg je ook de uitnodigingsbonus."],
  "Share": ["Compartir", "Partager", "Teilen", "Compartilhar", "Condividi", "Delen"],
  "Share on Facebook": ["Compartir en Facebook", "Partager sur Facebook", "Auf Facebook teilen", "Compartilhar no Facebook", "Condividi su Facebook", "Delen op Facebook"],
  "Birthday bonus": ["Bonificación de cumpleaños", "Bonus d'anniversaire", "Geburtstagsbonus", "Bônus de aniversário", "Bonus compleanno", "Verjaardagsbonus"],
  "Get {n} points every year in your birthday month. You can set it once.": ["Recibe {n} puntos cada año en el mes de tu cumpleaños. Solo puedes guardarlo una vez.", "Recevez {n} points chaque année le mois de votre anniversaire. Vous ne pouvez l'enregistrer qu'une fois.", "Sie erhalten jedes Jahr in Ihrem Geburtstagsmonat {n} Punkte. Sie können das Datum nur einmal speichern.", "Ganhe {n} pontos todo ano no mês do seu aniversário. Você só pode salvar uma vez.", "Ricevi {n} punti ogni anno nel mese del tuo compleanno. Puoi impostarlo una sola volta.", "Krijg elk jaar {n} punten in de maand waarin je jarig bent. Je kunt dit één keer instellen."],
  "Month": ["Mes", "Mois", "Monat", "Mês", "Mese", "Maand"],
  "Day": ["Día", "Jour", "Tag", "Dia", "Giorno", "Dag"],
  "Save my birthday": ["Guardar mi cumpleaños", "Enregistrer mon anniversaire", "Geburtstag speichern", "Salvar meu aniversário", "Salva il mio compleanno", "Mijn verjaardag opslaan"],
  "Ways to earn": ["Formas de ganar puntos", "Comment gagner des points", "So sammeln Sie Punkte", "Como ganhar pontos", "Come guadagnare punti", "Zo verdien je punten"],
  "Tiers": ["Niveles", "Niveaux", "Stufen", "Níveis", "Livelli", "Niveaus"],
  "Recent activity": ["Actividad reciente", "Activité récente", "Letzte Aktivitäten", "Atividade recente", "Attività recente", "Recente activiteit"],
  "Close": ["Cerrar", "Fermer", "Schließen", "Fechar", "Chiudi", "Sluiten"],
  "Open my rewards page": ["Abrir mi página de recompensas", "Ouvrir ma page de récompenses", "Meine Prämienseite öffnen", "Abrir minha página de recompensas", "Apri la mia pagina premi", "Mijn beloningenpagina openen"],
  "Adding your credit…": ["Añadiendo tu crédito…", "Ajout de votre crédit…", "Guthaben wird hinzugefügt…", "Adicionando seu crédito…", "Aggiunta del credito in corso…", "Je tegoed wordt toegevoegd…"],
  "{x} store credit added. It comes off at checkout.": ["Se añadieron {x} de crédito de la tienda. Se descuentan al pagar.", "{x} de crédit en boutique ajoutés. Ils se déduisent au moment du paiement.", "{x} Shop-Guthaben hinzugefügt. Es wird an der Kasse abgezogen.", "{x} de crédito na loja adicionados. O desconto é feito no checkout.", "{x} di credito aggiunti. Vengono scalati al checkout.", "{x} winkeltegoed toegevoegd. Het gaat er bij het afrekenen af."],
  "That didn't work. Your points are safe.": ["No funcionó. Tus puntos están a salvo.", "Cela n'a pas fonctionné. Vos points sont intacts.", "Das hat nicht geklappt. Ihre Punkte sind sicher.", "Não deu certo. Seus pontos estão seguros.", "Non ha funzionato. I tuoi punti sono al sicuro.", "Dat lukte niet. Je punten zijn veilig."],
  "+{n} points. Thanks for sharing!": ["+{n} puntos. ¡Gracias por compartir!", "+{n} points. Merci d'avoir partagé !", "+{n} Punkte. Danke fürs Teilen!", "+{n} pontos. Obrigado por compartilhar!", "+{n} punti. Grazie per la condivisione!", "+{n} punten. Bedankt voor het delen!"],
  "Thanks for sharing!": ["¡Gracias por compartir!", "Merci d'avoir partagé !", "Danke fürs Teilen!", "Obrigado por compartilhar!", "Grazie per la condivisione!", "Bedankt voor het delen!"],
  "That didn't save. Please try again.": ["No se guardó. Inténtalo de nuevo.", "L'enregistrement a échoué. Veuillez réessayer.", "Das wurde nicht gespeichert. Bitte versuchen Sie es erneut.", "Não foi salvo. Tente novamente.", "Non è stato salvato. Riprova.", "Opslaan is niet gelukt. Probeer het opnieuw."],
  "Check out {x}": ["Mira {x}", "Découvrez {x}", "Schauen Sie sich {x} an", "Conheça {x}", "Dai un'occhiata a {x}", "Bekijk {x}"],
  "Check out this store": ["Mira esta tienda", "Découvrez cette boutique", "Schauen Sie sich diesen Shop an", "Conheça esta loja", "Dai un'occhiata a questo negozio", "Bekijk deze winkel"],
  "{n}x points: {x} · ends {y}": ["{n}x puntos: {x} · termina {y}", "{n}x points : {x} · fin {y}", "{n}x Punkte: {x} · endet {y}", "{n}x pontos: {x} · termina {y}", "{n}x punti: {x} · termina {y}", "{n}x punten: {x} · eindigt {y}"],
  "Coming up: {n}x points, {x} · starts {y}": ["Próximamente: {n}x puntos, {x} · empieza {y}", "Bientôt : {n}x points, {x} · début {y}", "Demnächst: {n}x Punkte, {x} · beginnt {y}", "Em breve: {n}x pontos, {x} · começa {y}", "In arrivo: {n}x punti, {x} · inizia {y}", "Binnenkort: {n}x punten, {x} · begint {y}"],
  "Win this and earn +{n} bonus points, plus points on what you pay": ["Gana esta subasta y consigue +{n} puntos extra, además de puntos por lo que pagues", "Remportez cette enchère et gagnez +{n} points bonus, en plus des points sur votre paiement", "Gewinnen Sie diese Auktion und erhalten Sie +{n} Bonuspunkte, zusätzlich zu den Punkten für Ihre Zahlung", "Ganhe este leilão e receba +{n} pontos extras, além dos pontos pelo que você pagar", "Vinci quest'asta e ottieni +{n} punti bonus, oltre ai punti su quanto paghi", "Win deze veiling en krijg +{n} bonuspunten, plus punten over wat je betaalt"],
  "{n}x during {x}": ["{n}x durante {x}", "{n}x pendant {x}", "{n}x während {x}", "{n}x durante {x}", "{n}x durante {x}", "{n}x tijdens {x}"],
  "Earn {n} reward points with this": ["Gana {n} puntos de recompensa con esta compra", "Gagnez {n} points de récompense avec cet achat", "Mit diesem Kauf sammeln Sie {n} Prämienpunkte", "Ganhe {n} pontos de recompensa com esta compra", "Guadagna {n} punti premio con questo acquisto", "Verdien {n} beloningspunten met deze aankoop"],
  // answers from the server
  "Please sign in.": ["Inicia sesión.", "Veuillez vous connecter.", "Bitte melden Sie sich an.", "Entre na sua conta.", "Accedi al tuo account.", "Log eerst in."],
  "Please wait a moment.": ["Espera un momento.", "Veuillez patienter un instant.", "Bitte warten Sie einen Moment.", "Aguarde um momento.", "Attendi un momento.", "Wacht even."],
  "Rewards are off for this store.": ["Las recompensas están desactivadas en esta tienda.", "Les récompenses sont désactivées dans cette boutique.", "Das Prämienprogramm ist in diesem Shop ausgeschaltet.", "As recompensas estão desativadas nesta loja.", "I premi sono disattivati in questo negozio.", "Beloningen staan uit in deze winkel."],
  "Sharing doesn't earn points here.": ["Aquí no se ganan puntos por compartir.", "Le partage ne rapporte pas de points ici.", "Teilen bringt hier keine Punkte.", "Compartilhar não dá pontos aqui.", "Qui la condivisione non dà punti.", "Delen levert hier geen punten op."],
  "You've already earned today's share points. Come back tomorrow!": ["Ya ganaste los puntos por compartir de hoy. ¡Vuelve mañana!", "Vous avez déjà gagné les points de partage du jour. Revenez demain !", "Sie haben die heutigen Punkte fürs Teilen schon erhalten. Kommen Sie morgen wieder!", "Você já ganhou os pontos de compartilhamento de hoje. Volte amanhã!", "Hai già ottenuto i punti condivisione di oggi. Torna domani!", "Je hebt de deelpunten van vandaag al gekregen. Kom morgen terug!"],
  "Pick a real date.": ["Elige una fecha válida.", "Choisissez une date valide.", "Bitte wählen Sie ein gültiges Datum.", "Escolha uma data válida.", "Scegli una data valida.", "Kies een geldige datum."],
  "Your birthday is already saved.": ["Tu cumpleaños ya está guardado.", "Votre anniversaire est déjà enregistré.", "Ihr Geburtstag ist bereits gespeichert.", "Seu aniversário já está salvo.", "Il tuo compleanno è già salvato.", "Je verjaardag is al opgeslagen."],
  "Pick an amount.": ["Elige un importe.", "Choisissez un montant.", "Bitte wählen Sie einen Betrag.", "Escolha um valor.", "Scegli un importo.", "Kies een bedrag."],
  "Not enough points yet.": ["Todavía no tienes suficientes puntos.", "Vous n'avez pas encore assez de points.", "Sie haben noch nicht genug Punkte.", "Você ainda não tem pontos suficientes.", "Non hai ancora abbastanza punti.", "Je hebt nog niet genoeg punten."],
  "{n} of your points are held for auctions you're winning.": ["{n} de tus puntos están reservados para subastas que vas ganando.", "{n} de vos points sont réservés pour des enchères que vous êtes en train de remporter.", "{n} Ihrer Punkte sind für Auktionen reserviert, bei denen Sie vorne liegen.", "{n} dos seus pontos estão reservados para leilões que você está ganhando.", "{n} dei tuoi punti sono bloccati per aste che stai vincendo.", "{n} van je punten zijn gereserveerd voor veilingen waarin je vooraan staat."],
  "Already done.": ["Ya está hecho.", "C'est déjà fait.", "Bereits erledigt.", "Já foi feito.", "Già fatto.", "Al gedaan."],
  "Couldn't add the credit right now. Your points are safe.": ["No se pudo añadir el crédito en este momento. Tus puntos están a salvo.", "Impossible d'ajouter le crédit pour le moment. Vos points sont intacts.", "Das Guthaben konnte gerade nicht hinzugefügt werden. Ihre Punkte sind sicher.", "Não foi possível adicionar o crédito agora. Seus pontos estão seguros.", "Non è stato possibile aggiungere il credito. I tuoi punti sono al sicuro.", "Het tegoed kon nu niet worden toegevoegd. Je punten zijn veilig."],
  // the page while it loads
  "You have a free spin": ["Tienes un giro gratis", "Vous avez un tour gratuit", "Sie haben einen Gratis-Dreh", "Você tem um giro grátis", "Hai un giro gratis", "Je hebt een gratis draai"],
  "Your first order earned you a turn on the prize wheel. Every slice wins.": ["Tu primer pedido te dio un giro en la ruleta de premios. Todas las casillas ganan.", "Votre première commande vous offre un tour de roue. Chaque case est gagnante.", "Ihre erste Bestellung bringt Ihnen einen Dreh am Glücksrad. Jedes Feld gewinnt.", "Seu primeiro pedido rendeu um giro na roleta de prêmios. Todas as casas ganham.", "Il tuo primo ordine ti ha regalato un giro alla ruota dei premi. Ogni spicchio vince.", "Je eerste bestelling leverde een draai aan het prijzenwiel op. Elk vak wint."],
  "Spin the wheel": ["Girar la ruleta", "Tourner la roue", "Am Rad drehen", "Girar a roleta", "Gira la ruota", "Draai aan het wiel"],
  "Loading your rewards…": ["Cargando tus recompensas…", "Chargement de vos récompenses…", "Ihre Prämien werden geladen…", "Carregando suas recompensas…", "Caricamento dei tuoi premi…", "Je beloningen worden geladen…"],
  "Please turn on JavaScript to see your rewards.": ["Activa JavaScript para ver tus recompensas.", "Activez JavaScript pour voir vos récompenses.", "Bitte aktivieren Sie JavaScript, um Ihre Prämien zu sehen.", "Ative o JavaScript para ver suas recompensas.", "Attiva JavaScript per vedere i tuoi premi.", "Zet JavaScript aan om je beloningen te zien."],
  "Rewards aren't available in this store yet.": ["Las recompensas aún no están disponibles en esta tienda.", "Les récompenses ne sont pas encore disponibles dans cette boutique.", "Prämien sind in diesem Shop noch nicht verfügbar.", "As recompensas ainda não estão disponíveis nesta loja.", "I premi non sono ancora disponibili in questo negozio.", "Beloningen zijn nog niet beschikbaar in deze winkel."],
};

// Lines the app itself writes in a member's history (saved in English). Notes an owner typed stay as typed.
const NOTES = {
  "Order {x}": ["Pedido {x}", "Commande {x}", "Bestellung {x}", "Pedido {x}", "Ordine {x}", "Bestelling {x}"],
  "Welcome bonus": ["Bono de bienvenida", "Bonus de bienvenue", "Willkommensbonus", "Bônus de boas-vindas", "Bonus di benvenuto", "Welkomstbonus"],
  "Happy birthday!": ["¡Feliz cumpleaños!", "Joyeux anniversaire !", "Alles Gute zum Geburtstag!", "Feliz aniversário!", "Buon compleanno!", "Fijne verjaardag!"],
  "Shared the store": ["Compartiste la tienda", "Boutique partagée", "Shop geteilt", "Loja compartilhada", "Negozio condiviso", "Winkel gedeeld"],
  "Bonus points": ["Puntos extra", "Points bonus", "Bonuspunkte", "Pontos extras", "Punti bonus", "Bonuspunten"],
  "Points removed": ["Puntos retirados", "Points retirés", "Punkte abgezogen", "Pontos retirados", "Punti rimossi", "Punten verwijderd"],
  "In-person purchase ({x})": ["Compra en persona ({x})", "Achat en personne ({x})", "Einkauf vor Ort ({x})", "Compra presencial ({x})", "Acquisto di persona ({x})", "Aankoop ter plaatse ({x})"],
  "Referral bonus: welcome!": ["Puntos por recomendación: ¡te damos la bienvenida!", "Bonus de parrainage : bienvenue !", "Empfehlungsbonus: willkommen!", "Bônus de indicação: boas-vindas!", "Bonus invito: ti diamo il benvenuto!", "Uitnodigingsbonus: welkom!"],
  "Referral: a friend placed their first order": ["Recomendación: un amigo hizo su primer pedido", "Parrainage : un ami a passé sa première commande", "Empfehlung: Ein Freund hat zum ersten Mal bestellt", "Indicação: um amigo fez o primeiro pedido", "Invito: un amico ha fatto il primo ordine", "Uitnodiging: een vriend plaatste de eerste bestelling"],
  "Referral: {x} placed their first order": ["Recomendación: {x} hizo su primer pedido", "Parrainage : {x} a passé sa première commande", "Empfehlung: {x} hat zum ersten Mal bestellt", "Indicação: {x} fez o primeiro pedido", "Invito: {x} ha fatto il primo ordine", "Uitnodiging: {x} plaatste de eerste bestelling"],
  "Referral order was refunded": ["Se reembolsó el pedido recomendado", "La commande parrainée a été remboursée", "Die geworbene Bestellung wurde erstattet", "O pedido indicado foi reembolsado", "L'ordine invitato è stato rimborsato", "De bestelling via uitnodiging is terugbetaald"],
  "Won an auction": ["Subasta ganada", "Enchère remportée", "Auktion gewonnen", "Leilão ganho", "Asta vinta", "Veiling gewonnen"],
  "Auction win": ["Subasta ganada", "Enchère remportée", "Auktion gewonnen", "Leilão ganho", "Asta vinta", "Veiling gewonnen"],
  "Won {x}": ["Ganaste {x}", "Remporté : {x}", "Gewonnen: {x}", "Você ganhou {x}", "Vinto: {x}", "Gewonnen: {x}"],
  "Refund on order {x}": ["Reembolso del pedido {x}", "Remboursement de la commande {x}", "Erstattung zur Bestellung {x}", "Reembolso do pedido {x}", "Rimborso dell'ordine {x}", "Terugbetaling van bestelling {x}"],
  "{g}-week bid streak": ROWS["{g}-week bid streak"],
  "{x} store credit": ["{x} de crédito de la tienda", "{x} de crédit en boutique", "{x} Shop-Guthaben", "{x} de crédito na loja", "{x} di credito del negozio", "{x} winkeltegoed"],
  "Expired after {n} months without activity": ["Caducaron tras {n} meses sin actividad", "Expirés après {n} mois sans activité", "Nach {n} Monaten ohne Aktivität verfallen", "Expiraram após {n} meses sem atividade", "Scaduti dopo {n} mesi senza attività", "Verlopen na {n} maanden zonder activiteit"],
  "Points returned: \"{x}\" sale cancelled": ["Puntos devueltos: se canceló la venta de \"{x}\"", "Points rendus : vente de « {x} » annulée", "Punkte zurück: Verkauf von „{x}“ storniert", "Pontos devolvidos: venda de \"{x}\" cancelada", "Punti restituiti: vendita di \"{x}\" annullata", "Punten terug: verkoop van \"{x}\" geannuleerd"],
  "Credit failed; points returned": ["El crédito falló; puntos devueltos", "Échec du crédit ; points rendus", "Gutschrift fehlgeschlagen; Punkte zurückgegeben", "O crédito falhou; pontos devolvidos", "Credito non riuscito; punti restituiti", "Tegoed mislukt; punten teruggegeven"],
  // the perks new stores start with (an owner's own perks are left alone)
  "Points on every order": ["Puntos en cada pedido", "Des points sur chaque commande", "Punkte bei jeder Bestellung", "Pontos em cada pedido", "Punti su ogni ordine", "Punten bij elke bestelling"],
  "{x}x points": ["{x}x puntos", "{x}x points", "{x}x Punkte", "{x}x pontos", "{x}x punti", "{x}x punten"],
};

// Rewards emails (merged into the email dictionary by email-i18n.server.js).
const EMAILS = {
  "You reached {tier}!": ["¡Llegaste a {tier}!", "Vous avez atteint {tier} !", "Sie haben {tier} erreicht!", "Você chegou a {tier}!", "Hai raggiunto {tier}!", "Je hebt {tier} bereikt!"],
  "You're now {tier}": ["Ahora eres {tier}", "Vous êtes maintenant {tier}", "Sie sind jetzt {tier}", "Agora você é {tier}", "Ora sei {tier}", "Je bent nu {tier}"],
  "{name}, you're now {tier}": ["{name}, ahora eres {tier}", "{name}, vous êtes maintenant {tier}", "{name}, Sie sind jetzt {tier}", "{name}, agora você é {tier}", "{name}, ora sei {tier}", "{name}, je bent nu {tier}"],
  "You've earned enough points to reach {tier}.": ["Has ganado suficientes puntos para llegar a {tier}.", "Vous avez gagné assez de points pour atteindre {tier}.", "Sie haben genug Punkte gesammelt, um {tier} zu erreichen.", "Você ganhou pontos suficientes para chegar a {tier}.", "Hai guadagnato abbastanza punti per raggiungere {tier}.", "Je hebt genoeg punten verdiend om {tier} te bereiken."],
  "Your new perk: {perk}.": ["Tu nueva ventaja: {perk}.", "Votre nouvel avantage : {perk}.", "Ihr neuer Vorteil: {perk}.", "Sua nova vantagem: {perk}.", "Il tuo nuovo vantaggio: {perk}.", "Je nieuwe voordeel: {perk}."],
  "Keep earning to unlock more.": ["Sigue ganando puntos para desbloquear más.", "Continuez à gagner des points pour en débloquer davantage.", "Sammeln Sie weiter, um mehr freizuschalten.", "Continue ganhando para desbloquear mais.", "Continua a guadagnare per sbloccare altro.", "Blijf punten verdienen om meer vrij te spelen."],
  "You have {n} points to spend.": ["Tienes {n} puntos para gastar.", "Vous avez {n} points à utiliser.", "Sie können {n} Punkte einlösen.", "Você tem {n} pontos para usar.", "Hai {n} punti da usare.", "Je hebt {n} punten om te besteden."],
  "Your {n} points expire {day}": ["Tus {n} puntos caducan el {day}", "Vos {n} points expirent le {day}", "Ihre {n} Punkte verfallen am {day}", "Seus {n} pontos expiram em {day}", "I tuoi {n} punti scadono il {day}", "Je {n} punten verlopen op {day}"],
  "Don't lose your points": ["No pierdas tus puntos", "Ne perdez pas vos points", "Verlieren Sie Ihre Punkte nicht", "Não perca seus pontos", "Non perdere i tuoi punti", "Raak je punten niet kwijt"],
  "You have {n} points, worth {money} in store credit.": ["Tienes {n} puntos, que equivalen a {money} en crédito de la tienda.", "Vous avez {n} points, soit {money} de crédit en boutique.", "Sie haben {n} Punkte im Wert von {money} Shop-Guthaben.", "Você tem {n} pontos, que valem {money} em crédito na loja.", "Hai {n} punti, pari a {money} di credito del negozio.", "Je hebt {n} punten, goed voor {money} winkeltegoed."],
  "They expire on {day}. Any order or bid before then keeps them, or cash them in for store credit now.": ["Caducan el {day}. Cualquier pedido o puja antes de esa fecha los conserva, o puedes canjearlos ahora por crédito de la tienda.", "Ils expirent le {day}. Une commande ou une enchère d'ici là les conserve, ou échangez-les dès maintenant contre un crédit en boutique.", "Sie verfallen am {day}. Mit einer Bestellung oder einem Gebot vorher bleiben sie erhalten, oder Sie lösen sie jetzt als Shop-Guthaben ein.", "Eles expiram em {day}. Qualquer pedido ou lance antes disso mantém os pontos, ou troque agora por crédito na loja.", "Scadono il {day}. Un ordine o un'offerta prima di quella data li mantiene, oppure riscattali ora come credito del negozio.", "Ze verlopen op {day}. Met een bestelling of bod vóór die datum houd je ze, of wissel ze nu in voor winkeltegoed."],
  "See my rewards": ["Ver mis recompensas", "Voir mes récompenses", "Meine Prämien ansehen", "Ver minhas recompensas", "Vedi i miei premi", "Mijn beloningen bekijken"],
};

const byLang = (rows) => Object.fromEntries(LANGS.map((l, i) => [l, Object.fromEntries(Object.entries(rows).map(([en, t]) => [en, t[i]]))]));

export const REWARDS_LANGS = LANGS;
export const REWARDS_WORDS = byLang(ROWS);
export const REWARDS_NOTES = byLang(NOTES);
export const REWARDS_EMAILS = byLang(EMAILS);

/** "es-MX" -> "es"; anything the app doesn't speak is English (null: nothing to translate). */
export function rewardsLang(locale) {
  const code = String(locale || "").slice(0, 2).toLowerCase();
  return LANGS.includes(code) ? code : null;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const compile = (dict) => Object.entries(dict).map(([en, to]) => {
  const names = [];
  const re = en.split(/(\{\w+\})/).map((p) => {
    const m = /^\{(\w+)\}$/.exec(p);
    if (!m) return escapeRe(p);
    names.push(m[1]);
    return "(.+)";
  }).join("");
  return { re: new RegExp("^" + re + "$", "s"), names, to, weight: en.replace(/\{\w+\}/g, "").length };
}).sort((a, b) => a.names.length - b.names.length || b.weight - a.weight);

const NOTE_RULES = Object.fromEntries(LANGS.map((l) => [l, compile(REWARDS_NOTES[l])]));
const WORD_RULES = Object.fromEntries(LANGS.map((l) => [l, compile(REWARDS_WORDS[l])]));

function apply(rules, text) {
  for (const r of rules) {
    const m = r.re.exec(text);
    if (m) return r.names.reduce((out, name, i) => out.replace(`{${name}}`, () => m[i + 1]), r.to);
  }
  return text;
}

/** A finished English sentence from the server ("230 of your points are held...") in the shopper's language. */
export function translateReply(lang, text) {
  return lang && typeof text === "string" ? apply(WORD_RULES[lang], text) : text;
}

/** What the storefront gets: the shopper's answer plus the words for their language (nothing extra in English). */
export function localizeView(view, locale) {
  const lang = rewardsLang(locale);
  if (!lang || !view?.enabled) return view;
  const note = (s) => (typeof s === "string" ? apply(NOTE_RULES[lang], s) : s);
  const tier = (t) => (t ? { ...t, perk: ["Points on every order", "1.25x points", "1.5x points"].includes(t.perk) ? note(t.perk) : t.perk } : t);
  return {
    ...view,
    words: REWARDS_WORDS[lang],
    tier: tier(view.tier), next: tier(view.next), tiers: (view.tiers || []).map(tier),
    // points an owner added by hand carry the owner's own note
    history: (view.history || []).map((h) => (["adjust", "manual-purchase"].includes(h.kind) && !/^(Bonus points|Points removed|Credit failed; points returned|In-person purchase \(.+\))$/.test(h.note || "") ? h : { ...h, note: note(h.note) })),
  };
}

/** Theme page text that has to be there before any script runs: Shopify's own template language picks the words. */
export function liquidText(en) {
  return `{% assign hf_l = request.locale.iso_code | slice: 0, 2 %}{% case hf_l %}${LANGS.map((l) => `{% when '${l}' %}${REWARDS_WORDS[l][en]}`).join("")}{% else %}${en}{% endcase %}`;
}
