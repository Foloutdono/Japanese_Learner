-- dashboard: Tsuji — 足跡 · IA & plafonds
-- description: L'usage des fonctions qui appellent un modèle, face aux plafonds quotidiens (core/daily_limit.py), aux limites par plan et au plafond de coût (core/ai_limits.py, plan 342), et aux crédits. daily_usage n'est gardé que 30 jours (prune_logs) ; ai_use (plan 218) le prolonge dans event_daily. Les questions « Crédits — » en bas de page mesurent la consommation des crédits (core/credits.py) pour régler l'accueil, la recharge, le plafond et les tarifs.

-- ==== question
-- title: Appels rationnés par jour (ai_use)
-- display: line
-- size: 12x6
-- dims: 2
SELECT (at AT TIME ZONE 'Europe/Paris')::date AS "Jour", props->>'feature' AS "Fonction", count(*) AS "Appels"
FROM event_log
WHERE name = 'ai_use' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Plafonds atteints
-- display: table
-- size: 12x6
SELECT props->>'feature' AS "Fonction", count(*) AS "Appels", count(DISTINCT user_id) AS "Apprenants",
       count(*) FILTER (WHERE (props->>'over')::boolean) AS "Appels au-delà",
       count(DISTINCT user_id) FILTER (WHERE (props->>'over')::boolean) AS "Apprenants au plafond",
       max((props->>'limit')::int) AS "Plafond"
FROM event_log
WHERE name = 'ai_use' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: IA — limites du plan (mode fantôme)
-- display: table
-- size: 12x6
-- description: Ce que les limites par plan de core/ai_limits.py (plan 342) auraient dit : ai_use porte le plan et plan_over, que les plafonds actuels n'appliquent pas tant que CREDITS_ENFORCE est éteint. « Apprenants au-delà » est le chiffre à lire avant l'activation.
SELECT props->>'feature' AS "Fonction", coalesce(props->>'plan', 'free') AS "Plan",
       count(*) AS "Appels", count(DISTINCT user_id) AS "Apprenants",
       max((props->>'plan_limit')::int) AS "Limite du plan",
       count(*) FILTER (WHERE (props->>'plan_over')::boolean) AS "Appels au-delà",
       count(DISTINCT user_id) FILTER (WHERE (props->>'plan_over')::boolean) AS "Apprenants au-delà"
FROM event_log
WHERE name = 'ai_use' AND props ? 'plan_limit' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 3 DESC;

-- ==== question
-- title: IA — plafond de coût franchi
-- display: table
-- size: 12x6
-- description: ai_ceiling (plan 342) : un apprenant dont les appels du jour ont dépassé le plafond de coût de son plan (Free 0,01 $, Pro 0,08 $, Max 0,10 $), une fois par jour au plus, avec la fonction de l'appel qui l'a franchi. Le chiffre n'est jamais enregistré, seulement le franchissement.
SELECT coalesce(props->>'plan', '—') AS "Plan", coalesce(props->>'feature', '—') AS "Fonction",
       count(*) AS "Jours franchis", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'ai_ceiling' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 3 DESC;

-- ==== question
-- title: Appels remboursés (panne)
-- display: table
-- size: 12x6
-- description: Les créneaux rendus par core/daily_limit.release parce qu'aucun modèle n'a été payé (panne des fournisseurs). Les appels réels du jour sont ai_use moins ai_refund.
SELECT props->>'feature' AS "Fonction", count(*) AS "Remboursés", count(DISTINCT user_id) AS "Apprenants",
       count(DISTINCT (at AT TIME ZONE 'Europe/Paris')::date) AS "Jours"
FROM event_log
WHERE name = 'ai_refund' AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1 ORDER BY 2 DESC;

-- ==== question
-- title: Compteurs quotidiens des 30 derniers jours
-- display: table
-- size: 12x7
-- description: Plafonds par défaut du code : ask 40, composition 30, translation_review 60, deep_analysis 150, exam_paper 5, conversation_talk 80 (répliques), conversation_review 60 (corrections), lyrics_sort 20 (chansons triées), video_category 30 (vidéos classées), song_transcribe 5 (chansons écoutées), OCR 20, compréhension générée 10, exam_study 80 (questions d'examen traduites) (variables d'env. sur Render).
WITH c AS (
  SELECT feature, user_id, day, count FROM daily_usage
), caps(feature, cap) AS (VALUES ('ask', 40), ('composition', 30), ('translation_review', 60),
                             ('deep_analysis', 150), ('exam_paper', 5),
                             ('conversation_talk', 80), ('conversation_review', 60), ('lyrics_sort', 20),
                             ('video_category', 30), ('song_transcribe', 5),
                             ('ocr', 20), ('comprehension', 10), ('exam_study', 80))
