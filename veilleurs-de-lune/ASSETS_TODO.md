# ASSETS_TODO

Statuts : ⬜ à produire · 🟨 placeholder en place (`PLACEHOLDER_<nom>` dans le dossier cible) · 🔶 existant à exporter · ✅ livré.
`*` = ID hors annexe A, à valider.

## Livrer un asset
1. Exporter en PNG (alpha si détouré) aux formats de l'annexe A.0 : décor 2160×3840, splash 1600×2400, icônes 512×512, UI aux tailles 9-patch.
2. Déposer le fichier **avec le nom cible exact** dans le dossier indiqué (sans le préfixe `PLACEHOLDER_`). Le registre (`data/assets/asset_registry.json`) le préfère automatiquement au placeholder.
3. Supprimer le `PLACEHOLDER_` correspondant, lancer `godot --headless --path . -s tools/build_theme.gd` (assets UI) puis `tools/run_tests.sh`.
4. Cocher ici (✅) et noter la source (ID média Canva).

Contraintes UI 9-patch actuelles : UI-01 marge 64 px sur 256×256 · UI-13 marge 96 px sur 512×512 · UI-02/03 marge 48 px sur 360×144 (forme à pans coupés).

## Tableau

| ID | Fichier(s) | Chemin | Phase | Statut |
|---|---|---|---|---|
| BG-01 | `bg_01_sky_moon.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| BG-02 | `bg_02_mountains.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| BG-03 | `bg_03_forest.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| BG-04 | `bg_04_ruins_arch.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| BG-05 | `bg_05_lake.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| BG-06 | `bg_06_foreground.png` | `assets/backgrounds/home/` | P0 | 🟨 |
| LOGO-01 | `logo.png` | `assets/logo/` | P0 | 🟨 |
| UI-01 | `ui_frame_gold.png` | `assets/ui/frames/` | P0 | 🟨 |
| UI-02 | `ui_btn_primary_{normal,pressed,disabled}.png` | `assets/ui/buttons/` | P0 | 🟨 |
| UI-03 | `ui_btn_secondary_{normal,pressed,disabled}.png` | `assets/ui/buttons/` | P0 | 🟨 |
| UI-04 | `ui_nav_hero_{active,inactive}.png` | `assets/ui/nav/` | P0 | 🟨 |
| UI-05 | `ui_nav_campaign_{active,inactive}.png` | `assets/ui/nav/` | P0 | 🟨 |
| UI-06 | `ui_nav_summon_{active,inactive}.png` | `assets/ui/nav/` | P0 | 🟨 |
| UI-07 | `ui_nav_guild_{active,inactive}.png` | `assets/ui/nav/` | P0 | 🟨 |
| UI-08 | `ui_nav_shop_{active,inactive}.png` | `assets/ui/nav/` | P0 | 🟨 |
| UI-09 | `ui_cur_gold.png` | `assets/ui/currency/` | P0 | 🟨 |
| UI-10 | `ui_cur_gems.png` | `assets/ui/currency/` | P0 | 🟨 |
| UI-11 | `ui_cur_energy.png` | `assets/ui/currency/` | P0 | 🟨 |
| UI-12 | `ui_rarity_{common,rare,epic,legendary}.png` | `assets/ui/rarity/` | P0 | 🟨 |
| UI-13 | `ui_popup_bg.png` | `assets/ui/popup/` | P0 | 🟨 |
| UI-14 | `ui_divider.png` | `assets/ui/frames/` | P0 | 🟨 |
| UI-15 * | `ui_icon_settings.png` | `assets/ui/frames/` | P0 | 🟨 |
| FONT-01 | `cinzel_decorative_bold.ttf` | `assets/fonts/` | P0 | ✅ |
| FONT-02 | `nunito_sans_variable.ttf` | `assets/fonts/` | P0 | ✅ |
| FONT-03 | `lilita_one_regular.ttf` | `assets/fonts/` | P1 | ✅ |
| HERO-S01 | `hero_selene_splash.png` | `assets/heroes/selene/` | P1 | 🟨 (final = carte Canva MAHcVKaemao, à exporter) |
| HERO-S02 | `hero_orme_splash.png` | `assets/heroes/orme/` | P1 | 🟨 |
| HERO-S03 | `hero_cendre_splash.png` | `assets/heroes/cendre/` | P1 | 🟨 |
| HERO-S04 | `hero_aurele_splash.png` | `assets/heroes/aurele/` | P1 | 🟨 |
| HERO-B01 | `hero_selene_battle.png + parts/` | `assets/heroes/selene/` | P1 | 🟨 |
| HERO-B02 | `hero_orme_battle.png + parts/` | `assets/heroes/orme/` | P1 | 🟨 |
| HERO-B03 | `hero_cendre_battle.png + parts/` | `assets/heroes/cendre/` | P1 | 🟨 |
| HERO-B04 | `hero_aurele_battle.png + parts/` | `assets/heroes/aurele/` | P1 | 🟨 |
| EN-01 | `enemy_mist_specter.png + parts/` | `assets/enemies/mist_specter/` | P1 | 🟨 |
| EN-02 | `enemy_ruin_golem.png + parts/` | `assets/enemies/ruin_golem/` | P1 | 🟨 |
| EN-03 | `enemy_shadow_wolf.png + parts/` | `assets/enemies/shadow_wolf/` | P1 | 🟨 |
| EN-04 | `enemy_cracked_gargoyle.png + parts/` | `assets/enemies/cracked_gargoyle/` | P1 | 🟨 |
| EN-05 | `enemy_phantom_sorcerer.png + parts/` | `assets/enemies/phantom_sorcerer/` | P1 | 🟨 |
| EN-06 | `enemy_spectral_warrior.png + parts/` | `assets/enemies/spectral_warrior/` | P1 | 🟨 |
| BOSS-01 | `boss_arch_guardian_{normal,enraged}.png + parts/` | `assets/bosses/arch_guardian/` | P1 | 🟨 |
| BTL-BG-01 | `battle_forest_edge.png` | `assets/backgrounds/battle/` | P1 | 🟨 |
| BTL-BG-02 | `battle_ruins.png` | `assets/backgrounds/battle/` | P1 | 🟨 |
| BTL-BG-03 | `battle_lake_shore.png` | `assets/backgrounds/battle/` | P1 | 🟨 |
| SK-01 | `sk_01_eclat_lunaire.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-02 | `sk_02_maree_argent.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-03 | `sk_03_veille_nocturne.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-04 | `sk_04_eclipse.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-05 | `sk_05_coup_ecorce.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-06 | `sk_06_racines_protectrices.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-07 | `sk_07_peau_de_chene.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-08 | `sk_08_foret_eveillee.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-09 | `sk_09_lame_de_braise.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-10 | `sk_10_pas_de_cendre.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-11 | `sk_11_soif_execution.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-12 | `sk_12_tempete_ardente.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-13 | `sk_13_rayon_aube.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-14 | `sk_14_lumiere_guerisseuse.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-15 | `sk_15_grace_solaire.png` | `assets/icons/skills/` | P1 | 🟨 |
| SK-16 | `sk_16_aube_radieuse.png` | `assets/icons/skills/` | P1 | 🟨 |
| ST-01 | `st_01_brulure.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-02 | `st_02_poison.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-03 | `st_03_etourdi.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-04 | `st_04_ralenti.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-05 | `st_05_bouclier.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-06 | `st_06_regeneration.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-07 | `st_07_attaque_plus.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-08 | `st_08_defense_plus.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-09 | `st_09_provocation.png` | `assets/icons/status/` | P1 | 🟨 |
| ST-10 | `st_10_marque.png` | `assets/icons/status/` | P1 | 🟨 |

## Pièces de squelette (P1)
Chaque personnage de combat est découpé en pièces selon son gabarit (`data/rigs/*.json` : taille et pivot de chaque pièce).
Les placeholders respectent ces tailles ; un asset final doit garder le même cadrage (pivot au même endroit).

| ID | Gabarit | Pièces | Chemin |
|---|---|---|---|
| HERO-B01-PARTS … B04-PARTS | humanoid | leg_l, leg_r, cape, torso, arm_l, arm_r, head, eyes, weapon | `assets/heroes/<id>/parts/` |
| EN-01-PARTS, EN-05-PARTS | floater | cape, torso, arm_l, arm_r, head, eyes, weapon | `assets/enemies/<id>/parts/` |
| EN-02-PARTS, EN-04-PARTS | golem | leg_l, leg_r, cape, torso, arm_l, arm_r, head, eyes | `assets/enemies/<id>/parts/` |
| EN-03-PARTS | beast | tail, leg_bl, leg_fl, torso, leg_br, leg_fr, head, eyes | `assets/enemies/shadow_wolf/parts/` |
| EN-06-PARTS | humanoid | (comme les héros) | `assets/enemies/spectral_warrior/parts/` |
| BOSS-01-PARTS / -ENRAGED | golem | (comme EN-02), 2 jeux : normal et enragé | `assets/bosses/arch_guardian/parts{,_enraged}/` |

Tous en 🟨 (générés par `tools/gen_battle_placeholders.py`).

## Hors annexe (P2) — à valider
| ID | Fichier | Chemin | Statut |
|---|---|---|---|
| IT-01 | `it_01_hero_xp.png` (essence lunaire) | `assets/icons/items/` | 🟨 |
| IT-02 | `it_02_rune_dust.png` (poussière runique) | `assets/icons/items/` | 🟨 |
| IT-03 | `it_03_star_tear.png` (larme d'étoile) | `assets/icons/items/` | 🟨 |
| IT-04 … IT-07 | `it_0N_shard_<héros>.png` (fragments) | `assets/icons/items/` | 🟨 |
| EQ-01 … EQ-04 | set Veille lunaire : arme, armure, casque, accessoire | `assets/icons/equipment/` | 🟨 |
| EQ-05 … EQ-08 | set Écorce ancienne : arme, armure, casque, accessoire | `assets/icons/equipment/` | 🟨 |
| BOSS-02 | `boss_gargoyle_matriarch_{normal,enraged}.png` + `parts/`, `parts_enraged/` (gabarit golem, ailes) | `assets/bosses/gargoyle_matriarch/` | 🟨 |

| HERO-S05 … S12 | splash 2:3 des héros P3 : Nérée, Sorbe, Ysolde, Brann, Lys, Corvin, Tilde, Garo | `assets/heroes/<id>/` | 🟨 |
| HERO-B05 … B12 (+ `-PARTS`) | pose de combat + pièces (gabarit humanoid) des mêmes héros | `assets/heroes/<id>/` | 🟨 |
| SK-17 … SK-48 | icônes des 32 compétences P3 (4 par héros : basique, active, passive, ultime) | `assets/icons/skills/sk_NN.png` | 🟨 |
| IT-08 / IT-09 | parchemin d'invocation standard / lunaire | `assets/icons/items/` | 🟨 |
| IT-10 … IT-17 | fragments des héros P3 | `assets/icons/items/` | 🟨 |
| UI-16 | `ui_summon_crystal.png` : cristal d'invocation (écran et cinématique d'invocation) | `assets/ui/frames/` | 🟨 |

Descriptions pour la génération (même style que Selène) :
- Nérée (Abysse, légendaire) : reine des abysses, couronne de corail lumineux, longue robe d'eau sombre, sceptre à perle cyan.
- Sorbe (Sylve, épique) : archère capuchonnée, arc de ronces, carquois de flèches-épines, cape de feuilles.
- Ysolde (Abysse, épique) : chanteuse des profondeurs, cheveux argentés flottants, robe nacrée, bulles lumineuses.
- Brann (Braise, rare) : forgeron trapu, tablier de cuir, grand bouclier-enclume incandescent.
- Lys (Aube, rare) : épéiste en armure claire et or, cape de lumière, lame dorée.
- Corvin (Lune, assassin rare) : capuche de plumes noires, masque de corbeau, dagues violettes.
- Tilde (Sylve, commune) : cueilleuse, panier d'herbes, bâton noueux, mousse lumineuse.
- Garo (Braise, commun) : soldat jovial, casque cabossé, hachette fumante.

Prompt type équipement : "[STYLE] icône d'équipement 512x512, <objet> (<set>), cadre doré gravé, fond uni, lisible à 64 px".
La rareté est portée par le cadre de l'UI (couleurs imposées), pas par l'icône.

## Hors annexe (P4) — à valider
Placeholders générés par `tools/gen_p4_placeholders.py` (qui inscrit aussi les IDs au registre).

| ID | Fichier / contenu | Chemin | Statut |
|---|---|---|---|
| UI-17 | `ui_17_tower.png` : icône Tour (accueil) 256×256 | `assets/ui/icons/` | 🟨 |
| UI-18 | `ui_18_dungeons.png` : icône Donjons | `assets/ui/icons/` | 🟨 |
| UI-19 | `ui_19_quests.png` : icône Quêtes | `assets/ui/icons/` | 🟨 |
| UI-20 | `ui_20_lock.png` : cadenas (fonction verrouillée) | `assets/ui/icons/` | 🟨 |
| UI-21 | `ui_21_tutorial_hand.png` : main du tutoriel (pointe vers le haut) | `assets/ui/icons/` | 🟨 |
| UI-22 | `ui_22_activity_chest.png` : coffre d'activité des quêtes | `assets/ui/icons/` | 🟨 |
| UI-23 | `ui_23_ad_reward.png` : vidéo récompensée | `assets/ui/icons/` | 🟨 |
| UI-24 | `ui_24_tower_art.png` : illustration de la Tour de la Veille 768×1024, fond transparent | `assets/ui/frames/` | 🟨 |
| DG-01 … DG-03 | cartes des donjons 768×432 : Caveau de l'Or, Archives du Savoir, Forge des Runes | `assets/ui/modes/` | 🟨 |
| SHOP-01 … SHOP-04 | packs de gemmes (bourse, coffret, malle, trésor) 256×256 | `assets/icons/shop/` | 🟨 |
| SHOP-05 / SHOP-06 | pack de bienvenue, offre « Semaine de la Veille » | `assets/icons/shop/` | 🟨 |
| IT-18 | `it_18_scroll_beginner.png` : parchemin novice | `assets/icons/items/` | 🟨 |

Le guide de l'onboarding utilise le splash de Selène (HERO-S01) ; un portrait dédié en buste serait plus lisible dans la bulle.

## Hors annexe (P5) — à valider
| ID | Fichier / contenu | Chemin | Statut |
|---|---|---|---|
| UI-25 | `ui_25_arena.png` : icône Arène (bouclier, épées) 256×256 | `assets/ui/icons/` | 🟨 |
| UI-26 | `ui_26_guild_crest.png` : blason de guilde (en-tête Guilde) 256×256 | `assets/ui/icons/` | 🟨 |

## Sons (P6) — placeholders synthétisés, à remplacer
Table : `data/config/audio.json` (ID → fichier final). Placeholders : `tools/gen_audio_placeholders.py` (`PLACEHOLDER_<id>.wav|ogg`).
Livrer chaque son final au chemin indiqué dans la table (WAV 44,1 kHz mono pour les effets, OGG stéréo bouclable pour les musiques).

| Groupe | ID | Statut |
|---|---|---|
| Interface | `ui_tap`, `ui_tab`, `ui_popup_open`, `ui_ult`, `ui_upgrade`, `reward_claim`, `afk_claim` | 🟨 |
| Invocation | `summon_charge`, `summon_burst_{common,rare,epic,legendary}`, `summon_legendary` | 🟨 |
| Combat | `battle_victory`, `battle_defeat`, `hit_blade`, `hit_blunt` | 🟨 |
| Compétences | `cast_moon`, `cast_heal`, `cast_light`, `cast_roots`, `cast_wave`, `cast_dash`, `ult_eclipse`, `ult_dawn`, `ult_forest`, `ult_storm` | 🟨 |
| Musiques | `music_home` (accueil, nocturne et calme), `music_battle` (combat, rythmée) | 🟨 |

## Essais de génération
- 2026-11-29 · BG-01 via Canva generate-image avec MAHcVL-0rvY en référence → média `MAHcVf7RKWo`, **rejeté** : reprend le sol et l'arche de la référence (consigne « aucun sol » ignorée) et sort en 944×1680. Pistes : générer sans image de référence avec la palette dans le prompt, ou découper le décor de référence en plans (separate-image-layers + remove-background) puis repeindre les raccords.
- Téléchargement depuis ce conteneur : seule la vignette est accessible (URL signée). Le circuit fiable reste : export PNG depuis Canva par Val, puis dépôt dans le dépôt.
