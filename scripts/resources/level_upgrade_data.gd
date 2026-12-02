class_name LevelUpgradeData
extends Resource
## Choix proposé à la montée de niveau. La description est générée depuis les modificateurs.

@export var id: StringName
@export var title: String = ""
@export var modifiers: Array[StatModifier] = []
@export var weight: float = 1.0
@export var color: Color = Color(0.4, 0.7, 1.0)


func describe() -> String:
	var lines: PackedStringArray = []
	for modifier: StatModifier in modifiers:
		lines.append(modifier.describe())
	return "\n".join(lines)
