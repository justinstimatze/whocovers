import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import * as E from "../site/engine.js";
import {TYPES, PLACES, EXTRAS, build} from "../site/events.js";
import {clean, pack, unpack, read} from "../site/share.js";
import {REAL} from "../site/real.js";
import {toTSV, toCSV, toRows, fromText, split, money} from "../site/sheet.js";

const plan = (type, more = {}) => build({type, place: "portland", start: "money", free: [], ...TYPES[type].start, ...more});
const all = Object.keys(TYPES).flatMap(t => Object.keys(PLACES).map(place => plan(t, {place})));
const near = (a, b, tol = .01) => assert.ok(Math.abs(a - b) <= tol, `${a} should be within ${tol} of ${b}`);

// Two budgets worked out line by line, apart from this code. The show had 18 rehearsal hours each, at home, its own script and no paid promotion.
const short = plan("theater", {length: 18}); short.lines = short.lines.filter(l => !/^(Rehearsal room|Script|Promotion)/.test(l.name));
test("matches the 20-guest Portland show worked out separately ($3,841)", () => near(E.result(short).cash, 3841, 384));
test("matches the New York conference worked out separately ($16,106)", () =>
  near(E.result(plan("conference", {place: "newyork", guests: 20, people: 5, fee: 1000, team: 3, fly: 0, dates: 1})).cash, 16106, 805));

test("every starter plan adds up", () => { for (const p of all) {
  const r = E.result(p), id = p.type + " " + p.place;
  near(r.full, E.result({...p, lines: p.lines.map(l => ({...l, by: ""}))}).cash); near(E.covers(p).reduce((s, x) => s + x.dollars, 0), r.full, .05); near(r.left, E.purse(p) + r.sales + r.income - r.cash);
  assert.ok(r.gift > 0 && r.hours > 0, id + " should show the organizer's own hours");
  assert.ok(p.lines.every(l => l.src && l.lo <= 1 && l.hi >= 1), id); clean(p);
}});
test("the hours shown beside each person add up to all the unpaid hours", () => { for (const p of all) near(E.covers(p).reduce((s, x) => s + x.hours, 0), E.result(p).hours); });
test("unpaid work never enters the cash total", () => { const p = plan("theater"), q = structuredClone(p); q.lines.filter(l => l.by).forEach(l => l.qty *= 5); near(E.result(p).cash, E.result(q).cash); assert.ok(E.result(q).full > E.result(p).full); });
test("ticking something as free moves it out of cash and keeps its value", () => { const a = E.result(plan("theater")), b = E.result(plan("theater", {free: ["space"]}));
  assert.ok(b.cash < a.cash); near(a.full, b.full); });

test("the ticket price it gives really does break even", () => { for (const p of all) for (const target of ["cash", "full"]) {
  const price = E.priceFor(p, target); if (!price) continue; const r = E.result({...p, price}); near(E.purse(p) + r.sales + r.income - r[target], 0, .5); }});
test("the guest counts it gives pay their way, and the ones just outside don't", () => { for (const p of all) for (const [a, b] of E.guestsFor(p)) {
  assert.ok(E.result(p, a).left >= -.01 && E.result(p, b).left >= -.01); if (a > 1) assert.ok(E.result(p, a - 1).left < 0); if (b < E.searchTop(p)) assert.ok(E.result(p, b + 1).left < 0); }});
test("each suggested change gains what it says, and never cuts pay or a must-have", () => { for (const p of all) for (const l of E.levers(p)) {
  near(E.result(l.plan).left - E.result(p).left, l.gain); clean(l.plan);
  const wage = q => q.lines.filter(x => x.kind === "work").map(x => x.each).join(), unpaid = q => q.lines.filter(x => x.kind === "work" && x.by).length;
  assert.equal(wage(l.plan), wage(p)); assert.equal(unpaid(l.plan), unpaid(p));
  assert.equal(l.plan.lines.filter(x => x.must && !x.by).length, p.lines.filter(x => x.must && !x.by).length); }});