SELECT c.feature AS "Fonction", sum(c.count) AS "Appels", count(DISTINCT c.user_id) AS "Apprenants",
       max(c.count) AS "Max par apprenant et par jour", caps.cap AS "Plafond",
       count(*) FILTER (WHERE c.count >= caps.cap) AS "Journées au plafond"
FROM c LEFT JOIN caps USING (feature)
WHERE c.user_id NOT IN {{snippet: internal_users}}
GROUP BY c.feature, caps.cap ORDER BY 2 DESC;

-- ==== question
-- title: Analyses de phrases par jour (selon la source)
-- display: bar
-- size: 12x6
-- viz: {"stackable.stack_type": "stacked"}
-- dims: 2
-- description: phrase_history, compté seulement : le texte n'est jamais lu ici.
SELECT (created_at AT TIME ZONE 'Europe/Paris')::date AS "Jour", coalesce(source, '—') AS "Source", count(*) AS "Analyses"
FROM phrase_history
WHERE created_at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Fonctions IA à l'écran
-- display: table
-- size: 12x6
SELECT props->>'feature' AS "Fonction", props->>'action' AS "Geste",
       sum((props->>'n')::int) AS "Utilisations", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name = 'feature_use' AND props->>'feature' IN ('analyzer', 'ask', 'explain', 'ocr')
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 3 DESC;

-- ==== question
-- title: Crédits par semaine
-- display: bar
-- size: 12x6
-- dims: 2
SELECT date_trunc('week', at)::date AS "Semaine", reason AS "Motif", sum(delta) AS "Crédits"
FROM credit_ledger
WHERE at >= now() - interval '16 weeks'
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Billets refusés et limites atteintes
-- display: table
-- size: 12x6
-- description: fare_blocked = aurait été bloqué (mode ombre) : une révision, une nouvelle carte, une unité de pratique (sa plateforme), un départ de duel ou des corrections, avec le plan (plan 342) ; limit_reached = un plafond de paquets ou de cartes franchi.
SELECT name AS "Événement", coalesce(props->>'kind', '—') AS "Type",
       coalesce(props->>'platform', '—') AS "Plateforme", coalesce(props->>'plan', '—') AS "Plan",
       count(*) AS "Fois", count(DISTINCT user_id) AS "Apprenants"
FROM event_log
WHERE name IN ('fare_blocked', 'limit_reached')
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC;

-- ==== question
-- title: Crédits — dépense par usage
-- display: bar
-- size: 12x6
-- dims: 2
-- description: Les crédits dépensés par semaine, par usage (plan 342) : révision, nouvelle carte, chaque plateforme de pratique (la référence d'une ligne practice commence par la plateforme), duel et corrections. Max ne laisse aucune ligne ; un exercice demandé par une mission n'en laisse pas non plus.
SELECT date_trunc('week', at)::date AS "Semaine",
       CASE WHEN reason = 'practice' THEN 'pratique · ' || split_part(ref, ':', 1) ELSE reason END AS "Usage",
       sum(-delta) AS "Crédits"
FROM credit_ledger
WHERE reason IN ('review', 'new_card', 'practice', 'duel', 'duel_review') AND delta < 0
  AND at >= now() - ({{days}} || ' days')::interval
  AND user_id NOT IN {{snippet: internal_users}}
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Crédits — dépense par jour d'étude (moyenne et centiles)
-- display: table
-- size: 24x4
-- description: Une journée d'étude = un apprenant qui a dépensé au moins un crédit ce jour-là (credit_ledger, motifs review, new_card et practice ; la journée est celle de Paris). Une révision de kana, une répétition d'une étape d'apprentissage et un exercice demandé par une mission sont gratuits et ne comptent pas ; Max ne laisse aucune ligne, Pro ne paie pas ses révisions. À comparer aux réglages de core/credits.py (plan 342) : recharge Free 90 par jour (un crédit toutes les 16 min), plafond 120, carte pleine à l'arrivée et 200 à la fin du tutoriel. Un solde vide plafonne la dépense observée : voir « Crédits — demande vs dépense ».
WITH j AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS d, sum(-delta) AS n
  FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1, 2
)
SELECT count(*) AS "Journées d'étude", count(DISTINCT user_id) AS "Apprenants",
       round(avg(n), 1) AS "Moyenne par jour d'étude",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY n))::numeric, 1) AS "Médiane",
       round((percentile_cont(0.75) WITHIN GROUP (ORDER BY n))::numeric, 1) AS "P75",
       round((percentile_cont(0.9) WITHIN GROUP (ORDER BY n))::numeric, 1) AS "P90",
       round((percentile_cont(0.95) WITHIN GROUP (ORDER BY n))::numeric, 1) AS "P95",
       max(n) AS "Max",
       90 AS "Recharge par jour",
       round(100.0 * count(*) FILTER (WHERE n > 90) / nullif(count(*), 0), 1) AS "% de journées au-delà de la recharge"
