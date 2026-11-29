class_name SaveCodec
extends RefCounted
## Encodage de la sauvegarde : JSON -> AES-256-CBC (PKCS#7) + HMAC-SHA256.
## Format binaire : "VDLS" | format(1 o) | IV(16 o) | HMAC(32 o) | chiffré.
## Le HMAC couvre en-tête + IV + chiffré (encrypt-then-MAC) : toute altération
## est détectée avant déchiffrement.
## NB : protège contre l'édition manuelle, pas contre un attaquant déterminé
## (la clé vit dans le client). L'autorité serveur arrive en P5/P6.

const MAGIC := "VDLS"
const FORMAT := 1
const HEADER_SIZE := 4 + 1 + 16 + 32

enum Result { OK, BAD_MAGIC, BAD_FORMAT, BAD_MAC, BAD_PADDING, BAD_JSON, TOO_SHORT }

var _enc_key: PackedByteArray
var _mac_key: PackedByteArray
var _crypto := Crypto.new()


func _init(secret: String) -> void:
	_enc_key = _sha256(("vdl-enc|" + secret).to_utf8_buffer())
	_mac_key = _sha256(("vdl-mac|" + secret).to_utf8_buffer())


func encode(payload: Dictionary) -> PackedByteArray:
	var plain := JSON.stringify(payload).to_utf8_buffer()
	var iv := _crypto.generate_random_bytes(16)
	var aes := AESContext.new()
	aes.start(AESContext.MODE_CBC_ENCRYPT, _enc_key, iv)
	var cipher := aes.update(_pkcs7_pad(plain))
	aes.finish()
	var head := MAGIC.to_ascii_buffer()
	head.append(FORMAT)
	head.append_array(iv)
	var body := cipher
	var mac := _crypto.hmac_digest(HashingContext.HASH_SHA256, _mac_key, head + body)
	return head + mac + body


## Retourne {result: Result, data: Dictionary}
func decode(bytes: PackedByteArray) -> Dictionary:
	if bytes.size() < HEADER_SIZE + 16:
		return {"result": Result.TOO_SHORT, "data": {}}
	if bytes.slice(0, 4).get_string_from_ascii() != MAGIC:
		return {"result": Result.BAD_MAGIC, "data": {}}
	if bytes[4] != FORMAT:
		return {"result": Result.BAD_FORMAT, "data": {}}
	var head := bytes.slice(0, 21)
	var iv := bytes.slice(5, 21)
	var mac := bytes.slice(21, 53)
	var body := bytes.slice(53)
	if body.size() % 16 != 0:
		return {"result": Result.BAD_PADDING, "data": {}}
	var expected := _crypto.hmac_digest(HashingContext.HASH_SHA256, _mac_key, head + body)
	if not _crypto.constant_time_compare(expected, mac):
		return {"result": Result.BAD_MAC, "data": {}}
	var aes := AESContext.new()
	aes.start(AESContext.MODE_CBC_DECRYPT, _enc_key, iv)
	var padded := aes.update(body)
	aes.finish()
	var plain := _pkcs7_unpad(padded)
	if plain.is_empty():
		return {"result": Result.BAD_PADDING, "data": {}}
	var parsed: Variant = JSON.parse_string(plain.get_string_from_utf8())
	if not (parsed is Dictionary):
		return {"result": Result.BAD_JSON, "data": {}}
	return {"result": Result.OK, "data": JsonUtil.normalize_ints(parsed)}


static func _sha256(data: PackedByteArray) -> PackedByteArray:
	var h := HashingContext.new()
	h.start(HashingContext.HASH_SHA256)
	h.update(data)
	return h.finish()


static func _pkcs7_pad(data: PackedByteArray) -> PackedByteArray:
	var n := 16 - (data.size() % 16)
	var out := data.duplicate()
	for i in n:
		out.append(n)
	return out


static func _pkcs7_unpad(data: PackedByteArray) -> PackedByteArray:
	if data.is_empty():
		return PackedByteArray()
	var n := data[data.size() - 1]
	if n < 1 or n > 16 or n > data.size():
		return PackedByteArray()
	for i in range(data.size() - n, data.size()):
		if data[i] != n:
			return PackedByteArray()
	return data.slice(0, data.size() - n)
