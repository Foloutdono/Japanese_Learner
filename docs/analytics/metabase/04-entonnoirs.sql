-- dashboard: Tsuji — 足跡 · Entonnoirs
-- description: Où l'on perd les apprenants : activation, embarquement, premier trajet, guides, cours de base, tours de grammaire, premier regard sur un kana ou un kanji, offre. Plan 218.

-- ==== question
-- title: Activation des nouveaux apprenants
-- display: funnel
-- size: 12x8
-- description: Apprenants vus pour la première fois dans la période, puis chaque marche franchie (à n'importe quel moment).
WITH active AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS day FROM event_log WHERE name <> 'api_error'
  UNION ALL
  SELECT user_id, day FROM event_daily WHERE name <> 'api_error'
), cohort AS (
  SELECT user_id, min(day) AS first_day FROM active GROUP BY user_id
  HAVING min(day) >= current_date - {{days}}
), marks AS (
  SELECT c.user_id,
         bool_or(e.name = 'boarding_done') AS boarded,
         bool_or(e.name = 'run_start') AS started,
         bool_or(e.name = 'run_complete') AS completed
  FROM cohort c LEFT JOIN event_log e USING (user_id)
  GROUP BY c.user_id
), back AS (
  SELECT DISTINCT a.user_id FROM active a JOIN cohort c USING (user_id) WHERE a.day > c.first_day
)
SELECT step AS "Étape", n AS "Apprenants" FROM (
  SELECT 1 AS o, 'Arrivés' AS step, count(*) AS n FROM cohort WHERE user_id NOT IN {{snippet: internal_users}}
  UNION ALL SELECT 2, 'Embarqués', count(*) FILTER (WHERE boarded) FROM marks WHERE user_id NOT IN {{snippet: internal_users}}
  UNION ALL SELECT 3, 'Première séance', count(*) FILTER (WHERE started) FROM marks WHERE user_id NOT IN {{snippet: internal_users}}
  UNION ALL SELECT 4, 'Séance terminée', count(*) FILTER (WHERE completed) FROM marks WHERE user_id NOT IN {{snippet: internal_users}}
  UNION ALL SELECT 5, 'Revenus un autre jour', count(*) FROM back WHERE user_id NOT IN {{snippet: internal_users}}
) s ORDER BY o;

-- ==== question
-- title: Embarqués par source
-- display: bar
-- size: 12x6
-- description: Par où sont arrivés les apprenants qui finissent l'embarquement (plan 313) : le ?src= des liens, sinon le site qui les a envoyés, sinon le store ; « direct » quand rien n'est connu.
SELECT coalesce(props->>'source', 'avant le plan 313') AS "Source",
       count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'boarding_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: Embarqués par page d'arrivée
-- display: table
-- size: 12x6
-- description: Sur quel genre de page du site s'est ouverte l'arrivée que la source nomme (plan 365) : home = la page d'accueil, list / grammar / kanji / kana = la référence publique, app = un lien droit vers l'application. Vide pour les stores et avant le plan 365. Jusqu'au plan 365, une arrivée directe gardée avec Google comptait en « search ».
SELECT coalesce(props->>'page', '—') AS "Page",
       coalesce(props->>'source', 'avant le plan 313') AS "Source",
       count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'boarding_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 3 DESC;

-- ==== question
-- title: Embarquement, étape par étape
-- display: bar
-- size: 12x8
-- description: Apprenants ayant quitté chaque étape (boarding_step), dans l'ordre médian du parcours. Les étapes gardées longtemps (KEEP_LONG) remontent au-delà de 30 jours.
SELECT props->>'step' AS "Étape",
       count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'boarding_step' AND coalesce(props->>'dir', 'fwd') <> 'back'
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1
ORDER BY percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'index')::numeric), 1;

