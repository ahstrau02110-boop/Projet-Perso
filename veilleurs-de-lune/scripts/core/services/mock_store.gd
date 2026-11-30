class_name MockStore
extends IStore
## Magasin simulé (builds de debug et tests uniquement) : chaque achat réussit avec un
## identifiant de commande unique ; `fail_next` simule une annulation.

var fail_next := false
var _n := 0


func is_available() -> bool:
	return true


func ads_available() -> bool:
	return true


func purchase(sku: String) -> Dictionary:
	if fail_next:
		fail_next = false
		return {"ok": false, "error": "user_cancelled", "sku": sku, "order_id": ""}
	_n += 1
	var id := "mock-%d-%d" % [Time.get_ticks_usec(), _n]
	return {"ok": true, "error": "", "sku": sku, "order_id": id, "purchase_token": id}


func show_rewarded_ad() -> Dictionary:
	if fail_next:
		fail_next = false
		return {"ok": false, "error": "ad_skipped"}
	return {"ok": true, "error": ""}
