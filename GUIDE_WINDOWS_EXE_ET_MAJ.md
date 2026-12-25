# Guide Windows `.exe` & Mises à jour obligatoires (GitHub Releases)

Tout est déjà prêt dans le projet. Tu n'as **aucun serveur à payer** et **rien à compiler sur ton PC** : GitHub Actions génère le `.exe` Windows automatiquement dans le cloud et pousse les mises à jour obligatoires aux joueurs.

---

## Étape 1 — Créer ton dépôt GitHub

1. Va sur [https://github.com/new](https://github.com/new) (crée un compte GitHub gratuit si tu n'en as pas encore).
2. Choisis un nom de dépôt, par exemple `ant-colony`.
3. Choisis **Public** *(important pour que les joueurs puissent télécharger les mises à jour automatiques sans mot de passe ni token)*.
4. Clique sur **Create repository**.

---

## Étape 2 — Envoyer le projet sur GitHub

- **Option la plus simple (depuis AI Studio) :** clique sur le bouton **GitHub** dans le chat ou la barre du haut pour connecter et pousser le projet directement vers ton dépôt.
- **Option en ligne de commande (si tu télécharges le projet en local) :**
  ```bash
  git init
  git add .
  git commit -m "Première version Ant Colony"
  git branch -M main
  git remote add origin https://github.com/TON_PSEUDO/ant-colony.git
  git push -u origin main
  ```

---

## Étape 3 — Configurer facilement ton GitHub (1 seul fichier !)

Ouvre le fichier **`desktop-release.config.json`** à la racine du projet et remplace simplement les 2 lignes :

```json
{
  "appName": "Ant Colony",
  "appId": "com.antcolony.rts",
  "githubOwner": "TON_PSEUDO_GITHUB",
  "githubRepo": "ant-colony",
  "mandatoryUpdate": true,
  "autoRestartDelaySec": 5,
  "recheckIntervalMinutes": 15
}
```

> **Astuce :** même si tu oublies de modifier ce fichier avant la première release, le workflow GitHub Actions remplit automatiquement ton pseudo et le nom de ton dépôt au moment du build !
> Si tu veux aussi personnaliser l'icône Windows du `.exe`, ajoute simplement une image carrée `build-assets/icon.png` (512x512).

---

## Étape 4 — Générer ton premier `.exe` Windows (v1.0.0)

Sur GitHub, deux façons au choix :

### Méthode A — Via l'interface GitHub (sans aucune commande)
1. Va dans ton dépôt GitHub → onglet **Releases** (colonne de droite) → **Create a new release**.
2. Dans **Choose a tag**, tape **`v1.0.0`** puis clique sur **Create new tag: v1.0.0 on publish**.
3. Clique sur **Publish release**.
4. Va dans l'onglet **Actions** : GitHub compile automatiquement en parallèle (~2 à 4 minutes) puis ajoute dans ta Release :
   - **`Ant-Colony-Setup-1.0.0.exe`** *(installeur Windows recommandé — inclut les mises à jour automatiques obligatoires)*
   - **`Ant-Colony-Portable-1.0.0.exe`** *(version portable Windows sans installation)*
   - **`Ant-Colony-Android-1.0.0.apk`** *(application Android prête à installer sur téléphone/tablette)*
   - **`latest.yml`** *(fichier technique utilisé par la version Windows pour détecter les MAJ)*

### Méthode B — En ligne de commande Git
```bash
git tag v1.0.0
git push origin v1.0.0
```

---

## Étape 5 — Publier une mise à jour obligatoire (v1.0.1, v1.1.0, etc.)

1. Modifie le jeu et pousse tes changements sur `main`.
2. Crée un nouveau tag plus élevé (ex. **`v1.0.1`**) via **GitHub Releases** ou `git tag v1.0.1 && git push origin v1.0.1`.
3. GitHub Actions compile et publie automatiquement le nouveau `.exe` **et** le nouveau `.apk`.
4. **Au lancement suivant chez tous les joueurs :**
   - **Sur Windows (`.exe`) :** l'écran bloquant télécharge automatiquement la mise à jour, redémarre le jeu et l'installe tout seul.
   - **Sur Android (`.apk`) :** l'écran bloquant détecte la nouvelle Release GitHub et affiche un bouton direct **« Télécharger la v1.0.1 (.apk) »** pour installer la nouvelle version en un clic.

---

## Signature Android personnalisée (optionnel)

Par défaut, GitHub génère un `.apk` immédiatement installable sans aucune configuration. Si plus tard tu veux que la mise à jour s'installe *par-dessus* l'ancienne sans désinstaller l'app sur Android, ajoute ces 4 secrets dans GitHub → **Settings → Secrets and variables → Actions** :
- `ANDROID_KEYSTORE_BASE64` *(ton fichier `.jks` encodé en base64)*
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

---

## Compiler le `.exe` localement sur un PC Windows (optionnel)

```bash
npm install
npm run desktop:setup
npm run desktop:build:win
```
Le `.exe` généré se trouve dans le dossier `release/`.
