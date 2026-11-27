/*
  Événements d'animation : la logique de combat ne compte plus le temps elle-même,
  elle interroge l'action en cours (ActionHandle) sur ces marqueurs.
    duration  fin de l'action (s, à vitesse 1)
    impact    [début, fin] de la fenêtre où la hitbox est active
    chain     instant à partir duquel on peut enchaîner le coup suivant
    release   instant où un projectile / sort part de la main
    iframes   [début, fin] d'invulnérabilité (esquive)
  Avec des clips glTF, `clip` donne le nom du clip à jouer et ces temps sont calés
  sur les frames du clip (marqueurs placés à la main, glTF n'ayant pas d'événements).
*/
export const ACTION_EVENTS = {
  slash1: { duration: 0.34, impact: [0.1, 0.22], chain: 0.18 },
  slash2: { duration: 0.34, impact: [0.1, 0.22], chain: 0.18 },
  slam: { duration: 0.5, impact: [0.24, 0.34], chain: 0.5 },
  counter: { duration: 0.42, impact: [0.08, 0.26], chain: 0.42, dash: [0, 0.14] },
  throw: { duration: 0.3, release: 0.11 },
  roll: { duration: 0.42, iframes: [0, 0.32] },
  hurt: { duration: 0.35 },
};
