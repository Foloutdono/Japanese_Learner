-- dashboard: Tsuji — 足跡 · Fiabilité
-- description: Ce qui casse ou traîne : requêtes en échec, démarrages ratés, erreurs côté client (jamais leur texte), vitesse des pages. Erreurs client et vitesse depuis le plan 218.

-- ==== question
-- title: Requêtes en échec par jour
-- display: bar
-- size: 12x6
-- viz: {"stackable.stack_type": "stacked"}
-- dims: 2
-- description: api_error : un 5xx ou aucune réponse (statut 0), dédoublonné par zone et statut à la minute.
SELECT (at AT TIME ZONE 'Europe/Paris')::date AS "Jour", props->>'path' || ' ' || coalesce(props->>'status', '?') AS "Zone et statut",
       count(*) AS "Échecs"
FROM event_log
WHERE name = 'api_error' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Requêtes en échec par zone
-- display: table
-- size: 12x6
SELECT props->>'path' AS "Zone", coalesce(props->>'status', '?') AS "Statut",
       count(*) AS "Échecs", count(DISTINCT user_id) AS "Apprenants", max(at) AS "Dernier"
FROM event_log
WHERE name = 'api_error' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 3 DESC;

-- ==== question
-- title: Réponses renvoyées par jour
-- display: bar
-- size: 12x6
-- viz: {"stackable.stack_type": "stacked"}
-- description: reviews_resent (plan 368) : les réponses aux cartes gardées sur l'appareil faute de réseau, puis renvoyées. « Déjà reçues » étaient arrivées, seule la confirmation s'était perdue ; « abandonnées » ont été refusées ou avaient plus de quatorze jours.
SELECT (at AT TIME ZONE 'Europe/Paris')::date AS "Jour",
       sum((props->>'n')::int - coalesce((props->>'already')::int, 0)) AS "Sauvées",
       sum(coalesce((props->>'already')::int, 0)) AS "Déjà reçues",
       sum(coalesce((props->>'dropped')::int, 0)) AS "Abandonnées"
FROM event_log
WHERE name = 'reviews_resent' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Sans connexion, par jour
-- display: table
-- size: 12x6
-- description: Plan 371 : les ouvertures faites sur ce que l'appareil garde, les apprenants qui en ont eu, et les journées finies sans connexion puis annoncées au serveur. Une ouverture hors ligne n'arrive qu'au retour de la connexion, à sa date.
SELECT (at AT TIME ZONE 'Europe/Paris')::date AS "Jour",
       count(*) FILTER (WHERE name = 'app_open') AS "Ouvertures hors ligne",
       count(DISTINCT user_id) FILTER (WHERE name = 'app_open') AS "Apprenants",
       coalesce(sum((props->>'days')::int) FILTER (WHERE name = 'reviews_resent'), 0) AS "Journées finies hors ligne"
FROM event_log
WHERE ((name = 'app_open' AND props->>'offline' = 'true')
    OR (name = 'reviews_resent' AND coalesce((props->>'days')::int, 0) > 0))
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 1 DESC;

-- ==== question
-- title: Démarrages réussis et ratés par jour
-- display: line
-- size: 12x6
-- description: Un raté = un démarrage dont la première demande a échoué ; une ligne par démarrage depuis le plan 312, une par tentative avant.
SELECT (at AT TIME ZONE 'Europe/Paris')::date AS "Jour",
       count(*) FILTER (WHERE name = 'app_open') AS "Démarrages",
       count(*) FILTER (WHERE name = 'boot_timeout') AS "Ratés (45 s)",
       count(*) FILTER (WHERE name = 'app_open' AND (props->>'cold')::boolean) AS "À froid"
FROM event_log
WHERE name IN ('app_open', 'boot_timeout') AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Erreurs côté client par écran
-- display: table
-- size: 12x6
SELECT props->>'route' AS "Écran", props->>'step' AS "Étape", props->>'where' AS "Nature",
       count(*) AS "Fois", count(DISTINCT user_id) AS "Apprenants", max(at) AS "Dernière"
FROM event_log
WHERE name = 'client_error' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3 ORDER BY 4 DESC;

-- ==== question
-- title: Vitesse des pages (P75)
-- display: table
-- size: 24x7
-- description: Une mesure par chargement de page, sur l'écran où il a eu lieu. Repères : LCP < 2 500 ms, INP < 200 ms, CLS < 100 (×1000), TTFB < 800 ms.
SELECT props->>'route' AS "Écran", count(*) AS "Chargements",
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'lcp')::numeric))::numeric, 0) AS "LCP (ms)",
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'inp')::numeric))::numeric, 0) AS "INP (ms)",
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'cls')::numeric))::numeric, 0) AS "CLS (×1000)",
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'ttfb')::numeric))::numeric, 0) AS "TTFB (ms)"
FROM event_log
WHERE name = 'vitals' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;
