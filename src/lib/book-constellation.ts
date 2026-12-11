import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spinePalette } from "@/lib/bookverse";
import { mapBookKey, mapCover, type Connection, type MapBook } from "@/lib/book-map";
import { bookMapPositions, bookOrbitRadii, connectionColors } from "@/lib/book-map-layout";

type Position = ReturnType<typeof bookMapPositions>[number];
type BookMesh = THREE.Mesh<THREE.BoxGeometry, THREE.Material[]>;
type Edition = {
  book: MapBook;
  entry?: Connection;
  mesh: BookMesh;
  position: THREE.Vector3;
  orbit?: Position;
  link?: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  opacity: number;
  light: number;
  present: boolean;
  disposed: boolean;
};

const coverLoader = new THREE.TextureLoader();
const tau = Math.PI * 2;
const rootHeight = 3.1;
const editionHeight = 1.26;
const damping = 5.8;
const clamp = THREE.MathUtils.clamp;
const restTilt = .22;
const segments = 20;
const rootY = 3.15;

/** Darken or lighten a #rrggbb colour by a factor. */
function shade(hex: string, factor: number) {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? "3a3630";
  const channel = (start: number) => clamp(Math.round(parseInt(value.slice(start, start + 2), 16) * factor), 0, 255);
  return `rgb(${channel(0)}, ${channel(2)}, ${channel(4)})`;
}

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D, w: number, h: number) => void, color = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Page edges: warm paper with the fine grain of a real text block. */
const pageTexture = paint(128, 128, (context, w, h) => {
  context.fillStyle = "#f2e7d0";
  context.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    context.fillStyle = `rgba(146, 120, 86, ${.04 + Math.random() * .07})`;
    context.fillRect(0, y, w, 1);
  }
  for (let index = 0; index < 900; index += 1) {
    context.fillStyle = `rgba(112, 90, 62, ${Math.random() * .07})`;
    context.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  }
});