-- ==== question
-- title: Temps passé par étape d'embarquement
-- display: table
-- size: 12x8
SELECT props->>'step' AS "Étape", count(*) AS "Passages",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'ms')::numeric) / 1000)::numeric, 1) AS "Médiane (s)",
       round((percentile_cont(0.9) WITHIN GROUP (ORDER BY (props->>'ms')::numeric) / 1000)::numeric, 1) AS "P90 (s)",
       count(*) FILTER (WHERE props->>'dir' = 'back') AS "Retours"
FROM event_log
WHERE name = 'boarding_step' AND props ? 'ms'
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1
ORDER BY percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'index')::numeric), 1;

-- ==== question
-- title: Embarquement terminé : choix faits
-- display: table
-- size: 12x8
SELECT coalesce(props->>'motive', '—') AS "Motif", coalesce(props->>'level', '—') AS "Niveau",
       coalesce(props->>'pace', '—') AS "Rythme", count(DISTINCT user_id) AS "Apprenants",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'ms')::numeric) / 60000)::numeric, 1) AS "Durée médiane (min)"
FROM event_log
WHERE name = 'boarding_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3 ORDER BY 4 DESC;

-- ==== question
-- title: Niveau : choisi ou trouvé par le test
-- display: table
-- size: 12x7
-- description: boarding_done depuis le plan 224 : level_how (pick = choisi sur la ligne, test = trouvé par le test), placed = où le test plaçait, level = où l'apprenant a embarqué. Un écart entre les deux est un niveau corrigé à la main.
SELECT coalesce(props->>'level_how', '—') AS "Comment", coalesce(props->>'placed', '—') AS "Placé par le test",
       coalesce(props->>'level', '—') AS "Embarqué à", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'boarding_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3 ORDER BY 4 DESC;

-- ==== question
-- title: La carte : champs changés, nom, compte
-- display: table
-- size: 12x7
-- description: boarding_done depuis le plan 247 (la carte est le formulaire) : pour chaque façon dont la carte a été laissée (google = gardée avec Google, password = par un mot de passe, link = un lien envoyé à une adresse, already = un compte déjà là, none = un invité), combien d'embarquements ont changé l'objectif, le rythme, l'heure ou les lignes dans leur feuille, et combien de cartes portent un nom. Les valeurs par défaut sont ce que la plupart gardent, ou non. Avant la PR #467, kept manquait à tout embarquement passé par l'étape du niveau (les deux kana connus) et named à ceux qui ont passé le test : ces lignes sortent de la question, qui ne voit alors que les apprenants ne lisant pas encore les deux kana. Lire une fenêtre qui commence après son déploiement.
SELECT coalesce(props->>'kept', '—') AS "Carte",
       count(DISTINCT user_id) AS "Apprenants",
       count(*) FILTER (WHERE (props->>'edited_goal')::boolean) AS "Objectif changé",
       count(*) FILTER (WHERE (props->>'edited_rhythm')::boolean) AS "Rythme changé",
       count(*) FILTER (WHERE (props->>'edited_hour')::boolean) AS "Heure changée",
       count(*) FILTER (WHERE (props->>'edited_lines')::boolean) AS "Lignes changées",
       count(*) FILTER (WHERE (props->>'named')::boolean) AS "Avec un nom"
FROM event_log
WHERE name = 'boarding_done' AND props ? 'kept'
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: Invités : qui garde sa carte
-- display: table
-- size: 12x6
-- description: keep_ask et account_claimed (plan 366) : par demande, les invités qui l'ont vue, ceux qui ont choisi de rester invités, et ceux qui ont créé un compte juste après elle. « finish » est la dernière ligne du premier jour fini : elle compte comme vue quand l'invité l'ouvre, pas quand elle est affichée. « settings » est la fiche des Réglages, toujours ouverte : elle n'a ni vue ni refus.
SELECT coalesce(props->>'where', props->>'from') AS "Demande",
       count(DISTINCT user_id) FILTER (WHERE name = 'keep_ask' AND props->>'act' = 'shown') AS "Vue",
       count(DISTINCT user_id) FILTER (WHERE name = 'keep_ask' AND props->>'act' = 'left') AS "Resté invité",
       count(DISTINCT user_id) FILTER (WHERE name = 'account_claimed') AS "Compte créé"
