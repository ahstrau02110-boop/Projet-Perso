class_name Curves
extends RefCounted
## Courbes de coût : arrondi(base × n^exp). Déterministe (calcul en double puis arrondi).


static func eval(curve: Dictionary, n: int) -> int:
	return int(round(float(curve["base"]) * pow(float(maxi(1, n)), float(curve["exp"]))))
