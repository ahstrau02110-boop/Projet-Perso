class_name RewardPopup
extends RefCounted
## Popup de récompenses obtenues (titre + rangée de récompenses).


static func open(host: Node, title_key: String, granted: Dictionary) -> GamePopup:
	var p := GamePopup.create(title_key)
	p.content.add_child(RewardStrip.create(granted))
	host.add_child(p)
	AudioService.play_sfx("reward_claim")
	EventBus.rewards_granted.emit(granted)
	return p