FROM event_log
WHERE name IN ('keep_ask', 'account_claimed')
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC, 4 DESC;

-- ==== question
-- title: Premier trajet (試乗)
-- display: table
-- size: 12x7
SELECT props->>'step' AS "Étape quittée", count(DISTINCT user_id) AS "Apprenants",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'ms')::numeric) / 1000)::numeric, 1) AS "Médiane (s)"
FROM event_log
WHERE name = 'ride_step' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: Premier trajet : terminé ou passé
-- display: pie
-- size: 6x7
SELECT CASE WHEN (props->>'skipped')::boolean THEN 'Passé (' || coalesce(props->>'at', '?') || ')'
            ELSE 'Terminé' END AS "Fin", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'ride_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1;

-- ==== question
-- title: Guides par portail
-- display: table
-- size: 6x7
SELECT props->>'gate' AS "Portail",
       count(DISTINCT user_id) FILTER (WHERE NOT (props->>'skipped')::boolean) AS "Suivis",
       count(DISTINCT user_id) FILTER (WHERE (props->>'skipped')::boolean) AS "Passés",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'stops')::numeric))::numeric, 0) AS "Arrêts vus"
FROM event_log
WHERE name = 'guide_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Guides : arrêt par arrêt
-- display: table
-- size: 12x7
-- description: guide_step : combien d'apprenants voient chaque arrêt du guide d'un portail. La chute d'un rang au suivant, c'est là qu'on ferme le guide.
SELECT props->>'gate' AS "Portail", (props->>'index')::int AS "Rang", props->>'stop' AS "Arrêt",
       count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'guide_step' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3 ORDER BY 1, 2;

-- ==== question
-- title: Cours de base : unités terminées
-- display: bar
-- size: 12x6
SELECT (props->>'unit')::int AS "Unité",
       count(DISTINCT user_id) FILTER (WHERE name = 'basics_unit_done') AS "Terminée",
       count(DISTINCT user_id) FILTER (WHERE name = 'basics_skipped') AS "Cours quitté ici"
FROM event_log
WHERE name IN ('basics_unit_done', 'basics_skipped')
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Tours de grammaire : où l'on s'arrête
-- display: table
-- size: 12x7
SELECT coalesce(props->>'level', '—') AS "Niveau", props->>'stop' AS "Arrêt",
       coalesce(props->>'outcome', '—') AS "Issue", count(*) AS "Fois", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'grammar_tour_step' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3 ORDER BY 1, 4 DESC;

-- ==== question
-- title: Premier regard (初見) : kana et kanji
-- display: table
-- size: 12x7
-- description: glyph_tour_done (plan 216) : le tracé d'un caractère montré avant qu'il soit drillé. « Montré » = l'app a dû tracer elle-même (Montre-moi, ou trois ratés sur un trait).
SELECT props->>'source' AS "Type", count(*) AS "Tours finis", count(DISTINCT user_id) AS "Apprenants",
       round(avg((props->>'misses')::numeric), 1) AS "Ratés (moyenne)",
       round(100.0 * count(*) FILTER (WHERE (props->>'shown')::boolean) / count(*), 0) AS "Montré %"
FROM event_log
WHERE name = 'glyph_tour_done' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: Offre par porte
-- display: table
-- size: 12x7
SELECT props->>'where' AS "Porte",
       count(DISTINCT user_id) FILTER (WHERE name = 'offer_view') AS "Vue",
       count(DISTINCT user_id) FILTER (WHERE name = 'offer_intent') AS "Intention",
       count(DISTINCT user_id) FILTER (WHERE name = 'offer_dismiss') AS "Refus",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY (props->>'ms')::numeric) FILTER (WHERE name <> 'offer_view') / 1000)::numeric, 1) AS "Décision (s)"
FROM event_log
WHERE name IN ('offer_view', 'offer_intent', 'offer_dismiss')
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;
