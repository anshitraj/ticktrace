import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { pins } from "./pinout";

// Illustrative construction in millimetres, with USB on the right and Z up.
export function drawBoard(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-25, 25, 18, -18, 0.1, 200);
  camera.position.z = 90;
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.03);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.8;
  const group = new T.Group();
  scene.add(group);
  const light = new T.DirectionalLight(0xfff8ea, 1.5);
  light.position.set(-20, 24, 50);
  const rim = new T.DirectionalLight(0xcceeff, 0.83);
  rim.position.set(30, -40, 15);
  scene.add(light, rim);
  const paint = (color: number, metalness = 0.05, roughness = 0.55) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const pcb = paint(0x094836),
    gold = paint(0xd59625, 0.72, 0.31),
    dark = paint(0x0b1319),
    black = paint(0x080f15),
    silver = paint(0xb4c7ce, 0.85, 0.28),
    tin = paint(0x7f9296, 0.65, 0.4),
    sand = paint(0xb18a62),
    trace = paint(0x1f5645),
    mask = paint(0x103d34);
  function mesh(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    angle = 0,
  ) {
    const obj = new T.Mesh(g, m);
    obj.position.set(x, y, z);
    obj.rotation.z = angle;
    group.add(obj);
    return obj;
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material,
    r = 0,
    a = 0,
  ) {
    return mesh(
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
      a,
    );
  }
  function disk(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    m: T.Material,
    sides = 36,
  ) {
    const disk = mesh(new T.CylinderGeometry(r, r, h, sides), m, x, y, z);
    disk.rotation.x = Math.PI / 2;
    return disk;
  }
  const labels: T.Texture[] = [];
  function print(
    value: string,
    x: number,
    y: number,
    z: number,
    size: number,
    angle = 0,
    color = "#f1fff2",
    back = false,
  ) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext("2d")!;
    ctx.font = "bold 70px Arial";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ratio = ctx.measureText(value).width / 70;
    ctx.scale(490 / (ratio * 70), 1);
    ctx.fillText(value, (256 * (ratio * 70)) / 490, 48);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    labels.push(map);
    const plane = mesh(
      new T.PlaneGeometry(size * ratio * 1.04, size * 1.38),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      x,
      y,
      z,
      angle,
    );
    if (back) plane.rotation.x = Math.PI;
  }
  const path = new T.Shape();
  path.moveTo(-20.3, -10.5);
  const pi = Math.PI;
  for (let i = 0; i < 16; i++)
    path.absarc((i - 7.5) * 2.54, -10.5, 0.56, pi, 0, true);
  path.lineTo(20.3, -10.5);
  path.lineTo(20.3, 10.5);
  for (let i = 0; i < 16; i++)
    path.absarc((7.5 - i) * 2.54, 10.5, 0.56, 0, -pi, true);
  path.lineTo(-20.3, 10.5);
  path.closePath();
  function hole(x: number, y: number, r: number, outer: number) {
    const cut = new T.Path();
    cut.absarc(x, y, r, 0, 2 * pi, false);
    path.holes.push(cut);
    mesh(
      new T.CylinderGeometry(r, r, 1.24, 28, 1, true),
      gold,
      x,
      y,
      0,
    ).rotation.x = pi / 2;
    for (const sign of [-1, 1])
      mesh(
        new T.RingGeometry(r, outer, 32),
        gold,
        x,
        y,
        sign * 0.624,
      ).rotation.x = sign === 1 ? 0 : pi;
  }
  gold.side = T.DoubleSide;
  for (const x of [-18.5, 18.5])
    for (const y of [-6, 6]) hole(x, y, 0.86, 1.24);
  pins.forEach(([name], i) => {
    const s = i < 16 ? 1 : -1,
      x = (i < 16 ? 7.5 - i : i - 23.5) * 2.54;
    hole(x, s * 8.97, 0.45, 0.93);
    const pad = new T.Shape();
    pad.moveTo(-0.94, 7.58);
    pad.lineTo(0.94, 7.58);
    pad.lineTo(0.94, 10.5);
    pad.lineTo(0.56, 10.5);
    pad.absarc(0, 10.5, 0.56, 0, -pi, true);
    pad.lineTo(-0.94, 10.5);
    pad.closePath();
    const center = new T.Path();
    center.absarc(0, 8.97, 0.45, 0, 2 * pi);
    pad.holes.push(center);
    for (const face of [-1, 1])
      mesh(new T.ShapeGeometry(pad), gold, x, 0, face * 0.616).scale.y = s;
    mesh(
      new T.CylinderGeometry(0.56, 0.56, 1.24, 24, 1, true, -pi / 2, pi),
      gold,
      x,
      s * 10.5,
      0,
    ).rotation.x = (s * pi) / 2;
    if (Math.abs(x) < 17) print(name, x, s * 6.2, 0.66, 0.9, -pi / 2);
    print(name, x, -s * 6.2, -0.665, 0.82, pi / 2, "#ebffeb", true);
  });
  mesh(
    new T.ExtrudeGeometry(path, {
      depth: 1.2,
      bevelEnabled: false,
      curveSegments: 14,
    }),
    pcb,
    0,
    0,
    -0.6,
  );
  // Fan out short copper runs under the solder mask.
  for (const s of [-1, 1])
    for (let i = -11; i <= 11; i++) {
      const x = i * 0.97,
        t = i * 0.19;
      const pts = [
        [x, s * 5.2],
        [x, s * 4.6],
        [t, s * (1.1 + Math.abs(t) * 0.76)],
        [0, s * 0.6],
      ];
      for (let j = 0; j < 3; j++) {
        const [a, b] = pts[j],
          [c, d] = pts[j + 1];
        box(
          (a + c) / 2,
          (b + d) / 2,
          0.606,
          Math.hypot(c - a, d - b),
          0.065,
          0.008,
          trace,
          0,
          Math.atan2(d - b, c - a),
        );
      }
      disk(x, s * 4.95, 0.615, 0.106, 0.02, mask);
    }
  for (let i = 0; i < 8; i++) {
    disk(-13 + i * 3.4, 1.5, -0.635, 0.68, 0.07, gold);
    disk(-13 + i * 3.4, -1.5, -0.635, 0.68, 0.07, gold);
  }
  print("dabao   /   bao chip", 0, 3.85, -0.69, 1.16, 0, "#e2f9ed", true);
  function button(x: number, y: number, name: string) {
    box(x, y, 0.92, 4.35, 4.35, 0.62, black, 0.34);
    for (const dx of [-1.65, 1.65])
      for (const dy of [-2.25, 2.25])
        box(x + dx, y + dy, 0.76, 0.7, 0.74, 0.23, silver, 0.08);
    disk(x, y, 1.34, 2.24, 0.5, tin, 8).rotation.y = pi / 8;
    disk(x, y, 1.63, 1.93, 0.1, silver, 8).rotation.y = pi / 8;
    disk(x, y, 1.72, 1.43, 0.14, dark);
    disk(x, y, 1.79, 1.18, 0.15, tin);
    disk(x, y, 2, 1, 0.46, gold);
    mesh(new T.SphereGeometry(0.98, 30, 16), gold, x, y, 2.21).scale.z = 0.31;
    print(name, x - 2.72, y, 0.68, 0.77, -pi / 2);
  }
  button(-17, 0, "RESET");
  button(9.1, 3.6, "PROG");
  print("bao", -12.15, 0, 0.68, 2.23, -pi / 2);
  print("chip", -13.9, 0, 0.68, 0.94, -pi / 2);
  box(0.92, -0.1, 1.03, 4.25, 4.25, 0.82, dark, 0.12, pi / 4);
  print("BAO1X", 0.95, -0.1, 1.46, 0.61, -pi / 4, "#879192");
  disk(-1.18, 0, 1.454, 0.13, 0.036, black);
  print("U1", 2.87, -2.38, 0.68, 0.73);
  box(0.55, 4.09, 1, 3.35, 1.68, 0.75, tin, 0.14);
  box(0.55, 4.09, 1.42, 3.11, 1.52, 0.12, silver, 0.06);
  function part(
    x: number,
    y: number,
    w: number,
    h: number,
    m: T.Material,
    a = 0,
  ) {
    for (const d of [-1, 1])
      box(
        x + d * w * 0.45 * Math.cos(a),
        y + d * w * 0.45 * Math.sin(a),
        0.86,
        0.38,
        h,
        0.45,
        tin,
        0.05,
        a,
      );
    box(x, y, 0.96, w * 0.79, h * 0.97, 0.62, m, 0.06, a);
  }
  for (const [x, y, a] of [
    [-7, 3, 0],
    [-6, 1, 0],
    [-7.8, 1, 1],
    [-4, -3, 0],
    [-4, 2.3, 1],
    [-2.2, 3.2, 1],
    [4, 2, 1],
    [5, -1, 0],
    [5, -3, 1],
    [7, -3.5, 1],
    [11, -4.6, 0],
    [11.5, 1, 0],
    [12.7, -3.3, 1],
    [9, -1.9, 1],
    [3, 3.7, 1],
  ])
    part(x, y, 1.22, 0.74, sand, (a * pi) / 2);
  for (const [x, y, a] of [
    [-5.4, 3.8, 0],
    [-5.9, 0.8, 0],
    [8.9, -3.5, 1],
    [9.1, 0, 1],
    [11.9, -1.5, 1],
    [6.4, -2.1, 1],
  ])
    part(x, y, 2.26, 1.44, dark, (a * pi) / 2);
  for (const [i, id] of [
    "C2",
    "R8",
    "C9",
    "C4",
    "C8",
    "R2",
    "U5",
    "L1",
    "U6",
  ].entries())
    print(
      id,
      [-3.6, -8, -3.4, 4, -2.3, -6, 7, 6, 10.8][i],
      [3.7, 2, 0.35, 0, -1.5, -2, 0.47, -4.3, -3.2][i],
      0.68,
      0.65,
    );
  // Rounded, hollow Type-C shell and recessed tongue
  const shell = new T.Shape();
  function port(s: T.Path, r: number) {
    s.absarc(0, -2.78, r, pi, 2 * pi);
    s.absarc(0, 2.78, r, 0, pi);
    s.closePath();
  }
  port(shell, 1.7);
  const inside = new T.Path();
  port(inside, 1.47);
  shell.holes.push(inside);
  mesh(
    new T.ExtrudeGeometry(shell, {
      depth: 6.7,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.06,
    }),
    silver,
    14.4,
    0,
    2.37,
  ).rotation.y = pi / 2;
  box(15.6, 0, 2.35, 2.5, 8.35, 2.81, black, 0.6);
  box(18.4, 0, 2.38, 4.3, 6.36, 0.61, dark, 0.22);
  for (let i = 0; i < 12; i++) {
    box(14.16, (i - 5.5) * 0.52, 0.87, 0.9, 0.31, 0.24, tin, 0.05);
    box(19.4, (i - 5.5) * 0.48, 2.705, 1.67, 0.26, 0.04, gold);
  }
  for (const y of [-1.93, 1.93]) box(17.85, y, 4.123, 1.22, 0.77, 0.035, mask);
  box(20.21, 0, 4.12, 0.07, 5.5, 0.04, tin);
  let down = false,
    start = [0, 0, 0, 0],
    frame = 0,
    tilt = -0.72,
    spin = 0.39,
    target = [tilt, spin];
  function render() {
    group.rotation.set(tilt, 0, spin, "XYZ");
    renderer.render(scene, camera);
  }
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2.5, window.devicePixelRatio * 1.5));
    renderer.setSize(w, h, false);
    camera.top = (25 * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    render();
  });
  observer.observe(canvas);
  function animate() {
    tilt += (target[0] - tilt) * 0.19;
    spin += (target[1] - spin) * 0.19;
    if (Math.abs(target[0] - tilt) + Math.abs(target[1] - spin) < 0.002) {
      [tilt, spin] = target;
      render();
      return;
    }
    render();
    frame = requestAnimationFrame(animate);
  }
  function view(side: string) {
    cancelAnimationFrame(frame);
    target =
      side === "Pins"
        ? [0, 0]
        : side === "Back"
          ? [pi - 0.72, 0.39]
          : [-0.72, 0.39];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      [tilt, spin] = target;
    animate();
  }
  canvas.onpointerdown = (e) => {
    cancelAnimationFrame(frame);
    canvas.setPointerCapture(e.pointerId);
    down = true;
    start = [e.clientX, e.clientY, tilt, spin];
  };
  canvas.onpointermove = (e) => {
    if (!down) return;
    tilt = start[2] + (e.clientY - start[1]) * 0.013;
    spin = start[3] + (e.clientX - start[0]) * 0.01;
    render();
  };
  canvas.onlostpointercapture = () => {
    down = false;
  };
  return {
    view,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      group.children.forEach((child) => {
        if (child instanceof T.Mesh) {
          child.geometry.dispose();
          child.material.dispose();
        }
      });
      labels.forEach((t) => t.dispose());
      env.dispose();
      renderer.dispose();
    },
  };
}
