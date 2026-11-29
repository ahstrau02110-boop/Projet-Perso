// Bulle de bouclier : bord lumineux (fresnel 2D) + reflet irisé qui tourne.
shader_type canvas_item;
render_mode blend_add;

uniform vec4 color : source_color = vec4(0.18, 0.9, 0.84, 1.0);
uniform float strength : hint_range(0.0, 1.0) = 1.0;

void fragment() {
	vec2 p = UV - 0.5;
	float d = length(p) * 2.0;
	float rim = smoothstep(0.7, 1.0, d) * step(d, 1.0);
	float sweep = 0.5 + 0.5 * sin(atan(p.y, p.x) * 2.0 - TIME * 2.5);
	vec3 iri = mix(color.rgb, vec3(1.0, 0.42, 0.84), sweep * 0.35);
	COLOR = vec4(iri * (rim * 0.9 + 0.08 * step(d, 1.0)), (rim * 0.8 + 0.1 * step(d, 1.0)) * strength);
}
