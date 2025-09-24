const PRESETS = {
  square: [
    { x: 120, y: 120 },
    { x: 480, y: 120 },
    { x: 480, y: 480 },
    { x: 120, y: 480 },
  ],
  concaveL: [
    { x: 140, y: 140 },
    { x: 420, y: 140 },
    { x: 420, y: 220 },
    { x: 240, y: 220 },
    { x: 240, y: 480 },
    { x: 140, y: 480 },
  ],
  triangle: [
    { x: 160, y: 500 },
    { x: 400, y: 140 },
    { x: 560, y: 500 },
  ],
  custom: [],
};

function assert(name, cond) {
  if (!cond) {
    console.error('Test FAILED:', name);
  } else {
    console.log('Test passed:', name);
  }
}

function runTests() {
  const sq = PRESETS.square;
  const insidePt = { x: 200, y: 200 };
  const onEdgePt = { x: 120, y: 300 };
  const outsidePt = { x: 80, y: 80 };
  // Inside returns itself
  const c1 = closestPointInPolygon(sq, insidePt);
  assert('Inside returns pos', Math.hypot(c1.x - insidePt.x, c1.y - insidePt.y) <= 1e-6);
  // On-edge returns itself
  const c2 = closestPointInPolygon(sq, onEdgePt);
  assert('On-edge returns pos', Math.hypot(c2.x - onEdgePt.x, c2.y - onEdgePt.y) <= 1e-6);
  // Outside near corner returns that corner
  const c3 = closestPointInPolygon(sq, outsidePt);
  const nearCorner = { x: 120, y: 120 };
  assert(
    'Outside near corner returns corner',
    Math.hypot(c3.x - nearCorner.x, c3.y - nearCorner.y) <= 1e-6
  );

  const L = PRESETS.concaveL;
  const nearElbow = { x: 260, y: 230 }; // outside near inner elbow
  const c4 = closestPointInPolygon(L, nearElbow);
  // Closest should be on the inner elbow segment around y=220, x between 240-420
  assert(
    'Concave elbow projects to inner edge',
    Math.abs(c4.y - 220) <= 1e-6 && c4.x >= 240 - 1e-6 && c4.x <= 420 + 1e-6
  );

  const dup = PRESETS.duplicate;
  const c5 = closestPointInPolygon(dup, { x: 100, y: 350 });
  // Should project to left edge (x=150, y ~ 350)
  assert('Degenerate edge handled', Math.abs(c5.x - 150) <= 1e-6);
}

runTests();