FROM j;

-- ==== question
-- title: Crédits — dépense moyenne par jour d'étude
-- display: line
-- size: 12x6
-- description: Moyenne et médiane des crédits dépensés par les apprenants actifs ce jour-là, face à la recharge quotidienne de Free (90, plan 342).
WITH j AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS d, sum(-delta) AS n
  FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1, 2
)
SELECT d AS "Jour", round(avg(n), 1) AS "Moyenne",
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY n))::numeric, 1) AS "Médiane",
       90 AS "Recharge par jour"
FROM j GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Crédits — journées d'étude par crédits dépensés
-- display: bar
-- size: 12x6
-- description: Combien de journées d'étude tiennent dans la recharge de Free (jusqu'à 90) et combien la dépassent. Les barres au-delà de 90 vivent du solde accumulé, des missions ou du bonus d'accueil.
WITH j AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS d, sum(-delta) AS n
  FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1, 2
)
SELECT CASE WHEN n <= 15 THEN '1–15' WHEN n <= 30 THEN '16–30' WHEN n <= 60 THEN '31–60'
            WHEN n <= 90 THEN '61–90' WHEN n <= 125 THEN '91–125' ELSE '125+' END AS "Crédits dépensés dans la journée",
       count(*) AS "Journées d'étude"
FROM j GROUP BY 1 ORDER BY min(n);

-- ==== question
-- title: Crédits — apprenants par dépense moyenne
-- display: bar
-- size: 12x6
-- description: Chaque apprenant selon sa dépense moyenne sur ses jours d'étude. La part au-dessus de 90 est celle que la recharge de Free seule ne suffirait pas à servir ; au-dessus de 125, les missions non plus.
WITH j AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS d, sum(-delta) AS n
  FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1, 2
), l AS (
  SELECT user_id, avg(n) AS moy FROM j GROUP BY 1
)
SELECT CASE WHEN moy <= 15 THEN '1–15' WHEN moy <= 30 THEN '16–30' WHEN moy <= 60 THEN '31–60'
            WHEN moy <= 90 THEN '61–90' WHEN moy <= 125 THEN '91–125' ELSE '125+' END AS "Dépense moyenne par jour d'étude",
       count(*) AS "Apprenants"
FROM l GROUP BY 1 ORDER BY min(moy);

-- ==== question
-- title: Crédits — le bonus d'accueil face à la dépense cumulée
-- display: line
-- size: 12x6
-- viz: {"graph.metrics": ["Dépense cumulée moyenne", "Carte pleine et bonus"]}
-- description: Pour chaque jour k depuis l'ouverture du compte (sa première ligne grant, « arrival » depuis le plan 342, « welcome » avant), les crédits dépensés en moyenne dans les k premiers jours par les apprenants inscrits depuis au moins k jours (inscrits dans la période choisie). Un compte arrive avec une carte pleine (120) et reçoit 200 à la fin du tutoriel : la courbe franchit 320 le jour où les deux sont épuisés ; la recharge s'y ajoute. Colonnes « Apprenants » et « % au-delà » dans les données.
WITH w AS (
  SELECT user_id, min(at) AS t0
  FROM credit_ledger
  WHERE reason = 'grant' AND ref IN ('arrival', 'welcome') AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1
  HAVING min(at) >= now() - ({{days}} || ' days')::interval
)
SELECT k.j AS "Jour depuis l'inscription", round(avg(s.n), 1) AS "Dépense cumulée moyenne",
       320 AS "Carte pleine et bonus", count(*) AS "Apprenants",
       round(100.0 * avg((s.n > 320)::int), 1) AS "% au-delà"
FROM generate_series(1, 14) AS k(j)
JOIN w ON w.t0 <= now() - make_interval(days => k.j)
CROSS JOIN LATERAL (
  SELECT coalesce(sum(-l.delta), 0) AS n FROM credit_ledger l
  WHERE l.user_id = w.user_id AND l.reason IN ('review', 'new_card', 'practice')
    AND l.at >= w.t0 AND l.at < w.t0 + make_interval(days => k.j)
) s
GROUP BY 1 ORDER BY 1;

