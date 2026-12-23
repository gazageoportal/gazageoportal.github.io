// زوايا المربع القابلة للسحب
const handles = L.layerGroup().addTo(map);
function editBox() {
  handles.clearLayers();
  const mark = (at, cls) => L.marker(at, { draggable: true, icon: L.divIcon({ className: cls, iconSize: [18, 18] }) }).addTo(handles);
  const corners = (b) => [b.getNorthWest(), b.getNorthEast(), b.getSouthEast(), b.getSouthWest()];
  const list = corners(studyArea.getBounds()).map((p) => mark(p, "handle"));
  const center = mark(studyArea.getBounds().getCenter(), "handle move");
  const sync = (skip) => {
    corners(studyArea.getBounds()).forEach((p, i) => list[i] !== skip && list[i].setLatLng(p));
    if (center !== skip) center.setLatLng(studyArea.getBounds().getCenter());
  };
  list.forEach((m, i) => {
    let fixed;
    m.on("dragstart", () => (fixed = corners(studyArea.getBounds())[(i + 2) % 4]));
    m.on("drag", () => { studyArea.setBounds(L.latLngBounds(fixed, m.getLatLng())); sync(m); });
    m.on("dragend", () => sync());
  });
  center.on("drag", () => {
    const b = studyArea.getBounds(), old = b.getCenter(), now = center.getLatLng();
    const shift = (p) => [p.lat + now.lat - old.lat, p.lng + now.lng - old.lng];
    studyArea.setBounds([shift(b.getSouthWest()), shift(b.getNorthEast())]);
    sync(center);
  });
}

// مقارنة قبل / بعد من أرشيف Esri Wayback
const WAYBACK = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
map.createPane("before").style.zIndex = 250;
map.createPane("after").style.zIndex = 251;
let releases, layers = [];

function clipPanes() {
  if ($("cmp").hidden) return;
  const size = map.getSize(), x = (size.x * $("swipe").value) / 100;
  const nw = map.containerPointToLayerPoint([0, 0]), se = map.containerPointToLayerPoint(size), mid = nw.x + x;
  const rect = (l, r) => `polygon(${l}px ${nw.y}px, ${r}px ${nw.y}px, ${r}px ${se.y}px, ${l}px ${se.y}px)`;
  map.getPane("before").style.clipPath = rect(nw.x, mid);
  map.getPane("after").style.clipPath = rect(mid, se.x);
  $("divider").style.left = `${x}px`;
}
function drawCompare() {
  layers.forEach((l) => l.remove());
  layers = [["before", $("dateA")], ["after", $("dateB")]].map(([pane, select]) =>
    L.tileLayer(releases[select.value].url, { pane, maxNativeZoom: 18, maxZoom: 19, attribution: "Esri World Imagery Wayback" }).addTo(map));
  clipPanes();
}
function closeCompare() {
  layers.forEach((l) => l.remove()); layers = [];
  $("cmp").hidden = $("divider").hidden = true;
  $("compare").setAttribute("aria-pressed", false);
}
$("compare").onclick = async () => {
  if (!$("cmp").hidden) return closeCompare();
  try {
    if (!releases) {
      const res = await fetch(WAYBACK);
      if (!res.ok) throw new Error();
      releases = Object.values(await res.json()).map((r) => ({
        date: /\d{4}-\d{2}-\d{2}/.exec(r.itemTitle)?.[0],
        url: r.itemURL.replace("{level}", "{z}").replace("{row}", "{y}").replace("{col}", "{x}"),
      })).filter((r) => r.date).sort((a, b) => a.date.localeCompare(b.date));
      for (const select of [$("dateA"), $("dateB")]) {
        select.replaceChildren(...releases.map((r, i) => new Option(r.date, i)));
        select.onchange = drawCompare;
      }
      // الافتراضي: آخر إصدار قبل 7 أكتوبر 2023، وأحدث إصدار
      $("dateA").value = Math.max(0, releases.findLastIndex((r) => r.date < "2023-10-07"));
      $("dateB").value = releases.length - 1;
    }
    $("cmp").hidden = $("divider").hidden = false;
    $("compare").setAttribute("aria-pressed", true);
    drawCompare();
  } catch { releases = null; toast(tr("nocmp", "تعذّر تحميل أرشيف الصور. تحقق من الإنترنت.")); }
};
$("swipe").oninput = clipPanes;
map.on("move zoom viewreset resize", clipPanes);
