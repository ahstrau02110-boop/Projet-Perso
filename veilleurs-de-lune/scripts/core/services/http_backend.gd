class_name HttpBackend
extends IBackend
## Backend HTTP JSON (server/). Un HTTPRequest par appel, enfant du nœud hôte (autoload).
## Jeton Bearer ; un 401 relance une authentification puis rejoue l'appel une fois.
## Heure serveur : décalage mesuré à la connexion, appliqué à l'heure locale.

const TIMEOUT_S := 10.0

var host: Node
var base_url: String
var token := ""
var offset_s := 0
var _device := ""
var _secret := ""
var _online := false


func _init(host_node: Node, url: String) -> void:
	host = host_node
	base_url = url.trim_suffix("/")


func is_online() -> bool:
	return _online


func server_time() -> Dictionary:
	return {"ok": true, "error": "", "unix": int(Time.get_unix_time_from_system()) + offset_s, "trusted": _online}


func authenticate(device_id: String, secret: String) -> Dictionary:
	_device = device_id
	_secret = secret
	var r := await _raw("POST", "/v1/auth/device", {"device_id": device_id, "secret": secret}, false)
	if r["ok"]:
		token = r["token"]
		offset_s = int(r["server_time"]) - int(Time.get_unix_time_from_system())
	_online = r["ok"]
	return r


func request(method: String, path: String, body: Dictionary = {}) -> Dictionary:
	var r := await _raw(method, path, body, true)
	if not r["ok"] and int(r.get("status", 0)) == 401 and _device != "":
		var a := await authenticate(_device, _secret)
		if a["ok"]:
			r = await _raw(method, path, body, true)
	return r


func _raw(method: String, path: String, body: Dictionary, auth: bool) -> Dictionary:
	if host == null or not is_instance_valid(host) or not host.is_inside_tree():
		return {"ok": false, "error": "offline"}
	var http := HTTPRequest.new()
	http.timeout = TIMEOUT_S
	host.add_child(http)
	var headers := PackedStringArray(["Content-Type: application/json", "Accept: application/json"])
	if auth and token != "":
		headers.append("Authorization: Bearer " + token)
	var methods := {"GET": HTTPClient.METHOD_GET, "POST": HTTPClient.METHOD_POST, "PUT": HTTPClient.METHOD_PUT, "PATCH": HTTPClient.METHOD_PATCH}
	var payload := "" if method == "GET" else JSON.stringify(body)
	var err := http.request(base_url + path, headers, methods.get(method, HTTPClient.METHOD_GET), payload)
	if err != OK:
		http.queue_free()
		_online = false
		return {"ok": false, "error": "network"}
	var res: Array = await http.request_completed
	http.queue_free()
	var result: int = res[0]
	var status: int = res[1]
	if result != HTTPRequest.RESULT_SUCCESS:
		_online = false
		return {"ok": false, "error": "network", "status": 0}
	_online = true
	var parsed: Variant = JSON.parse_string((res[3] as PackedByteArray).get_string_from_utf8())
	if not (parsed is Dictionary):
		return {"ok": false, "error": "bad_response", "status": status}
	var out: Dictionary = JsonUtil.normalize_ints(parsed)
	out["status"] = status
	out.get_or_add("error", "")
	return out