-- ==== question
-- title: Crédits — soldes actuels des apprenants actifs
-- display: bar
-- size: 12x6
-- description: Le solde du registre (les crédits arrivés mais pas encore réclamés n'y sont pas) des apprenants qui ont dépensé un crédit dans la période. Beaucoup à 0 : l'allocation est courte ; beaucoup au-dessus de 120 (le plafond de Free) : le bonus, les missions ou la recharge dépassent l'usage.
SELECT CASE WHEN bal <= 0 THEN '0' WHEN bal < 30 THEN '1–29' WHEN bal < 90 THEN '30–89'
            WHEN bal <= 120 THEN '90–120' WHEN bal <= 250 THEN '121–250' ELSE '250+' END AS "Solde",
       count(*) AS "Apprenants"
FROM (
  SELECT user_id, sum(delta) AS bal FROM credit_ledger
  WHERE user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1
  HAVING bool_or(reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval)
) b
GROUP BY 1 ORDER BY min(bal);

-- ==== question
-- title: Crédits — demande vs dépense
-- display: bar
-- size: 12x6
-- viz: {"stackable.stack_type": "stacked"}
-- dims: 2
-- description: Unités payées (le solde les couvrait : révisions, nouvelles cartes, pratique) et unités restées en attente faute de crédits (credit_stops : en mode ombre, celles que la barrière aurait refusées, par type depuis le plan 342). La somme est la demande réelle : la dépense seule la sous-estime dès que des apprenants butent sur un solde vide.
SELECT d AS "Jour", motif AS "Motif", sum(n) AS "Crédits"
FROM (
  SELECT (at AT TIME ZONE 'Europe/Paris')::date AS d, 'Payées · ' || reason AS motif, -delta AS n
  FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  UNION ALL
  SELECT (at AT TIME ZONE 'Europe/Paris')::date, 'En attente · ' || kind, cards
  FROM credit_stops
  WHERE at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
) x
GROUP BY 1, 2 ORDER BY 1;

-- ==== question
-- title: Crédits — apprenants arrêtés par un solde vide
-- display: table
-- size: 12x6
-- description: Sur la période, par apprenant ayant dépensé un crédit ou butté sur un solde vide : la dépense moyenne, et la part de ceux qu'un solde vide a arrêtés au moins une fois (credit_stops). Cette part est le chiffre à surveiller en réglant l'allocation gratuite.
WITH p AS (
  SELECT user_id, sum(-delta) AS payees FROM credit_ledger
  WHERE reason IN ('review', 'new_card', 'practice') AND at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1
), s AS (
  SELECT user_id, sum(cards) AS attente FROM credit_stops
  WHERE at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1
)
SELECT count(*) AS "Apprenants", round(avg(coalesce(p.payees, 0)), 1) AS "Crédits dépensés (moyenne par apprenant)",
       count(*) FILTER (WHERE s.attente > 0) AS "Apprenants arrêtés",
       round(100.0 * count(*) FILTER (WHERE s.attente > 0) / nullif(count(*), 0), 1) AS "% arrêtés",
       coalesce(sum(s.attente), 0) AS "Unités en attente"
FROM p FULL JOIN s USING (user_id);

-- ==== question
-- title: Crédits — ce qu'un gratuit reçoit par jour
-- display: table
-- size: 12x6
-- description: Par jour d'étude d'un apprenant Free (plan 342) : la recharge réclamée et les missions (motif mission : missions, bonus, découvertes, succès) versées ce jour-là. La cible du propriétaire est d'environ 125 par jour (90 de recharge, 35 de missions) ; une recharge sous 90 est celle d'un solde resté au plafond.
WITH d AS (
  SELECT user_id, (at AT TIME ZONE 'Europe/Paris')::date AS j,
         sum(delta) FILTER (WHERE reason = 'refill') AS recharge,
         sum(delta) FILTER (WHERE reason = 'mission') AS missions,
         sum(-delta) FILTER (WHERE reason IN ('review', 'new_card', 'practice')) AS depense
  FROM credit_ledger
  WHERE at >= now() - ({{days}} || ' days')::interval
    AND user_id NOT IN {{snippet: internal_users}}
  GROUP BY 1, 2
  HAVING sum(-delta) FILTER (WHERE reason IN ('review', 'new_card', 'practice')) > 0
)
SELECT count(*) AS "Journées d'étude", count(DISTINCT user_id) AS "Apprenants",
       round(avg(coalesce(recharge, 0)), 1) AS "Recharge (moyenne)",
       round(avg(coalesce(missions, 0)), 1) AS "Missions (moyenne)",
       round(avg(coalesce(recharge, 0) + coalesce(missions, 0)), 1) AS "Reçu (moyenne)",
       125 AS "Cible",
       round(avg(depense), 1) AS "Dépensé (moyenne)"
FROM d;
