/**
 * 2D sprite-accurate collision geometry helpers using AABB broad-phase
 * and Separating Axis Theorem (SAT) polygon/circle intersection tests.
 */
(function (TG) {
  function transformPolygon(localPoints, x, y, angle = 0, scaleX = 1, scaleY = 1) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const world = new Array(localPoints.length);

    for (let i = 0; i < localPoints.length; i++) {
      const lx = localPoints[i].x * scaleX;
      const ly = localPoints[i].y * scaleY;
      world[i] = {
        x: x + lx * cos - ly * sin,
        y: y + lx * sin + ly * cos,
      };
    }
    return world;
  }

  function getPolygonAABB(points) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, maxX, minY, maxY };
  }

  function aabbIntersects(a, b) {
    return (
      a.minX <= b.maxX &&
      a.maxX >= b.minX &&
      a.minY <= b.maxY &&
      a.maxY >= b.minY
    );
  }

  function _projectPolygon(points, axisX, axisY) {
    let min = Infinity;
    let max = -Infinity;
    for (const p of points) {
      const proj = p.x * axisX + p.y * axisY;
      if (proj < min) min = proj;
      if (proj > max) max = proj;
    }
    return { min, max };
  }

  function _hasSeparatingAxis(polyA, polyB) {
    for (let i = 0; i < polyA.length; i++) {
      const p1 = polyA[i];
      const p2 = polyA[(i + 1) % polyA.length];
      const edgeX = p2.x - p1.x;
      const edgeY = p2.y - p1.y;
      const len = Math.hypot(edgeX, edgeY);
      if (len < 1e-6) continue;

      const axisX = -edgeY / len;
      const axisY = edgeX / len;
      const projA = _projectPolygon(polyA, axisX, axisY);
      const projB = _projectPolygon(polyB, axisX, axisY);

      if (projA.max < projB.min || projB.max < projA.min) {
        return true;
      }
    }
    return false;
  }

  function polyIntersectsPoly(polyA, polyB) {
    if (!aabbIntersects(getPolygonAABB(polyA), getPolygonAABB(polyB))) {
      return null;
    }
    if (_hasSeparatingAxis(polyA, polyB) || _hasSeparatingAxis(polyB, polyA)) {
      return null;
    }

    // Approximate impact point as midpoint of overlapping AABBs
    const boxA = getPolygonAABB(polyA);
    const boxB = getPolygonAABB(polyB);
    return {
      x: (Math.max(boxA.minX, boxB.minX) + Math.min(boxA.maxX, boxB.maxX)) * 0.5,
      y: (Math.max(boxA.minY, boxB.minY) + Math.min(boxA.maxY, boxB.maxY)) * 0.5,
    };
  }

  function rectToPolygon(cx, cy, width, height) {
    const hw = width * 0.5;
    const hh = height * 0.5;
    return [
      { x: cx - hw, y: cy - hh },
      { x: cx + hw, y: cy - hh },
      { x: cx + hw, y: cy + hh },
      { x: cx - hw, y: cy + hh },
    ];
  }

  function octagonToPolygon(cx, cy, width, height, bevel) {
    const hw = width * 0.5;
    const hh = height * 0.5;
    const b = Math.min(bevel, hw * 0.45, hh * 0.45);
    return [
      { x: cx - hw + b, y: cy - hh },
      { x: cx + hw - b, y: cy - hh },
      { x: cx + hw, y: cy - hh + b },
      { x: cx + hw, y: cy + hh - b },
      { x: cx + hw - b, y: cy + hh },
      { x: cx - hw + b, y: cy + hh },
      { x: cx - hw, y: cy + hh - b },
      { x: cx - hw, y: cy - hh + b },
    ];
  }

  function _pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;

      const intersect =
        yi > py !== yj > py &&
        px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function polyIntersectsCircle(poly, cx, cy, radius) {
    const box = getPolygonAABB(poly);
    if (
      cx + radius < box.minX ||
      cx - radius > box.maxX ||
      cy + radius < box.minY ||
      cy - radius > box.maxY
    ) {
      return null;
    }

    if (_pointInPolygon(cx, cy, poly)) {
      return { x: cx, y: cy };
    }

    const rSq = radius * radius;
    let bestDistSq = Infinity;
    let bestX = cx;
    let bestY = cy;

    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby || 1e-6;
      const t = Math.max(0, Math.min(1, ((cx - a.x) * abx + (cy - a.y) * aby) / abLenSq));
      const closestX = a.x + abx * t;
      const closestY = a.y + aby * t;
      const dx = cx - closestX;
      const dy = cy - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestX = closestX;
        bestY = closestY;
      }
    }

    return bestDistSq <= rSq ? { x: bestX, y: bestY } : null;
  }

  TG.Collision = {
    transformPolygon,
    getPolygonAABB,
    aabbIntersects,
    polyIntersectsPoly,
    polyIntersectsCircle,
    rectToPolygon,
    octagonToPolygon,
  };
})(window.TunnelGame);
