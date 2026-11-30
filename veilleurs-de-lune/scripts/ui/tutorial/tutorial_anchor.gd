class_name TutorialAnchor
extends RefCounted
## Ancres de tutoriel : les écrans marquent les éléments que le guide peut désigner.

const GROUP := &"tutorial_anchor"


static func mark(node: Control, anchor_id: String) -> Control:
	node.add_to_group(GROUP)
	node.set_meta("tutorial_anchor", anchor_id)
	return node


## Élément visible portant l'ancre (le plus récent, donc au-dessus), ou null.
static func find(tree: SceneTree, anchor_id: String) -> Control:
	var found: Control = null
	for n in tree.get_nodes_in_group(GROUP):
		var c := n as Control
		if c and c.get_meta("tutorial_anchor", "") == anchor_id and c.is_visible_in_tree() and c.size.x > 0:
			found = c
	return found
