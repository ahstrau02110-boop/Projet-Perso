/*
  Collisions AABB contre la grille voxel. Déplacement axe par axe (Y puis X puis Z),
  en sous-pas pour ne jamais traverser un bloc à grande vitesse.
  Montée automatique des marches d'1 bloc quand le corps est au sol (stepHeight).
  body = { position: Vector3 (centre des pieds), velocity: Vector3, halfWidth, height, stepHeight? }
*/
const EPS = 1e-3;

export function moveBody(world, body, dt) {
  const v = body.velocity;
  const maxD = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
  const steps = Math.max(1, Math.ceil(maxD / 0.35));
  const h = dt / steps;
  const wasGround = body.onGround;
  body.onGround = false;
  body.hitWall = false;
  body.stepped = 0;
  for (let i = 0; i < steps; i++) {
    vertical(world, body, v.y * h);
    if (world.lowpoly) ground(world, body, wasGround);
    const canStep = (body.onGround || wasGround || body.canStepAir) && body.stepHeight > 0;
    horizontal(world, body, 'x', v.x * h, canStep);
    horizontal(world, body, 'z', v.z * h, canStep);
  }
}

/*
  Relief low-poly : on ne descend jamais sous le sol ; en marchant (au sol, sans saut),
  on reste « collé » au relief dans les descentes (petite tolérance).
*/
function ground(world, body, wasGround) {
  const p = body.position;
  const gh = world.groundHeight(p.x, p.z);
  if (gh === -Infinity) return;
  if (p.y < gh || (wasGround && body.velocity.y <= 0 && p.y - gh < 0.3)) {
    p.y = gh;
    if (body.velocity.y < 0) body.velocity.y = 0;
    body.onGround = true;
  }
}

// Premier bloc solide intersecté par la boîte, ou null
function overlap(world, p, hw, hh) {
  const x0 = Math.floor(p.x - hw), x1 = Math.floor(p.x + hw - EPS);
  const y0 = Math.floor(p.y), y1 = Math.floor(p.y + hh - EPS);
  const z0 = Math.floor(p.z - hw), z1 = Math.floor(p.z + hw - EPS);
  for (let y = y0; y <= y1; y++)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++)
        if (world.isSolidAt(x, y, z)) return [x, y, z];
  return null;
}

function vertical(world, body, d) {
  if (!d) return;
  const p = body.position;
  p.y += d;
  const hit = overlap(world, p, body.halfWidth, body.height);
  if (!hit) return;
  if (d > 0) p.y = hit[1] - body.height - EPS;
  else {
    // On cherche le bloc le plus haut sous les pieds
    p.y = Math.floor(p.y) + 1 + EPS;
    if (overlap(world, p, body.halfWidth, body.height)) p.y = hit[1] + 1 + EPS;
    body.onGround = true;
  }
  body.velocity.y = 0;
}

function horizontal(world, body, ax, d, canStep) {
  if (!d) return;
  const p = body.position, hw = body.halfWidth;
  p[ax] += d;
  const hit = overlap(world, p, hw, body.height);
  if (!hit) return;
  // Marche : la boîte tient-elle 1 bloc plus haut ?
  if (canStep && hit[1] < p.y + body.stepHeight) {
    const oldY = p.y;
    p.y = hit[1] + 1 + EPS;
    if (p.y - oldY <= body.stepHeight + EPS && !overlap(world, p, hw, body.height)) {
      body.stepped += p.y - oldY;
      return;
    }
    p.y = oldY;
  }
  const c = hit[ax === 'x' ? 0 : 2];
  p[ax] = d > 0 ? c - hw - EPS : c + 1 + hw + EPS;
  body.velocity[ax] = 0;
  body.hitWall = true;
}