/** A soft bloom behind the main book, tinted with the cover colour. */
const glowTexture = paint(256, 256, (context, w, h) => {
  const gradient = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gradient.addColorStop(0, "rgba(255, 255, 255, .94)");
  gradient.addColorStop(.24, "rgba(255, 255, 255, .46)");
  gradient.addColorStop(.52, "rgba(255, 255, 255, .16)");
  gradient.addColorStop(.78, "rgba(255, 255, 255, .04)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, w, h);
});

/** A round, soft star instead of a square point. */
const starDot = paint(32, 32, (context, w, h) => {
  const gradient = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(.35, "rgba(255,255,255,.85)");
  gradient.addColorStop(.7, "rgba(255,255,255,.18)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, w, h);
}, false);

/** Soft clouds of star dust, tinted per nebula with the sprite colour. */
const cloudTexture = paint(512, 512, (context, w, h) => {
  let seed = 733;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = 0; index < 120; index += 1) {
    const x = w * (.08 + random() * .84);
    const y = h * (.2 + random() * .6);
    const radius = 22 + random() * 118;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(255,255,255,${.05 + random() * .08})`);
    gradient.addColorStop(.5, `rgba(255,255,255,${.015 + random() * .025})`);
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.globalCompositeOperation = "destination-in";
  const mask = context.createRadialGradient(w / 2, h / 2, w * .06, w / 2, h / 2, w * .5);
  mask.addColorStop(0, "#ffff");
  mask.addColorStop(.62, "#fff8");
  mask.addColorStop(1, "#0000");
  context.fillStyle = mask;
  context.fillRect(0, 0, w, h);
  context.globalCompositeOperation = "source-over";
}, false);

/** A face-on spiral galaxy: bright core, two arms and a dark dust lane. */
const galaxyTexture = paint(512, 512, (context, w, h) => {
  const centre = w / 2;
  context.save();
  context.translate(centre, centre);
  context.rotate(-.5);
  context.scale(1, .4);
  const disc = context.createRadialGradient(0, 0, 0, 0, 0, w * .5);
  disc.addColorStop(0, "rgba(255, 251, 240, .98)");
  disc.addColorStop(.05, "rgba(255, 240, 216, .8)");
  disc.addColorStop(.14, "rgba(228, 232, 246, .36)");
  disc.addColorStop(.36, "rgba(186, 200, 228, .15)");
  disc.addColorStop(.68, "rgba(140, 160, 200, .05)");
  disc.addColorStop(1, "rgba(120, 140, 190, 0)");
  context.fillStyle = disc;
  context.fillRect(-centre, -centre, w, h);
  context.restore();

  const arm = (direction: number) => {
    context.beginPath();
    for (let step = 0; step <= 140; step += 1) {
      const t = step / 140;
      const angle = t * Math.PI * 1.9 * direction + (direction > 0 ? .2 : Math.PI + .2);
      const radius = 16 + t * 208;
      const x = centre + Math.cos(angle) * radius;
      const y = centre + Math.sin(angle) * radius * .4;
      if (step) context.lineTo(x, y);
      else context.moveTo(x, y);
    }
    context.strokeStyle = "rgba(216, 228, 252, .22)";
    context.lineWidth = 12;
    context.stroke();
    context.strokeStyle = "rgba(255, 248, 235, .18)";
    context.lineWidth = 4;
    context.stroke();
  };
  arm(1);
  arm(-1);

  // A dark lane across the disc makes the spiral read as a real galaxy.
  context.beginPath();
  for (let step = 0; step <= 80; step += 1) {
    const t = step / 80;
    const angle = t * Math.PI * 2 + .9;
    const radius = 34 + t * 168;
    const x = centre + Math.cos(angle) * radius;
    const y = centre + Math.sin(angle) * radius * .38;
    if (step) context.lineTo(x, y);
    else context.moveTo(x, y);
  }
  context.strokeStyle = "rgba(6, 8, 15, .5)";
  context.lineWidth = 16;
  context.stroke();

  context.globalCompositeOperation = "destination-in";
  const mask = context.createRadialGradient(centre, centre, w * .1, centre, centre, w * .5);
  mask.addColorStop(0, "#fff");
  mask.addColorStop(.72, "#fff9");
  mask.addColorStop(1, "#0000");
  context.fillStyle = mask;
  context.fillRect(0, 0, w, h);
}, false);

/** The whole sky, painted once: a band of stars, dust clouds and distant galaxies. */
const skyTexture = paint(1536, 768, (context, w, h) => {
  const base = context.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, "#010206");
  base.addColorStop(.45, "#03050c");
  base.addColorStop(.62, "#04060e");
  base.addColorStop(1, "#010207");
  context.fillStyle = base;
  context.fillRect(0, 0, w, h);

  let seed = 977;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bandY = (x: number) => h * .62 + Math.sin((x / w) * Math.PI * 2.2) * h * .11;

  // The broad light of the Milky Way band, then its brighter spine.
  for (let index = 0; index < 70; index += 1) {
    const x = random() * w;
    const y = bandY(x) + (random() - .5) * h * .13;
    const radius = 60 + random() * 150;
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(178, 194, 224, ${.008 + random() * .016})`);
    glow.addColorStop(1, "rgba(178, 194, 224, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, w, h);
  }
  for (let index = 0; index < 55; index += 1) {
    const x = random() * w;
    const y = bandY(x) + (random() - .5) * h * .045;
    const radius = 20 + random() * 60;
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(238, 242, 252, ${.012 + random() * .02})`);
    glow.addColorStop(1, "rgba(238, 242, 252, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, w, h);
  }

  // Dark dust lanes cut through the band.
  for (let index = 0; index < 46; index += 1) {
    const x = random() * w;
    const y = bandY(x) + (random() - .5) * h * .08;
    context.save();
    context.translate(x, y);
    context.rotate((random() - .5) * .5);
    context.scale(1, .34);
    const radius = 24 + random() * 80;
    const dust = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    dust.addColorStop(0, `rgba(3, 5, 11, ${.28 + random() * .3})`);
    dust.addColorStop(1, "rgba(3, 5, 11, 0)");
    context.fillStyle = dust;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.restore();
  }

  // Dust clouds in cool, teal and dusty rose tones.
  const clouds: Array<[string, number, number, number]> = [
    ["86, 128, 176", .22, .7, 330],
    ["70, 132, 132", .76, .76, 300],
    ["118, 92, 116", .46, .84, 360],
    ["168, 136, 100", .9, .66, 240],
  ];
  for (const [tone, u, v, spread] of clouds) {
    for (let index = 0; index < 60; index += 1) {
      const x = u * w + (random() - .5) * spread * 1.8;
      const y = v * h + (random() - .5) * spread;
      const radius = 30 + random() * 130;
      const glow = context.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `rgba(${tone}, ${.03 + random() * .06})`);
      glow.addColorStop(1, `rgba(${tone}, 0)`);
      context.fillStyle = glow;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  // Fine dust in the band, so it reads as a galaxy rather than a flat glow.
  for (let index = 0; index < 3600; index += 1) {
    const x = random() * w;
    const y = bandY(x) + (random() + random() + random() - 1.5) * h * .07;
    const brightness = .04 + random() ** 2.5 * .22;
    context.fillStyle = `rgba(214, 226, 246, ${brightness})`;
    context.fillRect(x, y, 1, 1);
  }
});

/** A printed cloth jacket, used until the real cover arrives. */
function jacketTexture(book: MapBook, palette: { bg: string }) {
  return paint(512, 768, (context, w, h) => {
    const gradient = context.createLinearGradient(0, 0, w * .4, h);
    gradient.addColorStop(0, shade(palette.bg, 1.02));
    gradient.addColorStop(.46, shade(palette.bg, .78));
    gradient.addColorStop(1, shade(palette.bg, .48));
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
    for (let index = 0; index < 5200; index += 1) {
      context.fillStyle = `rgba(255,255,255,${Math.random() * .05})`;
      context.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
    const vignette = context.createRadialGradient(w * .5, h * .38, w * .1, w * .5, h * .5, h * .78);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,.34)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, w, h);
    context.strokeStyle = "rgba(222, 190, 132, .52)";
    context.lineWidth = 2;
    context.strokeRect(34, 34, w - 68, h - 68);
    context.strokeStyle = "rgba(222, 190, 132, .2)";
    context.lineWidth = 1;
    context.strokeRect(46, 46, w - 92, h - 92);

    context.textAlign = "center";
    context.fillStyle = "rgba(247, 236, 214, .95)";
    context.font = "500 46px Georgia, serif";
    const lines: string[] = [""];
    for (const word of (book.title || "Opening book…").split(/\s+/)) {
      const last = lines[lines.length - 1];
      const next = last ? `${last} ${word}` : word;
      if (last && context.measureText(next).width > w - 150) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    const start = h * .46 - (Math.min(lines.length, 7) * 56) / 2;
    lines.slice(0, 7).forEach((line, index) => {
      context.fillText(index === 6 && lines.length > 7 ? `${line}…` : line, w / 2, start + index * 56, w - 140);
    });
    context.fillStyle = "rgba(222, 190, 132, .82)";
    context.fillRect(w / 2 - 44, h * .69, 88, 2);
    context.fillStyle = "rgba(236, 222, 198, .78)";
    context.font = "400 24px Georgia, serif";
    context.fillText(book.author || "Unknown author", w / 2, h * .76, w - 160);
  });
}

/** The spine: boarding, gold bands and a vertical title. */
function spineTexture(book: MapBook, palette: { bg: string }) {
  return paint(128, 640, (context, w, h) => {
    const gradient = context.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, shade(palette.bg, .56));
    gradient.addColorStop(.34, shade(palette.bg, .92));
    gradient.addColorStop(.62, shade(palette.bg, 1.02));
    gradient.addColorStop(1, shade(palette.bg, .5));
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
    context.fillStyle = "rgba(224, 192, 136, .62)";
    context.fillRect(14, 54, w - 28, 2);
    context.fillRect(14, h - 56, w - 28, 2);
    context.fillStyle = "rgba(224, 192, 136, .26)";
    context.fillRect(14, 66, w - 28, 1);
    context.fillRect(14, h - 68, w - 28, 1);
    context.save();
    context.translate(w / 2, h / 2);
    context.rotate(-Math.PI / 2);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "rgba(243, 231, 208, .92)";
    context.font = "500 30px Georgia, serif";
    context.fillText(book.title || "Untitled", 0, -4, h - 220);
    context.font = "400 17px Georgia, serif";
    context.fillStyle = "rgba(232, 214, 184, .68)";
    context.fillText(book.author || "", 0, 24, h - 260);
    context.restore();
  });
}

export function createBookConstellation(stage: HTMLDivElement) {
  const mobileStart = typeof matchMedia === "function" && matchMedia("(max-width: 699px)").matches;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070a12, .016);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, .04).texture;
  scene.environment = environment;
  scene.environmentIntensity = .36;
  (room as unknown as { dispose?: () => void }).dispose?.();
  pmrem.dispose();

  const orbits = new THREE.Group();
  scene.add(orbits);

  const camera = new THREE.PerspectiveCamera(35, 1, .1, 120);
  // Aim a little to the right of the centre book, so it opens left of centre and the field runs right.
  const aimX = () => (mobile ? .45 : .92);
  const target = new THREE.Vector3(.92, rootY - 1.15, 0);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const destination = new THREE.Vector3();
  const geometry = new THREE.BoxGeometry();

  // Light from a window at the front left, a cool bounce from the right, and a coloured edge from behind.
  const keyLight = new THREE.DirectionalLight(0xfff3e2, 2.25);
  keyLight.position.set(-4.6, 7.2, 7.4);
  scene.add(keyLight);
  const fill = new THREE.DirectionalLight(0x9fb4d6, .42);
  fill.position.set(6, 1.6, 4.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffd9ad, 1.7);
  rim.position.set(3.8, 2.4, -8);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdce6f7, 0x0d0f16, .34));

  // The cover colour glows softly behind the main book.
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .42,
  }));
  bloom.scale.setScalar(13);
  bloom.position.set(0, rootY + .1, -3.4);
  scene.add(bloom);

  // The sky: a star field with a dense band across it, dust clouds and galaxies far behind.
  const sky = new THREE.Group();
  scene.add(sky);
  const skyObjects: Array<THREE.Points | THREE.Sprite> = [];

  function starLayer(count: number, size: number, opacity: number, seedValue: number, band: boolean) {
    const positions: number[] = [];
    const colors: number[] = [];
    let seed = seedValue;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let index = 0; index < count; index += 1) {
      if (band) {
        const theta = random() * tau;
        const radius = 26 + random() * 40;
        const spread = (random() + random() + random() + random() - 2) * 2.4;
        positions.push(Math.cos(theta) * radius, spread, Math.sin(theta) * radius);
      } else {
        const radius = 24 + random() * 44;
        const theta = random() * tau;
        const phi = Math.acos(2 * random() - 1);
        positions.push(Math.sin(phi) * Math.cos(theta) * radius, Math.sin(phi) * Math.sin(theta) * radius * .64 + 2, Math.cos(phi) * radius);
      }
      const brightness = (band ? .32 : .38) + random() ** 2 * .62;
      const tone = random();
      const warm = tone > .82;
      const blue = tone < .16;
      colors.push(brightness * (warm ? 1 : blue ? .8 : .94), brightness * (warm ? .9 : blue ? .9 : .96), brightness * (warm ? .78 : 1));
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    starGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const layer = new THREE.Points(starGeometry, new THREE.PointsMaterial({
      map: starDot, size, sizeAttenuation: true, vertexColors: true, transparent: true,
      opacity, depthWrite: false, fog: false,
    }));
    sky.add(layer);
    skyObjects.push(layer);
    return layer;
  }

  starLayer(700, .18, .7, 71, true);
  starLayer(420, .13, .62, 197, false);
  starLayer(45, .4, .95, 311, false);

  // Galaxies and dust clouds placed in the empty sky beside the books.
  function skySprite(texture: THREE.Texture, color: number, x: number, y: number, z: number, sx: number, sy: number, opacity: number) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity, fog: false,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(sx, sy, 1);
    scene.add(sprite);
    skyObjects.push(sprite);
  }
  skySprite(galaxyTexture, 0xdbe5f7, -18, -7, -39, 7.2, 7.2, .8);
  skySprite(galaxyTexture, 0xe8dcc4, 22, -24, -52, 3.4, 3.4, .5);
  skySprite(cloudTexture, 0x4a6b96, -25, -21, -49, 16, 11, .14);

  // The painted sky sits far behind the books and turns slowly with the camera.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(86, 48, 32),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  dome.rotation.y = .45;
  scene.add(dome);

  // Orbit paths, drawn faintly in space.
  const guides = new THREE.Group();
  const guideMaterial = new THREE.LineBasicMaterial({ color: 0xb9c7de, transparent: true, opacity: .09, depthWrite: false });

  const editions = new Map<string, Edition>();
  let main: Edition | undefined;
  let rootKey = "";
  let hover: string | undefined;
  let active: string | undefined;
  let reduced = false;
  let playing = true;
  let grabbing = false;
  let elapsed = 0;
  let playback = 0;
  let rotation = 0;
  let goal = 0;
  let velocity = 0;
  // The map opens close, the way a shelf of real books fills your view. Zoom out to see the whole field.
  let zoom = mobileStart ? 1.02 : 1.32;
  let zoomGoal = zoom;
  let tilt = restTilt;
  let tiltGoal = restTilt;
  let mobile = mobileStart;
  let width = 1;
  let height = 1;
  let distance = 16;
  let frame = 0;
  let lastFrame = 0;
  let disposed = false;
  let inView = true;

  function invalidate() {
    if (!frame && !disposed && inView && !document.hidden) frame = requestAnimationFrame(render);
  }

  const laneRadius = (lane: number) => bookOrbitRadii[lane] * (mobile ? .7 : .92);
  const laneHeight = (lane: number) => rootY - 2.2 + lane * .3;

  function buildGuides() {
    guides.children.forEach((ring) => (ring as THREE.Line).geometry.dispose());
    guides.clear();
    bookOrbitRadii.forEach((_, lane) => {
      const points: THREE.Vector3[] = [];
      for (let index = 0; index <= 128; index += 1) {
        const angle = (index / 128) * tau;
        points.push(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)));
      }
      const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), guideMaterial);
      ring.scale.setScalar(laneRadius(lane));
      ring.position.y = laneHeight(lane);
      guides.add(ring);
    });
    scene.add(guides);
  }

  function makeEdition(book: MapBook, orbit?: Position): Edition {
    const entry = orbit?.entry;
    const size = entry ? editionHeight : rootHeight;
    const palette = spinePalette(book.title || book.author || "BookVerse");
    const depth = clamp(.036 + (book.pageCount || 300) * .00024, .05, .16) * (entry ? 1 : 1.25);
    const edges = new THREE.MeshStandardMaterial({ map: pageTexture, color: 0xfff8ea, roughness: .95, metalness: 0 });
    const spine = new THREE.MeshStandardMaterial({ map: spineTexture(book, palette), roughness: .58, metalness: .06, envMapIntensity: .8 });
    const back = new THREE.MeshStandardMaterial({ color: new THREE.Color(shade(palette.bg, .76)), roughness: .66, metalness: .04, envMapIntensity: .7 });
    const front = new THREE.MeshPhysicalMaterial({
      map: jacketTexture(book, palette), roughness: .44, metalness: .02,
      clearcoat: .42, clearcoatRoughness: .34, envMapIntensity: .9,
      emissive: new THREE.Color(0xffe2b8), emissiveIntensity: 0,
    });
    const mesh = new THREE.Mesh(geometry, [edges, spine, edges, edges, front, back]);
    mesh.scale.set(size * .66, size, depth);
    if (orbit) {
      const phase = orbit.angle + elapsed * orbit.speed;
      const radius = laneRadius(orbit.lane);
      mesh.position.set(Math.cos(phase) * radius, laneHeight(orbit.lane), Math.sin(phase) * radius);
    } else {
      mesh.position.set(0, rootY, 0);
    }
    mesh.rotation.y = -.2;
    (entry ? orbits : scene).add(mesh);

    const link = entry ? new THREE.Line(
      new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Array((segments + 1) * 3).fill(0), 3).setUsage(THREE.DynamicDrawUsage)),
      new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: .8,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    ) : undefined;
    if (link && entry) {
      const colors: number[] = [];
      const tint = new THREE.Color(connectionColors[entry.kind]);
      for (let index = 0; index <= segments; index += 1) {
        const strength = Math.pow(index / segments, 1.4);
        colors.push(tint.r * strength, tint.g * strength, tint.b * strength);
      }
      link.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      link.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), bookOrbitRadii[bookOrbitRadii.length - 1] + 2);
      orbits.add(link);
    }

    const edition: Edition = {
      book, entry, mesh, position: mesh.position.clone(), orbit, link,
      opacity: entry && !reduced ? 0 : 1, light: 0, present: true, disposed: false,
    };
    const url = mapCover(book);
    if (url) coverLoader.load(url, (texture) => {
      if (edition.disposed) { texture.dispose(); return; }
      const image = texture.image as HTMLImageElement;
      if (image.width < 4 || image.height < 4) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      front.map?.dispose();
      front.map = texture;
      front.needsUpdate = true;
      // Keep the artwork's own proportions, including wide paperback covers.
      const aspect = image.width / image.height;
      const maxWidth = size * .94;
      mesh.scale.x = Math.min(size * aspect, maxWidth);
      mesh.scale.y = mesh.scale.x / aspect;
      invalidate();
    }, undefined, () => { /* The printed jacket stays if the cover fails. */ });
    return edition;
  }

  function removeEdition(edition: Edition) {
    edition.disposed = true;
    edition.mesh.removeFromParent();
    for (const material of new Set(edition.mesh.material)) {
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    }
    edition.link?.removeFromParent();
    edition.link?.geometry.dispose();
    edition.link?.material.dispose();
  }

  function setBooks(book: MapBook, key: string, positions: Position[], smallScreen: boolean) {
    mobile = smallScreen;
    target.x = aimX();
    buildGuides();
    if (rootKey !== key) {
      rootKey = key;
      elapsed = 0;
      for (const edition of editions.values()) removeEdition(edition);
      editions.clear();
    }
    if (!main || main.book.title !== book.title || main.book.author !== book.author || main.book.coverUrl !== book.coverUrl || main.book.pageCount !== book.pageCount || mapBookKey(main.book) !== mapBookKey(book)) {
      if (main) removeEdition(main);
      main = makeEdition(book);
    }
    main.book = book;
    for (const edition of editions.values()) edition.present = false;
    for (const orbit of positions) {
      const { entry } = orbit;
      const id = mapBookKey(entry.book);
      let edition = editions.get(id);
      if (edition && edition.book.coverUrl !== entry.book.coverUrl) {
        removeEdition(edition);
        edition = undefined;
      }
      if (!edition) {
        edition = makeEdition(entry.book, orbit);
        editions.set(id, edition);
      }
      edition.orbit = orbit;
      edition.entry = entry;
      edition.book = entry.book;
      edition.present = true;
      edition.link?.material.color.set(connectionColors[entry.kind]);
    }
    resize();
  }

  function resize() {
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    renderer.setSize(width, height, false);
    const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const radius = laneRadius(bookOrbitRadii.length - 1) + .6;
    distance = Math.max(3.9 / vertical + radius * .3, radius / (vertical * camera.aspect * .95) + radius * .3);
    invalidate();
  }

  function render(time: number) {
    frame = 0;
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, .05) : 1 / 60;
    lastFrame = time;
    if (!inView || document.hidden) { lastFrame = 0; return; }

    const ease = reduced ? 1 : 1 - Math.exp(-19 * dt);
    if (Math.abs(velocity) > .016) {
      const decay = Math.exp(-damping * dt);
      rotation += velocity * (1 - decay) / damping;
      goal = rotation;
      velocity *= decay;
    } else {
      velocity = 0;
      rotation += (goal - rotation) * ease;
    }
    zoom += (zoomGoal - zoom) * ease;
    tilt += (tiltGoal - tilt) * ease;
    const shouldOrbit = playing && !reduced && !grabbing && !hover && !active && velocity === 0 && editions.size > 0;
    playback += ((shouldOrbit ? 1 : 0) - playback) * (1 - Math.exp(-6 * dt));
    if (playback < .003) playback = 0;
    elapsed += playback * dt;

    orbits.rotation.y = rotation;
    camera.position.set(target.x, target.y + Math.sin(tilt) * distance / zoom, Math.cos(tilt) * distance / zoom);
    camera.lookAt(target);
    sky.rotation.y = rotation * .035;
    sky.rotation.x = (tilt - restTilt) * .06;
    dome.rotation.y = .45 + rotation * .03;

    let changing = shouldOrbit || playback > 0 || Boolean(velocity) || Math.abs(goal - rotation) > .001 ||
      Math.abs(zoomGoal - zoom) > .001 || Math.abs(tiltGoal - tilt) > .001;
    if (main) {
      const highlighted = mapBookKey(main.book) === (hover ?? active);
      main.light += ((highlighted ? 1 : 0) - main.light) * ease;
      const front = main.mesh.material[4] as THREE.MeshPhysicalMaterial;
      front.emissiveIntensity = main.light * .16;
      main.mesh.rotation.y = -.24 + Math.sin(elapsed * .22) * .05;
      main.mesh.rotation.x = Math.sin(elapsed * .18) * .012;
      main.mesh.position.y = rootY + Math.sin(elapsed * .32) * .07 + main.light * .06;
      main.mesh.position.z = Math.sin(elapsed * .19) * .07;
      changing ||= Math.abs((highlighted ? 1 : 0) - main.light) > .015 || playback > 0;
    }
    const sine = Math.sin(rotation);
    const cosine = Math.cos(rotation);
    for (const [id, edition] of editions) {
      const { mesh, position, orbit, link } = edition;
      if (!orbit) continue;
      const highlighted = id === hover || id === active;
      edition.opacity += ((edition.present ? 1 : 0) - edition.opacity) * ease;
      edition.light += ((highlighted ? 1 : 0) - edition.light) * ease;
      if (!edition.present && edition.opacity < .015) {
        removeEdition(edition);
        editions.delete(id);
        continue;
      }
      // Sideways sway plus a slow move in and out, so the field gains depth.
      const phase = orbit.angle + elapsed * orbit.speed + Math.sin(elapsed * .21 + orbit.angle) * .04;
      const lane = laneHeight(orbit.lane);
      const radius = laneRadius(orbit.lane) + Math.sin(elapsed * (.24 + orbit.speed * .5) + orbit.angle * 1.7) * .19;
      const bob = Math.sin(elapsed * (.34 + orbit.speed) + orbit.angle) * .1;
      destination.set(Math.cos(phase) * radius, lane + bob, Math.sin(phase) * radius);
      position.lerp(destination, ease);
      mesh.position.copy(position);
      mesh.position.x -= sine * edition.light * .16;
      mesh.position.z += cosine * edition.light * .16;
      mesh.position.y += edition.light * .07;
      const x = mesh.position.x * cosine + mesh.position.z * sine;
      const z = mesh.position.z * cosine - mesh.position.x * sine;
      facing.set(-x, 0, camera.position.z - z);
      mesh.rotation.y = Math.atan2(facing.x, facing.z) - rotation - .18 + position.x * .022;
      mesh.rotation.x = Math.sin(elapsed * .26 + orbit.angle) * .016;
      mesh.rotation.z = position.x * -.01 + Math.sin(elapsed * .3 + orbit.angle) * .012;
      for (const material of new Set(mesh.material)) {
        material.opacity = edition.opacity;
        material.transparent = edition.opacity < .98;
      }
      (mesh.material[4] as THREE.MeshPhysicalMaterial).emissiveIntensity = edition.light * .2;
      if (link) {
        const endpoints = link.geometry.getAttribute("position");
        const endX = mesh.position.x;
        const endY = mesh.position.y;
        const endZ = mesh.position.z;
        const startY = rootY - 1.28;
        const lift = .18 + Math.hypot(endX, endZ) * .045;
        for (let index = 0; index <= segments; index += 1) {
          const t = index / segments;
          endpoints.setXYZ(index,
            t * t * endX,
            startY + (endY - startY) * t + Math.sin(t * Math.PI) * lift,
            t * t * endZ);
        }
        endpoints.needsUpdate = true;
        link.material.opacity = edition.opacity * (highlighted ? .95 : hover ? .3 : .56);
      }
      changing ||= position.distanceToSquared(destination) > .0001 || Math.abs((edition.present ? 1 : 0) - edition.opacity) > .015 ||
        Math.abs((highlighted ? 1 : 0) - edition.light) > .015;
    }
    renderer.render(scene, camera);
    if (changing) invalidate();
    else lastFrame = 0;
  }

  function pick(clientX: number, clientY: number, includeLines: boolean) {
    const rect = stage.getBoundingClientRect();
    pointer.set((clientX - rect.left) / width * 2 - 1, -(clientY - rect.top) / height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const visible = [...editions.values()].filter((edition) => edition.present && edition.opacity > .25);
    if (main) visible.push(main);
    const mesh = ray.intersectObjects(visible.map((edition) => edition.mesh), false)[0]?.object;
    if (mesh) return visible.find((edition) => edition.mesh === mesh);
    if (!includeLines) return undefined;
    ray.params.Line = { threshold: distance / zoom * .0019 };
    const link = ray.intersectObjects(visible.flatMap((edition) => edition.link ? [edition.link] : []), false)[0]?.object;
    if (link) return visible.find((edition) => edition.link === link);
  }

  function bounds(id: string) {
    const edition = main && mapBookKey(main.book) === id ? main : editions.get(id);
    if (!edition) return undefined;
    const rect = stage.getBoundingClientRect();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) {
      point.set(x, y, z).applyMatrix4(edition.mesh.matrixWorld).project(camera);
      const screenX = rect.left + (point.x + 1) * width / 2;
      const screenY = rect.top + (1 - point.y) * height / 2;
      left = Math.min(left, screenX);
      right = Math.max(right, screenX);
      top = Math.min(top, screenY);
      bottom = Math.max(bottom, screenY);
    }
    return new DOMRect(left, top, right - left, bottom - top);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) invalidate();
  });
  intersectionObserver.observe(stage);
  document.addEventListener("visibilitychange", invalidate);

  return {
    setBooks, pick, bounds,
    setReduced(value: boolean) { reduced = value; if (value) { velocity = 0; playback = 0; } invalidate(); },
    setPlaying(value: boolean) { playing = value; invalidate(); },
    setTint(color: string) {
      bloom.material.color.set(color);
      rim.color.set(0xffd9ad).lerp(new THREE.Color(color), .5);
      invalidate();
    },
    highlight(focus?: string, selection?: string) { hover = focus; active = selection; invalidate(); },
    grab() { grabbing = true; playback = 0; goal = rotation; velocity = 0; },
    drag(radians: number, elevation: number) {
      rotation = (rotation + radians) % tau;
      goal = rotation;
      tiltGoal = tilt = clamp(tilt + elevation, .06, .6);
      invalidate();
    },
    release(speed: number) { grabbing = false; velocity = reduced ? 0 : clamp(speed, -7.5, 7.5); invalidate(); },
    turn(radians: number, instant = false) {
      velocity = 0;
      goal += radians;
      if (instant) rotation = goal;
      invalidate();
    },
    zoom(multiplier: number) { zoomGoal = clamp(zoomGoal * multiplier, .82, 2); invalidate(); },
    tilt(amount: number) { tiltGoal = clamp(tiltGoal + amount, .06, .6); invalidate(); },
    reset() {
      rotation %= tau;
      goal = Math.round(rotation / tau) * tau;
      velocity = 0;
      zoomGoal = mobile ? 1.02 : 1.32;
      tiltGoal = restTilt;
      invalidate();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", invalidate);
      for (const edition of editions.values()) removeEdition(edition);
      if (main) removeEdition(main);
      geometry.dispose();
      guideMaterial.dispose();
      guides.children.forEach((ring) => (ring as THREE.Line).geometry.dispose());
      for (const object of skyObjects) {
        if (object instanceof THREE.Points) object.geometry.dispose();
        const material = object.material as THREE.Material & { map?: THREE.Texture | null };
        material.map?.dispose();
        material.dispose();
      }
      starDot.dispose();
      dome.geometry.dispose();
      dome.material.map?.dispose();
      dome.material.dispose();
      skyTexture.dispose();
      cloudTexture.dispose();
      galaxyTexture.dispose();
      bloom.material.dispose();
      pageTexture.dispose();
      glowTexture.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

export type BookConstellation = ReturnType<typeof createBookConstellation>;
