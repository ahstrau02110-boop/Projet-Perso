extends Node
## Autoload : chargement des assets par ID (annexe A), avec repli placeholder.
## Asset totalement absent -> texture magenta bien visible + erreur (jamais silencieux).

var registry: AssetRegistry
var _cache: Dictionary = {}
var _missing_tex: Texture2D


func texture(id: String, variant: String = "") -> Texture2D:
	var key := id + "|" + variant
	if _cache.has(key):
		return _cache[key]
	var tex: Texture2D = null
	if registry:
		var path := registry.resolve(id, variant)
		if path != "":
			tex = load(path) as Texture2D
	if tex == null:
		push_error("Assets : texture introuvable %s %s" % [id, variant])
		tex = _missing()
	_cache[key] = tex
	return tex


func font(id: String) -> Font:
	var path := registry.resolve(id) if registry else ""
	if path == "":
		push_error("Assets : police introuvable %s" % id)
		return ThemeDB.fallback_font
	return load(path) as Font


func is_placeholder(id: String) -> bool:
	return registry != null and registry.status(id) != "final"


func _missing() -> Texture2D:
	if _missing_tex == null:
		var img := Image.create(8, 8, false, Image.FORMAT_RGBA8)
		img.fill(Color(1, 0, 1))
		_missing_tex = ImageTexture.create_from_image(img)
	return _missing_tex
