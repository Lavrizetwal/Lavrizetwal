-- Fiche de reçu automatique : fonctions z_tx_order (interne) et z_recent_tx (authenticated).
-- Déjà appliquées en base via les migrations fiche_recu_z_recent_tx et fiche_recu_user_hash.
-- z_recent_tx(p_since) renvoie {now,u,points[],jetons[],orders[],rides[]} créés après p_since pour l'utilisateur connecté.

-- 12 déc. 2026 — migration commande_notifs_admin_partenaire (déjà appliquée) :
--  * z_tx_incoming(id) interne ; z_recent_tx renvoie aussi 'incoming' (commandes reçues par le partenaire connecté, ou toutes si admin) et 'adm'
--  * z_order_log_write journalise aussi accepted/ready/on_way/refused + nom client/partenaire
--  * z_push_t_mo : à chaque nouvelle commande, push admin « <partenaire> reçoit une commande » ; push admin aussi à l'annulation

-- 12 déc. 2026 — fix_mo_insert_pickup_auto_accept (déjà appliquée) :
-- z_mo_confirm passe une commande « retrait » de partenaire auto-confirmé en 'accepted' AVANT la vérification RLS → 42501.
-- La policy zs_mo_ins accepte maintenant status 'accepted' si confirm_mode='auto' et order_mode='pickup' (valeurs imposées par le trigger).

-- 12 déc. 2026 — fiches_completes_legacy_orders (déjà appliquée) :
-- z_tx_order couvre aussi l'ancienne table orders (par e-mail) et renvoie client/téléphone/chauffeur/date prévue ; z_recent_tx inclut ces commandes.

-- 12 déc. 2026 — historique_fiches_list_get (déjà appliquée) :
-- z_tx_list(p_src 'points'|'jetons'|'orders', p_before, p_limit) : historique paginé ; z_tx_get(p_src 'points'|'jetons'|'order'|'ride', p_id) : une fiche complète (partenaire/admin peuvent ouvrir les commandes reçues).
