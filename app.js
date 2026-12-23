const $ = s => document.querySelector(s);
const st = { region: "all", q: "", topic: null, group: null, psy: false, fresh: false, sav: false, sort: "date" };
let items = [], saved = {}, last = 0;
try { saved = JSON.parse(localStorage.getItem("mld-saved") || "{}"); last = +localStorage.getItem("mld-last") || 0; } catch (e) {}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmtMonth = d => new Date(d).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

function tally(key) {
  const m = {};
  items.forEach(i => (Array.isArray(i[key]) ? i[key] : [i[key]]).forEach(v => { if (v) m[v] = (m[v] || 0) + 1; }));
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
function picker(el, key, field) {
  $(el).innerHTML = tally(field).map(([v, n]) => `<button data-k="${key}" data-v="${esc(v)}" class="${st[key] === v ? "on" : ""}">${esc(v)}<small>${n}</small></button>`).join("");
}
function render() {
  const q = st.q.toLowerCase();
  let r = items.filter(i =>
    (st.region === "all" || (i.region || "UK") === st.region) && (!st.topic || i.topics.includes(st.topic)) && (!st.group || i.group === st.group) &&
    (!st.psy || i.psych) && (!st.sav || saved[i.id]) && (!st.fresh || (last && Date.parse(i.added || i.date) > last)) &&
    (!q || (i.title + " " + i.summary + " " + i.source).toLowerCase().includes(q)));
  r.sort((a, b) => st.sort === "score" ? (b.score - a.score) || b.date.localeCompare(a.date) : b.date.localeCompare(a.date));
  document.querySelectorAll("#seg button").forEach(b => b.classList.toggle("on", b.dataset.r === st.region));
  $("#count").textContent = `${r.length} of ${items.length} items`;
  $("#nsav").textContent = Object.keys(saved).length;
  picker("#topics", "topic", "topics"); picker("#groups", "group", "group");
  let html = "", mo = "";
  for (const i of r.slice(0, 300)) {
    if (st.sort === "date" && fmtMonth(i.date) !== mo) { mo = fmtMonth(i.date); html += `<div class="mo">${mo}</div>`; }
    const dt = new Date(i.date), isNew = last && Date.parse(i.added || i.date) > last;
    html += `<article class="e${i.psych ? " p" : ""}"><div class="d"><b>${dt.getDate()}</b>${dt.toLocaleDateString("en-GB", { month: "short" })}</div><div>
<h2><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${esc(i.title)}</a></h2>
<p class="m">${isNew ? '<span class="n">New</span> · ' : ""}${esc(i.source)}${(i.region || "UK") === "International" ? ' · <span class="a2">International</span>' : ""}${i.topics.length ? " · " + esc(i.topics.slice(0, 3).join(", ")) : ""}${i.psych ? ' · <span class="a">Psychiatry</span>' : ""}</p>
${i.summary ? `<p class="x">${esc(i.summary)}</p>` : ""}</div>
<button class="s${saved[i.id] ? " on" : ""}" data-id="${i.id}" aria-label="${saved[i.id] ? "Remove from saved" : "Save"}">${saved[i.id] ? "★" : "☆"}</button></article>`;
  }
  $("#list").innerHTML = html || '<p class="empty">Nothing matches these filters. Clear a filter or search term.</p>';
}
function route() {
  const s = location.hash === "#sources";
  $("#band").hidden = s; $("#digest").hidden = s; $("#rail").hidden = s; $("#sources").hidden = !s;
  $("#nav-s").className = s ? "on" : ""; $("#nav-d").className = s ? "" : "on";
}
async function load(manual) {
  const prev = items.length, btn = $("#refresh");
  if (manual) { btn.disabled = true; btn.textContent = "Refreshing…"; try { navigator.serviceWorker?.getRegistration().then(r => r && r.update()); } catch (e) {} }
  try {
    const [f, s] = await Promise.all([fetch("feed.json?" + Date.now()).then(r => r.json()), fetch("status.json?" + Date.now()).then(r => r.json()).catch(() => [])]);
    items = f.items;
    $("#upd").textContent = "Updated " + new Date(f.generated).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
    const ok = s.filter(x => x.ok).length;
    $("#stat").innerHTML = `<tr><th>Source</th><th>Type</th><th>Status</th><th>Kept</th></tr>` + s.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.group)}</td><td class="${x.ok ? "" : "bad"}">${x.ok ? "OK" : esc(x.error || "Failed")}</td><td>${x.kept}</td></tr>`).join("") + `<tr><td colspan="4">${ok} of ${s.length} sources working</td></tr>`;
    render();
    if (manual) { const n = items.length - prev; $("#upd").textContent += " · checked " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + (n > 0 ? ` · ${n} new` : " · nothing new"); }
  } catch (e) { $("#upd").textContent = "Could not load the feed. Check your connection and try again."; }
  if (manual) { btn.disabled = false; btn.textContent = "Refresh ↻"; }
}
$("#refresh").onclick = () => load(true);
$("#q").oninput = e => { st.q = e.target.value; render(); };
$("#seg").onclick = e => { const b = e.target.closest("button[data-r]"); if (b) { st.region = b.dataset.r; render(); } };
$("#sort").onchange = e => { st.sort = e.target.value; render(); };
$("#f-psy").onchange = e => { st.psy = e.target.checked; render(); };
$("#f-new").onchange = e => { st.fresh = e.target.checked; render(); };
$("#f-sav").onchange = e => { st.sav = e.target.checked; render(); };
$("#rail").onclick = e => { const b = e.target.closest("button[data-k]"); if (b) { st[b.dataset.k] = st[b.dataset.k] === b.dataset.v ? null : b.dataset.v; render(); } };
$("#list").onclick = e => {
  const b = e.target.closest(".s"); if (!b) return;
  const id = b.dataset.id; saved[id] ? delete saved[id] : (saved[id] = 1);
  try { localStorage.setItem("mld-saved", JSON.stringify(saved)); } catch (x) {}
  render();
};
document.addEventListener("visibilitychange", () => { if (document.hidden) try { localStorage.setItem("mld-last", Date.now()); } catch (x) {} });

const PAUSE = [["The Anatomy Lesson of Dr Nicolaes Tulp", "Painting · Rembrandt, 1632", "A surgeon dissects an arm before Amsterdam physicians. The cadaver was an executed criminal, so law and medicine share the canvas.", "https://en.wikipedia.org/wiki/The_Anatomy_Lesson_of_Dr._Nicolaes_Tulp"], ["The Doctor", "Painting · Luke Fildes, 1887", "A physician keeps watch beside a sick child through the night, a Victorian image of clinical duty.", "https://en.wikipedia.org/wiki/The_Doctor_(Fildes)"], ["The Gross Clinic", "Painting · Thomas Eakins, 1875", "A surgeon lectures mid-operation in a crowded teaching theatre.", "https://en.wikipedia.org/wiki/The_Gross_Clinic"], ["A Rake's Progress", "Paintings and prints · William Hogarth", "The final scene is set in Bedlam, an early and unsparing view of mental illness and institutional care.", "https://en.wikipedia.org/wiki/A_Rake%27s_Progress"], ["The Four Stages of Cruelty", "Prints · William Hogarth, 1751", "A story that ends with a murderer's body dissected in an anatomy theatre, where punishment and medicine meet.", "https://en.wikipedia.org/wiki/The_Four_Stages_of_Cruelty"], ["Lady Justice", "Symbol and sculpture", "The blindfolded figure with scales and sword, familiar from courthouses including the Old Bailey.", "https://en.wikipedia.org/wiki/Lady_Justice"], ["Honoré Daumier", "Satirical lithographs", "Biting caricatures of lawyers and judges from 19th-century Paris.", "https://en.wikipedia.org/wiki/Honor%C3%A9_Daumier"], ["Science and Charity", "Painting · Pablo Picasso, 1897", "A doctor takes the pulse of a sick woman while a nun stands by, painted when Picasso was fifteen.", "https://en.wikipedia.org/wiki/Science_and_Charity"], ["Self-Portrait with Dr Arrieta", "Painting · Francisco Goya, 1820", "Goya paints himself ill and supported by the doctor who treated him.", "https://en.wikipedia.org/wiki/Self-Portrait_with_Dr_Arrieta"], ["Vitruvian Man", "Drawing · Leonardo da Vinci, c. 1490", "The study of human proportion that became an emblem of medicine and anatomy.", "https://en.wikipedia.org/wiki/Vitruvian_Man"], ["John Clare", "Poet · 1793 to 1864", "The 'peasant poet' who spent his last decades in asylum care and kept writing about the natural world.", "https://en.wikipedia.org/wiki/John_Clare"], ["John Keats", "Poet · 1795 to 1821", "He trained as a surgeon-apothecary at Guy's Hospital before giving his life to poetry.", "https://en.wikipedia.org/wiki/John_Keats"], ["Oliver Wendell Holmes Sr.", "Physician and poet · 1809 to 1894", "An anatomist and writer whose son became one of the great US judges.", "https://en.wikipedia.org/wiki/Oliver_Wendell_Holmes_Sr."], ["William Cowper", "Poet · 1731 to 1800", "His breakdowns led to treatment in a private asylum, and he wrote some of his best-loved verse afterwards.", "https://en.wikipedia.org/wiki/William_Cowper"], ["Craiglockhart War Hospital", "War poetry and psychiatry", "Where Wilfred Owen and Siegfried Sassoon met the psychiatrist W. H. R. Rivers while being treated for shell shock.", "https://en.wikipedia.org/wiki/Craiglockhart_War_Hospital"], ["The Merchant of Venice", "Play · William Shakespeare", "Contains Portia's courtroom scene, where mercy is set against the strict letter of a contract.", "https://en.wikipedia.org/wiki/The_Merchant_of_Venice"], ["Trial by Jury", "Comic opera · Gilbert and Sullivan, 1875", "A breach-of-promise trial played for laughs, with a judge who has his own ideas about justice.", "https://en.wikipedia.org/wiki/Trial_by_Jury"], ["Jarndyce and Jarndyce", "Novel · Charles Dickens, Bleak House", "The fictional Chancery case that grinds on for generations and swallows everything around it.", "https://en.wikipedia.org/wiki/Jarndyce_and_Jarndyce"], ["Strange Case of Dr Jekyll and Mr Hyde", "Novella · R. L. Stevenson, 1886", "A lawyer narrator investigates a doctor's secret, so both professions share the story.", "https://en.wikipedia.org/wiki/Strange_Case_of_Dr_Jekyll_and_Mr_Hyde"], ["The Yellow Wallpaper", "Short story · Charlotte Perkins Gilman, 1892", "A woman confined to a 'rest cure' by her physician husband, a landmark in writing about medical authority.", "https://en.wikipedia.org/wiki/The_Yellow_Wallpaper"], ["The Hippocratic Oath", "Ancient text", "The oldest and best-known statement of medical ethics, still echoed in modern professional codes.", "https://en.wikipedia.org/wiki/Hippocratic_Oath"]];
let pz = Math.floor(Date.now() / 864e5) % PAUSE.length;
// ---- Pause begin: a random law/medicine item from open sources; the built-in list above is the fallback
const R = a => a[Math.floor(Math.random() * a.length)];
const J = async (u, ms = 7000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
const sent = t => ((t || "").match(/[^.!?]+[.!?]+/g) || [t || ""]).slice(0, 2).join(" ").trim();
const finders = {
  async art() {
    const q = R(["anatomy", "surgeon", "physician", "doctor", "hospital", "medicine", "asylum", "justice", "judge", "court of law", "lawyer", "trial", "apothecary", "sickroom"]);
    const m = "https://collectionapi.metmuseum.org/public/collection/v1/";
    const ids = ((await J(m + "search?hasImages=true&isPublicDomain=true&q=" + encodeURIComponent(q))).objectIDs || []).slice(0, 150);
    for (let n = 0; n < 4 && ids.length; n++) {
      const o = await J(m + "objects/" + ids.splice(Math.floor(Math.random() * ids.length), 1)[0]);
      if (o.primaryImageSmall && o.isPublicDomain && o.objectURL) return { t: o.title, k: ["Artwork", o.artistDisplayName, o.objectDate].filter(Boolean).join(" · "), b: `From the Metropolitan Museum of Art open-access collection (searched: ${q}).`, u: o.objectURL, img: o.primaryImageSmall };
    }
    throw new Error("no art found");
  },
  async poem() {
    const q = R(["Physician", "Doctor", "Surgeon", "Justice", "Judge", "Law", "Mercy", "Sickness", "Hospital", "Healing", "Lawyer", "Court"]);
    const p = await J("https://poetrydb.org/title/" + encodeURIComponent(q) + "/title,author");
    if (!Array.isArray(p) || !p.length) throw new Error("no poem found");
    const x = R(p);
    return { t: x.title, k: "Poem · " + x.author, b: `A public-domain poem found by searching titles for "${q}". Opens a Wikisource search.`, u: "https://en.wikisource.org/w/index.php?search=" + encodeURIComponent(`"${x.title}" ${x.author}`) };
  },
  async reading() {
    const q = R(["history of forensic psychiatry", "medical ethics landmark case", "insanity defence history", "history of asylums", "medical jurisprudence", "anatomy theatre history", "famous medical negligence case", "history of informed consent", "M'Naghten rules", "history of the Hippocratic Oath", "history of the coroner", "expert witness history"]);
    const s = await J("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=15&srsearch=" + encodeURIComponent(q));
    const h = R(s.query?.search || []); if (!h) throw new Error("no article");
    const d = await J("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(h.title.replace(/ /g, "_")));
    if (d.type !== "standard" || !d.content_urls) throw new Error("not an article");
    return { t: d.title, k: "Reading · Wikipedia", b: sent(d.extract), u: d.content_urls.desktop.page, img: d.thumbnail?.source };
  },
  async quote() {
    const q = R(["Hippocrates", "justice", "physician", "medicine", "law", "mercy", "Oliver Wendell Holmes", "truth", "doctor", "judge"]);
    const s = await J("https://en.wikiquote.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=10&srsearch=" + encodeURIComponent(q));
    const h = R(s.query?.search || []); if (!h) throw new Error("no quotations");
    return { t: h.title, k: "Quotations · Wikiquote", b: `Quotations collected on Wikiquote (searched: ${q}).`, u: "https://en.wikiquote.org/wiki/" + encodeURIComponent(h.title.replace(/ /g, "_")) };
  }
};
const kinds = ["art", "art", "art", "poem", "poem", "reading", "reading", "quote"];
async function dyn() {
  const x = await finders[R(kinds)]();
  if (!/^https:\/\//.test(x.u || "")) throw new Error("bad link");
  return x;
}
function paint(x) {
  const img = x.img && /^https:\/\//.test(x.img) ? `<img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  $("#pause").innerHTML = `<span class="k">Pause</span>${img} <a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a> <span class="t">${esc(x.k)}</span> <span class="b">${esc(x.b)}</span> <button id="pz" type="button">Another ↻</button>`;
  $("#pz").onclick = anotherPause;
}
async function anotherPause() {
  const b = $("#pz"); if (b) { b.disabled = true; b.textContent = "Finding…"; }
  try { paint(await dyn()); } catch (e) { const [t, k, bl, u] = PAUSE[pz++ % PAUSE.length]; paint({ t, k, b: bl, u }); }
}
{ const [t, k, b, u] = PAUSE[pz % PAUSE.length]; paint({ t, k, b, u }); dyn().then(paint).catch(() => {}); }
// ---- Pause end
addEventListener("hashchange", route); route(); load();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
