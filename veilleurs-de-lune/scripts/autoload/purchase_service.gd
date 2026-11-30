extends Node
## Autoload : magasin courant et flux d'achat complet.
##  - Android avec le plugin Google Play Billing → GooglePlayStore ;
##  - build de debug sans plugin → MockStore (reçus « mock- », acceptés par le serveur
##    seulement s'il tourne avec VDL_PURCHASE_MOCK=1, jamais en production) ;
##  - sinon aucun magasin : packs « indisponibles ».
## Backend configuré : aucun pack n'est versé sans validation du reçu par le serveur.

var impl: IStore


func _ready() -> void:
	if Engine.has_singleton(GooglePlayStore.SINGLETON):
		impl = GooglePlayStore.new()
	elif OS.is_debug_build():
		impl = MockStore.new()
	else:
		impl = IStore.new()


func use(implementation: IStore) -> void:
	impl = implementation


func buy_pack(pack_id: String) -> Dictionary:
	var shop := ShopService.new(GameData.loader)
	var p := shop.pack(pack_id)
	if p.is_empty() or not impl.is_available():
		return {"error": ShopService.Err.UNAVAILABLE}
	var r: Dictionary = await impl.purchase(p["sku"])
	if not r["ok"]:
		Analytics.log_event("purchase_failed", {"pack": pack_id, "reason": r["error"]})
		return {"error": ShopService.Err.UNAVAILABLE, "cancelled": true}
	var order_id := String(r["order_id"])
	if BackendService.is_configured():
		var v: Dictionary = await BackendService.call_api("POST", "/v1/purchases/verify", {"sku": p["sku"], "purchase_token": String(r.get("purchase_token", order_id))})
		if not v["ok"]:
			# reçu refusé ou serveur injoignable : rien n'est versé (le magasin rembourse
			# automatiquement un achat non consommé sous 3 jours)
			Analytics.log_event("purchase_rejected", {"pack": pack_id, "reason": v["error"]})
			return {"error": ShopService.Err.UNAVAILABLE, "server_error": String(v["error"])}
		order_id = String(v["order_id"])
	var res := shop.grant_pack(SaveService.game(), p["sku"], order_id, int(BackendService.impl.server_time()["unix"]))
	if res["error"] == ShopService.Err.OK or res["error"] == ShopService.Err.SOLD_OUT:
		impl.consume(String(r.get("purchase_token", "")))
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
	var res := ShopService.new(GameData.loader).grant_ad(SaveService.game(), int(BackendService.impl.server_time()["unix"]))
	if res["error"] == ShopService.Err.OK:
		SaveService.commit()
	return res
