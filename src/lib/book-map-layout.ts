import { kinds, mapBookKey, type Connection, type Kind } from "./book-map";

const order = Object.keys(kinds) as Kind[];

export function visibleConnections(all: Connection[], enabled: Kind | "all", expanded: Kind[], limit: number) {
  const buckets = order.map((kind) => all.filter((entry) => entry.kind === kind && (enabled === "all" || entry.kind === enabled)));
  const visible: Connection[] = [];
  const maximum = limit + (expanded.length ? Math.min(6, expanded.length * 3) : 0);
  for (let round = 0; visible.length < maximum; round += 1) {
    const matching = buckets.flatMap((items) => {
      const entry = items[round];
      return entry ? [entry] : [];
    });
    if (!matching.length) break;
    visible.push(...matching.slice(0, maximum - visible.length));
  }
  return visible;
}

export const connectionColors: Record<Kind, string> = {
  author: "#bba0da", authorPopular: "#d48ebc", series: "#e2bc78",
  genre: "#d98277", theme: "#83bd99", style: "#85b9b6",
  popular: "#d79f74", shelf: "#9aba77", personal: "#a3a9e2",
  similar: "#82b6db", catalogue: "#a9a7ab",
};

export const bookOrbitRadii = [2.49, 3.52, 4.56, 5.56, 6.56];

export function bookMapPositions(connections: Connection[], visible: Connection[]) {
  // Reserve the same slots when switching filters. Group-only extras can reuse slots
  // vacated by other groups, keeping each remaining book in its current orbit.
  const standard = visibleConnections(connections, "all", [], 24);
  const positions = new Map(standard.map((entry, index) => [mapBookKey(entry.book), index]));
  const occupied = new Set(visible.map((entry) => positions.get(mapBookKey(entry.book))));
  let available = 0;
  return visible.map((entry) => {
    const id = mapBookKey(entry.book);
    const existing = positions.get(id);
    while (occupied.has(available)) available++;
    const slot = existing ?? available++;
    const lane = slot % bookOrbitRadii.length;
    const index = Math.floor(slot / bookOrbitRadii.length);
    const angle = index * Math.PI * (3 - Math.sqrt(5)) + lane * 1.51 + .84;
    const speed = .113 * Math.pow(bookOrbitRadii[0] / bookOrbitRadii[lane], 1.28);
    return { entry, lane, angle, speed };
  });
}
