import { kinds, mapBookKey, type Connection, type Kind } from "./book-map";

const order = Object.keys(kinds) as Kind[];

export function visibleConnections(all: Connection[], enabled: Kind | "all", expanded: Kind[], limit: number) {
  const buckets = order.map((kind) => all.filter((entry) => entry.kind === kind && (enabled === "all" || entry.kind === enabled)));
  const visible: Connection[] = [];
  const maximum = limit + (expanded.length ? Math.min(6, expanded.length * 3) : 0);
  for (let round = 0; visible.length < maximum; round += 1) {
    const matching = buckets.flatMap((items) => {
      const entry = items[round];
      return entry && (enabled !== "all" || round < 3 || expanded.includes(entry.kind)) ? [entry] : [];
    });
    if (!matching.length) break;
    visible.push(...matching.slice(0, maximum - visible.length));
  }
  return visible;
}

export function bookMapLayout(items: Connection[], mobile: boolean) {
  const width = mobile ? 470 : 1100;
  const height = mobile ? 550 : 560;
  const cover = mobile ? 58 : 74;
  const main = mobile ? 104 : 134;
  const cx = width / 2;
  const cy = height / 2;
  const boxes = [{ x: cx, y: cy, w: main + 22, h: main * 1.5 + 24 }];
  const nodes: { entry: Connection; id: string; x: number; y: number }[] = [];
  const groups = order.map((kind) => items.filter((entry) => entry.kind === kind)).filter((group) => group.length);
  const w = cover + 15;
  const h = cover * 1.5 + 15;
  let offset = 0;
  for (const group of groups) {
    const angle = -Math.PI / 2 + (offset + (group.length - 1) / 2) / items.length * Math.PI * 2;
    offset += group.length;
    group.forEach((entry, i) => {
      const theta = angle + (i - (group.length - 1) / 2) * Math.min(.42, 5 / items.length);
      const rx = mobile ? 149 : 275;
      const ry = mobile ? 166 : 170;
      const ideal = { x: cx + Math.cos(theta) * rx, y: cy + Math.sin(theta) * ry };
      let nearest: { x: number; y: number } | undefined;
      let cost = Infinity;
      // A small deterministic lattice resolves collisions without a running force simulation.
      for (let y = h / 2 + 13; y <= height - h / 2 - 13; y += 11) {
        for (let x = w / 2 + 13; x <= width - w / 2 - 13; x += 11) {
          const distance = (x - ideal.x) ** 2 + (y - ideal.y) ** 2;
          if (distance >= cost || boxes.some((box) => Math.abs(x - box.x) < (box.w + w) / 2 && Math.abs(y - box.y) < (box.h + h) / 2)) continue;
          nearest = { x, y };
          cost = distance;
        }
      }
      if (!nearest) return;
      boxes.push({ ...nearest, w, h });
      nodes.push({ ...nearest, entry, id: mapBookKey(entry.book) });
    });
  }
  return { width, height, cx, cy, cover, main, nodes };
}