test("nobody's fee is trimmed: a speaker is dropped whole or not at all", () => { const p = plan("conference"), fees = E.levers(p).map(l => l.plan.lines.find(x => x.name === "Speaker fees").qty); assert.ok(fees.includes(4)); assert.ok(fees.every(q => Number.isInteger(q))); });
test("each starter example is honest: its likely cash sits inside its own range", () => { for (const p of all) { const c = E.result(p).cash, s = E.simulate(p).cash; assert.ok(c > s[0] && c < s[1], `${p.type} ${p.place}: ${c} vs ${s}`); } });
test("the spare absorbs overruns instead of being added on top of them", () => { const p = plan("conference"); assert.deepEqual(E.simulate({...p, spare: .3}), E.simulate({...p, spare: 0})); });
test("donations follow the guests, and a fundraiser can lose money", () => { const p = plan("fundraiser"), q = structuredClone(p); q.guests = [35, 50, 60]; near(E.result(q).left, E.result(plan("fundraiser", {guests: 50})).left); assert.equal(E.result({...p, money: 9e5}).left, E.result(p).left); assert.ok(E.result(p).left < 0); });
test("hotel nights follow the dates", () => { const o = {team: 4, fly: 2}, p = plan("conference", {...o, dates: 2}), q = structuredClone(p); q.dates = 1; near(E.result(q).cash, E.result(plan("conference", {...o, dates: 1})).cash); });
test("the worked-out way adds up, repeats no idea, and can be taken apart", () => { for (const p of all) { const c = E.combo(p), keys = c.steps.map(s => s.key); assert.equal(new Set(keys).size, keys.length); near(c.left, E.result(p).left + c.steps.reduce((s, x) => s + x.gain, 0));
  const a = E.apply(p, keys); near(E.result(a.plan).left, c.left); if (keys.length > 1) assert.equal(E.apply(p, keys.slice(1)).kept.length, keys.length - 1); } });
test("nobody is told to bring more people than the room holds", () => { for (const place of Object.keys(PLACES)) for (const guests of [90, 99, 150, 200]) for (const type of Object.keys(TYPES)) { const p = plan(type, {place, guests}), r = p.lines.find(l => l.sizes), more = E.levers(p).find(l => l.key === "more"); if (r && more) assert.ok(E.roomFor(r, more.plan.guests[1])); } });
test("a fundraiser's shortfall is nobody's, not quietly yours", () => { const c = E.covers(plan("fundraiser")); assert.ok(!c.some(x => x.who === "You, in cash")); near(c.find(x => x.who === "Nobody yet").dollars, -E.result(plan("fundraiser")).left); });
test("more speakers than any room holds still makes a plan", () => { const p = plan("conference", {place: "newyork", people: 120}); clean(p); assert.ok(E.result(p).cash > 0 && E.warnings(p).some(w => /biggest room/.test(w))); });
test("the guest search reaches the event's own size, and a borrowed room sets no limit", () => {
  const p = plan("conference", {place: "newyork", guests: 120, price: 400, fly: 0, money: 9000}); assert.ok(E.result(p).left > 0 && E.guestsFor(p).some(([a, b]) => a <= 120 && b >= 120));
  const q = plan("theater", {guests: 150, free: ["space"]}); assert.ok(E.searchTop(q) > 150 && !E.warnings(q).some(w => /biggest room/.test(w))); });
test("the worked-out way skips what is already being tried, and a cap keeps the turnout range", () => { const p = plan("theater"); assert.ok(!E.combo(p, ["price"]).steps.some(s => s.key === "price"));
  const h = E.levers(plan("workshop", {guests: 35})).find(l => l.key === "hold").plan.guests; assert.ok(h[0] < h[1] && h[1] === 30, h.join()); });
