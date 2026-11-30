extends Node
## Autoload : magasin courant. Debug → MockStore ; release → aucun magasin tant que
## Google Play Billing et la validation serveur des reçus ne sont pas branchés (P5/P6) :
## les packs s'affichent « indisponibles », jamais d'octroi sans reçu.

var impl: IStore


func _ready() -> void:
	impl = MockStore.new() if OS.is_debug_build() else IStore.new()


func use(implementation: IStore) -> void:
	impl = implementation


## Achat complet : magasin → versement idempotent du pack.
func buy_pack(pack_id: String) -> Dictionary:
	var shop := ShopService.new(GameData.loader)
	var p := shop.pack(pack_id)
	if p.is_empty() or not impl.is_available():
		return {"error": ShopService.Err.UNAVAILABLE}
	var r: Dictionary = await impl.purchase(p["sku"])
	if not r["ok"]:
		Analytics.log_event("purchase_failed", {"pack": pack_id, "reason": r["error"]})
		return {"error": ShopService.Err.UNAVAILABLE, "cancelled": true}
	var res := shop.grant_pack(SaveService.game(), p["sku"], r["order_id"], int(Time.get_unix_time_from_system()))
	if res["error"] == ShopService.Err.OK:
		Analytics.log_event("purchase", {"pack": pack_id, "cents": p["price_cents"]})
		SaveService.commit()
		SaveService.save_now()
	return res


func watch_ad() -> Dictionary:
	if not impl.ads_available():
		return {"error": ShopService.Err.UNAVAILABLE}
	var r: Dictionary = await impl.show_rewarded_ad()
	if not r["ok"]:
		return {"error": ShopService.Err.UNAVAILABLE, "cancelled": true}
	var res := ShopService.new(GameData.loader).grant_ad(SaveService.game(), int(Time.get_unix_time_from_system()))
	if res["error"] == ShopService.Err.OK:
		SaveService.commit()
	return res
