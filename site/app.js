import * as E from "./engine.js";
import {TYPES, PLACES, EXTRAS, FREE, STARTS, CHECKED, STALE, build} from "./events.js";
import {clean, pack, unpack, read} from "./share.js";
import {REAL, SHOWS, LEFT_OUT, middle} from "./real.js";
import {toTSV, toCSV, fromText, money, perName} from "./sheet.js";

const id = s => document.getElementById(s);
// Every piece of text on the page goes through here as text, never as markup.
function h(tag, at = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) if (k === "width") e.style.width = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x))); return e;
}
const $ = x => { const a = Math.abs(x), r = a >= 1000 ? Math.round(a / 10) * 10 : Math.round(a); return (x < 0 && r ? "-$" : "$") + r.toLocaleString("en-US"); };
const n = x => x.toLocaleString("en-US", {maximumFractionDigits: 2});
const plural = (k, one, many = one + "s") => `${n(k)} ${k === 1 ? one : many}`;
const ceil = x => Math.ceil(x - 1e-9);

let plan, example = false, before = null, undo = []; // while the questions are open, `plan` is a live draft and `before` is the plan to go back to
let trying = null; // {base, kept}: the plan before any suggestions, and the suggestions now on top of it
// Every event is kept: {now: key, all: {key: plan}}. Read fresh before each write, so two tabs don't erase each other's events.
const KEY = "whocovers.plans", DRAFT = "whocovers.draft"; let key = null, unsaved = false;
const load = k => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; /* private window or storage off: the file and link still work */ } };
function shelf() {
  let raw = {}; try { raw = JSON.parse(load(KEY)) || {}; } catch { /* damaged: start empty */ }
  const all = {}; for (const [k, v] of Object.entries(raw.all || {})) if (/^e\d+$/.test(k)) try { all[k] = clean(v); } catch { /* skip one we can't read */ }
  return {now: all[raw.now] ? raw.now : Object.keys(all)[0] || null, all};
}
function store(v, fresh = false) { const s = shelf(); if (fresh || !key) key = "e" + Date.now(); s.all[key] = v; s.now = key; if (!keep(KEY, JSON.stringify(s)) && !unsaved) { unsaved = true; id("unsaved").hidden = false; } }
const say = m => { id("say").textContent = ""; setTimeout(() => { id("say").textContent = m; }, 30); };
const focus = (...ids) => setTimeout(() => { for (const k of ids) if (id(k) && !id(k).disabled && id(k).offsetParent !== null) return id(k).focus({preventScroll: true}); }, 40);

let down = false, waiting = false; // a redraw between mouse-down and click would swallow the click, so it waits
addEventListener("pointerdown", () => { down = true; }, true);
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => setTimeout(() => { down = false; if (waiting) { waiting = false; draw(); } }, 0), true);
function redraw() { setTimeout(() => { if (down) { waiting = true; return; } draw(); }, 0); }

const standing = r => plan.type === "fundraiser" ? (r.raised >= 0 ? `It raises ${$(r.raised)}` : `It loses ${$(-r.raised)}`) : r.left < 0 ? `You're ${$(-r.left)} short` : r.own >= 1 ? `It works if you put in ${$(r.own)}` : `It pays for itself, with ${$(r.raised)} over`;
// The one way a plan changes: checked, undoable, saved. `kept` is the list of suggestions still in place; any other edit settles them.
function set(next, message, {kept = null, base = null, fresh = false} = {}) {
  let ok; try { ok = clean(next); } catch (e) { say("That didn't work: " + e.message + "."); redraw(); return false; }
  const was = example ? null : E.result(plan), first = example || fresh; if (first) undo = []; else undo.push({plan, trying}); if (undo.length > 50) undo.shift();
  plan = ok; example = false; before = null; trying = kept && kept.length ? {base, kept} : null; store(plan, first); keep(DRAFT, "");
  const now = E.result(plan), d = was ? now.left - was.left : 0;
  say([message, was && Math.abs(d) >= 1 && `${$(Math.abs(d))} ${d > 0 ? "better" : "worse"}.`, standing(now) + "."].filter(Boolean).join(" ")); redraw(); return true;
}
const edit = (change, message) => { const p = structuredClone(plan); change(p); return set(p, message); };

function number(key, value, label, apply, {whole = false, min = 0, unit = ""} = {}) {
  return h("label", {class: "num", for: key}, h("span", {}, label), h("span", {class: "box"}, unit && h("i", {}, unit), h("input", {id: key, inputmode: "decimal", autocomplete: "off", value: n(value), onchange: ev => {
    const v = money(ev.target.value); if (v === null || v < min || (whole && !Number.isInteger(v))) { say(`${label}: type ${whole ? "a whole number" : "a number"}${min ? " of at least " + min : ""}.`); ev.target.value = n(value); return; } apply(v); }})));
}