test("turnout that crosses a bigger room is not called safe", () => { const p = plan("fundraiser", {guests: 70, price: 185}); p.guests = [50, 70, 90]; assert.ok(E.rank(p).find(r => r.guests).swing > 4000); });
test("pasted columns and headings that used to go wrong", () => { const t = plan("theater", {dates: 3}), sum = (s, p = t) => { const f = fromText(s, p); return f.lines.reduce((a, l) => a + E.amount(p, l), 0); };
  near(sum("Item\tQty\tCost\tTotal\nVenue\t2\t500\t1000"), 1000); near(sum("Item\tQty\tPrice\tTotal\nRehearsal space\t20\t25\t500"), 500); near(sum("Item\tFor\tPrice each\tTotal\nRoom\teach date\t500\t3000"), 3000);
  const f = fromText("Item\tAmount\nIncome\t\nSponsors\t2000\nExpenses\t5000\nVenue\t1500", t); assert.deepEqual([f.income.length, f.lines.map(l => l.name)], [1, ["Venue"]]); });
test("a room deal cuts only the rent, says so, keeps the full rent possible, and isn't offered twice", () => {
  const p = plan("theater"), l = E.levers(p).find(l => l.key === "ask room"), rent = q => q.lines.filter(l => l.kind === "space").reduce((s, l) => s + E.amount(q, l), 0);
  near(rent(l.plan), rent(p) * 2 / 3); near(l.gain, rent(p) / 3 * 1.1); assert.ok(!E.levers(l.plan).some(l => / room$/.test(l.key))); clean(l.plan);
  const a = p.lines.find(l => l.sizes), b = l.plan.lines.find(l => l.sizes); near(E.amount(p, a) * a.hi, E.amount(l.plan, b) * b.hi);
  assert.ok(!E.levers(plan("theater", {free: ["space"]})).some(l => l.key === "ask room")); });
test("trading catering for rent follows the published steps", () => { const off = g => { const p = plan("fundraiser", {guests: g}), l = E.levers(p).find(l => l.key === "trade room"); return l && l.text; };
  assert.deepEqual([100, 200, 320, 400].map(off), [undefined, "Trade the catering for 50% off the rent", "Trade the catering for 75% off the rent", "Trade the catering for the rent"]); });
test("real events are complete, and the count for a plan leaves out what theirs leaves out", () => {
  for (const r of REAL) assert.ok(r.name && r.note && /^https:/.test(r.url) && r.head > 20 && r.head < 400, r.name);
  assert.equal(E.headCost(plan("conference", {fee: 0, fly: 0})), E.headCost(plan("conference", {fee: 900, fly: 4}))); });
test("an income table with no heading above it is still income", () => {
  const f = fromText("Source\tAmount\nTicket Sales (incl. tax)\t$15,730.00\nCorporate Sponsorship\t$8,200.00\nIndividual Sponsorship\t$950.00\nSponsor dinner\t$400\nNet Ticket & Donation Revenue\t$25,118", plan("conference"));
  assert.deepEqual(f.income.map(x => x.amount), [8200, 950]); assert.deepEqual(f.lines.map(l => l.name), ["Sponsor dinner"]); });
test("a room jump is found at the guest who needs the bigger room", () => { const p = plan("theater", {guests: 30}), at = E.jumps(p).at; assert.ok(at.some(j => j.guest === 41 && /room/.test(j.why)), JSON.stringify(at)); });
test("a residential plan bills the nights slept, not a hotel night either side", () => { const p = plan("retreat", {dates: 9, guests: 10}); assert.equal(E.units(p, {qty: 1, per: "sleep"}), 8); assert.equal(E.units(p, {qty: 1, per: "stay"}), 80); });
test("nobody is told to bring more people than there are beds for", () => { const p = plan("retreat", {guests: 13, beds: 16, people: 2}), more = E.levers(p).find(l => l.key === "more"); assert.equal(more.plan.guests[1], 14); assert.ok(p.guests[2] <= 14 && E.searchTop(p) === 14);
  assert.ok(!E.levers(plan("retreat", {guests: 14})).some(l => l.key === "more")); assert.ok(E.warnings(plan("retreat", {guests: 15})).some(w => /beds for 14/.test(w))); assert.ok(!E.levers(p).some(l => /^dates/.test(l.key))); });
