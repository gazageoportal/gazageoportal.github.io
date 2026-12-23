const $ = (id) => document.getElementById(id);
const PROVINCES = { all: "كل القطاع", NGZ: "شمال غزة", GZA: "غزة", DYB: "دير البلح", KYN: "خانيونس", RFH: "رفح" };

const map = L.map("map", { zoomControl: false }).setView([31.42, 34.38], 11);
L.control.zoom({ position: "topright" }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);
const esri = (name) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${name}/MapServer/tile/{z}/{y}/{x}`, { attribution: "Tiles &copy; Esri", maxNativeZoom: name.startsWith("Canvas") ? 16 : 18, maxZoom: 19 });
const bases = {
  "خريطة الشوارع": L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors" }).addTo(map),
  "صور فضائية (Esri)": esri("World_Imagery"),
  "رمادي فاتح (Esri)": esri("Canvas/World_Light_Gray_Base"),
};
L.control.layers(bases, null, { position: "topright" }).addTo(map);

let datasets = [];
const VIEWS = { all: [[31.42, 34.38], 11], NGZ: [[31.54, 34.5], 13], GZA: [[31.5, 34.44], 12], DYB: [[31.42, 34.36], 13], KYN: [[31.34, 34.3], 12], RFH: [[31.28, 34.25], 13] };
let province = "all", activeId = null, activeLayer = null, timer;

const toast = (text, ms = 3500) => { $("toast").textContent = text; clearTimeout(timer); timer = setTimeout(() => ($("toast").textContent = ""), ms); };
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });
const button = (text, cls, onclick) => Object.assign(el("button", text, cls), { onclick });
// توحيد الحروف العربية ليعمل البحث مع الهمزات والمسافات
const norm = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/خان يونس/g, "خانيونس");

function render() {
  const q = norm($("q").value.trim());
  const items = datasets.filter((d) =>
    (province === "all" || d.province === province || d.province === "all") &&
    norm(`${d.title} ${d.category} ${PROVINCES[d.province]}`).includes(q));
  $("count").textContent = items.length ? `${tr("count", "عدد الطبقات")}: ${items.length}` : tr("none", "لا توجد نتائج. امسح البحث أو اختر «كل القطاع».");
  [...$("provinces").children].forEach((b) => (b.dataset.n = b.dataset.code === "all" ? datasets.length : datasets.filter((d) => d.province === b.dataset.code).length));
  // قسم لكل محافظة، وطبقات كل القطاع أولاً
  const codes = province === "all" ? Object.keys(PROVINCES) : [province, "all"];
  $("list").replaceChildren(...codes.map((code) => {
    const group = items.filter((d) => d.province === code);
    if (!group.length && q) return "";
    const box = el("details"); box.open = true;
    const head = el("summary", tr(code, PROVINCES[code]), "i-pin");
    head.append(el("b", String(group.length)));
    const grid = el("div", "", "grid");
    grid.append(...group.map(card));
    if (!group.length) grid.append(el("p", tr("empty", "لا توجد طبقات بعد"), "meta"));
    box.append(head, grid);
    return box;
  }));
}

function card(d) {
  const item = el("article", "", d.id === activeId ? "on" : "");
  const row = el("div", "", "row");
  if (d.file) row.append(button(d.id === activeId ? tr("hide", "إخفاء") : tr("show", "عرض"), "btn i-eye", () => toggle(d)), formats(d));
  if (d.raw) row.append(button(d.format, "btn line i-down", () => download(d, d.raw)));
  item.append(el("h3", d.title, "i-layer"), el("div", `${d.category} | ${tr("source", "المصدر")}: ${d.source} | ${d.date}`, "meta"), row);
  return item;
}

async function toggle(d) {
  if (activeLayer) map.removeLayer(activeLayer);
  activeLayer = null;
  if (activeId === d.id) { activeId = null; return render(); }
  activeId = d.id; render();
  try {
    const res = await fetch(d.file);
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (activeId !== d.id) return;
    if (!inGaza(data)) throw new Error("crs");
    if (activeLayer) map.removeLayer(activeLayer);
    const style = { color: "#0b3a6f", weight: 2, fillColor: "#0a9396", fillOpacity: 0.55 };
    activeLayer = L.geoJSON(data, {
      style,
      pointToLayer: (f, ll) => L.circleMarker(ll, { ...style, radius: 7 }),
      onEachFeature: (f, layer) => {
        const rows = Object.entries(f.properties || {}).map(([k, v]) => el("div", `${k}: ${v ?? ""}`));
        if (rows.length) { const box = el("div"); box.append(...rows); layer.bindPopup(box); }
      },
    }).addTo(map);
    map.fitBounds(activeLayer.getBounds(), { maxZoom: 15 });
  } catch (err) {
    if (activeId === d.id) { activeId = null; render(); }
    toast(err.message === "crs" ? tr("bad", "إحداثيات الطبقة ليست WGS84 (EPSG:4326) داخل غزة. أعد تصديرها من QGIS.") : tr("fail", "تعذّر تحميل الملف."));
  }
}

// تنبيه الإحداثيات عند كل تنزيل
const crsNote = () => toast(tr("crs", "تنبيه: البيانات بالإحداثيات العالمية WGS84 (EPSG:4326). إذا كان عملك على الشبكة الفلسطينية 1923 فحوّلها إلى EPSG:28191."), 10000);
function formats(d) {
  const select = el("select", "", "fmt");
  select.setAttribute("aria-label", tr("dl", "تنزيل"));
  select.append(new Option(tr("dl", "تنزيل") + "…", ""), ...["Shapefile", "GeoJSON", "KML", "CSV"].map((f) => new Option(f, f)));
  select.onchange = () => { if (select.value) exportLayer(d, select.value); select.value = ""; };
  return select;
}
async function exportLayer(d, format) {
  if (format === "GeoJSON" && !studyArea) return download(d, d.file);
  try {
    const res = await fetch(d.file);
    if (!res.ok) throw new Error();
    let geo = await res.json();
    if (geo.type === "Feature") geo = { type: "FeatureCollection", features: [geo] };
    if (studyArea) geo = clip(geo, studyArea.getBounds());
    if (!geo.features.length) return toast(tr("empty_area", "لا توجد بيانات من هذه الطبقة داخل المربع."));
    const [ext, data] = format === "GeoJSON" ? ["geojson", JSON.stringify(geo)] : format === "Shapefile" ? ["zip", await toShapefile(geo)] : format === "KML" ? ["kml", toKML(geo)] : ["csv", toCSV(geo)];
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    Object.assign(document.createElement("a"), { href: url, download: `${d.title}${studyArea ? "_area" : ""}.${ext}` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    crsNote();
  } catch { toast(tr("fail", "تعذّر تحميل الملف.")); }
}

function download(d, path) {
  if (path === d.file) crsNote();
  else toast(tr("rawCrs", "هذا هو الملف الأصلي: تحقق من نظام إحداثياته قبل استخدامه."), 8000);
  Object.assign(document.createElement("a"), { href: path, download: `${d.title}.${path.split(".").pop()}` }).click();
}

function setProvince(code) {
  province = code;
  map.flyTo(...VIEWS[code]);
  [...$("provinces").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.code === code));
  render();
}
Object.entries(PROVINCES).forEach(([code, name]) => {
  const b = button(name, "", () => setProvince(code));
  b.dataset.t = code;
  b.dataset.code = code;
  $("provinces").append(b);
});
$("q").oninput = render;

$("aiBtn").onclick = () => ($("ai").hidden = !$("ai").hidden);
$("aiClose").onclick = () => ($("ai").hidden = true);
$("aiForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("aiInput").value.trim();
  if (!text) return;
  const t = norm(text).replace(/قطاع غزه/g, "");
  const code = ["NGZ", "DYB", "KYN", "RFH", "GZA"].find((c) => t.includes(norm(PROVINCES[c])) || t.includes(EN[c].toLowerCase()));
  const words = t.split(/\s+/).map((w) => w.replace(/^(ال|بال|وال)/, "")).filter((w) => w.length > 2);
  const hit = datasets.find((d) => (!code || d.province === code || d.province === "all") && words.some((w) => norm(`${d.title} ${d.category}`).includes(w)));
  $("msgs").append(el("p", text, "me"), el("p", hit ? tr("found", "عرضت على الخريطة: ") + hit.title : tr("nomatch", "لا توجد طبقة مطابقة.")));
  if (hit?.file) { $("q").value = ""; setProvince(code || "all"); if (activeId !== hit.id) toggle(hit); }
  $("msgs").scrollTop = $("msgs").scrollHeight;
  e.target.reset();
};

// أدوات الخريطة
$("full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $("mapWrap").requestFullscreen?.());
$("home").onclick = () => setProvince("all");
$("sat").onclick = () => {
  const [streets, imagery] = Object.values(bases);
  const on = !map.hasLayer(imagery);
  map.removeLayer(on ? streets : imagery).addLayer(on ? imagery : streets);
  $("sat").setAttribute("aria-pressed", on);
};
new ResizeObserver(() => map.invalidateSize()).observe($("mapWrap"));
const showCoords = (p = map.getCenter()) => ($("coords").textContent = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} | Z ${map.getZoom()}`);
map.on("mousemove", (e) => showCoords(e.latlng)).on("moveend", () => showCoords());
showCoords();