// ---- the first questions
const form = {type: "theater", place: "portland", start: "money", free: [], ...TYPES.theater.start};
const draft = () => { try { plan = clean(build({...form})); } catch (e) { return say("That doesn't add up yet: " + e.message + "."); } keep(DRAFT, JSON.stringify(form)); redraw(); };
function questions() {
  const T = TYPES[form.type], stay = form.type === "retreat", q = (k, label, o = {}) => number("q-" + k, form[k], label, v => { form[k] = v; draft(); }, {whole: true, min: 1, ...o});
  id("types").replaceChildren(...Object.entries(TYPES).map(([k, t]) => h("button", {type: "button", id: "t-" + k, "aria-pressed": String(k === form.type), onclick: () => { Object.assign(form, {fee: undefined, team: undefined, fly: undefined, length: undefined, beds: undefined, board: undefined, some: undefined, off: undefined, swap: undefined, trip: undefined, hours: undefined, audience: undefined}, t.start, {type: k}); questions(); id("t-" + k).focus(); draft(); }}, h("b", {}, t.name), h("small", {}, t.blurb))));
  id("ask").replaceChildren(
    h("label", {class: "num", for: "q-place"}, h("span", {}, "Where?"), h("select", {id: "q-place", onchange: e => { form.place = e.target.value; draft(); }}, Object.entries(PLACES).map(([k, p]) => h("option", {value: k, selected: k === form.place}, p.name)))),
    q("guests", stay ? "How many participants?" : T.same ? "How many guests?" : "How many guests on each date?"), q("dates", stay ? "How many days, counting the first and last?" : "How many dates?"), q("people", T.people, {min: 0}),
    T.pay && q("fee", T.pay, {whole: false, min: 0, unit: "$"}), T.team && q("team", T.team, {min: 0}), T.fly && q("fly", T.fly, {min: 0}), T.start.length && q("length", "How long is the show, in minutes?"),
    stay && q("beds", "How many beds does the place have?"),
    q("price", stay ? "Tuition, at full price" : "Ticket price, on average", {whole: false, min: 0, unit: "$"}), ...(stay ? [q("board", "Room and board, from each participant", {whole: false, min: 0, unit: "$"}), q("trip", "What each participant spends getting there", {whole: false, min: 0, unit: "$"}), q("some", "How many get part of the tuition off?", {min: 0}), q("off", "How much off, on average, %", {min: 0}), q("swap", "How many work-study places, with no tuition?", {min: 0}),
      q("hours", "Hours each participant spends making something for other people", {min: 0}), q("audience", "How many people is it made for, staying as your guests?", {min: 0})] : []), form.type !== "fundraiser" && q("money", "Money you can put in and not get back", {whole: false, min: 0, unit: "$"}));
  for (const x of [...id("ask").childNodes]) if (x.nodeType === 3) x.remove();
  id("free").replaceChildren(...Object.entries(FREE).map(([k, t]) => h("label", {class: "tick"}, h("input", {type: "checkbox", id: "f-" + k, checked: form.free.includes(k), onchange: e => { form.free = e.target.checked ? [...form.free, k] : form.free.filter(x => x !== k); draft(); }}), t)));
  id("start").replaceChildren(...Object.entries(STARTS).map(([k, t]) => h("label", {class: "tick"}, h("input", {type: "radio", name: "start", id: "s-" + k, checked: k === form.start, onchange: () => { form.start = k; draft(); }}), t)));
}
id("work").addEventListener("click", () => { if (set(build({...form}), "This is your plan now.")) setTimeout(() => { id(innerWidth < 900 ? "answer" : "desk").scrollIntoView(); id("headline").focus({preventScroll: true}); }, 40); });
id("new").addEventListener("click", () => { if (!example) { before = plan; example = true; questions(); draft(); } setTimeout(() => { scrollTo(0, 0); id("t-" + form.type).focus({preventScroll: true}); }, 40); });
id("back").addEventListener("click", () => { if (!before) return; plan = before; before = null; example = false; keep(DRAFT, ""); redraw(); focus("new"); });
id("title").addEventListener("change", e => { const v = e.target.value.trim(); if (v) edit(p => { p.name = v; }); else e.target.value = plan.name; });

