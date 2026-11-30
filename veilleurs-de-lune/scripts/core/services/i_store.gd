class_name IStore
extends RefCounted
## Interface magasin (achats intégrés + publicités récompensées). « Awaitable ».
## Réponse : {ok, error, order_id, sku}. Un pack n'est versé que si ok == true et,
## en production, après validation du reçu côté serveur (P5/P6).


func is_available() -> bool:
	return false


func ads_available() -> bool:
	return false


## Prix affiché tel que fourni par le magasin ("" = utiliser price_cents).
func localized_price(_sku: String) -> String:
	return ""


func purchase(sku: String) -> Dictionary:
	return {"ok": false, "error": "store_unavailable", "sku": sku, "order_id": ""}


func show_rewarded_ad() -> Dictionary:
	return {"ok": false, "error": "ads_unavailable"}


## Produit consommé après versement (rachat possible).
func consume(_purchase_token: String) -> void:
	pass
