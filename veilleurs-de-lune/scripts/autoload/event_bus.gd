extends Node
## Bus d'événements global : découple logique et UI.
## Ne transporte que des données simples (pas de nœuds) pour rester testable.

signal currencies_changed(currencies: Dictionary)
signal screen_change_requested(screen_id: StringName)
signal screen_changed(screen_id: StringName)
signal save_completed(ok: bool)
signal save_loaded(version: int)
signal data_loaded(report: Dictionary)
signal locale_changed(locale: String)
signal settings_changed(settings: Dictionary)
signal game_state_changed()
signal rewards_granted(summary: Dictionary)
## Événement d'onboarding (« screen:summon », « summon_done », « stage_cleared:ch1_s01 »…).
signal tutorial_event(id: String)