// ---- the answer
const stay = () => plan.type === "retreat", people = k => plural(k, stay() ? "participant" : "guest"), at = v => stay() ? `${$(v)} tuition` : `${$(v)} tickets`;
// Shown only when the people taking part also make the work. It gives both sides of the swap and leaves the judgement to them.
function swap() {
  const t = E.trade(plan); if (!t) return []; const row = (a, b) => h("li", {}, h("span", {}, a), h("b", {}, $(b)));
  return [h("h2", {}, "What each participant gives and gets"), h("ul", {class: "swap"}, row("Pays in tuition and board, on average", t.pays), t.trip >= 1 && row("Spends on getting there", t.trip), row(`Gives ${plural(Math.round(t.hours), "hour")} to making the piece, at this plan's hourly rate`, t.worth), row("Gets a bed and food, at cost", t.back), row("Gets a share of the leaders' and organizers' time, at cost", t.led)),
    h("p", {}, t.rest > 0 ? `The other ${$(t.rest)} is what each of them puts toward things this budget can't price: what they learn, who they meet and the piece itself. Only they can say what that is worth.` : `Each of them gets ${$(-t.rest)} more than they give, before counting what they learn.`),
    h("p", {}, `If a funder wanted to pay everyone for those hours, cover their trips and charge nothing, it would take about ${$(t.instead)}.`)];
}
const chance = x => x >= .9 ? "very likely" : x >= .65 ? "likely" : x >= .5 ? "slightly more likely than not" : x >= .3 ? "less likely than not" : x >= .1 ? "unlikely" : "very unlikely";
function verdict(r, s) {
  const comes = [r.sales >= 1 && `${stay() ? "tuition brings in" : "tickets bring in"} ${$(r.sales)}`, r.income >= 1 && `${stay() && plan.income.some(x => x.per === "guest") ? plan.income.every(x => x.per === "guest") ? "room and board" : "room, board and other money" : "other money"} ${$(r.income)}`].filter(Boolean).join(" and ") || "nothing comes in", fund = plan.type === "fundraiser";
  const holds = `The plan needs ${$(r.cash)} in cash${r.held >= 1 ? `, including ${$(r.held)} held for surprises` : ""}. ${comes[0].toUpperCase() + comes.slice(1)}${fund ? "" : `, and you have ${$(plan.money)}`}.`;
  const slack = r.left < 0 && r.left + r.held >= 0 ? ` If nothing goes wrong you'd be ${$(r.left + r.held)} over.` : "";
  const before = r.held >= 1 ? "Before touching what's held for surprises, " : "", odds = fund ? `${before}${before ? "raising" : "Raising"} anything at all is ${chance(s.up)} as prices and turnout move: most runs end between ${$(s.left[0])} and ${$(s.left[1])}. Your own money isn't counted.` :
    `${before}${before ? "staying" : "Staying"} within your money is ${chance(s.ok)} as prices and turnout move: most runs end between ${$(s.left[0])} and ${$(s.left[1])}${s.left[0] < 0 ? ", where a minus means short" : " left over"}.`;
  return [h("h1", {id: "headline", tabindex: -1}, standing(r)), h("p", {class: "lede"}, holds + slack), h("p", {}, odds)];
}
// One scale for every bar, from nothing to the full cost, so any two can be compared and each reads as its part of the whole.
function whoPays(r) {
  const rows = E.covers(plan), given = r.full - r.cash, name = x => x.hours && x.who.startsWith(E.MAKERS) ? `${E.MAKERS}, ${plural(Math.round(x.hours) || 1, "hour")} making the piece` : x.hours ? x.who.replace("in unpaid hours", `${plural(Math.round(x.hours) || 1, "unpaid hour")}`) : x.who;
  const row = (tag, cls, label, v) => h(tag, {class: "row " + cls}, h("span", {}, label), h("b", {}, $(v)), h("i", {width: v / r.full * 100 + "%"}));
  const group = (cls, label, v, hows) => v >= .5 && [row("h3", cls, label, v), h("ul", {}, hows.flatMap(k => rows.filter(x => x.how === k)).map(x => row("li", x.how, name(x), x.dollars)))];
  return [h("h2", {}, given >= .5 ? `${$(given)} of the cost is given free` : "Nobody is working for free on this plan"),
    row("h3", "full", "If everything were paid for", r.full), group("cash", "Cash you need", r.cash, ["paid", "nobody"]), group("gifts", "Given free", given, ["given"]),
    given >= .5 && plan.spare > 0 && h("p", {class: "small"}, `The cost has ${n(plan.spare * 100)}% on top for surprises, on what is given as well as on what is paid.`),
    plan.trip >= 1 && h("p", {class: "small"}, `Participants also spend about ${$(plan.trip * plan.guests[1])} of their own getting there, ${$(plan.trip)} each. It isn't in these totals, because it never passes through your budget.`)].flat().filter(Boolean);
}
function waysIn(r) {
  const g = plan.guests[1], runs = E.guestsFor(plan), best = runs.length && [...runs].sort((a, b) => Math.min(...a.map(x => Math.abs(x - g))) - Math.min(...b.map(x => Math.abs(x - g))))[0];
  const near = best && (g < best[0] ? best[0] : g > best[1] ? best[1] : g), price = E.priceFor(plan), fair = E.priceFor(plan, "full"), own = plan.type === "fundraiser" ? "With" : `With ${$(plan.money)} of yours and`, room = E.purse(plan) + r.sales + r.income, each = plan.same ? "" : " on each date";
  const scale = (p, to) => { p.guests = [Math.max(1, Math.round(p.guests[0] * to / g)), to, Math.max(to, Math.round(p.guests[2] * to / g))]; };
  const cards = {
    money: [plan.type === "fundraiser" ? "From today's ticket price" : "From the money you have", !best ? `${own} ${at(plan.price)}, no number of ${stay() ? "participants" : "guests"} up to ${E.searchTop(plan)} pays for this.` :
      best[0] === best[1] ? `${own} ${at(plan.price)}, it works for exactly ${people(best[0])}${each}.` : `${own} ${at(plan.price)}, it works for ${best[0]} to ${best[1]} ${stay() ? "participants" : "guests"}${each}${best[1] === E.searchTop(plan) ? plan.most ? ", as many as there are beds for" : ", the most we checked" : ""}.`,
      best && near !== g && [`Plan for ${near}`, () => edit(p => scale(p, near))]],
    guests: [stay() ? "From the participants" : "From the audience", price === 0 ? `For ${people(g)}${each}, other money already covers it, so ${stay() ? "tuition" : "tickets"} could be free.` : price === Infinity ? "Nobody is paying for a ticket, so no price covers it." : `For ${people(g)}${each}, ${stay() ? "full tuition needs to be" : "tickets need to cost"} ${$(ceil(price))}.`,
      Number.isFinite(price) && ceil(price) !== plan.price && [`Charge ${$(ceil(price))}`, () => edit(p => { p.price = ceil(price); })]],
    price: [stay() ? "From the tuition" : "From the ticket price", `At ${stay() ? at(plan.price) : $(plan.price) + " a ticket"} you can spend ${$(room)}. The plan costs ${$(r.cash)}, so ${r.left >= 0 ? `${$(r.left)} is still free to spend` : `${$(-r.left)} has to come out`}.`],
    pay: ["From paying everyone", fair === 0 ? "Other money already covers paying everyone." : fair === Infinity ? "Nobody is paying for a ticket, so the pay has to come from somewhere else." : `Paying for every hour and everything given takes ${at(ceil(fair))}, or ${$(Math.max(0, r.full - room))} more from someone else at today's price.`]};
  return [plan.start, ...Object.keys(cards).filter(k => k !== plan.start)].map((k, i) => { const [t, text, act] = cards[k]; return h("article", {class: i ? "" : "first"}, h("h3", {}, t), h("p", {}, text), Array.isArray(act) && h("button", {type: "button", id: "way-" + k, onclick: act[1]}, act[0])); });
}
const tried = (kept, base, message) => { const a = E.apply(base, kept); set(a.plan, message, {kept: a.kept, base}); focus("ideas-h"); };
function helps(r) {
  const list = E.levers(plan).slice(0, 7), c = r.left < 0 ? E.combo(plan, trying ? trying.kept.map(x => x.key) : []) : null, on = trying ? trying.kept : [], base = trying ? trying.base : plan;
  return [on.length > 0 && h("div", {class: "trying"}, h("h3", {}, "Changes you're trying"), h("ul", {}, on.map((k, i) => h("li", {}, h("span", {}, k.text), h("b", {}, "+" + $(k.gain)), h("button", {type: "button", id: "drop-" + i, "aria-label": "Take back: " + k.text, onclick: () => tried(on.filter((_, j) => j !== i).map(x => x.key), base, `Took back: ${k.text}.`)}, "Take back")))), h("p", {class: "small"}, "Editing the budget keeps these for good.")),
    c && c.steps.length > 1 && h("div", {class: "combo"}, h("h3", {}, c.left >= 0 ? "Together, these close the gap" : `Together, these leave you ${$(-c.left)} short`), h("ul", {}, c.steps.map(x => h("li", {}, h("span", {}, x.text), h("b", {}, "+" + $(x.gain))))), h("button", {type: "button", id: "combo", class: "go", onclick: () => tried([...on, ...c.steps].map(x => x.key), base, "Made these changes.")}, "Try all of these")),
    h("h3", {}, "Or one at a time"), h("p", {}, "Each amount is for that change alone. Some overlap, so two together can be worth less."),
    h("ol", {class: "levers"}, list.map((l, i) => h("li", {class: l.enough ? "enough" : ""}, h("div", {}, h("b", {}, l.text), l.enough && h("mark", {}, "closes the gap"), h("p", {}, l.ask), h("small", {}, `What holds it in place: ${l.root.toLowerCase()}. Who could lift it: ${l.who.charAt(0).toLowerCase() + l.who.slice(1)}.`)),
      h("strong", {}, "+" + $(l.gain)), h("button", {type: "button", id: "try-" + i, "aria-label": "Try it: " + l.text, onclick: () => tried([...on.map(x => x.key), l.key], base, `Changed: ${l.text}.`)}, "Try it"))))].filter(Boolean);
}
function matters() {
  const rows = E.rank(plan).slice(0, 6), top = rows.length ? rows[0].swing : 1;
  if (!rows.length) return [h("p", {}, "Every number here is exact, so nothing is left to pin down.")];
  return [h("p", {}, "How far the result moves if only this one is off. Pin down the top one first."), h("ol", {class: "bars"}, rows.map(x => h("li", {}, h("span", {}, x.name), h("small", {}, x.guests ? `${x.from} to ${x.to} guests${plan.same ? "" : " a date"}` : `${$(x.from)} to ${$(x.to)}`), h("i", {width: Math.max(2, x.swing / top * 100) + "%"}), h("b", {}, $(x.swing)))))];
}