test("partial scholarships and tuition-free places bring in what they should", () => { const p = plan("retreat", {guests: 10, price: 1000, some: 4, off: 50, swap: 1}); near(E.paid(p), 700); near(E.result(p).sales, 10 * 700 * .971 - 9 * .3);
  const q = {...p, aid: [.4, 1]}; near(E.result({...q, price: E.priceFor(q)}).left, 0, .5); });
test("the swap counts what each participant gives and gets", () => { const p = plan("retreat", {guests: 10, price: 1000, some: 0, swap: 0, board: 500, hours: 40, dates: 7}), t = E.trade(p);
  near(t.pays, 1500); near(t.worth, 40 * 29); near(t.back, 90 * 6 + 40 * 7); near(t.led, (16 * 7 + 120 + 120) * 29 / 10); near(t.rest, 1500 + 1000 + 1160 - 820 - t.led); near(t.instead, E.result(p).cash + 11600 * 1.1 + 10000); near(E.result({...p, trip: 9e3}).cash, E.result(p).cash); near(E.result({...p, trip: 9e3}).full, E.result(p).full); assert.equal(E.trade(plan("retreat")), null);
  p.income.push({name: "Grant", amount: 2000, lo: 1, hi: 1}); near(E.trade(p).instead, t.instead - 2000); });
test("more help than there are people is refused", () => { assert.throws(() => clean(plan("retreat", {guests: 5, some: 5, swap: 2})), /more people get help/); });
test("the same plan always gives the same range, and the range holds the likely answer", () => { const p = plan("conference"); assert.deepEqual(E.simulate(p), E.simulate(p)); const s = E.simulate(p); assert.ok(s.cash[0] < s.cash[1] && s.ok >= 0 && s.ok <= 1); });

