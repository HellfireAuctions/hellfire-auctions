// Buyer-facing emails in the buyer's own language (from their Shopify account).
// Each email is written in English; here every English sentence has its translation per language. Anything that
// doesn't match is sent unchanged in English, so a new email can never break because of translation.
// The dictionaries below are generated from the catalogs in i18n/ by scripts/apply-i18n.cjs; do not edit them by hand.

import { REWARDS_EMAILS } from "./rewards-i18n.js";
import { DRAW_EMAILS } from "./draws-i18n.js";

/*I18N:emails*/export const DICT = {
  "es": {
    "You've been outbid on {title}": "Te han superado en {title}",
    "You've been outbid!": "¡Te han superado!",
    "Hey there,": "Hola,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "Te avisamos de que te han superado en \"{title}\". La puja actual es ahora {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "La subasta termina el {time}. Vuelve a pujar antes de que se acabe el tiempo.",
    "Bid Again Now": "Pujar de nuevo",
    "1 hour left: {title}": "Queda 1 hora: {title}",
    "Less than 1 hour left": "Queda menos de 1 hora",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "La subasta de \"{title}\" termina el {time}, en menos de una hora. La puja actual es {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Ahora mismo eres el mejor postor. Sigue atento por si alguien te supera.",
    "You're not the high bidder right now. Bid again before time runs out.": "Ahora mismo no eres el mejor postor. Vuelve a pujar antes de que se acabe el tiempo.",
    "Watch the auction": "Seguir la subasta",
    "Bid again": "Pujar de nuevo",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "La subasta que sigues, \"{title}\", termina el {time}, en menos de una hora. La puja actual es {money}.",
    "Bid now": "Pujar ahora",
    "A second chance to buy \"{title}\" at {shop}": "Una segunda oportunidad para comprar \"{title}\" en {shop}",
    "You won the auction at {shop}!": "¡Ganaste la subasta en {shop}!",
    "A second chance to buy": "Una segunda oportunidad de compra",
    "You won the auction!": "¡Ganaste la subasta!",
    "Good news!": "¡Buenas noticias!",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "El ganador original no completó la compra, así que \"{title}\" ahora se te ofrece a {money}.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Usa el enlace de pago seguro de abajo para comprarlo. Por favor, paga en un plazo de 4 días.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "¡Felicidades! Ganaste \"{title}\" con una puja ganadora de {money}.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Usa el enlace de pago seguro de abajo para completar tu compra. Por favor, paga en un plazo de 4 días. Al pagar puedes elegir entre todas las opciones de envío que ofrece la tienda.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Tienes otras victorias recientes. Para pagar todo de una vez y pagar el envío una sola vez, abre tu página Mis subastas: {url}",
    "Complete your purchase": "Completar tu compra",
    "Reminder: complete your purchase of {title}": "Recordatorio: completa tu compra de {title}",
    "Your purchase is waiting": "Tu compra te está esperando",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Ganaste {n} artículos ({money} en total) y tu compra combinada aún no está completa.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Ganaste \"{title}\" con una puja ganadora de {money}, pero tu compra aún no está completa.",
    "Please pay by {time} so the seller can ship it to you.": "Por favor, paga antes del {time} para que el vendedor pueda enviártelo.",
    "Auction ended: {title}": "Subasta terminada: {title}",
    "This auction has ended": "Esta subasta ha terminado",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "\"{title}\" se vendió por {money}, así que tu puja no ganó esta vez.",
    "Thanks for bidding. There may be more auctions running right now.": "Gracias por pujar. Puede que haya más subastas en marcha ahora mismo.",
    "See live auctions": "Ver subastas en vivo",
    "Auction ended: reserve not met — {title}": "Subasta terminada: no se alcanzó la reserva — {title}",
    "The reserve wasn't met": "No se alcanzó el precio de reserva",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "La subasta de \"{title}\" ha terminado. Eras el mejor postor con {money}, pero no se alcanzó el precio de reserva del vendedor, así que no hay venta y no se te cobrará.",
    "Keep an eye on the store in case the seller relists it.": "Mantente atento a la tienda por si el vendedor la vuelve a publicar.",
    "Visit the store": "Visitar la tienda",
    "Now live: {title}": "Ya en vivo: {title}",
    "The auction you're watching has started": "La subasta que sigues ha comenzado",
    "\"{title}\" is live now at {money}. It ends {time}.": "\"{title}\" ya está en vivo a {money}. Termina el {time}.",
    "Your {n} items are on one invoice": "Tus {n} artículos están en una sola factura",
    "One invoice for all your wins": "Una sola factura para todas tus victorias",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "Combinamos tus {n} victorias sin pagar en una sola factura ({money} antes de envío e impuestos), así solo pagas el envío una vez.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "Tus enlaces de factura anteriores ya no funcionan. Usa el botón de abajo y paga en un plazo de 4 días.",
    "Pay all wins together": "Pagar todas juntas",
    "Added to your invoice: {title}": "Añadido a tu factura: {title}",
    "Another win added to your invoice": "Otra victoria añadida a tu factura",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Ganaste \"{title}\". Lo añadimos a tu factura abierta, así pagas el envío solo una vez.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "Tu factura ahora tiene {n} artículos ({money} antes de envío e impuestos). Tu plazo de pago de 4 días se reinició hoy."
  },
  "fr": {
    "You've been outbid on {title}": "Vous avez été surenchéri sur {title}",
    "You've been outbid!": "Vous avez été surenchéri !",
    "Hey there,": "Bonjour,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "Nous vous informons que vous avez été surenchéri sur « {title} ». L’enchère actuelle est maintenant de {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "L’enchère se termine le {time}. Revenez enchérir avant qu’il ne soit trop tard.",
    "Bid Again Now": "Enchérir à nouveau",
    "1 hour left: {title}": "Plus qu’1 heure : {title}",
    "Less than 1 hour left": "Il reste moins d’1 heure",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "L’enchère pour « {title} » se termine le {time}, dans moins d’une heure. L’enchère actuelle est de {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Vous êtes actuellement le meilleur enchérisseur. Gardez un œil dessus au cas où quelqu’un surenchérirait.",
    "You're not the high bidder right now. Bid again before time runs out.": "Vous n’êtes pas le meilleur enchérisseur pour le moment. Enchérissez à nouveau avant la fin.",
    "Watch the auction": "Suivre l’enchère",
    "Bid again": "Enchérir à nouveau",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "L’enchère que vous suivez, « {title} », se termine le {time}, dans moins d’une heure. L’enchère actuelle est de {money}.",
    "Bid now": "Enchérir maintenant",
    "A second chance to buy \"{title}\" at {shop}": "Une seconde chance d’acheter « {title} » chez {shop}",
    "You won the auction at {shop}!": "Vous avez remporté l’enchère chez {shop} !",
    "A second chance to buy": "Une seconde chance d’acheter",
    "You won the auction!": "Vous avez remporté l’enchère !",
    "Good news!": "Bonne nouvelle !",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "Le gagnant initial n’a pas finalisé l’achat ; « {title} » vous est donc proposé à {money}.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Utilisez le lien de paiement sécurisé ci-dessous pour l’acheter. Veuillez payer sous 4 jours.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "Félicitations ! Vous avez remporté « {title} » avec une enchère gagnante de {money}.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Utilisez le lien de paiement sécurisé ci-dessous pour finaliser votre achat. Veuillez payer sous 4 jours. Au moment du paiement, vous pouvez choisir parmi toutes les options d’expédition proposées par la boutique.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Vous avez d’autres enchères remportées récemment. Pour tout payer en une fois et ne payer l’envoi qu’une seule fois, ouvrez votre page Mes enchères : {url}",
    "Complete your purchase": "Finaliser votre achat",
    "Reminder: complete your purchase of {title}": "Rappel : finalisez votre achat de {title}",
    "Your purchase is waiting": "Votre achat vous attend",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Vous avez remporté {n} articles ({money} au total) et votre achat groupé n’est pas encore finalisé.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Vous avez remporté « {title} » avec une enchère gagnante de {money}, mais votre achat n’est pas encore finalisé.",
    "Please pay by {time} so the seller can ship it to you.": "Veuillez payer avant le {time} afin que le vendeur puisse vous l’expédier.",
    "Auction ended: {title}": "Enchère terminée : {title}",
    "This auction has ended": "Cette enchère est terminée",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "« {title} » a été vendu {money} ; votre enchère n’a donc pas gagné cette fois.",
    "Thanks for bidding. There may be more auctions running right now.": "Merci d’avoir enchéri. D’autres enchères sont peut-être en cours en ce moment.",
    "See live auctions": "Voir les enchères en cours",
    "Auction ended: reserve not met — {title}": "Enchère terminée : prix de réserve non atteint — {title}",
    "The reserve wasn't met": "Le prix de réserve n’a pas été atteint",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "L’enchère pour « {title} » est terminée. Vous étiez le meilleur enchérisseur à {money}, mais le prix de réserve du vendeur n’a pas été atteint ; il n’y a donc pas de vente et vous ne serez pas débité.",
    "Keep an eye on the store in case the seller relists it.": "Gardez un œil sur la boutique au cas où le vendeur remettrait l’article en vente.",
    "Visit the store": "Visiter la boutique",
    "Now live: {title}": "En cours : {title}",
    "The auction you're watching has started": "L’enchère que vous suivez a commencé",
    "\"{title}\" is live now at {money}. It ends {time}.": "« {title} » est en cours à {money}. Fin le {time}.",
    "Your {n} items are on one invoice": "Vos {n} articles sont sur une seule facture",
    "One invoice for all your wins": "Une seule facture pour toutes vos enchères gagnées",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "Nous avons regroupé vos {n} enchères gagnées non payées sur une seule facture ({money} avant livraison et taxes) ; vous ne payez ainsi l’envoi qu’une seule fois.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "Vos anciens liens de facture séparés ne fonctionnent plus. Utilisez le bouton ci-dessous et payez sous 4 jours.",
    "Pay all wins together": "Tout payer ensemble",
    "Added to your invoice: {title}": "Ajouté à votre facture : {title}",
    "Another win added to your invoice": "Une autre enchère gagnée ajoutée à votre facture",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Vous avez remporté « {title} ». Nous l’avons ajouté à votre facture en cours ; vous ne payez ainsi l’envoi qu’une seule fois.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "Votre facture comporte maintenant {n} articles ({money} avant livraison et taxes). Votre délai de paiement de 4 jours a redémarré aujourd’hui."
  },
  "de": {
    "You've been outbid on {title}": "Sie wurden überboten bei {title}",
    "You've been outbid!": "Sie wurden überboten!",
    "Hey there,": "Guten Tag,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "Wir möchten Sie informieren, dass Sie bei „{title}“ überboten wurden. Das aktuelle Gebot liegt jetzt bei {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "Die Auktion endet am {time}. Steigen Sie wieder ein und erhöhen Sie Ihr Gebot, bevor die Zeit abläuft.",
    "Bid Again Now": "Jetzt erneut bieten",
    "1 hour left: {title}": "Noch 1 Stunde: {title}",
    "Less than 1 hour left": "Weniger als 1 Stunde übrig",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "Die Auktion für „{title}“ endet am {time}, in weniger als einer Stunde. Das aktuelle Gebot liegt bei {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Sie sind derzeit Höchstbietender. Behalten Sie die Auktion im Auge, falls Sie jemand überbietet.",
    "You're not the high bidder right now. Bid again before time runs out.": "Sie sind derzeit nicht Höchstbietender. Bieten Sie erneut, bevor die Zeit abläuft.",
    "Watch the auction": "Auktion beobachten",
    "Bid again": "Erneut bieten",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "Die Auktion, die Sie beobachten, „{title}“, endet am {time}, in weniger als einer Stunde. Das aktuelle Gebot liegt bei {money}.",
    "Bid now": "Jetzt bieten",
    "A second chance to buy \"{title}\" at {shop}": "Eine zweite Chance, „{title}“ bei {shop} zu kaufen",
    "You won the auction at {shop}!": "Sie haben die Auktion bei {shop} gewonnen!",
    "A second chance to buy": "Eine zweite Chance zum Kauf",
    "You won the auction!": "Sie haben die Auktion gewonnen!",
    "Good news!": "Gute Neuigkeiten!",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "Der ursprüngliche Gewinner hat den Kauf nicht abgeschlossen, daher wird Ihnen „{title}“ jetzt für {money} angeboten.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Nutzen Sie den sicheren Zahlungslink unten, um es zu kaufen. Bitte zahlen Sie innerhalb von 4 Tagen.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "Herzlichen Glückwunsch! Sie haben „{title}“ mit einem Siegergebot von {money} gewonnen.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Nutzen Sie den sicheren Zahlungslink unten, um Ihren Kauf abzuschließen. Bitte zahlen Sie innerhalb von 4 Tagen. An der Kasse können Sie aus allen Versandoptionen des Shops wählen.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Sie haben weitere kürzlich gewonnene Auktionen. Um alles auf einmal zu bezahlen und den Versand nur einmal zu zahlen, öffnen Sie Ihre Seite „Meine Auktionen“: {url}",
    "Complete your purchase": "Kauf abschließen",
    "Reminder: complete your purchase of {title}": "Erinnerung: Schließen Sie Ihren Kauf von {title} ab",
    "Your purchase is waiting": "Ihr Kauf wartet auf Sie",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Sie haben {n} Artikel gewonnen ({money} insgesamt), und Ihr gemeinsamer Kauf ist noch nicht abgeschlossen.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Sie haben „{title}“ mit einem Siegergebot von {money} gewonnen, aber Ihr Kauf ist noch nicht abgeschlossen.",
    "Please pay by {time} so the seller can ship it to you.": "Bitte zahlen Sie bis {time}, damit der Verkäufer den Artikel an Sie versenden kann.",
    "Auction ended: {title}": "Auktion beendet: {title}",
    "This auction has ended": "Diese Auktion ist beendet",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "„{title}“ wurde für {money} verkauft, Ihr Gebot hat diesmal also nicht gewonnen.",
    "Thanks for bidding. There may be more auctions running right now.": "Danke für Ihr Gebot. Möglicherweise laufen gerade weitere Auktionen.",
    "See live auctions": "Live-Auktionen ansehen",
    "Auction ended: reserve not met — {title}": "Auktion beendet: Mindestpreis nicht erreicht — {title}",
    "The reserve wasn't met": "Der Mindestpreis wurde nicht erreicht",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "Die Auktion für „{title}“ ist beendet. Sie waren mit {money} Höchstbietender, aber der Mindestpreis des Verkäufers wurde nicht erreicht. Es kommt daher kein Verkauf zustande, und Ihnen wird nichts berechnet.",
    "Keep an eye on the store in case the seller relists it.": "Behalten Sie den Shop im Auge, falls der Verkäufer den Artikel erneut einstellt.",
    "Visit the store": "Shop besuchen",
    "Now live: {title}": "Jetzt live: {title}",
    "The auction you're watching has started": "Die Auktion, die Sie beobachten, hat begonnen",
    "\"{title}\" is live now at {money}. It ends {time}.": "„{title}“ läuft jetzt bei {money}. Sie endet am {time}.",
    "Your {n} items are on one invoice": "Ihre {n} Artikel stehen auf einer Rechnung",
    "One invoice for all your wins": "Eine Rechnung für alle Ihre Gewinne",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "Wir haben Ihre {n} unbezahlten Gewinne auf einer Rechnung zusammengefasst ({money} vor Versand und Steuern), sodass Sie den Versand nur einmal zahlen.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "Ihre früheren einzelnen Rechnungslinks funktionieren nicht mehr. Bitte nutzen Sie die Schaltfläche unten und zahlen Sie innerhalb von 4 Tagen.",
    "Pay all wins together": "Alle zusammen bezahlen",
    "Added to your invoice: {title}": "Zu Ihrer Rechnung hinzugefügt: {title}",
    "Another win added to your invoice": "Ein weiterer Gewinn wurde Ihrer Rechnung hinzugefügt",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Sie haben „{title}“ gewonnen. Wir haben es Ihrer offenen Rechnung hinzugefügt, sodass Sie den Versand nur einmal zahlen.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "Ihre Rechnung enthält jetzt {n} Artikel ({money} vor Versand und Steuern). Ihre 4-tägige Zahlungsfrist hat heute neu begonnen."
  },
  "pt": {
    "You've been outbid on {title}": "Seu lance foi superado em {title}",
    "You've been outbid!": "Seu lance foi superado!",
    "Hey there,": "Olá,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "Avisamos que seu lance em “{title}” foi superado. O lance atual agora é {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "O leilão termina em {time}. Volte e aumente seu lance antes que o tempo acabe.",
    "Bid Again Now": "Dar novo lance agora",
    "1 hour left: {title}": "Falta 1 hora: {title}",
    "Less than 1 hour left": "Falta menos de 1 hora",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "O leilão de “{title}” termina em {time}, em menos de uma hora. O lance atual é {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Você tem o maior lance no momento. Fique de olho, caso alguém supere o seu.",
    "You're not the high bidder right now. Bid again before time runs out.": "Você não tem o maior lance no momento. Dê um novo lance antes que o tempo acabe.",
    "Watch the auction": "Acompanhar o leilão",
    "Bid again": "Dar novo lance",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "O leilão que você acompanha, “{title}”, termina em {time}, em menos de uma hora. O lance atual é {money}.",
    "Bid now": "Dar lance agora",
    "A second chance to buy \"{title}\" at {shop}": "Uma segunda chance de comprar “{title}” na {shop}",
    "You won the auction at {shop}!": "Você ganhou o leilão na {shop}!",
    "A second chance to buy": "Uma segunda chance de compra",
    "You won the auction!": "Você ganhou o leilão!",
    "Good news!": "Boas notícias!",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "O vencedor original não concluiu a compra, então “{title}” agora é oferecido a você por {money}.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Use o link de pagamento seguro abaixo para comprar. Pague em até 4 dias.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "Parabéns! Você ganhou “{title}” com um lance vencedor de {money}.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Use o link de pagamento seguro abaixo para concluir sua compra. Pague em até 4 dias. No pagamento, você pode escolher entre todas as opções de envio oferecidas pela loja.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Você tem outros leilões ganhos recentemente. Para pagar tudo de uma vez e pagar o frete uma só vez, abra sua página Meus leilões: {url}",
    "Complete your purchase": "Concluir sua compra",
    "Reminder: complete your purchase of {title}": "Lembrete: conclua sua compra de {title}",
    "Your purchase is waiting": "Sua compra está esperando",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Você ganhou {n} itens ({money} no total) e sua compra combinada ainda não foi concluída.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Você ganhou “{title}” com um lance vencedor de {money}, mas sua compra ainda não foi concluída.",
    "Please pay by {time} so the seller can ship it to you.": "Pague até {time} para que o vendedor possa enviar o item a você.",
    "Auction ended: {title}": "Leilão encerrado: {title}",
    "This auction has ended": "Este leilão terminou",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "“{title}” foi vendido por {money}, então seu lance não ganhou desta vez.",
    "Thanks for bidding. There may be more auctions running right now.": "Obrigado por dar um lance. Pode haver outros leilões em andamento agora.",
    "See live auctions": "Ver leilões ao vivo",
    "Auction ended: reserve not met — {title}": "Leilão encerrado: preço de reserva não atingido — {title}",
    "The reserve wasn't met": "O preço de reserva não foi atingido",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "O leilão de “{title}” terminou. Você tinha o maior lance, de {money}, mas o preço de reserva do vendedor não foi atingido, então não há venda e nada será cobrado de você.",
    "Keep an eye on the store in case the seller relists it.": "Fique de olho na loja, caso o vendedor volte a anunciar o item.",
    "Visit the store": "Visitar a loja",
    "Now live: {title}": "Ao vivo agora: {title}",
    "The auction you're watching has started": "O leilão que você acompanha começou",
    "\"{title}\" is live now at {money}. It ends {time}.": "“{title}” está ao vivo agora em {money}. Termina em {time}.",
    "Your {n} items are on one invoice": "Seus {n} itens estão em uma única fatura",
    "One invoice for all your wins": "Uma fatura para todos os seus leilões ganhos",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "Combinamos seus {n} leilões ganhos sem pagar em uma única fatura ({money} antes do frete e dos impostos), assim você paga o frete uma só vez.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "Os links das faturas separadas anteriores não funcionam mais. Use o botão abaixo e pague em até 4 dias.",
    "Pay all wins together": "Pagar tudo junto",
    "Added to your invoice: {title}": "Adicionado à sua fatura: {title}",
    "Another win added to your invoice": "Outro leilão ganho adicionado à sua fatura",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Você ganhou “{title}”. Adicionamos à sua fatura em aberto, assim você paga o frete apenas uma vez.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "Sua fatura agora tem {n} itens ({money} antes do frete e dos impostos). Seu prazo de pagamento de 4 dias recomeçou hoje."
  },
  "it": {
    "You've been outbid on {title}": "Sei stato superato su {title}",
    "You've been outbid!": "Sei stato superato!",
    "Hey there,": "Ciao,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "Ti avvisiamo che sei stato superato su «{title}». L'offerta attuale è ora {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "L'asta termina il {time}. Torna a offrire prima che scada il tempo.",
    "Bid Again Now": "Rilancia ora",
    "1 hour left: {title}": "Manca 1 ora: {title}",
    "Less than 1 hour left": "Manca meno di 1 ora",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "L'asta di «{title}» termina il {time}, tra meno di un'ora. L'offerta attuale è {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Al momento hai l'offerta più alta. Tieni d'occhio l'asta nel caso qualcuno ti superi.",
    "You're not the high bidder right now. Bid again before time runs out.": "Al momento non hai l'offerta più alta. Rilancia prima che scada il tempo.",
    "Watch the auction": "Segui l'asta",
    "Bid again": "Rilancia",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "L'asta che stai seguendo, «{title}», termina il {time}, tra meno di un'ora. L'offerta attuale è {money}.",
    "Bid now": "Offri ora",
    "A second chance to buy \"{title}\" at {shop}": "Una seconda possibilità di acquistare «{title}» da {shop}",
    "You won the auction at {shop}!": "Hai vinto l'asta di {shop}!",
    "A second chance to buy": "Una seconda possibilità di acquisto",
    "You won the auction!": "Hai vinto l'asta!",
    "Good news!": "Buone notizie!",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "Il vincitore originale non ha completato l'acquisto, quindi «{title}» ti viene ora offerto a {money}.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Usa il link di pagamento sicuro qui sotto per acquistarlo. Paga entro 4 giorni.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "Congratulazioni! Hai vinto «{title}» con un'offerta vincente di {money}.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Usa il link di pagamento sicuro qui sotto per completare l'acquisto. Paga entro 4 giorni. Al pagamento puoi scegliere tra tutte le opzioni di spedizione offerte dal negozio.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Hai altre vincite recenti. Per pagare tutto in una volta e pagare la spedizione una sola volta, apri la pagina Le mie aste: {url}",
    "Complete your purchase": "Completa il tuo acquisto",
    "Reminder: complete your purchase of {title}": "Promemoria: completa l'acquisto di {title}",
    "Your purchase is waiting": "Il tuo acquisto ti aspetta",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Hai vinto {n} articoli ({money} in totale) e il tuo acquisto combinato non è ancora completo.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Hai vinto «{title}» con un'offerta vincente di {money}, ma il tuo acquisto non è ancora completo.",
    "Please pay by {time} so the seller can ship it to you.": "Paga entro il {time} così il venditore potrà spedirtelo.",
    "Auction ended: {title}": "Asta terminata: {title}",
    "This auction has ended": "Questa asta è terminata",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "«{title}» è stato venduto a {money}, quindi la tua offerta non ha vinto questa volta.",
    "Thanks for bidding. There may be more auctions running right now.": "Grazie per aver fatto un'offerta. Potrebbero esserci altre aste in corso in questo momento.",
    "See live auctions": "Vedi le aste in corso",
    "Auction ended: reserve not met — {title}": "Asta terminata: prezzo di riserva non raggiunto — {title}",
    "The reserve wasn't met": "Il prezzo di riserva non è stato raggiunto",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "L'asta di «{title}» è terminata. Avevi l'offerta più alta, {money}, ma il prezzo di riserva del venditore non è stato raggiunto, quindi non c'è nessuna vendita e non ti verrà addebitato nulla.",
    "Keep an eye on the store in case the seller relists it.": "Tieni d'occhio il negozio nel caso il venditore rimetta l'articolo in vendita.",
    "Visit the store": "Visita il negozio",
    "Now live: {title}": "Ora in corso: {title}",
    "The auction you're watching has started": "L'asta che stai seguendo è iniziata",
    "\"{title}\" is live now at {money}. It ends {time}.": "«{title}» è in corso ora a {money}. Termina il {time}.",
    "Your {n} items are on one invoice": "I tuoi {n} articoli sono in un'unica fattura",
    "One invoice for all your wins": "Un'unica fattura per tutte le tue vincite",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "Abbiamo riunito le tue {n} vincite non pagate in un'unica fattura ({money} prima di spedizione e tasse), così paghi la spedizione una sola volta.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "I link delle fatture separate precedenti non funzionano più. Usa il pulsante qui sotto e paga entro 4 giorni.",
    "Pay all wins together": "Paga tutto insieme",
    "Added to your invoice: {title}": "Aggiunto alla tua fattura: {title}",
    "Another win added to your invoice": "Un'altra vincita aggiunta alla tua fattura",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Hai vinto «{title}». L'abbiamo aggiunto alla tua fattura aperta, così paghi la spedizione una sola volta.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "La tua fattura ora contiene {n} articoli ({money} prima di spedizione e tasse). Il tuo termine di pagamento di 4 giorni è ripartito oggi."
  },
  "nl": {
    "You've been outbid on {title}": "Je bent overboden op {title}",
    "You've been outbid!": "Je bent overboden!",
    "Hey there,": "Hallo,",
    "We're letting you know you've been outbid on \"{title}\". The current bid is now {money}.": "We laten je weten dat je bent overboden op “{title}”. Het huidige bod is nu {money}.",
    "The auction ends {time}, so jump back in and raise your bid before time runs out.": "De veiling eindigt op {time}. Bied snel opnieuw voordat de tijd om is.",
    "Bid Again Now": "Nu opnieuw bieden",
    "1 hour left: {title}": "Nog 1 uur: {title}",
    "Less than 1 hour left": "Nog minder dan 1 uur",
    "The auction for \"{title}\" ends at {time}, in under an hour. The current bid is {money}.": "De veiling van “{title}” eindigt op {time}, over minder dan een uur. Het huidige bod is {money}.",
    "You're currently the high bidder. Keep watching in case someone outbids you.": "Je bent op dit moment de hoogste bieder. Houd de veiling in de gaten voor het geval iemand je overbiedt.",
    "You're not the high bidder right now. Bid again before time runs out.": "Je bent op dit moment niet de hoogste bieder. Bied opnieuw voordat de tijd om is.",
    "Watch the auction": "Veiling volgen",
    "Bid again": "Opnieuw bieden",
    "The auction you're watching, \"{title}\", ends at {time}, in under an hour. The current bid is {money}.": "De veiling die je volgt, “{title}”, eindigt op {time}, over minder dan een uur. Het huidige bod is {money}.",
    "Bid now": "Nu bieden",
    "A second chance to buy \"{title}\" at {shop}": "Een tweede kans om “{title}” te kopen bij {shop}",
    "You won the auction at {shop}!": "Je hebt de veiling bij {shop} gewonnen!",
    "A second chance to buy": "Een tweede kans om te kopen",
    "You won the auction!": "Je hebt de veiling gewonnen!",
    "Good news!": "Goed nieuws!",
    "The original winner didn't complete the purchase, so \"{title}\" is now offered to you at {money}.": "De oorspronkelijke winnaar heeft de aankoop niet voltooid, dus “{title}” wordt nu aan jou aangeboden voor {money}.",
    "Use the secure checkout link below to buy it. Please pay within 4 days.": "Gebruik de beveiligde betaallink hieronder om het te kopen. Betaal binnen 4 dagen.",
    "Congratulations! You won \"{title}\" with a winning bid of {money}.": "Gefeliciteerd! Je hebt “{title}” gewonnen met een winnend bod van {money}.",
    "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers.": "Gebruik de beveiligde betaallink hieronder om je aankoop af te ronden. Betaal binnen 4 dagen. Bij het afrekenen kun je kiezen uit alle verzendopties van de winkel.",
    "You have other recent wins. To pay for everything at once and pay shipping once, open your My Auctions page: {url}": "Je hebt nog andere recent gewonnen veilingen. Om alles in één keer te betalen en de verzendkosten maar één keer te betalen, open je pagina Mijn veilingen: {url}",
    "Complete your purchase": "Rond je aankoop af",
    "Reminder: complete your purchase of {title}": "Herinnering: rond je aankoop van {title} af",
    "Your purchase is waiting": "Je aankoop wacht op je",
    "You won {n} items ({money} in total), and your combined purchase isn't complete yet.": "Je hebt {n} artikelen gewonnen ({money} in totaal) en je gecombineerde aankoop is nog niet afgerond.",
    "You won \"{title}\" with a winning bid of {money}, but your purchase isn't complete yet.": "Je hebt “{title}” gewonnen met een winnend bod van {money}, maar je aankoop is nog niet afgerond.",
    "Please pay by {time} so the seller can ship it to you.": "Betaal vóór {time}, zodat de verkoper het naar je kan verzenden.",
    "Auction ended: {title}": "Veiling afgelopen: {title}",
    "This auction has ended": "Deze veiling is afgelopen",
    "\"{title}\" sold for {money}, so your bid didn't win this time.": "“{title}” is verkocht voor {money}, dus je bod heeft deze keer niet gewonnen.",
    "Thanks for bidding. There may be more auctions running right now.": "Bedankt voor je bod. Er lopen misschien nog meer veilingen.",
    "See live auctions": "Bekijk live veilingen",
    "Auction ended: reserve not met — {title}": "Veiling afgelopen: reserveprijs niet bereikt — {title}",
    "The reserve wasn't met": "De reserveprijs is niet bereikt",
    "The auction for \"{title}\" has ended. You were the highest bidder at {money}, but the seller's reserve price wasn't met, so there's no sale and you won't be charged.": "De veiling van “{title}” is afgelopen. Je was de hoogste bieder met {money}, maar de reserveprijs van de verkoper is niet bereikt, dus er is geen verkoop en er wordt niets in rekening gebracht.",
    "Keep an eye on the store in case the seller relists it.": "Houd de winkel in de gaten voor het geval de verkoper het artikel opnieuw aanbiedt.",
    "Visit the store": "Bezoek de winkel",
    "Now live: {title}": "Nu live: {title}",
    "The auction you're watching has started": "De veiling die je volgt is begonnen",
    "\"{title}\" is live now at {money}. It ends {time}.": "“{title}” is nu live voor {money}. Eindigt op {time}.",
    "Your {n} items are on one invoice": "Je {n} artikelen staan op één factuur",
    "One invoice for all your wins": "Eén factuur voor al je gewonnen veilingen",
    "We combined your {n} unpaid wins into one invoice ({money} before shipping and tax), so you only pay shipping once.": "We hebben je {n} onbetaalde gewonnen veilingen samengevoegd op één factuur ({money} vóór verzending en belasting), zodat je de verzendkosten maar één keer betaalt.",
    "Your earlier separate invoice links no longer work. Please use the button below and pay within 4 days.": "De eerdere losse factuurlinks werken niet meer. Gebruik de knop hieronder en betaal binnen 4 dagen.",
    "Pay all wins together": "Alles samen betalen",
    "Added to your invoice: {title}": "Toegevoegd aan je factuur: {title}",
    "Another win added to your invoice": "Nog een gewonnen veiling toegevoegd aan je factuur",
    "You won \"{title}\". We added it to your open invoice, so you pay shipping only once.": "Je hebt “{title}” gewonnen. We hebben het toegevoegd aan je openstaande factuur, zodat je de verzendkosten maar één keer betaalt.",
    "Your invoice now has {n} items ({money} before shipping and tax). Your 4-day payment window restarted today.": "Je factuur bevat nu {n} artikelen ({money} vóór verzending en belasting). Je betaaltermijn van 4 dagen is vandaag opnieuw begonnen."
  }
};/*END*/

for (const [lang, words] of [...Object.entries(REWARDS_EMAILS), ...Object.entries(DRAW_EMAILS)]) Object.assign(DICT[lang], words);

export const LANGS = Object.keys(DICT);

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
  pt: ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."],
  it: ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"],
  nl: ["jan.", "feb.", "mrt.", "apr.", "mei", "jun.", "jul.", "aug.", "sep.", "okt.", "nov.", "dec."],
};

// "Oct 4, 2:00 PM EDT" becomes the way that language writes it ("4 oct, 2:00 p. m. EDT", "4 oct. 14:00 EDT", ...).
export function localizeTime(lang, text) {
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{1,2}):(\d{2}) (AM|PM)(.*)$/.exec(String(text));
  if (!m) return text;
  const i = EN_MONTHS.indexOf(m[1]);
  if (i < 0) return text;
  const day = m[2];
  const minutes = m[4];
  const zone = m[6] || "";
  const month = MONTHS[lang]?.[i] ?? m[1];
  if (lang === "es") return `${day} ${month}, ${m[3]}:${minutes} ${m[5] === "AM" ? "a. m." : "p. m."}${zone}`;
  const hours24 = String((Number(m[3]) % 12) + (m[5] === "PM" ? 12 : 0)).padStart(2, "0");
  if (lang === "de") return `${day}. ${month}, ${hours24}:${minutes} Uhr${zone}`;
  if (lang === "pt") return `${day} de ${month}, ${hours24}:${minutes}${zone}`;
  return `${day} ${month}, ${hours24}:${minutes}${zone}`;
}

export function normalizeLang(locale) {
  const code = String(locale || "").slice(0, 2).toLowerCase();
  return DICT[code] ? code : "en";
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function compile(en, translation) {
  const names = [];
  const pattern = en
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (m) {
        names.push(m[1]);
        return "(.+?)";
      }
      return escapeRe(part);
    })
    .join("");
  // Most specific wording first: "Auction ended: reserve not met — {title}" must win over "Auction ended: {title}".
  return { re: new RegExp("^" + pattern + "$", "s"), names, translation, weight: en.replace(/\{\w+\}/g, "").length };
}