// Real events of the same kind, so a plan can be held against something that happened.
function real() {
  const link = (url, text) => h("a", {href: url, rel: "noreferrer", target: "_blank"}, text), rows = REAL.filter(r => r.type === plan.type), title = h("h2", {}, "What real events cost");
  if (plan.type === "theater") return [title, h("p", {}, "Small shows rarely publish their accounts. These two did."), h("ul", {}, SHOWS.map(s => h("li", {}, s.text + " ", link(s.url, "Their accounts"))))];
  if (plan.type === "retreat") return [title, h("p", {}, "We looked for residential classes that publish their accounts and didn't find one, so nothing here has been checked against a real budget. If you run one and would share yours, it would help.")];
  if (!rows.length) return [title, h("p", {}, "We looked for a class or workshop that published its accounts and didn't find one, so nothing here has been checked against a real one.")];
  const mine = E.headCost(plan), all = rows.map(r => r.head), least = Math.min(...rows.map(r => r.guests)), top = Math.max(mine, ...all);
  const bar = (name, small, v, cls) => h("li", {class: cls}, h("span", {}, name), h("small", {}, small), h("i", {width: Math.max(2, v / top * 100) + "%"}), h("b", {}, $(v)));
  return [title, h("p", {}, `Cost for each guest, each day, in today's money and without ${LEFT_OUT[plan.type]}. The middle one is ${$(middle(all))} and yours is ${$(mine)}. ${plan.type === "conference" ? "The cheap ones mostly served simpler food or got space free. Being bigger didn't make them cheaper." : "They range from an evening in a park to dinner in a museum."}${plan.guests[1] < least ? ` All of them had at least ${least} guests. A smaller event usually costs more a head, because fewer people share the room.` : ""}`),
    h("ol", {class: "bars real"}, [...rows.map(r => [r.head, bar(link(r.url, r.name), `${r.year}, ${r.guests.toLocaleString("en-US")} guests, ${plural(r.days, "day")}. ${r.note}`, r.head)]), [mine, bar("Your plan", `${plural(plan.guests[1], "guest")}, ${plural(plan.dates, "day")}`, mine, "mine")]].sort((a, b) => b[0] - a[0]).map(x => x[1]))];
}

