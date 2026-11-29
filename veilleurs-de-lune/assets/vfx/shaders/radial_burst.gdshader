// Onde radiale (ultimes, éclipse, aube) : anneau qui s'étend, cœur sombre optionnel (éclipse).
shader_type canvas_item;
render_mode blend_add;

uniform float progress : hint_range(0.0, 1.0) = 0.0;
uniform vec4 color : source_color = vec4(0.49, 0.36, 1.0, 1.0);
uniform float ring_width = 0.12;
uniform float eclipse = 0.0;

void fragment() {
	vec2 p = UV - 0.5;
	float d = length(p) * 2.0;
	float r = progress;
	float ring = smoothstep(ring_width, 0.0, abs(d - r)) * (1.0 - progress);
	float core = smoothstep(r * 0.6, 0.0, d) * (1.0 - progress) * 0.5;
	float rays = 0.5 + 0.5 * sin(atan(p.y, p.x) * 12.0 + TIME * 4.0);
	vec3 col = color.rgb * (ring * (0.8 + 0.4 * rays) + core * (1.0 - eclipse));
	COLOR = vec4(col, clamp(ring + core, 0.0, 1.0) * color.a);
}