test("a link carries a plan there and back", async () => { for (const p of all) assert.deepEqual(await unpack(await pack(p)), clean(p)); });
test("hostile links and files are refused", async () => {
  const p = plan("theater"), bad = f => { const q = structuredClone(p); f(q); assert.throws(() => read(JSON.stringify(q))); };
  bad(q => { q.v = 2; }); bad(q => { q.guests = [5, 1, 2]; }); bad(q => { q.lines[0].qty = -1; }); bad(q => { q.lines[0].each = "1"; }); bad(q => { q.lines[0].per = 0; });
  bad(q => { q.type = "__proto__"; }); bad(q => { q.lines = Array(301).fill(q.lines[0]); }); bad(q => { q.lines[4].sizes = []; }); bad(q => { q.dates = 1.5; });
  assert.throws(() => read("nope")); assert.throws(() => read("null")); await assert.rejects(unpack("!!")); await assert.rejects(unpack("AAAA"));
  const q = JSON.parse(JSON.stringify(p).replace('{"v"', '{"__proto__":{"x":1},"extra":"<img>","v"')); const c = clean(q); assert.ok(!("extra" in c) && c.x === undefined);
  const z = new Uint8Array(await new Response(new Blob([new Uint8Array(30e6)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  await assert.rejects(unpack(Buffer.from(z).toString("base64url")), /too big/);
});

test("copying to a spreadsheet and pasting back changes no total", () => { for (const p of all) {
  const {lines, skipped} = fromText(toTSV(p), p), q = {...p, lines}; near(E.result(q).cash, E.result(p).cash, p.lines.length * 25); near(E.result(q).gift, E.result(p).gift, 5); assert.equal(lines.length, p.lines.length); assert.equal(skipped.length, 2); assert.equal(fromText(toTSV(p), p).fixed.length, 0);
  lines.forEach((l, i) => { assert.equal(l.by, p.lines[i].by); assert.equal(l.per, p.lines[i].per); assert.equal(l.kind, p.lines[i].kind); near(l.hi, p.lines[i].hi, .02); });
  assert.equal(fromText(toCSV(p), p).lines.length, p.lines.length); }});
test("reads budgets the way people really keep them", () => { const p = plan("conference");
  let r = fromText("Item\tQty\tUnit Price\tTotal\nVenue\t\t\t\nRoom hire\t1\t$1,200.00\t$1,200.00\nLunch\t40\t$22.50\t$900.00\nSubtotal\t\t\t$2,100.00\n", p);
  assert.deepEqual(r.lines.map(l => [l.name, l.qty, l.per, l.each, l.kind]), [["Room hire", 1, "once", 1200, "space"], ["Lunch", 1, "guest", 22.5, "food"]]); assert.deepEqual(r.skipped.map(s => s[0]), ["Venue", "Subtotal"]);
  r = fromText("Posters,120\nHall rental,\"1,450\"\n", p); assert.deepEqual(r.lines.map(l => l.each), [120, 1450]);
  r = fromText("Chairs\t50\t2\t100\nTables\t5\t12\t60", p); assert.deepEqual(r.lines.map(l => l.qty * l.each), [100, 60]);
  r = fromText("Expense\tBudget\tActual\nVenue rental\t65,000\t65,000", p); assert.equal(r.lines[0].each, 65000);
  r = fromText("Item\tQty\tDays\tRate\tTotal\nSound tech\t2\t3\t400\t2400", p); assert.equal(r.lines[0].qty * r.lines[0].each, 2400); assert.deepEqual(r.fixed, ["Sound tech"]);
  r = fromText("Item\tAmount\nINCOME\nTicket sales\t4500\nCity arts fund\t1000\nEXPENSES\nHall\t2000\nTape\t~$120", p); assert.deepEqual(r.income.map(x => [x.name, x.amount]), [["City arts fund", 1000]]); assert.deepEqual(r.lines.map(l => l.name), ["Hall"]); assert.match(r.skipped.at(-1)[1], /~\$120/);
  assert.throws(() => fromText("just some words", p)); assert.throws(() => fromText("", p));
  assert.deepEqual(split('a\t"two\nlines"\tb'), [["a", "two lines", "b"]]); assert.equal(money("(300)"), null); assert.equal(money("12%"), null); });
test("a name that looks like a formula is copied as text", () => { const p = plan("theater"); p.lines[0].name = '=HYPERLINK("http://x")'; p.lines[1].by = "@SUM(1)";
  assert.ok(toTSV(p).includes("'=HYPERLINK") && toTSV(p).includes("'@SUM")); assert.equal(fromText(toTSV(p), p).lines[0].name, p.lines[0].name); });

test("the site can't send anything anywhere", () => { const dir = new URL("../site/", import.meta.url), files = readdirSync(dir);
  assert.match(readFileSync(new URL("_headers", dir), "utf8"), /default-src 'none'.*connect-src 'none'/);
  for (const f of files.filter(f => /\.(js|html|css)$/.test(f))) { const s = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(s, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/, f);
    if (f.endsWith(".html")) { assert.match(s, /http-equiv="Content-Security-Policy" content="default-src 'none'/); assert.doesNotMatch(s, /<script(?![^>]*src=)|\son\w+=|style=/); assert.doesNotMatch(s.replace(/<a [^>]*>/g, ""), /(src|href)="https?:/); /* links people click are fine */ }
    if (f.endsWith(".css")) assert.doesNotMatch(s, /url\(\s*["']?(?!fonts\/)|@import/); } });
test("the extra lines people can add are valid", () => { for (const P of Object.values(PLACES)) for (const l of EXTRAS(P)) { const p = plan("workshop"); p.lines.push(l); clean(p); } });