// ---- the budget lines
const COLS = ["What", "How many", "For", "Price each", "Could be", "Total", "Who covers it", ""];
function table() {
  const g = plan.guests[1], body = plan.lines.map((l, i) => {
    const t = E.amount(plan, l), cell = (k, v, label, apply) => h("input", {id: `l${i}-${k}`, "aria-label": `${label}, ${l.name}`, value: v, autocomplete: "off", inputmode: k === "name" || k === "by" ? "text" : "decimal", ...(k === "by" ? {placeholder: "Cash", list: "givers"} : {}), onchange: e => {
      if (k === "name" || k === "by") { if (k === "name" && !e.target.value.trim()) { e.target.value = v; return; } return edit(p => apply(p.lines[i], e.target.value.trim())); }
      const x = money(e.target.value); if (x === null) { say(`${label}: type a number.`); e.target.value = v; return; } edit(p => apply(p.lines[i], x)); }});
    const sure = q => { q.lo = q.hi = 1; q.src = "Your number"; }, pers = [...new Set(["once", "date", "guest", "visit", "night", 8, 10, 15, 25, 40, 50, l.per])];
    return h("tr", {class: l.by ? "given" : ""},
      h("td", {"data-l": COLS[0], "data-name": l.name}, cell("name", l.name, "Name", (q, v) => { q.name = v; }), h("small", {}, (i && plan.lines[i - 1].src === l.src && !l.sizes ? "" : l.src) + (l.sizes ? ". Changes with the size of room you need." : ""))),
      h("td", {"data-l": COLS[1]}, cell("qty", n(l.qty), "How many", (q, v) => { q.qty = v; if (q.kind === "work") q.lo = q.hi = 1; })),
      h("td", {"data-l": COLS[2]}, h("select", {id: `l${i}-per`, "aria-label": "For, " + l.name, onchange: e => { const v = e.target.value; edit(p => { p.lines[i].per = /^\d+$/.test(v) ? +v : v; }); }}, pers.map(k => h("option", {value: k, selected: k === l.per}, perName(k))))),
      h("td", {"data-l": COLS[3]}, cell("each", n(E.each(l, g)), "Price each", (q, v) => { q.each = v; delete q.sizes; if (q.kind === "work") q.src = "Your number"; else sure(q); })),
      h("td", {"data-l": COLS[4], class: "range"}, l.lo === 1 && l.hi === 1 ? "exact" : `${$(t * l.lo)} to ${$(t * l.hi)}`), h("td", {"data-l": COLS[5], class: "total"}, $(t)),
      h("td", {"data-l": COLS[6]}, cell("by", l.by, "Who covers it", (q, v) => { q.by = /^cash$/i.test(v) ? "" : v; })),
      h("td", {"data-l": ""}, h("button", {type: "button", class: "x", id: `l${i}-x`, "aria-label": "Remove " + l.name, onclick: () => edit(p => { p.lines.splice(i, 1); }, `Removed: ${l.name}.`) && focus(`l${i}-x`, `l${i - 1}-x`, "extra")}, "×"))); });
  const r = E.result(plan), foot = (a, b) => h("tr", {}, h("th", {colspan: 5, scope: "row"}, a), h("td", {class: "total"}, $(b)), h("td", {colspan: 2}));
  return h("table", {}, h("thead", {}, h("tr", {}, COLS.map(c => h("th", {scope: "col"}, c)))), h("tbody", {}, body), h("tfoot", {}, foot(`Set aside for surprises, ${n(plan.spare * 100)}% of cash lines`, r.cash - r.cash / (1 + plan.spare)), foot("Cash you need", r.cash), foot("Given, at what it would cost to pay for", r.full - r.cash)));
}
function income() {
  return [...plan.income.map((x, i) => h("div", {class: "inc"}, h("input", {id: `i${i}-name`, "aria-label": "Where this money comes from", value: x.name, onchange: e => edit(p => { p.income[i].name = e.target.value || "Other money"; })}),
    h("input", {id: `i${i}-amount`, "aria-label": "Amount, " + x.name, inputmode: "decimal", value: n(x.amount), onchange: e => { const v = money(e.target.value); if (v === null) { say("Type an amount."); e.target.value = n(x.amount); return; } edit(p => { p.income[i].amount = v; }); }}),
    h("select", {id: `i${i}-per`, "aria-label": "Paid, " + x.name, onchange: e => edit(p => { if (e.target.value === "guest") p.income[i].per = "guest"; else delete p.income[i].per; })}, h("option", {value: "once", selected: x.per !== "guest"}, "in all"), h("option", {value: "guest", selected: x.per === "guest"}, "from each guest")),
    h("select", {id: `i${i}-sure`, "aria-label": "How sure, " + x.name, onchange: e => { const m = {yes: [1, 1], maybe: [.5, 1]}[e.target.value]; if (m) edit(p => { [p.income[i].lo, p.income[i].hi] = m; }); }}, h("option", {value: "yes", selected: x.lo === 1 && x.hi === 1}, "already have it"), h("option", {value: "maybe", selected: x.lo === .5 && x.hi === 1}, "promised, may fall short"), !(x.hi === 1 && [.5, 1].includes(x.lo)) && h("option", {value: "", selected: true}, `${n(x.lo)} to ${n(x.hi)} times this`)), h("button", {type: "button", class: "x", id: `i${i}-x`, "aria-label": "Remove " + x.name, onclick: () => edit(p => { p.income.splice(i, 1); })}, "×"))),
    h("button", {type: "button", id: "add-income", onclick: () => edit(p => { p.income.push({name: "A grant or sponsor", amount: 500, lo: .5, hi: 1}); })}, "Add other money")];
}

