// يحوّل الملف المختار إلى GeoJSON داخل المتصفح
async function toGeo(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "geojson" || ext === "json") return JSON.parse(await file.text());
  if (ext === "zip") { // Shapefile: يقرأ ملف prj ويحوّل الإحداثيات إلى WGS84
    const out = await shp(await file.arrayBuffer());
    return Array.isArray(out) ? { type: "FeatureCollection", features: out.flatMap((c) => c.features) } : out;
  }
  if (ext === "kml" || ext === "gpx") {
    const xml = new DOMParser().parseFromString(await file.text(), "text/xml");
    return toGeoJSON[ext](xml);
  }
  if (ext === "csv") {
    const { data, meta } = Papa.parse(await file.text(), { header: true, skipEmptyLines: true });
    const pick = (names) => meta.fields.find((f) => names.includes(f.trim().toLowerCase()));
    const x = pick(["lon", "lng", "long", "longitude", "x"]), y = pick(["lat", "latitude", "y"]);
    if (!x || !y) throw new Error("CSV: lat / lon");
    return { type: "FeatureCollection", features: data.filter((r) => r[x]?.trim() && r[y]?.trim()).map((r) => ({
      type: "Feature", properties: r, geometry: { type: "Point", coordinates: [Number(r[x]), Number(r[y])] } })) };
  }
  throw new Error("GeoJSON, Shapefile ZIP, KML, GPX, CSV");
}
