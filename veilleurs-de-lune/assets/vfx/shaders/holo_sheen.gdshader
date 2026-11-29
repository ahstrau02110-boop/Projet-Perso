// Reflet holographique irisé : bande diagonale qui balaie la texture,
// teinte variant du rose au cyan (style bible). Coût : 1 passe, pas de texture.
shader_type canvas_item;

uniform float intensity : hint_range(0.0, 1.0) = 0.4;
uniform vec4 tint : source_color = vec4(1.0, 0.71, 0.18, 1.0);
uniform float speed = 0.35;
uniform float width = 0.18;

void fragment() {
	vec4 base = texture(TEXTURE, UV);
	float t = fract(TIME * speed);
	float d = (UV.x + UV.y) * 0.5 - (t * 1.6 - 0.3);
	float band = smoothstep(width, 0.0, abs(d));
	vec3 iri = mix(vec3(1.0, 0.42, 0.84), vec3(0.18, 0.9, 0.84), 0.5 + 0.5 * sin((UV.x - UV.y) * 9.0 + TIME * 2.0));
	vec3 col = base.rgb + (iri * 0.7 + tint.rgb * 0.3) * band * intensity;
	COLOR = vec4(col, base.a);
}