function draw() {
  const at = document.activeElement && document.activeElement.id, r = E.result(plan), s = E.simulate(plan);
  id("setup").hidden = !example; id("facts").hidden = example; id("desk").classList.toggle("asking", example); id("back").hidden = !before; id("new").hidden = example;
  id("note").textContent = !example ? "" : before ? "The budget changes as you answer. Your current plan is kept until you press the button." : "This starts as an example. The budget changes as you answer.";
  id("balance").textContent = example ? "" : standing(r); if (example) id("live").textContent = standing(r);
  id("notes").replaceChildren(...E.notes(plan).map(x => h("li", {}, x))); document.title = `${plan.name}, who covers it`;
  id("fees").replaceChildren(number("x-few", plan.guests[0], "Fewest guests likely", v => v > plan.guests[1] ? (say("That is more than the guests you expect."), redraw()) : edit(p => { p.guests[0] = v; }), {whole: true, min: 1}), number("x-most", plan.guests[2], "Most guests likely", v => v < plan.guests[1] ? (say("That is fewer than the guests you expect."), redraw()) : edit(p => { p.guests[2] = v; }), {whole: true, min: 1}),...(plan.aid ? [["Get part of the tuition off, %", 0], ["How much off, on average, %", 1]].map(([label, i]) => number("x-aid" + i, Math.round(plan.aid[i] * 1000) / 10, label, v => v > 100 ? (say("At most 100%."), redraw()) : edit(p => { p.aid[i] = v / 100; }))) : []), ...[["comp", stay() ? "Pay no tuition" : "Guests who don't pay", 100], ["feePct", stay() ? "Card fees" : "Ticket seller keeps (0 if buyers pay fees)", 50], ["spare", "Held for surprises", 100]].map(([k, label, top]) => number("x-" + k, Math.round(plan[k] * 1000) / 10, label + ", %", v => v > top ? (say(`${label}: at most ${top}%.`), redraw()) : edit(p => { p[k] = v / 100; }))), number("x-feeFlat", plan.feeFlat, stay() ? "Plus, on each payment" : "Plus, on each ticket", v => edit(p => { p.feeFlat = v; }), {unit: "$"}));
  id("undo").disabled = example || !undo.length; id("title").value = plan.name;
  id("verdict").replaceChildren(...verdict(r, s));
  id("warn").replaceChildren(...[...E.warnings(plan), ...(Date.now() > STALE ? [`Our starting prices are from ${CHECKED}, more than a year ago. Get fresh quotes.`] : [])].map(w => h("p", {}, w)));
  id("dials").replaceChildren(...[number("d-guests", plan.guests[1], stay() ? "Participants" : plan.same ? "Guests" : "Guests each date", v => edit(p => { const g = p.guests[1]; p.guests = [Math.max(1, Math.round(p.guests[0] * v / g)), v, Math.max(v, Math.round(p.guests[2] * v / g))]; }), {whole: true, min: 1}),
    number("d-dates", plan.dates, stay() ? "Days" : "Dates", v => edit(p => { p.dates = v; }), {whole: true, min: 1}), number("d-price", plan.price, stay() ? "Full tuition" : "Ticket price", v => edit(p => { p.price = v; }), {unit: "$"}), stay() && number("d-trip", plan.trip ?? 0, "Each participant's trip here", v => edit(p => { p.trip = v; }), {unit: "$"}), stay() && number("d-most", plan.most ?? plan.guests[2], "Beds for participants", v => edit(p => { p.most = v; }), {whole: true, min: 1}), plan.type !== "fundraiser" && number("d-money", plan.money, "Your money", v => edit(p => { p.money = v; }), {unit: "$"})].filter(Boolean));
  id("who").replaceChildren(...whoPays(r)); id("swap").replaceChildren(...swap()); id("ways").replaceChildren(...waysIn(r)); id("helps").replaceChildren(...helps(r)); id("matters").replaceChildren(...matters()); id("real").replaceChildren(...real());
  id("lines").replaceChildren(table()); id("income").replaceChildren(...income());
  id("ranges").textContent = `Cash needed lands between ${$(s.cash[0])} and ${$(s.cash[1])} in 8 of 10 imagined runs, before anything held for surprises. That covers prices and turnout moving, for the event as listed here. Real events differ far more, because people choose other food and get other deals: see "What to pin down". How far prices move together is our guess. Prices were checked in ${CHECKED}; the ones marked "Guess" have no source yet.`;
  id("extra").replaceChildren(h("option", {value: ""}, "Add a line…"), ...EXTRAS(PLACES[plan.place]).map((l, i) => h("option", {value: i}, l.name)), h("option", {value: "own"}, "Something else"));
  if (at && id(at) && document.activeElement !== id(at)) { id(at).focus({preventScroll: true}); if (id(at).select) id(at).select(); }
}
id("extra-go").addEventListener("click", () => { const v = id("extra").value; if (v === "") return say("Choose a line to add first.");
  const l = v === "own" ? {name: "New line", qty: 1, per: "once", each: 0, lo: 1, hi: 1, kind: "goods", by: "", src: "Your number"} : EXTRAS(PLACES[plan.place])[+v]; if (edit(p => { p.lines.push(l); }, `Added ${l.name.toLowerCase()} at the bottom.`)) setTimeout(() => { const e = id(`l${plan.lines.length - 1}-name`); e.focus(); e.select(); }, 40); });
