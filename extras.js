// طباعة الخريطة والرسائل الدورية
$("print").onclick = () => {
  const active = datasets.find((d) => d.id === activeId);
  const title = prompt(tr("mapTitle", "عنوان الخريطة"), active?.title || "Gaza GeoPortal");
  if (title === null) return;
  $("printTitle").textContent = title;
  $("printNote").textContent = `${active ? `${tr("source", "المصدر")}: ${active.source} | ` : ""}Gaza GeoPortal | ${new Date().toISOString().slice(0, 10)}`;
  document.body.classList.add("printing");
  map.invalidateSize();
  if (studyArea) map.fitBounds(studyArea.getBounds(), { animate: false });
  setTimeout(() => window.print(), 1800); // مهلة لتحميل صور الخريطة
};
window.onafterprint = () => { document.body.classList.remove("printing"); map.invalidateSize(); };

// [عربي، إنجليزي]. المساحات والسكان: الجهاز المركزي للإحصاء الفلسطيني، تعداد 2017
const TIPS = [
  ["هل تعلم؟ مساحة قطاع غزة 365 كم²، وسكانه 1,899,291 نسمة (2017).", "Gaza Strip: 365 km², 1,899,291 people (2017)."],
  ["سبحان الله وبحمده، سبحان الله العظيم.", "SubhanAllahi wa bihamdih, SubhanAllahil-Azim."],
  ["هل تعلم؟ خانيونس أكبر محافظات القطاع مساحةً: 109.7 كم².", "Khan Younis is the largest governorate by area: 109.7 km²."],
  ["عندك طبقة مفيدة؟ شاركها معنا لتكبر المنصة وينتفع الجميع.", "Have a useful layer? Share it and help the platform grow."],
  ["محافظة غزة أكثر المحافظات سكاناً: 652,597 نسمة (2017)، ومساحتها 74.6 كم².", "Gaza governorate is the most populous: 652,597 (2017), 74.6 km²."],
  ["اللهم صلِّ وسلِّم على نبينا محمد.", "O Allah, send blessings and peace upon our Prophet Muhammad."],
  ["شمال غزة 60.9 كم²، دير البلح 56.7 كم²، رفح 63.1 كم².", "North Gaza 60.9 km², Deir al-Balah 56.7 km², Rafah 63.1 km²."],
  ["لا حول ولا قوة إلا بالله.", "There is no power nor strength except with Allah."],
  ["أستغفر الله العظيم وأتوب إليه.", "I seek forgiveness from Allah and repent to Him."],
];
let tipIndex = 0, tipTimer;
function showTip() {
  if (!document.hidden && !document.body.classList.contains("printing")) {
    $("tipText").textContent = TIPS[tipIndex++ % TIPS.length][lang === "en" ? 1 : 0];
    $("tip").hidden = false;
    setTimeout(() => ($("tip").hidden = true), 9000);
  }
  tipTimer = setTimeout(showTip, 45000);
}
$("tipClose").onclick = () => { $("tip").hidden = true; clearTimeout(tipTimer); };
tipTimer = setTimeout(showTip, 6000);
