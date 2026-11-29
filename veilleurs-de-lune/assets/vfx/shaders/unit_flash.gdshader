// Unités : flash blanc à l'impact (hit), teinte de rage/soin, dissolution à la mort.
shader_type canvas_item;

uniform float flash : hint_range(0.0, 1.0) = 0.0;
uniform vec4 flash_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec4 tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float dissolve : hint_range(0.0, 1.0) = 0.0;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void fragment() {
	vec4 c = texture(TEXTURE, UV) * tint;
	c.rgb = mix(c.rgb, flash_color.rgb, flash);
	// dissolution en braises cyan
	float n = hash(floor(UV * 48.0));
	if (dissolve > 0.0) {
		float edge = smoothstep(dissolve, dissolve + 0.08, n);
		c.rgb = mix(vec3(0.18, 0.9, 0.84), c.rgb, edge);
		c.a *= step(dissolve, n);
	}
	COLOR = c;
}
