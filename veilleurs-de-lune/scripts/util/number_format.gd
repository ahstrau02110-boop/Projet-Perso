class_name NumberFormat
extends RefCounted
## Formatage compact des montants (1 234 / 12,3 K / 4,5 M / 1,2 Md).


static func compact(n: int) -> String:
	var a := absi(n)
	var sign := "-" if n < 0 else ""
	if a < 100000:
		return sign + group(a)
	var units := [[1000000000, "B"], [1000000, "M"], [1000, "K"]]
	for u in units:
		if a >= u[0]:
			var v: float = float(a) / u[0]
			var s: String = ("%.1f" % v) if v < 100.0 else str(int(v))
			if s.ends_with(".0"):
				s = s.substr(0, s.length() - 2)
			return sign + s.replace(".", _decimal_sep()) + u[1]
	return sign + group(a)


static func group(n: int) -> String:
	var s := str(absi(n))
	var out := ""
	while s.length() > 3:
		out = _thousand_sep() + s.substr(s.length() - 3) + out
		s = s.substr(0, s.length() - 3)
	return ("-" if n < 0 else "") + s + out


static func _decimal_sep() -> String:
	return "," if TranslationServer.get_locale().begins_with("fr") else "."


static func _thousand_sep() -> String:
	return " " if TranslationServer.get_locale().begins_with("fr") else ","