id("undo").addEventListener("click", () => { if (!undo.length) return; const u = undo.pop(); plan = u.plan; trying = u.trying; store(plan); say(`Undone. ${standing(E.result(plan))}.`); redraw(); if (!undo.length) focus("headline"); });

// ---- spreadsheets, files, links
const slug = () => plan.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event";
function save(text, name, type) { const u = URL.createObjectURL(new Blob([text], {type})), a = h("a", {href: u, download: name}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
async function copy(text, message) { try { await navigator.clipboard.writeText(text); say(message); } catch { id("manual-text").value = text; id("manual").showModal(); id("manual-text").select(); } }
id("copy").addEventListener("click", () => copy(toTSV(plan), "Copied. Click a cell in Excel or Google Sheets and paste."));
id("csv").addEventListener("click", () => save("\ufeff" + toCSV(plan), slug() + ".csv", "text/csv"));
id("save").addEventListener("click", () => save(JSON.stringify(plan, null, 1), slug() + ".whocovers.json", "application/json"));
id("open").addEventListener("click", () => id("file").click());
id("file").addEventListener("change", async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; if (f.size > 500_000) return say("That file is too big to be a plan.");
  const t = await f.text(); if (/\.(csv|tsv|txt)$/i.test(f.name)) return bring(t); try { set(read(t), "Opened as its own event.", {fresh: true}); } catch (x) { say("Couldn't open that file: " + x.message + "."); } });
id("print").addEventListener("click", () => window.print());
id("link").addEventListener("click", () => id("share").showModal());
id("link-go").addEventListener("click", async () => { id("share").close(); const p = structuredClone(plan); if (id("hide").checked) p.lines.forEach(l => { if (l.by && l.by !== "You" && l.by !== E.MAKERS) l.by = "Someone"; });
  const code = await pack(p); copy(location.href.split("#")[0] + "#p=" + code, "Link copied. Whoever opens it gets their own copy."); });

let found = null;
function preview() { const t = id("paste-text").value; found = null; let kids = [];
  if (t.trim()) try { found = fromText(t, plan); const sum = found.lines.reduce((s, l) => s + E.amount(plan, l), 0), m = found.lines.filter(l => l.match);
    kids = [h("p", {}, h("b", {}, `Found ${plural(found.lines.length, "line")}, ${$(sum)} in all.`)), h("ul", {}, found.lines.slice(0, 8).map(l => h("li", {}, `${l.name}: ${$(E.amount(plan, l))}`)), found.lines.length > 8 && h("li", {}, `and ${found.lines.length - 8} more`)),
      found.income.length > 0 && h("p", {}, `Counted as money coming in: ${found.income.map(x => `${x.name} ${$(x.amount)}`).join(", ")}.`), found.fixed.length > 0 && h("p", {}, `How many times price doesn't match the row's total, so we kept the total: ${found.fixed.join(", ")}.`),
      m.length > 0 && h("p", {}, `These had ${plan.guests[1]} of something, the same as your guests, so they will follow the guest count: ${m.map(l => l.name).join(", ")}.`),
      found.skipped.length > 0 && h("p", {}, `Left out: ${found.skipped.slice(0, 12).map(s => `${s[0]} (${s[1]})`).join("; ")}${found.skipped.length > 12 ? "; and more" : ""}.`)].filter(Boolean);
  } catch (e) { kids = [h("p", {class: "bad"}, e.message)]; }
  id("paste-found").replaceChildren(...kids); id("paste-add").disabled = id("paste-swap").disabled = !found; }
const bring = t => { id("paste-text").value = t; preview(); if (!id("paste").open) id("paste").showModal(); id("paste-text").focus(); };
const strip = ls => ls.map(({match, ...l}) => l);
id("paste-open").addEventListener("click", () => bring("")); id("paste-text").addEventListener("input", preview);
id("paste-add").addEventListener("click", () => { const f = found; if (f && edit(p => { p.lines.push(...strip(f.lines)); p.income.push(...f.income); }, `Added ${plural(f.lines.length, "line")}.`)) id("paste").close(); });
id("paste-swap").addEventListener("click", () => { const f = found; if (f && edit(p => { p.lines = strip(f.lines); p.income = f.income; }, "Replaced the budget.")) id("paste").close(); });
addEventListener("paste", e => { if (e.target.closest && e.target.closest("input, textarea, select, dialog")) return; const t = e.clipboardData && e.clipboardData.getData("text/plain"); if (t && /[\t,]/.test(t)) { e.preventDefault(); bring(t); } });
for (const b of document.querySelectorAll("dialog [data-close]")) b.addEventListener("click", () => b.closest("dialog").close());

// ---- tabs and the menu
const TABS = [...document.querySelectorAll("[role=tab]")];
function tab(t, focus) { for (const x of TABS) { const on = x === t; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; id(x.getAttribute("aria-controls")).classList.toggle("off", !on); } if (focus) t.focus(); }
TABS.forEach((t, i) => { t.addEventListener("click", () => tab(t)); t.addEventListener("keydown", e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d) tab(TABS[(i + d + TABS.length) % TABS.length], true); }); });
tab(TABS[0]);
addEventListener("click", e => { const m = id("menu"); if (m.open && !(e.target.closest && e.target.closest("#menu summary"))) m.open = false; });
id("menu").addEventListener("keydown", e => { if (e.key === "Escape") { id("menu").open = false; id("menu").querySelector("summary").focus(); } });

