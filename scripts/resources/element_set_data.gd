class_name ElementSetData
extends Resource
## Set d'élément (2/4/6 points) : bonus croissants pour les armes d'un même élément.

@export var element: StringName
@export var display_name: String = ""
@export var tiers: Array[SetTierData] = []


func active_tiers(points: int) -> Array[SetTierData]:
	var result: Array[SetTierData] = []
	for tier: SetTierData in tiers:
		if points >= tier.threshold:
			result.append(tier)
	return result