const COMPILED = {};
for (const lang of LANGS) {
  COMPILED[lang] = Object.entries(DICT[lang])
    .map(([en, translation]) => compile(en, translation))
    .sort((a, b) => b.weight - a.weight);
}

export function placeholders(text) {
  return (String(text).match(/\{\w+\}/g) || []).sort().join(",");
}

export function translateText(text, lang) {
  if (typeof text !== "string" || !COMPILED[lang]) return text;
  for (const rule of COMPILED[lang]) {
    const m = rule.re.exec(text);
    if (!m) continue;
    let out = rule.translation;
    rule.names.forEach((name, i) => {
      const value = name === "time" ? localizeTime(lang, m[i + 1]) : m[i + 1];
      out = out.split("{" + name + "}").join(value);
    });
    return out;
  }
  return text;
}

export function translateEmailParts(lang, parts) {
  if (!COMPILED[lang]) return parts;
  return {
    subject: translateText(parts.subject, lang),
    heading: translateText(parts.heading, lang),
    lines: (parts.lines || []).map((line) => translateText(line, lang)),
    buttonLabel: translateText(parts.buttonLabel, lang),
  };
}

const FOOTERS = {
  en: { sent: (shop) => `Sent by ${shop} via Hellfire Auctions because you bid on this auction.`, manage: "Manage the emails you get" },
  es: { sent: (shop) => `Enviado por ${shop} a través de Hellfire Auctions porque pujaste en esta subasta.`, manage: "Administra los emails que recibes" },
  fr: { sent: (shop) => `Envoyé par ${shop} via Hellfire Auctions parce que vous avez enchéri sur cette enchère.`, manage: "Gérer les e-mails que vous recevez" },
  de: { sent: (shop) => `Gesendet von ${shop} über Hellfire Auctions, weil Sie bei dieser Auktion geboten haben.`, manage: "E-Mails verwalten, die Sie erhalten" },
  pt: { sent: (shop) => `Enviado por ${shop} via Hellfire Auctions porque você deu um lance neste leilão.`, manage: "Gerenciar os e-mails que você recebe" },
  it: { sent: (shop) => `Inviato da ${shop} tramite Hellfire Auctions perché hai fatto un'offerta su questa asta.`, manage: "Gestisci le email che ricevi" },
  nl: { sent: (shop) => `Verzonden door ${shop} via Hellfire Auctions omdat je op deze veiling hebt geboden.`, manage: "Beheer de e-mails die je ontvangt" },
};

export function footerWords(lang) {
  return FOOTERS[lang] || FOOTERS.en;
}