// ---- the list of events
id("menu").addEventListener("toggle", () => { const s = shelf(), rows = Object.entries(s.all); id("events").replaceChildren(...(rows.length ? [h("p", {}, "Your events"), ...rows.reverse().map(([k, p]) => h("button", {type: "button", "aria-current": k === key && !example ? "true" : null, onclick: () => go(k)}, p.name, h("small", {}, `${plural(p.guests[1], "guest")}, ${PLACES[p.place].name}`)))] : [])); id("remove").hidden = example || !rows.length; });
function go(k) { const s = shelf(); if (!s.all[k]) return; key = k; plan = s.all[k]; s.now = k; keep(KEY, JSON.stringify(s)); undo = []; trying = null; before = null; example = false; keep(DRAFT, ""); say(`Opened ${plan.name}.`); redraw(); focus("headline"); }
id("remove").addEventListener("click", () => { id("remove-name").textContent = plan.name; id("remove-ask").showModal(); });
id("remove-go").addEventListener("click", () => { id("remove-ask").close(); const s = shelf(); delete s.all[key]; const next = Object.keys(s.all)[0]; s.now = next || null; keep(KEY, JSON.stringify(s)); undo = []; trying = null; key = null; if (next) return go(next); before = null; example = true; questions(); draft(); });
new IntersectionObserver(([e]) => document.body.classList.toggle("past", !e.isIntersecting), {rootMargin: "-70px 0px 0px"}).observe(id("verdict"));

// ---- opening
async function open() {
  const s = shelf(), code = location.hash.match(/^#p=(.+)$/), saved = s.now && s.all[s.now];
  if (saved) { plan = saved; key = s.now; example = false; } else {
    try { const d = JSON.parse(load(DRAFT)), p = clean(build({...form, ...d})); Object.assign(form, d); plan = p; } catch { plan = clean(build({...form})); } example = true; }
  before = null; undo = []; trying = null;
  if (code) { history.replaceState(null, "", location.pathname + location.search);
    try { plan = await unpack(code[1]); example = false; store(plan, true); say(`Opened your own copy of a shared plan.${saved ? " Your other events are in the File menu." : ""} "You" means whoever made it.`); } catch (e) { say("That link didn't open: " + e.message + "."); } }
  questions(); draw();
}
addEventListener("hashchange", () => { if (/^#p=/.test(location.hash)) open(); });
open();
