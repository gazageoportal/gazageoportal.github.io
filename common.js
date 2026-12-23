// اللغة والوضع الليلي وفحص الإحداثيات (مشترك بين الصفحتين)
const EN = {
 crs:"Note: data is in WGS84 (EPSG:4326). If you work on the Palestine 1923 Grid, reproject it to EPSG:28191.", rawCrs:"This is the original file: check its coordinate system before use.",
 before:"Before", after:"After", cmpNote:"Dates are archive release dates, not capture dates", nocmp:"Could not load the imagery archive.",
 contribute:"Share a layer", support:"Support", mapTitle:"Map title",
 draw:"Click one corner, then the opposite corner", cleared:"Selection cleared", ready:"Drag the corners to adjust, then pick a format from Download.", empty_area:"No data from this layer inside the box.",
 wa:"Contact me",
 empty:"No layers yet", who:"Administrators only. Visitors view and download from the map without an account.",
 ai:"Assistant", manage:"Manage layers", search:"Search: hospitals, schools, Rafah…", locate:"My location", measure:"Measure distance", share:"Share view",
 all:"All Gaza", NGZ:"North Gaza", GZA:"Gaza", DYB:"Deir al-Balah", KYN:"Khan Younis", RFH:"Rafah",
 count:"Layers", none:"No results. Clear the search or choose All Gaza.", show:"Show on map", hide:"Hide", dl:"Download", source:"Source",
 bad:"This layer is not in WGS84 (EPSG:4326) coordinates for Gaza. Re-export it from QGIS.", fail:"Could not load the file.", copied:"Link copied", noloc:"Location unavailable",
 ask:"Ask, e.g. hospitals in Khan Younis", send:"Send", found:"Shown on the map: ", nomatch:"No matching layer.",
 admin:"Layer management", back:"Back to map", login:"Sign in", repo:"Repository (user/repo)", token:"GitHub token", logout:"Sign out", title:"Layer name", category:"Category", province:"Governorate",
 file:"Any GIS file under 20 MB", safe:"I checked the data: no personal names or locations that could endanger anyone", publish:"Publish layer", del:"Delete", confirm:"Confirm delete",
 busy:"Publishing…", done:"Published. It appears on the site in about a minute.", denied:"This token has no write access to the repository."
};
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let lang = store.get("lang") || "ar";
const tr = (key, ar) => (lang === "en" ? EN[key] : ar);
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-t]").forEach((n) => {
    const target = n.tagName === "INPUT" ? "placeholder" : "textContent";
    n.dataset.ar ??= n[target];
    n[target] = tr(n.dataset.t, n.dataset.ar);
  });
  document.getElementById("langBtn").textContent = lang === "ar" ? "English" : "العربية";
}
function initPrefs(after = () => {}) {
  const theme = store.get("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  document.getElementById("themeBtn").onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set("theme", next);
  };
  document.getElementById("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; store.set("lang", lang); applyLang(); after(); };
  applyLang();
}
// يرجع true فقط إذا وقعت كل النقاط داخل نطاق قطاع غزة
function inGaza(geo) {
  let count = 0, ok = true;
  const walk = (c) => {
    if (typeof c[0] === "number") { count++; if (!(c[0] > 34.15 && c[0] < 34.65 && c[1] > 31.15 && c[1] < 31.65)) ok = false; }
    else c.forEach(walk);
  };
  const geom = (g) => g && (g.geometries ? g.geometries.forEach(geom) : walk(g.coordinates));
  (geo.features || []).forEach((f) => geom(f.geometry));
  return ok && count > 0;
}
