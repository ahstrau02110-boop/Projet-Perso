class_name GooglePlayStore
extends IStore
## Magasin Google Play (plugin Android « GodotGooglePlayBilling »). Absent = indisponible.
## Flux : purchase(sku) → signal d'achat avec jeton → le serveur vérifie le reçu → le jeu
## verse le pack → consume() (produit consommable rachetable). Appels protégés par
## has_method/has_signal : l'API du plugin est à valider sur appareil (voir DECISIONS P6).

const SINGLETON := "GodotGooglePlayBilling"
const TIMEOUT_S := 120.0

var _billing: Object
var _connected := false
var _prices: Dictionary = {}     # sku -> prix localisé
var _pending: Dictionary = {}    # résultat du dernier achat


func _init() -> void:
	if Engine.has_singleton(SINGLETON):
		_billing = Engine.get_singleton(SINGLETON)
		_connect_signal("connected", func() -> void: _connected = true)
		_connect_signal("disconnected", func() -> void: _connected = false)
		_connect_signal("purchases_updated", _on_purchases)
		_connect_signal("purchase_error", func(code: int, msg: String) -> void: _pending = {"ok": false, "error": "store_%d" % code, "message": msg})
		_connect_signal("product_details_query_completed", _on_details)
		if _billing.has_method("startConnection"):
			_billing.startConnection()


func _connect_signal(sig: String, cb: Callable) -> void:
	if _billing.has_signal(sig):
		_billing.connect(sig, cb)


func is_available() -> bool:
	return _billing != null and _connected


func localized_price(sku: String) -> String:
	return String(_prices.get(sku, ""))


## Interroge le magasin pour les prix localisés.
func query_prices(skus: PackedStringArray) -> void:
	if is_available() and _billing.has_method("queryProductDetails"):
		_billing.queryProductDetails(skus, "inapp")


func _on_details(details: Array) -> void:
	for d in details:
		if d is Dictionary and d.has("product_id"):
			_prices[d["product_id"]] = String(d.get("one_time_purchase_offer_details", {}).get("formatted_price", ""))


func _on_purchases(purchases: Array) -> void:
	for p in purchases:
		if p is Dictionary:
			var ids: Array = p.get("product_ids", [p.get("product_id", "")])
			_pending = {"ok": true, "error": "", "sku": String(ids[0]) if not ids.is_empty() else "",
				"purchase_token": String(p.get("purchase_token", "")), "order_id": String(p.get("order_id", ""))}


func purchase(sku: String) -> Dictionary:
	if not is_available():
		return {"ok": false, "error": "store_unavailable", "sku": sku, "order_id": ""}
	_pending = {}
	_billing.purchase(sku)
	var t0 := Time.get_ticks_msec()
	var tree := Engine.get_main_loop() as SceneTree
	while _pending.is_empty() and Time.get_ticks_msec() - t0 < TIMEOUT_S * 1000:
		await tree.process_frame
	return _pending if not _pending.is_empty() else {"ok": false, "error": "timeout", "sku": sku, "order_id": ""}


func consume(purchase_token: String) -> void:
	if _billing and _billing.has_method("consumePurchase"):
		_billing.consumePurchase(purchase_token)
