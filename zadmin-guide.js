/* Zetwal — Guide de l'admin (admin.html, section « Guide »).
   Les captures sont des illustrations fidèles aux écrans, avec des données fictives (aucune donnée réelle d'un client).
   Un employé (accès temporaire) ne voit que les sections qui lui sont ouvertes : le filtre est fait ici par `perms`. */
(function (G) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ── mini-captures : fenêtre + blocs + pastilles numérotées ── */
  var pinN;
  function pin(n) { return n ? '<i class="zg-pin">' + n + '</i>' : ''; }
  function blk(b) {
    if (b.h) return '<div class="zg-h">' + esc(b.h) + pin(b.pin) + '</div>';
    if (b.note) return '<div class="zg-note">' + esc(b.note) + pin(b.pin) + '</div>';
    if (b.btns) return '<div class="zg-btns">' + b.btns.map(function (x) { return '<span class="zg-b ' + (x[1] || '') + '">' + esc(x[0]) + pin(x[2]) + '</span>'; }).join('') + '</div>';
    if (b.chips) return '<div class="zg-btns">' + b.chips.map(function (x) { return '<span class="zg-c ' + (x[1] || '') + '">' + esc(x[0]) + pin(x[2]) + '</span>'; }).join('') + '</div>';
    if (b.field) return '<div class="zg-f"><span>' + esc(b.field[0]) + '</span><b>' + esc(b.field[1]) + '</b>' + pin(b.pin) + '</div>';
    if (b.tbl) {
      return '<div class="zg-t">' + b.tbl.map(function (r, i) {
        return '<div class="zg-r' + (i === 0 ? ' hd' : '') + '">' + r.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + (i === 1 ? pin(b.pin) : '') + '</div>';
      }).join('') + '</div>';
    }
    return '';
  }
  function shot(bar, blocks, legend) {
    return '<figure class="zg-shot"><div class="zg-bar"><i></i><i></i><i></i><span>' + esc(bar) + '</span></div><div class="zg-body">' + blocks.map(blk).join('') + '</div>'
      + '<figcaption><b>Capture illustrée</b> — données fictives. ' + legend.map(function (l, i) { return '<span class="zg-lg"><i class="zg-pin">' + (i + 1) + '</i>' + esc(l) + '</span>'; }).join('') + '</figcaption></figure>';
  }

  /* ── chapitres généraux ── */
  var CH = [
    { id: 'start', admin: false, t: 'Bien démarrer', html:
      '<p>La console Zetwal est organisée en <b>groupes</b> dans le menu de gauche : Pilotage, Boutique, Argent, Laverie, Move, Travay, Jeux, Edu, Analyse, Réglages et Aide. Chaque ligne ouvre une <b>section</b> ; le titre et une phrase d\'explication apparaissent en haut de l\'écran.</p>'
      + '<p>Sur téléphone, le menu du bas donne les raccourcis (Accueil, Produits, Scanner, Ventes) et le bouton <b>Tout</b> ouvre la recherche de toutes les sections.</p>'
      + '<p>Règle d\'or : <b>chaque action importante demande une confirmation</b> et laisse une trace (qui, quoi, quand). Si un bouton vous demande « Confirmer ? », lisez la phrase : elle dit exactement ce qui va se passer.</p>'
      + shot('Console Zetwal', [{ h: 'Menu de gauche', pin: 1 }, { chips: [['Pilotage', 'on'], ['Boutique'], ['Argent'], ['Move'], ['Réglages', '', 2]] }, { note: 'Section ouverte : titre + phrase d\'explication', pin: 3 }], ['Groupes du menu', 'Les réglages et les accès se trouvent en bas', 'Le titre rappelle toujours où vous êtes']) },
    { id: 'roles', admin: false, t: 'Qui voit quoi : admin et employé', html:
      '<p><b>Admin</b> : une adresse e-mail déclarée comme administratrice dans la console. Elle voit tout et peut ouvrir des accès.</p>'
      + '<p><b>Employé (accès temporaire)</b> : l\'admin ouvre un accès à une adresse e-mail pour une <b>durée limitée</b> (30 min, 1 h, 3 h, 6 h ou 9 h) et coche les <b>sections</b> autorisées. L\'employé se connecte avec cette adresse et ne voit <b>que</b> ces sections : les autres sont grisées avec la mention « Section non incluse dans votre accès ». Un bandeau rappelle combien de sections lui sont ouvertes. L\'accès s\'arrête tout seul à l\'heure prévue.</p>'
      + '<p>Un employé ne peut jamais : ouvrir ou modifier des accès, voir les sections réservées à l\'admin (Doktè Zetwal, Pwofil &amp; Mesaj, Sécurité des comptes, Messages, Notifications push, Edu, Jetons de jeu, Commission et sanctions, etc.).</p>'
      + shot('Accès temporaires', [{ h: 'Ouvrir un accès' }, { field: ['E-mail de la personne', 'employe@exemple.com'] }, { chips: [['30 min'], ['1 heure', 'on', 1], ['3 heures'], ['6 heures'], ['9 heures']] }, { chips: [['Ventes', 'on', 2], ['Commandes', 'on'], ['Paiements en liquide'], ['Scanner', 'on']] }, { btns: [['Créer l\'accès', 'gold', 3]] }], ['Durée : l\'accès se coupe seul', 'Les sections cochées sont les seules visibles', 'Valider ouvre l\'accès tout de suite']) },
    { id: 'regles', admin: true, t: 'Les règles de Zetwal en un coup d\'œil', html:
      '<ul class="zg-ul">'
      + '<li><b>Commande Shop / Manje</b> : le client commande → le <b>partenaire confirme</b> (automatiquement si l\'article est en « acceptation automatique » ou si le partenaire est géré par Zetwal ; sinon à la main) → un <b>chauffeur</b> peut alors la prendre → le chauffeur <b>et</b> le partenaire (ou l\'admin) certifient que la commande a été remise → le suivi se fait sur la <b>carte</b> → livraison.</li>'
      + '<li><b>Attente du client</b> : 5 minutes gratuites après l\'arrivée du chauffeur, puis 1 G toutes les 6 secondes (10 G par minute), plafond 10 minutes (50 G). Répartition : 3/10 au chauffeur, 7/10 à Zetwal. L\'heure d\'arrivée est celle du serveur, impossible à tricher.</li>'
      + '<li><b>Client absent</b> : après 10 minutes le chauffeur le signale. Une commande passe en « absent » et le colis est gardé <b>7 jours</b> ; passé ce délai, il est réglé (le client perd 5 % de ce qu\'il a payé). Une course taxi continue son cours : le chauffeur est payé quoi qu\'il arrive.</li>'
      + '<li><b>Points</b> : tout mouvement automatique (frais d\'attente, remboursements, compensations) passe par la file <b>« Points à autoriser »</b>. Vous autorisez, bloquez ou refusez. Sans décision pendant <b>24 h</b>, l\'action s\'exécute seule ; les personnes concernées sont prévenues d\'un délai de <b>48 h</b> (marge de 24 h).</li>'
      + '<li><b>Annulation par le partenaire</b> (après acceptation) : il perd la course + 2 % de son prix de base ; le client reçoit la course + 1 % du prix affiché ; Zetwal garde le reste ; le chauffeur n\'est pas touché. Aucune pénalité pour un refus avant acceptation, une annulation du client ou une annulation faite par l\'admin.</li>'
      + '<li><b>Commande annulée et payée en points</b> (refus ou annulation du partenaire, annulation admin) : le client récupère ses points via la file « Points à autoriser » (exécution automatique après 24 h). Si un chauffeur était déjà assigné, il garde sa course (points payés moins le prix des articles) ; sans chauffeur, tout est rendu au client. La compensation du partenaire (course + 1 %) s\'ajoute séparément.</li>'
      + '<li><b>Changement de taux</b> (majoration / pourcentage partenaire) : préavis de <b>15 jours minimum</b>, rappel quotidien à chaque partenaire, application automatique à l\'échéance. Le <b>pourcentage partenaire</b> est retenu sur le paiement en points du partenaire (ex. 10 % : une commande de 100 G de base lui rapporte 90 points) ; le taux est figé dans la commande le jour où le client la passe. Les commandes déjà passées gardent leur ancien taux.</li>'
      + '<li><b>Sanctions partenaires</b> (aidées par l\'IA) en 3 niveaux : 1 retrait provisoire d\'un article ; 2 compte suspendu, 48 h pour s\'expliquer, paiements gelés ; 3 résiliation et dossier complet. « Explication acceptée » réintègre le partenaire.</li>'
      + '<li><b>Journal des commandes</b> : chaque commande garde une photo exacte (articles, prix, adresse, paiement) à la commande puis à chaque étape. Elle ne se modifie pas depuis la console, même par l\'admin.</li>'
      + '<li><b>Acceptations</b> : chaque fois qu\'un acheteur ou un passager accepte les conditions, la version, la date et l\'adresse IP sont enregistrées.</li></ul>' },
    { id: 'limites', admin: true, t: 'Ce qui est possible et ce qui ne l\'est pas', html:
      '<div class="zg-two"><div><h5 class="ok">Possible</h5><ul class="zg-ul">'
      + '<li>Confirmer une commande ou certifier une remise <b>à la place d\'un partenaire</b> (noté dans le journal).</li>'
      + '<li>Autoriser, bloquer ou refuser un mouvement de points en attente.</li>'
      + '<li>Ajouter ou retirer des points ou des jetons, avec un motif ; chaque mouvement est inscrit au registre avec votre adresse.</li>'
      + '<li>Suspendre ou réintégrer un partenaire, bannir un chauffeur ou un client après alertes.</li>'
      + '<li>Annoncer, programmer, masquer (bandeaux, publicités, images du site, citations).</li>'
      + '<li>Ouvrir des accès temporaires limités à certaines sections.</li></ul></div>'
      + '<div><h5 class="bad">Pas possible</h5><ul class="zg-ul">'
      + '<li>Modifier ou effacer, depuis la console, le journal des commandes ou les acceptations.</li>'
      + '<li>Déplacer des points sans passer par la file ou sans le code du client.</li>'
      + '<li>Retirer des jetons de jeu en argent : ils ne servent qu\'aux jeux.</li>'
      + '<li>Lire un mot de passe ou contourner la seconde sécurité d\'un client (seulement la réinitialiser après vérification d\'identité).</li>'
      + '<li>Appliquer un nouveau taux avant le préavis de 15 jours.</li>'
      + '<li>Changer les règles Sexualité d\'Edu (tranches d\'âge et accès) : elles sont verrouillées.</li>'
      + '<li>Envoyer plus de 300 destinataires par message ou plus de 30 push manuels par heure.</li></ul></div></div>'
      + '<p class="zg-warn"><b>À savoir aujourd\'hui :</b> les textes des contrats et des conditions attendent la relecture de l\'avocat ; les parcours n\'ont pas encore été essayés sur de vrais téléphones.</p>' },
    { id: 'secu', admin: true, t: 'Bonnes pratiques de sécurité', html:
      '<ul class="zg-ul"><li>Ne donnez un accès temporaire qu\'aux sections nécessaires et pour la durée la plus courte.</li>'
      + '<li>Avant de réinitialiser la seconde sécurité d\'un client : vérifiez son identité (appel, pièce, historique de commandes).</li>'
      + '<li>Ne partagez jamais une clé ou un mot de passe dans une conversation : les secrets se placent dans les paramètres sécurisés du serveur.</li>'
      + '<li>Avant de bannir, de suspendre ou de refuser des points, écoutez la personne : les décisions se prennent sur des faits (journal, avis, rapports).</li>'
      + '<li>Déconnectez-vous sur un appareil partagé.</li></ul>' }
  ];

  /* ── sections de la console ── */
  var S = [
    /* Pilotage */
    { id: 'home', g: 'Pilotage', t: 'Accueil', adminOnly: true, what: 'Vue d\'ensemble de la journée : ce qui attend une décision, les ventes et les alertes.',
      steps: ['Lisez d\'abord ce qui est en attente : commandes à accepter, produits en rupture, fiches de lavage à marquer prêtes, notifications non lues.', 'Allez ensuite dans la section concernée pour agir.'],
      can: ['Voir l\'état du magasin et les chiffres du jour.'], cannot: ['—'],
      shot: shot('Accueil', [{ h: 'Aujourd\'hui' }, { tbl: [['À faire', 'Nombre'], ['Commandes à accepter', '2'], ['Produits en rupture', '1']], pin: 1 }], ['Ce qui attend une décision']) },
    { id: 'analytics', g: 'Pilotage', t: 'Analytics', what: 'Tendances de ventes et répartitions, en graphiques.', steps: ['Choisissez la période.', 'Comparez les courbes avant de décider d\'un prix ou d\'un réapprovisionnement.'], can: ['Lire les tendances.'], cannot: ['Modifier une vente depuis ici.'],
      shot: shot('Analytics', [{ h: 'Ventes sur 30 jours' }, { note: '▁▂▃▅▆▇ (courbe)', pin: 1 }, { chips: [['7 jours'], ['30 jours', 'on', 2]] }], ['Courbe des ventes', 'Période affichée']) },
    { id: 'notifications', g: 'Pilotage', t: 'Notifications', what: 'Les événements de la boutique (ventes, commandes, ruptures).', steps: ['Push manuel : un « Modèle de saison » (Noël, Nouvel An, rentrée, fête, panier) pré-remplit le message ; relisez et modifiez avant d\'envoyer. Rien n\'est envoyé automatiquement.', 'Lisez les nouvelles notifications.', '« Tout marquer comme lu » nettoie la liste.'], can: ['Marquer comme lu.'], cannot: ['—'],
      shot: shot('Notifications', [{ btns: [['Tout marquer comme lu', 'ghost', 1]] }, { tbl: [['Événement', 'Heure'], ['Nouvelle commande', '10:42'], ['Produit en rupture', '09:15']], pin: 2 }], ['Efface les pastilles', 'Liste des événements']) },
    /* Boutique */
    { id: 'products', g: 'Boutique', t: 'Produits', what: 'Catalogue disponible et vendu.', steps: ['Cherchez un produit.', 'Ouvrez sa fiche pour modifier prix, photo ou stock.', '« Sitiyasyon jounen an » (côté public) : un défi par jour, ouvert à 10 h (heure d\'Haïti), 5 types qui tournent (enquête/voleur, intrus, qui ment, ordre dans une file, ce qui a changé), niveau 1 à 5 programmé jour par jour, un essai par jour, statistiques réelles. Récompense : niveau × 5 jetons de jeu pour une bonne réponse (comptes vérifiés, âge confirmé, jeux ouverts ; une seule fois par jour, versé automatiquement, visible dans le registre « sitiyasyon »). Les défis du jour sont durcis (niveau affiché + 2 en difficulté). Jeu libre sans jetons : Edu → onglet « Sitiyasyon » (420 situations, 7 niveaux, plus l\'archive des jours passés). Interrupteur : paramètre « zs_on » = 0 pour couper. Les situations sont chargées à l\'avance (jusqu\'au 22/02/2027).', 'Note du partenaire : « ★ 4,8 · N avi » s\'affiche sur ses articles seulement à partir de 3 avis non masqués (vraies notes de clients).', '« Ofri jou a » : un partenaire peut mettre UN article publié et disponible à la une pendant 24 h (bouton dans « Pwodwi mwen yo »). Aucun prix modifié ; l\'article apparaît en tête du Shop avec le badge.', 'Livraison offerte (facultatif) : le paramètre « shop_free_delivery_min » (en HTG) active une barre « Ajoutez X HTG pour la livraison gratuite » et supprime les frais au-delà du seuil. Vide ou 0 = désactivé. C\'est un coût pour Zetwal : décision de l\'admin.', 'Sur la boutique, un article affiche « N moun te komande l » seulement si au moins 3 personnes différentes l\'ont commandé en 30 jours (chiffre réel, jamais inventé). « Rete sèlman N » apparaît quand le stock réel est de 5 ou moins.', '« Ajouter » crée un nouveau produit.'], can: ['Modifier, retirer ou remettre en vente.'], cannot: ['—'],
      shot: shot('Produits', [{ btns: [['Ajouter', 'gold', 1]] }, { tbl: [['Produit', 'Prix', 'Stock'], ['Savon', '250 G', '12'], ['Lessive', '400 G', '0']], pin: 2 }], ['Nouveau produit', 'Chaque ligne s\'ouvre pour modification']) },
    { id: 'coming', g: 'Boutique', t: 'Réapprovisionnement', what: 'Produits en rupture ou annoncés comme pas encore disponibles.', steps: ['Dès qu\'un arrivage est reçu, remettez le produit en stock.'], can: ['Remettre en stock.'], cannot: ['Un produit en rupture ne peut plus être commandé tant qu\'il n\'est pas remis en stock.'],
      shot: shot('Réapprovisionnement', [{ tbl: [['Produit', 'État'], ['Lessive', 'Rupture'], ['Savon', 'Bientôt']], pin: 1 }, { btns: [['Remettre en stock', 'gold', 2]] }], ['Produits à surveiller', 'À faire à l\'arrivage']) },
    { id: 'add', g: 'Boutique', t: 'Ajouter un produit', what: 'Fiche produit et QR code.', steps: ['Remplissez nom, prix, photo.', '« Enregistrer et générer le QR » crée le produit et son QR.', 'Téléchargez le QR ou copiez le lien.'], can: ['Générer, télécharger le QR.'], cannot: ['Le QR ouvre toujours la page publique du produit : il ne contient aucune donnée privée.'],
      shot: shot('Ajouter un produit', [{ field: ['Nom', 'Savon de Marseille'] }, { field: ['Prix', '250 G'] }, { btns: [['Enregistrer et générer le QR', 'gold', 1], ['Télécharger', 'ghost', 2]] }], ['Crée le produit et le QR', 'Pour imprimer le QR']) },
    { id: 'scan', g: 'Boutique', t: 'Scanner un code', what: 'Identifier un produit en scannant son QR.', steps: ['« Démarrer la caméra » (autorisez-la dans le navigateur, en connexion HTTPS).', 'Scannez le QR : « Vendre » enregistre la vente.'], can: ['Vendre ou supprimer le produit scanné.'], cannot: ['Si la caméra refuse : réautorisez le site dans les réglages du téléphone puis rechargez.'],
      shot: shot('Scanner', [{ btns: [['Démarrer la caméra', 'gold', 1]] }, { note: 'Produit reconnu : Savon — 250 G', pin: 2 }, { btns: [['Vendre', 'gold', 3]] }], ['Active la caméra', 'Résultat du scan', 'Valide la vente']) },
    { id: 'qrlabels', g: 'Boutique', t: 'Étiquettes QR', what: 'Imprimer les étiquettes des produits.', steps: ['Cochez les produits.', 'Choisissez le nombre d\'exemplaires.', '« Télécharger la page (HTML) » puis imprimez (A4, 2 colonnes, pointillés de découpe).'], can: ['Imprimer seulement la sélection.'], cannot: ['—'],
      shot: shot('Étiquettes QR', [{ btns: [['Tout sélectionner', 'ghost', 1], ['Télécharger la page (HTML)', 'gold', 2]] }], ['Sélection rapide', 'Fichier prêt à imprimer']) },
    { id: 'shopreq', g: 'Boutique', t: 'Demandes de produits', adminOnly: true, what: 'Produits à acheter pour les clients : devis, paiement, livraison ou retrait.', steps: ['Le client colle un lien et choisit livraison ou retrait.', 'Vous envoyez un prix total en gourdes (frais et transport inclus).', 'Le client accepte ; vous encaissez AVANT d\'acheter.', 'Suivez l\'achat jusqu\'à la remise.'], can: ['Refuser ou annuler une demande.'], cannot: ['Acheter avant d\'avoir encaissé.'],
      shot: shot('Demandes de produits', [{ chips: [['En cours', 'on', 1], ['Terminées'], ['Refusées / annulées']] }, { tbl: [['Demande', 'Prix', 'État'], ['Sac à dos', '4 500 G', 'Devis envoyé']], pin: 2 }], ['Filtre', 'Une demande, son prix et son état']) },
    { id: 'shopmod', g: 'Boutique', t: 'Revue produits (IA), commission et points', adminOnly: true,
      what: 'Deux choses ici : la revue des produits signalés par l\'IA, et le centre de contrôle financier (commission, points à autoriser, rapports, sanctions).',
      steps: ['<b>Revue IA</b> : un produit publié par un associé est analysé (texte et photos). S\'il est propre, il est publié tout de suite ; sinon il reste ici et vous seul décidez.', '<b>Commission</b> : allumée, le site affiche le prix du partenaire majoré (100 → 110). Le partenaire reçoit 100 % de son prix en points et Zetwal garde la majoration. Réglez la majoration et les jetons de récompense, puis « Enregistrer ».', '<b>Les boutons du dessous</b> : Contrats signés · Paiements aux partenaires · Retraits en argent · <b>Points à autoriser</b> · Rapports de 22 h · Changement de taux · Sanctions partenaires · Colis et attentes · Horaires de Zetwal · Messages clients / partenaires · Avis des clients · <b>Commandes, journal et acceptations</b>.'],
      can: ['Autoriser / bloquer / refuser un mouvement de points.', 'Planifier un changement de taux (15 jours minimum).', 'Confirmer une commande ou certifier une remise pour un partenaire.', 'Consulter le journal exact d\'une commande.'],
      cannot: ['Appliquer un taux immédiatement.', 'Modifier le journal.'], watch: ['« Points à autoriser » : sans décision pendant 24 h, l\'action s\'exécute seule.'],
      shot: shot('Revue produits (IA) — centre de contrôle', [{ chips: [['Contrats signés'], ['Paiements aux partenaires'], ['Points à autoriser', 'on', 1], ['Rapports de 22 h'], ['Changement de taux'], ['Sanctions partenaires'], ['Commandes, journal et acceptations', '', 2]] }, { tbl: [['Mouvement', 'Points', 'Décision'], ['Annulation partenaire', '52 → 51,10', 'Autoriser · Bloquer · Refuser']], pin: 3 }], ['Les points en attente de votre décision', 'Journal et actions admin sur les commandes', 'Trois décisions possibles']) },
    /* Argent */
    { id: 'sales', g: 'Argent', t: 'Ventes', what: 'Historique et revenus des ventes.', steps: ['Parcourez les ventes.', '« Actualiser » recharge.'], can: ['Consulter les revenus.'], cannot: ['—'],
      shot: shot('Ventes', [{ tbl: [['Date', 'Produit', 'Montant'], ['Lun 10:12', 'Savon', '250 G']], pin: 1 }], ['Une ligne par vente']) },
    { id: 'cashpay', g: 'Argent', t: 'Paiements en liquide', what: 'Commandes Shop payées en espèces.', steps: ['Le client choisit « Peye kach » : la commande attend.', 'Recevez l\'argent.', 'Touchez « Paiement accepté ».'], can: ['Valider le paiement reçu.'], cannot: ['Valider avant d\'avoir reçu l\'argent : la commande avance aussitôt.'], watch: ['Toujours compter l\'argent avant de valider.'],
      shot: shot('Paiements en liquide', [{ tbl: [['Client', 'Total', 'État'], ['Marie J.', '1 250 G', 'En attente']], pin: 1 }, { btns: [['Paiement accepté', 'gold', 2]] }], ['Commande en attente d\'argent', 'À toucher seulement après réception']) },
    { id: 'orders', g: 'Argent', t: 'Commandes', what: 'Demandes des clients de la boutique.', steps: ['Acceptez ou refusez chaque commande.', 'Marquez-la prête puis remise.'], can: ['Accepter, refuser.'], cannot: ['—'],
      shot: shot('Commandes', [{ tbl: [['Client', 'Produit', 'État'], ['Jean P.', 'Lessive', 'À accepter']], pin: 1 }, { btns: [['Accepter', 'gold', 2], ['Refuser', 'bad', 3]] }], ['Commande reçue', 'Accepte', 'Refuse']) },
    { id: 'calculator', g: 'Argent', t: 'Calculatrice', what: 'Marges et revenus : un outil de calcul.', steps: ['Saisissez coût et prix de vente pour voir la marge.'], can: ['Simuler.'], cannot: ['Rien n\'est enregistré.'],
      shot: shot('Calculatrice', [{ field: ['Coût', '180 G'] }, { field: ['Prix', '250 G'] }, { note: 'Marge : 70 G (28 %)', pin: 1 }], ['Résultat instantané']) },
    /* Laverie */
    { id: 'machines', g: 'Laverie', t: 'Machines', what: 'État des machines de la laverie et tarifs affichés.', steps: ['Mode automatique : la page Lavri fait tourner les cycles toute seule pendant les heures d\'ouverture.', 'Mode manuel : elle affiche exactement ce que vous réglez.', 'Les tarifs s\'enregistrent et remplacent les valeurs par défaut.'], can: ['Régler les machines et les prix.'], cannot: ['—'],
      shot: shot('Machines', [{ chips: [['Automatique', 'on', 1], ['Manuel']] }, { field: ['Lavage', '150 G'], pin: 2 }], ['Mode', 'Tarifs affichés aux clients']) },
    { id: 'wash', g: 'Laverie', t: 'Nouvelle fiche de lavage', what: 'Nouvelle prise en charge d\'un linge.', steps: ['Saisissez les informations.', 'Modifier un tarif recalcule le prix tout de suite.', '« Enregistrer la fiche ».'], can: ['Créer une fiche.'], cannot: ['—'],
      shot: shot('Fiche de lavage', [{ field: ['Client', 'M. Joseph'] }, { field: ['Poids', '6 kg'] }, { btns: [['Enregistrer la fiche', 'gold', 1]] }], ['Crée la fiche et prévient le client à la fin']) },
    { id: 'history', g: 'Laverie', t: 'Fiches enregistrées', what: 'Suivi et statuts des fiches.', steps: ['Faites passer la fiche à « prête » quand le linge est terminé.'], can: ['Changer le statut.'], cannot: ['—'],
      shot: shot('Fiches enregistrées', [{ tbl: [['Client', 'Statut'], ['M. Joseph', 'En cours']], pin: 1 }], ['Chaque fiche a un statut']) },
    /* Move */
    { id: 'move', g: 'Move', t: 'Courses & commandes', what: 'Demandes de taxi, nourriture et paquets.', steps: ['Les demandes arrivent dès que le client valide.', 'Acceptez, nommez le chauffeur, faites avancer la course jusqu\'à la livraison.', 'Pour une commande de partenaire : confirmez ou certifiez à sa place si besoin (Revue produits → Commandes, journal et acceptations).'], can: ['Accepter, assigner, clôturer.'], cannot: ['Un chauffeur ne peut prendre une commande Shop qu\'après la confirmation du partenaire (ou la vôtre).'],
      shot: shot('Courses & commandes', [{ tbl: [['Type', 'Client', 'Statut'], ['Taxi', 'Paul', 'Demandée']], pin: 1 }, { btns: [['Accepter', 'gold', 2]] }], ['Nouvelle demande', 'Prend en charge']) },
    { id: 'taxilive', g: 'Move', t: 'Taxi en direct', what: 'Chauffeurs en ligne et courses en cours, rafraîchis toutes les 5 secondes.', steps: ['Regardez la position et le temps d\'arrivée.', '« Réel » : temps calculé pour le chauffeur. « Client » : ce que voit le client (réel + marge).', 'Une alerte de vitesse n\'est qu\'une estimation : confirmez avec le chauffeur avant toute décision.'], can: ['Surveiller, ajuster les paramètres de temps (avec prudence : effet immédiat).'], cannot: ['Les positions ne remontent que si le chauffeur garde l\'appli ouverte.'],
      shot: shot('Taxi en direct', [{ tbl: [['Chauffeur', 'Réel', 'Client'], ['Jacques', '6 min', '8 min']], pin: 1 }], ['Temps réel et temps affiché']) },
    { id: 'sos', g: 'Move', t: 'Urgences', what: 'Alertes SOS de clients ou de chauffeurs en course.', steps: ['Prenez l\'alerte en charge : tant que personne ne le fait, chaque admin reçoit un push toutes les 10 secondes.', '« Activer l\'aide » prévient les soignants validés les plus proches (ils voient la position).', 'Appelez toujours la personne.'], can: ['Prendre en charge, activer l\'aide, clore.'], cannot: ['Valider un soignant sans vérifier son diplôme.'], watch: ['Une vraie urgence : appelez aussi les secours.'],
      shot: shot('Urgences', [{ note: 'ALERTE NON PRISE EN CHARGE — Course n°1042', pin: 1 }, { btns: [['Activer l\'aide (soignants)', 'gold', 2]] }], ['Alerte en attente', 'Alerte les soignants proches']) },
    { id: 'apply', g: 'Move', t: 'Demandes reçues', what: 'Livreurs, restaurants et magasins qui veulent s\'inscrire.', steps: ['Lisez les pièces envoyées.', 'Acceptez : la fiche du commerce se crée automatiquement ; il ne reste qu\'à saisir ses articles.'], can: ['Accepter ou refuser.'], cannot: ['—'],
      shot: shot('Demandes reçues', [{ tbl: [['Nom', 'Type', 'Décision'], ['Resto Kay Jan', 'Restaurant', 'Accepter · Refuser']], pin: 1 }], ['Une demande et ses pièces']) },
    { id: 'drivers', g: 'Move', t: 'Chofè yo', adminOnly: true, what: 'Véhicule, photo et certification des chauffeurs.', steps: ['Complétez la machine et les photos : le client les voit après que le chauffeur a accepté une course.'], can: ['Compléter, certifier.'], cannot: ['—'],
      shot: shot('Chofè yo', [{ tbl: [['Chauffeur', 'Véhicule', 'Photo'], ['Jacques', 'Moto rouge', 'Manque']], pin: 1 }], ['Ce qu\'il reste à compléter']) },
    { id: 'taxavis', g: 'Move', t: 'Avis Taxi', adminOnly: true, what: 'Notes chauffeurs et clients, alertes, bannissements.', steps: ['Une alerte apparaît quand la même mention négative atteint 5 (puis 10, 15…).', 'Vous décidez : classer, ignorer ou bannir.'], can: ['Bannir un client (plus aucune commande) ou un chauffeur (plus aucune course).'], cannot: ['Les phrases détaillées ne sont visibles que par vous : ne les montrez pas.'],
      shot: shot('Avis Taxi', [{ tbl: [['Personne', 'Mentions', 'Décision'], ['Chauffeur X', '5', 'Classer · Ignorer · Bannir']], pin: 1 }], ['Triées par nombre de mentions négatives']) },
    { id: 'partners', g: 'Move', t: 'Partenaires', what: 'Restaurants, magasins et leurs articles : tout ce qu\'affiche la page Move vient d\'ici.', steps: ['« Nouveau partenaire » puis « Ajouter un article ».', 'Un partenaire sans article reste invisible.', 'Un article indisponible reste visible mais ne peut plus être commandé.'], can: ['Ajouter, modifier, rendre indisponible.'], cannot: ['Publier un article d\'un partenaire sans contrat signé (la base le refuse, sauf équipe Zetwal).'],
      shot: shot('Partenaires', [{ btns: [['Nouveau partenaire', 'gold', 1]] }, { tbl: [['Partenaire', 'Articles', 'État'], ['Kay Jean', '12', 'Ouvert']], pin: 2 }], ['Crée un partenaire', 'Ouvre sa fiche']) },
    { id: 'moveprice', g: 'Move', t: 'Tarifs Move', what: 'Course, livraison, objets, enfants.', steps: ['Modifiez les montants : ils alimentent directement la page Move.', 'Le prix d\'une course vient de la distance et de la durée réelles.'], can: ['Régler les tarifs.'], cannot: ['—'], watch: ['Ces montants alimentent directement la page Move : l\'effet est immédiat sur le site.'],
      shot: shot('Tarifs Move', [{ field: ['Prise en charge', '100 G'] }, { field: ['Par km', '40 G'], pin: 1 }, { btns: [['Enregistrer', 'gold', 2]] }], ['Tarif au kilomètre', 'Applique aussitôt']) },
    /* Travay */
    { id: 'travay', g: 'Travay', t: 'Annonces & emplois', what: 'Modération des annonces à Gonaïves.', steps: ['Chaque annonce arrive ici avant d\'être visible.', 'Acceptez ou refusez. Gonaïves seulement : les offres à l\'étranger sont refusées.', 'Vous pouvez confier cette tâche à un employé (Accès temporaires → section Travay).'], can: ['Accepter, refuser.'], cannot: ['Publier une offre hors Gonaïves.'],
      shot: shot('Travay', [{ tbl: [['Annonce', 'Lieu', 'Décision'], ['Cuisinier', 'Gonaïves', 'Accepter · Refuser']], pin: 1 }], ['À modérer avant publication']) },
    /* Jeux */
    { id: 'jetons', g: 'Jeux', t: 'Jetons de jeu', adminOnly: true, what: 'Ajouter ou retirer des jetons à un client. Les jetons servent uniquement aux jeux Zetwal et ne se retirent pas en argent.', steps: ['Cherchez le client.', 'Choisissez le montant (+50, +100, +500, −50…) et écrivez le motif.', '« Vérifier avant de valider » puis confirmez.', 'Un testeur peut jouer même quand les jeux sont fermés : l\'accès s\'arrête à la date indiquée.'], can: ['Ajouter ou retirer des jetons.'], cannot: ['Transformer des jetons en argent.'], watch: ['Chaque mouvement est inscrit avec votre adresse, le motif et le solde après.'],
      shot: shot('Jetons de jeu', [{ field: ['Client', 'marie@exemple.com'] }, { chips: [['+50'], ['+100', 'on', 1], ['−50']] }, { btns: [['Vérifier avant de valider', 'gold', 2]] }], ['Montant', 'Contrôle final']) },
    /* Edu */
    { id: 'edu', g: 'Edu', t: 'Zetwal Edu', adminOnly: true, what: 'Articles éducatifs : vérification, badges et contenu.', steps: ['Choisissez les articles relus par un professionnel : badge « Relu par un professionnel » avec nom, titre, date.', 'Les autres restent « Vérifié par Zetwal » ou « En attente de relecture ».', 'Appel vidéo avec le professionnel : visage, pièce d\'identité valide et diplôme. Aucun document n\'est conservé ; « Validé » exige les trois cases cochées.'], can: ['Tout modifier (textes, images, dates, masquage).'], cannot: ['Changer les règles Sexualité (tranches d\'âge et accès) : verrouillées.'],
      shot: shot('Zetwal Edu', [{ tbl: [['Article', 'Badge'], ['Premiers secours', 'Vérifié par Zetwal']], pin: 1 }, { btns: [['Marquer comme relus (pro)', 'gold', 2]] }], ['Badge actuel', 'Après l\'appel vidéo']) },
    /* Analyse */
    { id: 'dokte', g: 'Analyse', t: 'Doktè Zetwal', adminOnly: true, what: 'L\'analyste en chef : lit les chiffres de tout le site et les messages reçus, puis propose rapport et stratégies.', steps: ['Saisissez d\'abord vos charges (loyer, électricité, salaires…) : sans elles il ne peut pas calculer vos pertes et profits.', '« Nouveau rapport complet » ou posez une question.'], can: ['Demander des rapports et des stratégies.'], cannot: ['Il ne décide pas à votre place ; les e-mails et numéros sont retirés avant l\'envoi à l\'IA.'],
      shot: shot('Doktè Zetwal', [{ btns: [['Nouveau rapport complet', 'gold', 1]] }, { field: ['Charge : Loyer', '25 000 G'], pin: 2 }], ['Rapport complet', 'Charges privées']) },
    /* Réglages */
    { id: 'profils', g: 'Réglages', t: 'Pwofil & Mesaj', adminOnly: true, what: 'Consultation de sécurité des profils et conversations.', steps: ['Cherchez la personne. Ne consultez que si c\'est nécessaire (sécurité).'], can: ['Consulter pour protéger.'], cannot: ['Utiliser ces informations hors sécurité.'], watch: ['Cette consultation est sensible : agissez avec discrétion.'],
      shot: shot('Pwofil & Mesaj', [{ field: ['Chèche', 'nom ou e-mail'], pin: 1 }], ['Recherche d\'un profil']) },
    { id: 'broadcast', g: 'Réglages', t: 'Messages e-mail / SMS', adminOnly: true, what: 'Envoyer un message à une personne ou à un groupe.', steps: ['Chaque personne reçoit un e-mail si elle en a un, sinon un SMS (payant).', '« Compter les destinataires » AVANT d\'envoyer.'], can: ['Envoyer.'], cannot: ['Plus de 300 destinataires par envoi ni plus de 3 envois de groupe par heure.'], watch: ['Le message est signé « — Zetwal ».'],
      shot: shot('Messages', [{ btns: [['Compter les destinataires', 'ghost', 1], ['Envoyer', 'gold', 2]] }], ['Toujours d\'abord', 'Puis envoyer']) },
    { id: 'push', g: 'Réglages', t: 'Notifications push', adminOnly: true, what: 'Notification sur le téléphone ou l\'ordinateur des personnes qui l\'ont activée. Gratuit.', steps: ['Choisissez le public, rédigez, « Compter les appareils », « Envoyer ».'], can: ['30 envois manuels par heure.'], cannot: ['Sur iPhone, seulement si Zetwal est installé sur l\'écran d\'accueil.'], watch: ['Aucun envoi automatique pendant les heures calmes (heure de Port-au-Prince).', 'Le rappel « Situation du jour » (10 h) part seulement aux personnes qui l\'ont cochée dans leur cloche, et jamais à celles qui ont déjà répondu. Interrupteur : zp_sitiyasyon.'],
      shot: shot('Notifications push', [{ chips: [['Tout le monde', 'on', 1], ['Chauffeurs'], ['Partenaires']] }, { btns: [['Compter les appareils', 'ghost'], ['Envoyer', 'gold', 2]] }], ['Public visé', 'Envoi']) },
    { id: 'secu', g: 'Réglages', t: 'Sécurité des comptes', adminOnly: true, what: 'Réinitialiser la seconde sécurité d\'un utilisateur qui a perdu son téléphone.', steps: ['Vérifiez d\'abord son identité (appel, pièce, historique).', 'Réinitialisez : il pourra en activer une nouvelle.'], can: ['Réinitialiser.'], cannot: ['Les comptes créés par téléphone n\'ont pas d\'e-mail dans la liste : demandez l\'identifiant du compte.'],
      shot: shot('Sécurité des comptes', [{ field: ['Adresse e-mail', 'client@exemple.com'] }, { btns: [['Réinitialiser sa seconde sécurité', 'bad', 1]] }], ['À faire seulement après vérification']) },
    { id: 'transfers', g: 'Réglages', t: 'Transactions de points', what: 'Chaque mouvement de points : envoyeur, receveur et, pour les points vendus en magasin, la personne (admin ou employé) qui a encaissé.', steps: ['Cherchez un mouvement.', '« Exporter CSV » pour un contrôle comptable.'], can: ['Consulter et exporter.'], cannot: ['Modifier un mouvement.'],
      shot: shot('Transactions de points', [{ btns: [['Exporter CSV', 'ghost', 1]] }, { tbl: [['De', 'Vers', 'Points'], ['Marie', 'Jean', '20']], pin: 2 }], ['Pour la comptabilité', 'Un mouvement par ligne']) },
    { id: 'pointasks', g: 'Réglages', t: 'Demann pwen', adminOnly: true, what: 'Les clients demandent des points depuis leur profil ; vous décidez.', steps: ['Acceptez ou refusez : les points n\'entrent sur le compte que si vous acceptez.'], can: ['Accepter, refuser.'], cannot: ['—'],
      shot: shot('Demann pwen', [{ tbl: [['Client', 'Demande', 'Décision'], ['Marie', '50 pwen', 'Accepter · Refuser']], pin: 1 }], ['Rien ne bouge avant votre accord']) },
    { id: 'points', g: 'Réglages', t: 'Points clients', what: 'Ajouter ou retirer des points, avec le code du client.', steps: ['Le client reçoit un code à 6 chiffres et vous le donne.', 'Saisissez le code : seulement là ses points changent (+10, +50, +100, −10, −50).'], can: ['Ajuster avec le code.'], cannot: ['Rien ne bouge sans le code.'],
      shot: shot('Points clients', [{ field: ['Code du client', '482 915'], pin: 1 }, { chips: [['+10'], ['+50', 'on'], ['+100'], ['−10']] }], ['Le code autorise l\'opération']) },
    { id: 'promo', g: 'Réglages', t: 'Annonces & publicités', adminOnly: true, what: 'Bandeau doré en haut des pages, et cartes publicitaires.', steps: ['Bandeau : texte, dates, public et pages. Une annonce programmée apparaît et disparaît toute seule.', 'Publicité : une carte qui monte du bas, toujours marquée « Piblisite » ; réglez durée, délai, fermeture, fréquence et public.'], can: ['Programmer, masquer.'], cannot: ['Retirer la mention « Piblisite ».'],
      shot: shot('Annonces & publicités', [{ btns: [['Nouvelle annonce', 'gold', 1], ['Nouvelle publicité', 'ghost', 2]] }], ['Bandeau doré', 'Carte publicitaire']) },
    { id: 'zpage', g: 'Réglages', t: 'Page Zetwal', adminOnly: true, what: 'Votre profil officiel : photo, couverture et présentation.', steps: ['Changez la photo et la couverture, puis « Enregistrer la présentation ».'], can: ['Modifier.'], cannot: ['—'],
      shot: shot('Page Zetwal', [{ btns: [['Changer la couverture', 'ghost', 1], ['Enregistrer la présentation', 'gold', 2]] }], ['Image du haut', 'Texte public']) },
    { id: 'citations', g: 'Réglages', t: 'Citations Edu', adminOnly: true, what: 'Une citation par jour à 8 h (heure de Gonaïves).', steps: ['Sans choix de votre part, Zetwal prend la plus ancienne.', 'Choisissez celle d\'un jour à venir si vous voulez.'], can: ['Ajouter, planifier.'], cannot: ['—'],
      shot: shot('Citations Edu', [{ btns: [['Ajouter une citation', 'gold', 1]] }, { tbl: [['Jour', 'Citation'], ['Demain', 'Apprendre, c\'est grandir.']], pin: 2 }], ['Nouvelle citation', 'Planning']) },
    { id: 'media', g: 'Réglages', t: 'Images du site', what: 'Visuels des pages publiques de zetwal.org.', steps: ['Chaque carte est un emplacement précis ; choisissez une image : elle part sur le site sans toucher au code.', 'Vide = la page garde son visuel d\'origine. Les images sont réduites et compressées automatiquement.'], can: ['Changer, vider, remettre.'], cannot: ['—'],
      shot: shot('Images du site', [{ tbl: [['Emplacement', 'Image'], ['home.card.lavri', 'Définie']], pin: 1 }], ['Le nom dit où l\'image apparaît']) },
    { id: 'settings', g: 'Réglages', t: 'Paramètres', what: 'Ouverture du magasin, thème de fêtes, taux de change.', steps: ['Le magasin ouvre seul de 8 h à 20 h ; vous pouvez forcer ouvert/fermé puis « Revenir à l\'automatique ».', 'Le thème de fêtes est automatique du 1er décembre au 15 janvier.', 'Les taux de change convertissent les montants affichés dans la console.'], can: ['Forcer l\'état, enregistrer les taux.'], cannot: ['—'], watch: ['Un magasin laissé en « Forcer fermé » reste fermé tant que vous ne revenez pas à l\'automatique.'],
      shot: shot('Paramètres', [{ btns: [['Forcer ouvert', 'ghost'], ['Forcer fermé', 'ghost'], ['Revenir à l\'automatique', 'gold', 1]] }], ['Reprend l\'horaire normal']) },
    { id: 'sellpts', g: 'Réglages', t: 'Vente de points (accueil)', what: 'Permission pour un employé : encaisser des points vendus en magasin. Chaque vente apparaît dans Transactions de points avec le nom de la personne qui a encaissé.', steps: ['Cette permission se coche dans Accès temporaires, comme une section.', 'Chaque vente de points en magasin est ensuite visible dans « Transactions de points », avec l\'adresse de la personne qui a encaissé.'], can: ['Vendre des points en magasin.'], cannot: ['Effacer la trace de qui a encaissé.'], shot: '' },
    { id: 'access', g: 'Réglages', t: 'Accès temporaires', adminOnly: true, what: 'Ouvrir un accès limité à un employé : e-mail, durée, sections.', steps: ['Saisissez l\'e-mail, choisissez la durée (30 min à 9 h), cochez les sections.', '« Créer l\'accès » : il s\'arrête tout seul.', 'Le registre en dessous liste les accès et l\'historique.'], can: ['Créer et suivre les accès.'], cannot: ['Un employé ne peut pas ouvrir d\'accès : la section lui est cachée.'],
      shot: shot('Accès temporaires', [{ field: ['E-mail', 'employe@exemple.com'] }, { chips: [['Ventes', 'on', 1], ['Scanner', 'on']] }, { btns: [['Créer l\'accès', 'gold', 2]] }], ['Seules ces sections seront visibles', 'Valide']) }
  ];

  /* ── affichage ── */
  var CSS = '.zg{display:grid;grid-template-columns:1fr;gap:16px;align-items:start}'
    + '.zg-navd summary{display:block;cursor:pointer;font-weight:700;padding:8px 4px;color:var(--text)}.zg-navd:not([open])>.zg-nav{display:none}'
    + '.zg-nav{position:static;max-height:60vh;overflow:auto;box-sizing:border-box;border:1px solid var(--line);border-radius:var(--r-lg,14px);padding:10px;background:var(--surface)}'
    + '@media(min-width:1100px) and (min-height:650px){.zg{grid-template-columns:230px 1fr;gap:20px}.zg-navd{position:sticky;top:76px;align-self:start}.zg-navd summary{display:none}.zg-navd:not([open])>.zg-nav{display:block}.zg-nav{max-height:calc(100vh - 100px)}}'
    + '.zg-nav h6{margin:12px 6px 4px;font-size:.68rem;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}.zg-nav h6:first-child{margin-top:2px}'
    + '.zg-nav a{display:block;padding:6px 8px;border-radius:8px;color:var(--text);font-size:.85rem;cursor:pointer;text-decoration:none}.zg-nav a:hover{background:var(--surface-hover)}.zg-nav a.on{background:var(--gold-a14);color:var(--text)}'
    + '.zg-card{border:1px solid var(--line);border-radius:var(--r-lg,14px);background:var(--surface);padding:22px;margin-bottom:18px}'
    + '.zg-card h3{margin:0 0 4px;font-size:1.15rem;color:var(--text)}.zg-card .zg-g{font-size:.72rem;color:var(--gold);letter-spacing:.05em;text-transform:uppercase}'
    + '.zg-what{margin:8px 0 14px;color:var(--text-2);font-size:.95rem;max-width:68ch}'
    + '.zg-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:12px 0}.zg-cols h5{margin:0 0 6px;font-size:.8rem;color:var(--muted);letter-spacing:.04em;text-transform:uppercase}'
    + '.zg-ul{margin:0;padding-left:1.1em;line-height:1.55;font-size:.9rem;color:var(--text-2)}.zg-ul li{margin:4px 0;max-width:72ch}'
    + '.zg-ol{margin:0;padding-left:1.2em;line-height:1.55;font-size:.9rem;color:var(--text-2)}.zg-ol li{margin:4px 0}'
    + '.zg-ok h5,.zg-two h5.ok{color:var(--ok)}.zg-two h5.bad{color:var(--bad)}.zg-two h5{margin:0 0 6px}.zg-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;margin:12px 0}'
    + '.zg-warn{margin:12px 0 0;padding:10px 12px;border:1px solid var(--warn-line);background:var(--warn-bg);border-radius:10px;font-size:.88rem;color:var(--text-2)}'
    + '.zg-search{width:100%;margin-bottom:14px}.zg-me{border:1px solid var(--line-gold);background:var(--gold-a08);border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:.9rem}'
    + '.zg-shot{margin:16px 0 4px;border:1px solid var(--line-strong);border-radius:12px;overflow:hidden;background:var(--bg-base);max-width:560px}'
    + '.zg-bar{display:flex;align-items:center;gap:6px;padding:7px 10px;background:var(--bg-deep);border-bottom:1px solid var(--line)}.zg-bar i{width:9px;height:9px;border-radius:50%;background:var(--line-strong)}.zg-bar span{margin-left:8px;font-size:.74rem;color:var(--muted)}'
    + '.zg-body{padding:14px;display:flex;flex-direction:column;gap:10px}.zg-h{font-weight:700;color:var(--text);font-size:.9rem;position:relative}.zg-note{padding:8px 10px;border:1px dashed var(--line-strong);border-radius:8px;font-size:.82rem;color:var(--text-2);position:relative}'
    + '.zg-btns{display:flex;gap:6px;flex-wrap:wrap}.zg-b,.zg-c{position:relative;display:inline-block;padding:6px 11px;border-radius:8px;font-size:.78rem;border:1px solid var(--line-strong);background:var(--surface);color:var(--text)}'
    + '.zg-b.gold,.zg-c.on{background:var(--gold-f);border-color:var(--gold-f-dp);color:var(--on-gold);font-weight:600}.zg-b.bad{background:var(--bad-bg);border-color:var(--bad-line);color:var(--bad)}.zg-c{border-radius:999px}'
    + '.zg-f{position:relative;display:flex;justify-content:space-between;gap:10px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface);font-size:.8rem}.zg-f span{color:var(--muted)}'
    + '.zg-t{position:relative;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface)}.zg-r{display:flex;gap:8px;padding:7px 10px;font-size:.78rem;border-top:1px solid var(--line);position:relative}.zg-r span{flex:1;min-width:0;overflow-wrap:anywhere}.zg-r.hd{background:var(--surface-hover);font-weight:700;border-top:0;color:var(--muted)}'
    + '.zg-pin{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:var(--bad);color:#fff;font:700 .68rem/1 system-ui;font-style:normal;margin-left:6px;flex:none}'
    + '.zg-b .zg-pin,.zg-c .zg-pin{position:absolute;top:-8px;right:-8px;margin:0}.zg-t .zg-pin{position:absolute;right:8px;top:50%;transform:translateY(-50%);margin:0}.zg-f .zg-pin,.zg-note .zg-pin{margin-left:auto}'
    + '.zg-shot figcaption{padding:10px 12px;border-top:1px solid var(--line);font-size:.78rem;color:var(--muted);display:flex;flex-direction:column;gap:5px}.zg-lg{display:flex;align-items:center;gap:6px;color:var(--text-2)}.zg-lg .zg-pin{margin:0}'
    + '.zg-empty{padding:24px;text-align:center;color:var(--muted)}@media print{.zg-nav,.zg-search{display:none}.zg{display:block}}';

  function sec(s) {
    var cn = (s.cannot || []).filter(function (x) { return x !== '—'; });
    var h = '<article class="zg-card" id="zg-' + s.id + '" data-k="' + esc((s.t + ' ' + s.what + ' ' + s.g).toLowerCase()) + '"><div class="zg-g">' + esc(s.g) + '</div><h3>' + esc(s.t) + '</h3><p class="zg-what">' + esc(s.what) + '</p>';
    h += '<div class="zg-cols"><div><h5>Comment faire</h5><ol class="zg-ol">' + s.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>'
      + '<div><h5>Possible</h5><ul class="zg-ul">' + s.can.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' + (cn.length ? '<h5 style="margin-top:12px">Pas possible / à savoir</h5><ul class="zg-ul">' + cn.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '') + '</div></div>';
    if (s.watch) h += '<div class="zg-warn"><b>Attention.</b> ' + s.watch.join(' ') + '</div>';
    return h + (s.shot || '') + '</article>';
  }
  function chap(c) { return '<article class="zg-card" id="zg-' + c.id + '" data-k="' + esc((c.t + ' ' + c.html.replace(/<[^>]+>/g, ' ')).toLowerCase()) + '"><div class="zg-g">Comprendre</div><h3>' + esc(c.t) + '</h3>' + c.html + '</article>'; }

  /* o = { isAdmin:boolean, perms:[tab ids] } */
  function render(el, o) {
    o = o || {}; var isA = !!o.isAdmin, perms = o.perms || [];
    if (!document.getElementById('zg-css')) { var st = document.createElement('style'); st.id = 'zg-css'; st.textContent = CSS; document.head.appendChild(st); }
    var chs = CH.filter(function (c) { return isA || !c.admin; });
    var ss = S.filter(function (s) { return isA || (!s.adminOnly && perms.indexOf(s.id) >= 0); });
    var groups = [], by = {};
    ss.forEach(function (s) { if (!by[s.g]) { by[s.g] = []; groups.push(s.g); } by[s.g].push(s); });
    var nav = '<h6>Comprendre</h6>' + chs.map(function (c) { return '<a data-go="zg-' + c.id + '">' + esc(c.t) + '</a>'; }).join('')
      + groups.map(function (g) { return '<h6>' + esc(g) + '</h6>' + by[g].map(function (s) { return '<a data-go="zg-' + s.id + '">' + esc(s.t) + '</a>'; }).join(''); }).join('');
    var me = isA ? '' : '<div class="zg-me"><b>Votre accès.</b> Ce guide ne montre que les sections qui vous sont ouvertes (' + ss.length + '). Si une section manque, demandez à l\'administrateur de l\'ajouter à votre accès.</div>';
    el.innerHTML = '<div class="zg"><details class="zg-navd" open><summary>Sommaire du guide</summary><nav class="zg-nav" aria-label="Sommaire du guide">' + nav + '</nav></details><div>' + me
      + '<input type="search" class="input zg-search" id="zg-q" placeholder="Chercher dans le guide (ex. points, taux, commande)…" aria-label="Chercher dans le guide">'
      + '<div id="zg-list">' + chs.map(chap).join('') + ss.map(sec).join('') + '</div><div class="zg-empty" id="zg-none" hidden>Rien ne correspond à cette recherche.</div></div></div>';
    var q = el.querySelector('#zg-q');
    var nd0 = el.querySelector('.zg-navd'); if (nd0 && !window.matchMedia('(min-width:1100px) and (min-height:650px)').matches) nd0.open = false;
    q.addEventListener('input', function () {
      var v = q.value.trim().toLowerCase(), n = 0;
      el.querySelectorAll('.zg-card').forEach(function (c) { var ok = !v || c.getAttribute('data-k').indexOf(v) >= 0 || c.textContent.toLowerCase().indexOf(v) >= 0; c.hidden = !ok; if (ok) n++; });
      el.querySelector('#zg-none').hidden = n > 0;
    });
    el.querySelectorAll('[data-go]').forEach(function (a) {
      a.addEventListener('click', function () {
        el.querySelectorAll('[data-go]').forEach(function (x) { x.classList.toggle('on', x === a); });
        var t = document.getElementById(a.getAttribute('data-go'));
        if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); }
        var nd = el.querySelector('.zg-navd'); if (nd && !window.matchMedia('(min-width:1100px) and (min-height:650px)').matches) nd.open = false;
        if (t) { t.hidden = false; setTimeout(function () { var tb = document.querySelector('.topbar'), off = (tb && tb.offsetHeight ? tb.offsetHeight : 64) + 14; window.scrollTo(0, Math.max(0, t.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - off)); }, 30); }
      });
    });
  }
  G.ZGuide = { render: render, sections: S, chapters: CH };
})(window);