// منطقة الدراسة: نقرتان على زاويتين متقابلتين، والتنزيل بعدها يقص البيانات على المربع
let studyArea = null, corner = null, drawing = false;
$("area").onclick = () => {
  const off = drawing || studyArea;
  handles.clearLayers(); studyArea?.remove(); studyArea = corner = null; drawing = !off;
  if (drawing && measuring) $("measure").click();
  $("area").setAttribute("aria-pressed", drawing);
  toast(drawing ? tr("draw", "انقر زاوية المربع ثم الزاوية المقابلة") : tr("cleared", "أُلغي المربع"));
};
map.on("click", (e) => {
  if (!drawing) return;
  if (!corner) return (corner = e.latlng);
  studyArea = L.rectangle([corner, e.latlng], { color: "#d9a52b", weight: 3, fill: false, interactive: false }).addTo(map);
  drawing = false; corner = null;
  editBox();
  toast(tr("ready", "اسحب الزوايا للتعديل، ثم اختر الصيغة من «تنزيل»."));
});
function clip(geo, b) {
  const box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  const inside = ([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];
  const features = [];
  turf.flattenEach(geo, (f) => {
    if (!f.geometry) return;
    if (f.geometry.type === "Point") { if (inside(f.geometry.coordinates)) features.push(f); return; }
    const out = turf.bboxClip(f, box);
    // إزالة الأجزاء الفارغة الناتجة عن القص
    const c = out.geometry.coordinates;
    const kept = out.geometry.type === "MultiLineString" ? c.filter((l) => l.length > 1) : out.geometry.type === "MultiPolygon" ? c.filter((p) => p[0]?.length > 3) : out.geometry.type === "Polygon" ? c.filter((r) => r.length > 3) : c.length > 1 ? c : [];
    if (kept.length) features.push({ ...out, geometry: { type: out.geometry.type, coordinates: kept } });
  });
  return { type: "FeatureCollection", features };
}

// موقعي (يُعرض على جهازك فقط)
let me;
$("locate").onclick = () => map.locate({ setView: true, maxZoom: 16 });
map.on("locationfound", (e) => { me?.remove(); me = L.circleMarker(e.latlng, { radius: 8, color: "#d9a52b" }).addTo(map); });
map.on("locationerror", () => toast(tr("noloc", "تعذّر تحديد موقعك.")));

// قياس المسافة: انقر نقاطاً متتالية، واضغط الزر مجدداً للمسح
const ruler = L.polyline([], { color: "#d9a52b", weight: 4 }).addTo(map);
let measuring = false;
$("measure").onclick = () => { if (drawing) $("area").click(); measuring = !measuring; ruler.setLatLngs([]).unbindTooltip(); $("measure").setAttribute("aria-pressed", measuring); };
map.on("click", (e) => {
  if (!measuring) return;
  ruler.addLatLng(e.latlng);
  const pts = ruler.getLatLngs();
  const m = pts.slice(1).reduce((sum, p, i) => sum + map.distance(pts[i], p), 0);
  ruler.unbindTooltip().bindTooltip(m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`, { permanent: true }).openTooltip(e.latlng);
});

$("share").onclick = () => {
  const c = map.getCenter();
  const url = `${location.origin}${location.pathname}#${map.getZoom()}/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}`;
  navigator.clipboard.writeText(url).then(() => toast(tr("copied", "نُسخ الرابط")), () => toast(url));
};

setProvince("all");
const [z, lat, lng] = location.hash.slice(1).split("/").map(Number);
if ([z, lat, lng].every(Number.isFinite)) map.setView([lat, lng], z);
initPrefs(render);
fetch("data/catalog.json", { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rows) => { datasets = rows; render(); })
  .catch(() => toast("تعذّر تحميل الكتالوج. افتح الموقع من رابط الاستضافة، لا من الملف مباشرة."));
