// The shoppers' words on the giveaway page, and the winner's email, in the app's other languages. English is the key.
const LANGS = ["es", "fr", "de", "pt", "it", "nl"];
const byLang = (rows) => Object.fromEntries(LANGS.map((l, i) => [l, Object.fromEntries(Object.entries(rows).map(([en, to]) => [en, to[i]]))]));

const WORDS = {
  "Free giveaway": ["Sorteo gratis", "Tirage au sort gratuit", "Kostenlose Verlosung", "Sorteio grátis", "Estrazione gratuita", "Gratis winactie"],
  "Win: {x}": ["Gana: {x}", "À gagner : {x}", "Zu gewinnen: {x}", "Ganhe: {x}", "In palio: {x}", "Win: {x}"],
  "Entries close in {x}": ["Las inscripciones cierran en {x}", "Fin des inscriptions dans {x}", "Teilnahmeschluss in {x}", "As inscrições encerram em {x}", "Le iscrizioni chiudono tra {x}", "Inschrijving sluit over {x}"],
  "The game plays live {x}.": ["El juego es en vivo: {x}.", "Le jeu a lieu en direct : {x}.", "Das Spiel läuft live: {x}.", "O jogo é ao vivo: {x}.", "Il gioco è in diretta: {x}.", "Het spel is live te zien: {x}."],
  "Entries are closed. The game starts in {x}": ["Inscripciones cerradas. El juego empieza en {x}", "Inscriptions closes. Le jeu commence dans {x}", "Teilnahme geschlossen. Das Spiel startet in {x}", "Inscrições encerradas. O jogo começa em {x}", "Iscrizioni chiuse. Il gioco inizia tra {x}", "Inschrijving gesloten. Het spel begint over {x}"],
  "Starting any second now": ["Empieza en cualquier momento", "Ça commence dans un instant", "Gleich geht es los", "Vai começar a qualquer momento", "Sta per iniziare", "Het begint elk moment"],
  "It's on! Good luck.": ["¡Ya empezó! Buena suerte.", "C'est parti ! Bonne chance.", "Es läuft! Viel Glück.", "Começou! Boa sorte.", "Si parte! Buona fortuna.", "Het is begonnen! Succes."],
  "Winner: {x}": ["Ganador: {x}", "Gagnant : {x}", "Gewonnen hat: {x}", "Vencedor: {x}", "Vincitore: {x}", "Winnaar: {x}"],
  "Winners: {x}": ["Ganadores: {x}", "Gagnants : {x}", "Gewonnen haben: {x}", "Vencedores: {x}", "Vincitori: {x}", "Winnaars: {x}"],
  "You won! Check your email.": ["¡Ganaste! Revisa tu correo.", "Vous avez gagné ! Consultez vos e-mails.", "Sie haben gewonnen! Schauen Sie in Ihre E-Mails.", "Você ganhou! Confira seu e-mail.", "Hai vinto! Controlla la tua email.", "Je hebt gewonnen! Bekijk je e-mail."],
  "Nobody entered this time.": ["Esta vez no se inscribió nadie.", "Personne n'a participé cette fois.", "Diesmal hat niemand teilgenommen.", "Ninguém se inscreveu desta vez.", "Questa volta non si è iscritto nessuno.", "Deze keer deed er niemand mee."],
  "Enter free": ["Participar gratis", "Participer gratuitement", "Kostenlos teilnehmen", "Participar grátis", "Partecipa gratis", "Doe gratis mee"],
  "Sign in to enter free": ["Inicia sesión para participar gratis", "Connectez-vous pour participer gratuitement", "Anmelden und kostenlos teilnehmen", "Entre na sua conta para participar grátis", "Accedi per partecipare gratis", "Log in om gratis mee te doen"],
  "You're in! Come back {x} to watch it live.": ["¡Ya participas! Vuelve {x} para verlo en vivo.", "C'est noté ! Revenez {x} pour le voir en direct.", "Sie sind dabei! Kommen Sie {x} wieder und schauen Sie live zu.", "Você está dentro! Volte {x} para assistir ao vivo.", "Ci sei! Torna {x} per vederlo in diretta.", "Je doet mee! Kom {x} terug om live te kijken."],
  "Take my name out": ["Quitar mi nombre", "Retirer mon nom", "Meinen Namen entfernen", "Retirar meu nome", "Togli il mio nome", "Haal mijn naam eruit"],
  "Your first name and last initial show in the game.": ["En el juego se ven tu nombre y la inicial de tu apellido.", "Votre prénom et l'initiale de votre nom apparaissent dans le jeu.", "Ihr Vorname und der erste Buchstabe Ihres Nachnamens sind im Spiel zu sehen.", "Seu nome e a inicial do sobrenome aparecem no jogo.", "Nel gioco si vedono il tuo nome e l'iniziale del cognome.", "Je voornaam en de eerste letter van je achternaam zijn in het spel te zien."],
  "Free to enter, one entry for each person, no purchase needed. The winner is picked at random and every name has the same chance.": ["Participar es gratis: una inscripción por persona, sin necesidad de comprar. El ganador se elige al azar y todos los nombres tienen la misma probabilidad.", "Participation gratuite, une par personne, sans obligation d'achat. Le gagnant est tiré au hasard et chaque nom a la même chance.", "Die Teilnahme ist kostenlos, einmal pro Person und ohne Kauf. Der Gewinner wird zufällig gezogen, und jeder Name hat die gleiche Chance.", "Participação grátis, uma por pessoa, sem necessidade de compra. O vencedor é sorteado ao acaso e todos os nomes têm a mesma chance.", "Partecipazione gratuita, una per persona, senza obbligo di acquisto. Il vincitore è estratto a caso e ogni nome ha la stessa probabilità.", "Meedoen is gratis, één keer per persoon en zonder aankoop. De winnaar wordt willekeurig gekozen en elke naam heeft dezelfde kans."],
  "Watch it again": ["Verlo de nuevo", "Revoir", "Noch einmal ansehen", "Ver de novo", "Riguarda", "Bekijk opnieuw"],
  "Sound": ["Sonido", "Son", "Ton", "Som", "Audio", "Geluid"],
  "Full screen": ["Pantalla completa", "Plein écran", "Vollbild", "Tela cheia", "Schermo intero", "Volledig scherm"],
  "Close full screen": ["Cerrar pantalla completa", "Quitter le plein écran", "Vollbild schließen", "Fechar tela cheia", "Chiudi schermo intero", "Volledig scherm sluiten"],
  "More giveaways": ["Más sorteos", "Autres tirages", "Weitere Verlosungen", "Mais sorteios", "Altre estrazioni", "Meer winacties"],
  "There's no giveaway right now. Check back soon!": ["Ahora no hay ningún sorteo. ¡Vuelve pronto!", "Aucun tirage pour le moment. Revenez bientôt !", "Zurzeit gibt es keine Verlosung. Schauen Sie bald wieder vorbei!", "Não há sorteio agora. Volte em breve!", "Al momento non ci sono estrazioni. Torna presto!", "Er is nu geen winactie. Kom snel terug!"],
  "Loading the giveaway": ["Cargando el sorteo", "Chargement du tirage", "Verlosung wird geladen", "Carregando o sorteio", "Caricamento dell'estrazione", "Winactie laden"],
  "Please turn on JavaScript to see the giveaway.": ["Activa JavaScript para ver el sorteo.", "Activez JavaScript pour voir le tirage.", "Bitte aktivieren Sie JavaScript, um die Verlosung zu sehen.", "Ative o JavaScript para ver o sorteio.", "Attiva JavaScript per vedere l'estrazione.", "Zet JavaScript aan om de winactie te zien."],
  "Entries just closed.": ["Las inscripciones acaban de cerrar.", "Les inscriptions viennent de fermer.", "Die Teilnahme ist gerade geschlossen worden.", "As inscrições acabaram de encerrar.", "Le iscrizioni si sono appena chiuse.", "De inschrijving is net gesloten."],
  "This giveaway is full.": ["Este sorteo está completo.", "Ce tirage est complet.", "Diese Verlosung ist voll.", "Este sorteio está lotado.", "Questa estrazione è al completo.", "Deze winactie zit vol."],
  "That didn't go through. Please try again.": ["No se pudo completar. Inténtalo de nuevo.", "Cela n'a pas fonctionné. Veuillez réessayer.", "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.", "Não deu certo. Tente de novo.", "Non è andata a buon fine. Riprova.", "Dat is niet gelukt. Probeer het opnieuw."],
  "Your account can't enter this giveaway. Please contact the store.": ["Tu cuenta no puede participar en este sorteo. Contacta con la tienda.", "Votre compte ne peut pas participer à ce tirage. Contactez la boutique.", "Mit Ihrem Konto ist keine Teilnahme möglich. Bitte wenden Sie sich an den Shop.", "Sua conta não pode participar deste sorteio. Fale com a loja.", "Il tuo account non può partecipare. Contatta il negozio.", "Met je account kun je niet meedoen. Neem contact op met de winkel."],
  "{n} in the draw": ["{n} participantes", "{n} participants", "{n} Teilnehmer", "{n} participantes", "{n} partecipanti", "{n} deelnemers"],
  "Be the first to enter": ["Sé el primero en participar", "Soyez le premier à participer", "Seien Sie der Erste", "Seja o primeiro a participar", "Partecipa per primo", "Doe als eerste mee"],
  "The winner": ["El ganador", "Le gagnant", "Gewonnen hat", "O vencedor", "Il vincitore", "De winnaar"],
  "The winners": ["Los ganadores", "Les gagnants", "Gewonnen haben", "Os vencedores", "I vincitori", "De winnaars"],
  "Winner {n}": ["Ganador {n}", "Gagnant {n}", "Gewinner {n}", "Vencedor {n}", "Vincitore {n}", "Winnaar {n}"],
  "You won!": ["¡Ganaste!", "Vous avez gagné !", "Sie haben gewonnen!", "Você ganhou!", "Hai vinto!", "Je hebt gewonnen!"],
  "you": ["tú", "vous", "Sie", "você", "tu", "jij"],
  "Get ready": ["Prepárate", "Préparez-vous", "Bereit machen", "Prepare-se", "Preparati", "Maak je klaar"],
  "START": ["SALIDA", "DÉPART", "START", "LARGADA", "PARTENZA", "START"],
  "FINISH": ["META", "ARRIVÉE", "ZIEL", "CHEGADA", "ARRIVO", "FINISH"],
};
const EMAILS = {
  "You won: {title}": ["Ganaste: {title}", "Vous avez gagné : {title}", "Sie haben gewonnen: {title}", "Você ganhou: {title}", "Hai vinto: {title}", "Je hebt gewonnen: {title}"],
  "You won the giveaway!": ["¡Ganaste el sorteo!", "Vous avez gagné le tirage !", "Sie haben die Verlosung gewonnen!", "Você ganhou o sorteio!", "Hai vinto l'estrazione!", "Je hebt de winactie gewonnen!"],
  "Your name was drawn in {shop}'s giveaway, and you won: {title}.": ["Tu nombre salió en el sorteo de {shop} y ganaste: {title}.", "Votre nom a été tiré au sort chez {shop} et vous gagnez : {title}.", "Ihr Name wurde bei der Verlosung von {shop} gezogen. Sie haben gewonnen: {title}.", "Seu nome saiu no sorteio de {shop} e você ganhou: {title}.", "Il tuo nome è uscito nell'estrazione di {shop} e hai vinto: {title}.", "Je naam is getrokken in de winactie van {shop} en je hebt gewonnen: {title}."],
  "The store will be in touch about getting it to you. You can reply to this email to reach them.": ["La tienda te escribirá para hacerte llegar el premio. Puedes responder a este correo para contactar con ella.", "La boutique vous contactera pour vous le remettre. Vous pouvez répondre à cet e-mail pour la joindre.", "Der Shop meldet sich bei Ihnen wegen der Übergabe. Sie erreichen ihn, wenn Sie auf diese E-Mail antworten.", "A loja vai falar com você sobre a entrega. Você pode responder a este e-mail para falar com ela.", "Il negozio ti contatterà per fartelo avere. Puoi rispondere a questa email per scrivere al negozio.", "De winkel neemt contact met je op over de prijs. Je kunt op deze e-mail antwoorden om de winkel te bereiken."],
  "See the giveaway": ["Ver el sorteo", "Voir le tirage", "Zur Verlosung", "Ver o sorteio", "Vedi l'estrazione", "Bekijk de winactie"],
};
export const DRAW_LANGS = LANGS;
export const DRAW_WORDS = byLang(WORDS);
export const DRAW_EMAILS = byLang(EMAILS);
