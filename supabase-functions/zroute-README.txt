zroute (edge function déployée sur Supabase) : itinéraire pas à pas pour les chauffeurs.
Secrets à ajouter dans Supabase (jamais dans le chat) :
  ROUTE_URL    ex. https://osrm.mondomaine.com   (style osrm)   |   https://api.mapbox.com/directions/v5   (style mapbox)
  ROUTE_STYLE  osrm (défaut) ou mapbox
  ROUTE_KEY    jeton Mapbox (inutile pour OSRM auto-hébergé)
Le serveur de démonstration public d'OSRM est réservé à un usage léger et non commercial : ne pas l'utiliser en production.
