# Migrations de sauvegarde

Un fichier par saut de version : `m_0001.gd` migre v1 -> v2, etc.

```gdscript
static func migrate(data: Dictionary) -> Dictionary:
    # transformer data puis la retourner
    return data
```

Enregistrer ensuite `1: M0001.migrate` dans `SaveSchema.registry()` et incrémenter `SaveSchema.VERSION`.
Chaque migration a un test dans `tests/unit/save/` avec une fixture de l'ancienne version.
