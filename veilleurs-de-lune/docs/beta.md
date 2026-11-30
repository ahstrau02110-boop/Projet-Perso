# Bêta fermée — guide de mise en ligne

Version 0.7.0 (code 7). Cible : 20 à 50 testeurs, piste « Test interne » puis « Test fermé » de la Play Console.

## 1. Serveur
1. Héberger `server/` avec HTTPS et volume persistant (voir `server/README.md`, image Docker fournie) :
   `VDL_SECRET` (32 octets aléatoires), `VDL_GODOT=/usr/local/bin/godot`, `VDL_VERIFY=required`, `NODE_ENV=production`.
2. Achats : créer un compte de service Google Cloud lié à la Play Console (droit « Afficher les données financières »),
   déposer son JSON sur le serveur et définir `VDL_PLAY_CREDENTIALS` + `VDL_PACKAGE=com.veilleursdelune.game`.
3. Vérifier : `curl https://<domaine>/v1/time` renvoie l'heure serveur.

## 2. Client
1. Renseigner l'URL dans le projet : `vdl/backend_url = "https://<domaine>"` (Paramètres du projet).
2. Ajouter le plugin Android **GodotGooglePlayBilling** (dossier `android/plugins`, coché dans le préréglage d'export) ;
   sans lui, les packs restent « indisponibles » (aucun achat possible, le jeu reste entièrement jouable).
3. Créer les produits intégrés dans la Play Console avec les SKU de `data/config/shop.json` (`vdl.gems.60`, …).
4. Clé de signature : `keytool -genkeypair -v -keystore vdl-release.keystore -alias vdl -keyalg RSA -keysize 2048 -validity 10000`
   (à conserver hors du dépôt, avec sauvegarde), puis
   `VDL_KEYSTORE=… VDL_KEYSTORE_USER=vdl VDL_KEYSTORE_PASS=… tools/build_android.sh aab release`.
5. Téléverser l'AAB sur la piste de test interne, inviter les testeurs (liste d'e-mails Google).

## 3. Fiche et conformité
- Politique de confidentialité : `docs/privacy_policy.md`, à publier sur une page web (URL exigée par la Play Console).
- Questionnaire « Sécurité des données » : identifiant d'appareil (pseudonyme), contenu généré (pseudo, messages de guilde),
  historique d'achats ; aucune donnée partagée avec des tiers ; suppression sur demande.
- Classification du contenu : fantasy, combats sans sang, achats intégrés, discussion entre joueurs (modération par liste de mots).
- Probabilités du gacha affichées en jeu (bouton « Taux »), conformément aux règles Google Play sur les loot boxes.

## 4. Pendant la bêta
- Signalements : bouton « Signaler un bug » (Paramètres › Compte) → table `feedback` du serveur
  (`sqlite3 vdl.sqlite "SELECT datetime(t,'unixepoch'), kind, text, context FROM feedback ORDER BY id DESC LIMIT 50"`).
- Comptes signalés (dépense de gemmes invraisemblable) : `SELECT id, name, flagged FROM players WHERE flagged != ''`.
- Résultats d'arène refusés : réponses `result_mismatch` dans les journaux du serveur.
- Points à observer : fluidité (60 fps, mode économie), rythme du chapitre 2, difficulté des boss (fins au temps limite),
  écarts de difficulté entre étages de la tour, compréhension du tutoriel.

## 5. Checklist avant d'inviter les testeurs
- [ ] CI verte (tests, serveur, bout en bout, APK + AAB)
- [ ] Serveur en HTTPS, `VDL_SECRET` défini, sauvegarde du fichier SQLite programmée
- [ ] URL du serveur renseignée, AAB release signé
- [ ] Produits intégrés créés, compte de service relié, achat test réussi (licence de test)
- [ ] Liste de mots interdits complétée (`server/data/banned_words.txt`)
- [ ] Assets finaux prioritaires livrés (voir `ASSETS_TODO.md`) — sinon annoncer « graphismes provisoires »
- [ ] 60 fps vérifiés sur un appareil milieu de gamme (`-- --fps` en debug)
