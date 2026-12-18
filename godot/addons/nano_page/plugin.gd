@tool
extends EditorPlugin
# Turning the plugin on in the editor (Project Settings, Plugins) adds the autoload NanoPage. A project that lists the
# autoload in its project.godot already, as the starter does, needs nothing from this file.

const NAME := "NanoPage"


func _enable_plugin() -> void:
	if not ProjectSettings.has_setting("autoload/" + NAME):
		add_autoload_singleton(NAME, "res://addons/nano_page/nano_page.gd")


func _disable_plugin() -> void:
	remove_autoload_singleton(NAME)
