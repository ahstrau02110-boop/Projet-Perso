extends GutTest
## Chiffrement + intégrité de la sauvegarde.

var codec := SaveCodec.new("secret-test")


func test_aller_retour() -> void:
	var payload := {"version": 1, "data": {"currencies": {"gold": 12345678901}, "txt": "Éclat lunaire ✦", "list": [1, 2, 3]}}
	var dec := codec.decode(codec.encode(payload))
	assert_eq(dec["result"], SaveCodec.Result.OK)
	assert_eq(dec["data"], payload)
	assert_true(dec["data"]["data"]["currencies"]["gold"] is int, "grand entier préservé en int")


func test_chiffre_non_lisible_en_clair() -> void:
	var bytes := codec.encode({"version": 1, "data": {"marker": "LUNE_SECRETE"}})
	assert_eq(bytes.get_string_from_ascii().find("LUNE_SECRETE"), -1)


func test_iv_aleatoire() -> void:
	var p := {"version": 1, "data": {}}
	assert_ne(codec.encode(p), codec.encode(p), "deux encodages diffèrent (IV aléatoire)")


func test_alteration_detectee() -> void:
	var bytes := codec.encode({"version": 1, "data": {"gems": 10}})
	for pos in [5, 30, bytes.size() - 1]:
		var t := bytes.duplicate()
		t[pos] = t[pos] ^ 0x01
		assert_eq(codec.decode(t)["result"], SaveCodec.Result.BAD_MAC, "octet %d modifié" % pos)


func test_mauvaise_cle() -> void:
	var bytes := codec.encode({"version": 1, "data": {}})
	assert_eq(SaveCodec.new("autre").decode(bytes)["result"], SaveCodec.Result.BAD_MAC)


func test_entrees_invalides() -> void:
	assert_eq(codec.decode(PackedByteArray())["result"], SaveCodec.Result.TOO_SHORT)
	var junk := PackedByteArray()
	junk.resize(100)
	assert_eq(codec.decode(junk)["result"], SaveCodec.Result.BAD_MAGIC)
	var bytes := codec.encode({"version": 1, "data": {}})
	bytes[4] = 9
	assert_eq(codec.decode(bytes)["result"], SaveCodec.Result.BAD_FORMAT)
