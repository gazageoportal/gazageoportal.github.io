// تصدير GeoJSON إلى Shapefile (بترميز UTF-8) وKML وCSV
const enc = new TextEncoder();
function cut(text, max) { // يقص حسب البايتات دون كسر حرف عربي
  let out = "", n = 0;
  for (const ch of String(text)) { n += enc.encode(ch).length; if (n > max) break; out += ch; }
  return out;
}
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const orient = (ring, clockwise) => (area(ring) < 0 === clockwise ? ring : [...ring].reverse());
function partsOf(g) {
  const c = g.coordinates;
  if (g.type === "Point") return ["point", [[c]]];
  if (g.type === "MultiPoint") return ["multipoint", [c]];
  if (g.type === "LineString") return ["line", [c]];
  if (g.type === "MultiLineString") return ["line", c];
  const polys = g.type === "Polygon" ? [c] : c;
  return ["polygon", polys.flatMap((p) => p.map((r, i) => orient(r, i === 0)))];
}
function shpFiles(kind, items) {
  const type = { point: 1, line: 3, polygon: 5, multipoint: 8 }[kind];
  const records = items.map(({ parts }) => {
    const pts = parts.flat(), np = kind === "line" || kind === "polygon" ? parts.length : 0;
    const size = type === 1 ? 20 : type === 8 ? 40 + pts.length * 16 : 44 + np * 4 + pts.length * 16;
    const v = new DataView(new ArrayBuffer(size));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const box = [xs.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b)), ys.reduce((a, b) => Math.max(a, b))];
    v.setInt32(0, type, true);
    let o = 4;
    if (type !== 1) {
      box.forEach((n) => { v.setFloat64(o, n, true); o += 8; });
      if (np) { v.setInt32(o, np, true); o += 4; }
      v.setInt32(o, pts.length, true); o += 4;
      let start = 0;
      if (np) parts.forEach((p) => { v.setInt32(o, start, true); o += 4; start += p.length; });
    }
    pts.forEach((p) => { v.setFloat64(o, p[0], true); v.setFloat64(o + 8, p[1], true); o += 16; });
    return { v, box };
  });
  const total = records.reduce((b, r) => [Math.min(b[0], r.box[0]), Math.min(b[1], r.box[1]), Math.max(b[2], r.box[2]), Math.max(b[3], r.box[3])], records[0].box);
  const file = (length) => {
    const v = new DataView(new ArrayBuffer(length));
    v.setInt32(0, 9994); v.setInt32(24, length / 2); v.setInt32(28, 1000, true); v.setInt32(32, type, true);
    total.forEach((n, i) => v.setFloat64(36 + i * 8, n, true));
    return v;
  };
  const shpV = file(100 + records.reduce((s, r) => s + 8 + r.v.byteLength, 0)), shxV = file(100 + records.length * 8);
  let o = 100;
  records.forEach((r, i) => {
    const len = r.v.byteLength / 2;
    shxV.setInt32(100 + i * 8, o / 2); shxV.setInt32(104 + i * 8, len);
    shpV.setInt32(o, i + 1); shpV.setInt32(o + 4, len);
    new Uint8Array(shpV.buffer).set(new Uint8Array(r.v.buffer), o + 8);
    o += 8 + r.v.byteLength;
  });
  return { shp: shpV.buffer, shx: shxV.buffer };
}
const text = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
function dbf(rows) {
  let keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 120);
  if (!keys.length) keys = ["id"];
  const used = new Set();
  const fields = keys.map((key) => {
    let name = cut(key, 10);
    for (let i = 1; used.has(name.toLowerCase()); i++) name = cut(key, 10 - String(i).length) + i;
    used.add(name.toLowerCase());
    const len = rows.reduce((m, r) => Math.max(m, enc.encode(cut(text(r[key]), 254)).length), 1);
    return { key, name, len };
  });
  const head = 33 + fields.length * 32, size = 1 + fields.reduce((s, f) => s + f.len, 0);
  const bytes = new Uint8Array(head + size * rows.length + 1).fill(32);
  bytes.fill(0, 0, head);
  const v = new DataView(bytes.buffer);
  bytes[0] = 3; v.setUint32(4, rows.length, true); v.setUint16(8, head, true); v.setUint16(10, size, true);
  fields.forEach((f, i) => { const at = 32 + i * 32; bytes.set(enc.encode(f.name), at); bytes[at + 11] = 67; bytes[at + 16] = f.len; });
  bytes[head - 1] = 13;
  rows.forEach((r, i) => {
    let at = head + i * size + 1;
    fields.forEach((f) => { bytes.set(enc.encode(cut(text(r[f.key]), f.len)), at); at += f.len; });
  });
  bytes[bytes.length - 1] = 26;
  return bytes;
}
const PRJ = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]]';
async function toShapefile(geo) {
  const zip = new JSZip(), groups = {};
  geo.features.filter((f) => f.geometry?.coordinates?.length).forEach((f) => {
    const [kind, parts] = partsOf(f.geometry);
    (groups[kind] ||= []).push({ parts, props: f.properties || {} });
  });
  Object.entries(groups).forEach(([kind, items]) => {
    const { shp, shx } = shpFiles(kind, items);
    zip.file(`${kind}.shp`, shp).file(`${kind}.shx`, shx).file(`${kind}.dbf`, dbf(items.map((i) => i.props))).file(`${kind}.prj`, PRJ).file(`${kind}.cpg`, "UTF-8");
  });
  return zip.generateAsync({ type: "blob" });
}
const xml = (s) => text(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function kmlGeom(g) {
  const list = (c) => `<coordinates>${c.map((p) => p.slice(0, 2).join(",")).join(" ")}</coordinates>`;
  const poly = (rings) => `<Polygon>${rings.map((r, i) => { const t = i ? "innerBoundaryIs" : "outerBoundaryIs"; return `<${t}><LinearRing>${list(r)}</LinearRing></${t}>`; }).join("")}</Polygon>`;
  const one = { Point: (c) => `<Point>${list([c])}</Point>`, LineString: (c) => `<LineString>${list(c)}</LineString>`, Polygon: poly };
  const base = g.type.replace("Multi", "");
  return g.type === base ? one[base](g.coordinates) : `<MultiGeometry>${g.coordinates.map(one[base]).join("")}</MultiGeometry>`;
}
const toKML = (geo) => `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${geo.features.filter((f) => f.geometry?.coordinates).map((f) =>
  `<Placemark><ExtendedData>${Object.entries(f.properties || {}).map(([k, v]) => `<Data name="${xml(k)}"><value>${xml(v)}</value></Data>`).join("")}</ExtendedData>${kmlGeom(f.geometry)}</Placemark>`).join("")}</Document></kml>`;
function toCSV(geo) {
  const keys = [...new Set(geo.features.flatMap((f) => Object.keys(f.properties || {})))];
  const cell = (v) => `"${text(v).replace(/"/g, '""')}"`;
  const rows = geo.features.map((f) => {
    const p = f.geometry?.type === "Point" ? f.geometry.coordinates : ["", ""];
    return [...keys.map((k) => f.properties?.[k]), p[0], p[1], JSON.stringify(f.geometry)].map(cell).join(",");
  });
  return "\ufeff" + [[...keys, "lon", "lat", "geometry"].map(cell).join(","), ...rows].join("\r\n");
}
