// The arithmetic. No page access, so it runs the same in Node (tests) and in the browser. Dollars, hours, whole people.
//
// A plan is plain data:
//   guests [low, likely, high] on each date; dates; same: true when the same people come every date
//   price, comp (share of guests who don't pay), feePct + feeFlat (what the ticket seller keeps)
//   aid: [share of guests who get part off, how much off]; most: the most guests there are beds for;
//   trip: what each guest spends getting there, which never reaches the organizer. All three are optional.
//   money (what you can put in and not get back), spare (share of cash costs held for surprises)
//   lines: {name, qty, per, each, lo, hi, kind, by, src, sizes?, must?, habit?}
//     per: "once" | "date" | "guest" | "visit" (each guest, each date) | "night" (dates plus one, for hotels)
//          | "sleep" (dates less one, for people who stay from the first day to the last) | "stay" (each guest, each of those nights)
//          | a number N (for every N guests, each date)
//     lo, hi: how far the total could move, as multiples of the likely total. by: "" is your cash, anything else is who gives it.
//     sizes: [[most guests, price], ...] for a room whose price depends on how many people it holds
//   income: {name, amount, lo, hi, per?}: money that isn't tickets; per "guest" follows the guest count
import {createSeededRng, sampleTriangular, percentile} from "./borrowed.js";

export const tickets = (p, g = p.guests[1]) => p.same ? g : g * p.dates;
export const nights = p => Math.max(0, p.dates - 1);
export const roomFor = (line, g) => line.sizes.find(s => g <= s[0]) || null;
export const each = (line, g) => {
  if (!line.sizes) return line.each;
  const s = roomFor(line, g), last = line.sizes[line.sizes.length - 1];
  return s ? s[1] : last[1] * g / last[0]; // past the largest room we have a price for: scale it, and warnings() says so
};
export const units = (p, line, g = p.guests[1]) => line.qty * (
  line.per === "once" ? 1 : line.per === "date" ? p.dates : line.per === "guest" ? tickets(p, g) :
  line.per === "visit" ? g * p.dates : line.per === "night" ? p.dates + 1 : line.per === "sleep" ? nights(p) : line.per === "stay" ? g * nights(p) : Math.ceil(g / line.per) * p.dates);
export const amount = (p, line, g = p.guests[1]) => units(p, line, g) * each(line, g);
export const net = (p, price = p.price) => price > 0 ? Math.max(0, price * (1 - p.feePct) - p.feeFlat) : 0;

const aid = p => p.aid || [0, 0];
// What one guest pays on average, before the ticket seller's cut.
export const paid = p => p.price * (1 - p.comp - aid(p)[0] * aid(p)[1]);
const salesOf = (p, g) => { const [some, off] = aid(p); return tickets(p, g) * ((1 - p.comp - some) * net(p) + some * net(p, p.price * (1 - off))); };

// What a guest costs for a day, counted the way we count the real events in real.js: cash lines, without speakers' pay and travel.
export const headCost = p => p.lines.filter(l => !l.by && !/^(speaker|organizers' (hotel|trips))/i.test(l.name)).reduce((s, l) => s + amount(p, l), 0) / p.guests[1] / p.dates;
// A fundraiser exists to bring money in, so your own money never counts toward it working.
export const purse = p => p.type === "fundraiser" ? 0 : p.money;
const incomeOf = (p, r, g = p.guests[1]) => r.amount * (r.per === "guest" ? tickets(p, g) : 1);

// f(line or income row) returns a multiple of the likely amount; left out, everything lands on likely.
export function result(p, g = p.guests[1], f = () => 1) {
  let cash = 0, gift = 0, hours = 0;
  for (const l of p.lines) { const a = amount(p, l, g) * f(l); if (l.by) gift += a; else cash += a; if (l.by && l.kind === "work") hours += units(p, l, g) * f(l); }
  cash *= 1 + p.spare;
  const sales = salesOf(p, g), income = p.income.reduce((s, r) => s + incomeOf(p, r, g) * f(r), 0);
  // the full cost is what the cash would be if nothing were given, so it holds the same spare on every line
  return {cash, gift, full: cash + gift * (1 + p.spare), hours, sales, income, held: cash * p.spare / (1 + p.spare), raised: sales + income - cash, own: Math.max(0, cash - sales - income), left: purse(p) + sales + income - cash};
}

// Who the full cost lands on. Surplus is kept out, so the parts always add up to the full cost.
export function covers(p) {
  const r = result(p), by = new Map(), add = (k, v, how = "paid", hours = 0) => { const x = by.get(k) || {dollars: 0, hours: 0}; if (v > 0.005) by.set(k, {dollars: x.dollars + v, hours: x.hours + hours, how}); };
  const board = p.type === "retreat" ? p.income.filter(x => x.per === "guest").reduce((s, x) => s + incomeOf(p, x), 0) : 0; // room and board comes from the people taking part, not from a funder
  const sales = Math.min(r.sales + board, r.cash), income = Math.min(r.income - board, r.cash - sales);
  add(p.type === "retreat" ? "Participants, in tuition and board" : "Ticket buyers", sales); add("Grants, sponsors and donors", income);
  const you = r.cash - sales - income, mine = Math.min(you, purse(p)); add("You, in cash", mine); add("Nobody yet", you - mine, "nobody");
  for (const l of p.lines) if (l.by) add(l.by + (l.kind === "work" ? ", in unpaid hours" : ", in kind"), amount(p, l) * (1 + p.spare), "given", l.kind === "work" ? units(p, l) : 0);
  return [...by].map(([who, x]) => ({who, ...x})).sort((a, b) => b.dollars - a.dollars);
}

// The lowest ticket price that covers a cost after everything else you have. Infinity when nobody is paying.
export function priceFor(p, target = "cash", g = p.guests[1]) {
  const r = result(p, g), need = r[target] - r.income - purse(p), [some, off] = aid(p), all = tickets(p, g);
  const full = 1 - p.comp - some * off, buyers = 1 - p.comp - (off >= 1 ? some : 0); // full prices' worth of money, and how many people the flat fee is taken from
  if (need <= 0) return 0;
  return full > 1e-9 ? (need / all + p.feeFlat * buyers) / (1 - p.feePct) / full : Infinity;
}
// Guest counts at which the plan pays its way, as [from, to] stretches up to `most`.
export function guestsFor(p, most = searchTop(p)) {
  const out = []; let from = null;
  for (let g = 1; g <= most; g++) { const ok = result(p, g).left >= -0.005; if (ok && from === null) from = g; if (!ok && from !== null) { out.push([from, g - 1]); from = null; } }
  if (from !== null) out.push([from, most]);
  return out;
}
// The room being paid for, if its price depends on how many people it holds. A borrowed one sets no limit we know of.
const paidRoom = p => p.lines.find(l => l.sizes && l.kind === "space" && !l.by);
export const searchTop = p => { if (p.most) return Math.max(p.guests[1], p.most); const room = paidRoom(p); return Math.min(2000, room ? Math.max(p.guests[1], room.sizes[room.sizes.length - 1][0]) : Math.max(50, p.guests[1] * 4)); };

// When the people paying to take part also make the work: what each puts in, what comes back to them at cost (bed, food, the
// leaders' time), and the rest, which goes toward things no budget can price. It is a description and not a verdict: only they can say
// what the rest is worth. `instead` is what a funder would cover to pay them for those hours, bring them there and charge nothing.
export const MAKERS = "The participants";
export function trade(p) {
  const g = p.guests[1], sum = ls => ls.reduce((s, l) => s + amount(p, l), 0), work = p.lines.filter(l => l.kind === "work" && l.by === MAKERS), worth = sum(work) / g;
  if (!(worth > 0)) return null;
  const pays = paid(p) * tickets(p) / g + p.income.filter(r => r.per === "guest").reduce((s, r) => s + incomeOf(p, r), 0) / g;
  const back = sum(p.lines.filter(l => ["food", "space"].includes(l.kind) && (["guest", "visit", "stay"].includes(l.per) || (l.kind === "space" && l.per === "once")))) / g;
  const trip = p.trip || 0, led = sum(p.lines.filter(l => l.kind === "work" && l.by !== MAKERS)) / g, r = result(p), others = p.income.filter(x => x.per !== "guest").reduce((s, x) => s + incomeOf(p, x), 0);
  return {hours: work.reduce((s, l) => s + units(p, l), 0) / g, worth, pays, trip, back, led, rest: pays + trip + worth - back - led, instead: Math.max(0, r.cash + (worth * (1 + p.spare) + trip) * g - others)};
}

// 2,000 imagined runs of the plan, the same ones every time, each number moving between its low and high.
// Costs partly move together: three times in ten a line takes the run's shared luck instead of its own. The .3 is our guess.
// The spare is left out here: it exists to absorb the overruns these runs act out, so adding it again would count them twice.
export function simulate(p, n = 2000) {
  p = {...p, spare: 0};
  const rng = createSeededRng(20261229), left = [], cash = []; let up = 0;
  for (let i = 0; i < n; i++) {
    const g = Math.max(1, Math.round(sampleTriangular(rng, ...p.guests))), luck = rng(), mixed = () => rng() < .3 ? luck : rng();
    const drawn = new Map([...p.lines, ...p.income].map(l => [l, sampleTriangular("amount" in l ? rng : mixed, l.lo, 1, l.hi)])), r = result(p, g, l => drawn.get(l));
    left.push(r.left); cash.push(r.cash); if (r.raised >= 0) up++;
  }
  const num = (a, b) => a - b; left.sort(num); cash.sort(num);
  return {cash: [percentile(cash, 10), percentile(cash, 90)], left: [percentile(left, 10), percentile(left, 90)], ok: left.filter(x => x >= 0).length / n, up: up / n};
}

// Which unknowns matter: move each one alone from its low to its high and watch the money left at the end.
export function rank(p) {
  const [few, likely, most] = p.guests, steps = p.lines.flatMap(l => l.sizes ? l.sizes.flatMap(s => [s[0], s[0] + 1]) : []).filter(g => g > few && g < most);
  const ends = [few, likely, most, ...steps].map(g => result(p, g).left); // a bigger room partway up can cost more than either end shows
  const rows = [{name: "How many people come", from: few, to: most, at: [Math.min(...ends), Math.max(...ends)], guests: true}];
  for (const l of [...p.lines.filter(l => !l.by), ...p.income]) {
    const a = "amount" in l ? incomeOf(p, l) : amount(p, l), at = [l.lo, l.hi].map(m => result(p, p.guests[1], x => x === l ? m : 1).left);
    rows.push({name: l.name, from: a * l.lo, to: a * l.hi, at});
  }
  return rows.map(r => ({...r, swing: Math.abs(r.at[1] - r.at[0])})).filter(r => r.swing >= 1).sort((a, b) => b.swing - a.swing);
}

// Guest counts where one more person suddenly costs much more, and the line that does it.
export function jumps(p, top = Math.min(searchTop(p), p.guests[1] * 3 + 10)) {
  const d = []; for (let g = 2; g <= top; g++) d.push([g, result(p, g).cash - result(p, g - 1).cash]);
  if (!d.length) return {usual: 0, at: []};
  const usual = [...d].sort((a, b) => a[1] - b[1])[Math.floor(d.length / 2)][1];
  return {usual, at: d.filter(x => x[1] > usual * 3 + 25).map(([g, extra]) => {
    const worst = p.lines.filter(l => !l.by).map(l => [amount(p, l, g) - amount(p, l, g - 1), l.name]).sort((a, b) => b[0] - a[0])[0];
    return {guest: g, extra, why: worst[1]};
  })};
}

const copy = p => JSON.parse(JSON.stringify(p));
const $ = x => "$" + (x >= 1000 ? Math.round(x / 10) * 10 : Math.round(x)).toLocaleString("en-US");
// Single changes that would leave you better off: what holds the limit in place, who could lift it, and how to ask.
// Nobody's hourly pay is ever cut, nobody is asked to work unpaid, and lines marked `must` are never touched.
export function levers(p) {
  const base = result(p).left, out = [], g = p.guests[1];
  const add = (key, text, root, who, ask, change) => { const q = copy(p); change(q); const gain = result(q).left - base; if (gain >= 1) out.push({key, text, root, who, ask, gain, enough: base < 0 && base + gain >= 0, plan: q}); };
  p.lines.forEach((l, i) => {
    if (l.by || l.must || amount(p, l) < 1) return; const low = l.name.charAt(0).toLowerCase() + l.name.slice(1);
    if (l.habit) return add("cut " + l.name, `Do without: ${low}`, "Habit", "You", l.habit, q => q.lines.splice(i, 1));
    if (l.kind === "work" && /hour/i.test(l.name)) add("time " + l.name, `Need a quarter less time: ${low}`, "Time", "You and the people doing it", "Ask them which part they would cut first. The hourly rate stays the same.", q => { q.lines[i].qty *= .75; });
    else if (l.kind === "work" && l.qty >= 2) add("fewer " + l.name, `One fewer: ${low}`, "Talent", "You", "Give the people you keep more room. Everyone still on the list is paid the same.", q => { q.lines[i].qty--; });
    if (l.kind === "goods" && !/material|supplies|program|badge|print|flyer|promotion|advert/i.test(l.name)) add("borrow " + l.name, `Borrow it: ${low}`, "Habit", "Anyone who already owns one", "Ask the last three groups who ran something like this what they still have.", q => { q.lines[i].by = "Lenders"; });
  });
  const given = (kind, who) => q => q.lines.forEach(l => { if (l.kind === kind && !l.by && !l.must) l.by = who; });
  add("room", "Borrow the room", "Space", "Whoever owns a room", "Ask three owners what the room earns on that day of the week. Try offices, church halls, schools and closed shops.", given("space", "The room's owner"));
  add("food", "Get the food given", "Money", "A sponsor, a restaurant or the guests", p.type === "retreat" ? "Ask farms, grocers and bakeries nearby for part of it each, and cook together." : "Ask one local business to feed the room in return for thanks from the stage." + (p.price >= 40 ? "" : " Or make it a potluck."), given("food", "A food sponsor"));
  // Advertised rent is often where the talking starts. The discounts are ones venues publish or have signed; see CALIBRATION.md.
  const paid = p.lines.filter(l => l.kind === "space" && !l.by), meals = p.lines.filter(l => l.kind === "food" && !l.by).reduce((s, l) => s + amount(p, l), 0);
  const rent = (share, src) => q => q.lines.forEach(l => { if (l.kind === "space" && !l.by) { l.each *= share; if (l.sizes) l.sizes = l.sizes.map(([n, d]) => [n, d * share]); l.src = src; l.hi = Math.max(1, Math.min(100, l.hi / Math.max(share, .01))); } }); // it could still cost the full rent
  if (paid.length && !paid.some(l => /^Hoped-for deal/.test(l.src))) {
    add("ask room", "Get a third off the room", "Habit", "Whoever sets the rent", "Ask for the nonprofit rate, a Monday to Wednesday date, or a cut in return for thanks in your publicity. Four US venues that publish both prices charge nonprofits 20% to 75% less.", rent(2 / 3, "Hoped-for deal: a third off the advertised rent"));
    if (meals >= 10000) { const off = meals >= 25000 ? 1 : meals >= 20000 ? .75 : .5; add("trade room", off === 1 ? "Trade the catering for the rent" : `Trade the catering for ${off * 100}% off the rent`, "Money", "A venue with its own kitchen", "Offer to buy all the food from the venue. This discount is one Tulsa venue's published offer for banquets. Hotels do it too, but may want a block of bedrooms, and charge you if they go unfilled: one conference in our list paid $10,657 for that.", rent(1 - off, "Hoped-for deal: rent traded for catering")); }
  }
  const room = paidRoom(p), size = room && room.sizes.findIndex(s => g <= s[0]);
  if (size > 0) { const cap = room.sizes[size - 1][0]; if (cap >= g * .6) add("hold", `Hold it to ${cap} guests, so the smaller room fits`, "Space", "You", "Sell the last places in pairs, or stop at the number.", q => { q.guests = [Math.max(1, Math.round(q.guests[0] * cap / g)), cap, cap]; }); }
  const top = room, fits = top && roomFor(top, g), next = Math.min(p.most || Infinity, top ? (fits ? fits[0] : g) : Infinity), more = Math.min(Math.ceil(g * 1.25), next);
  if (more > g) add("more", `Bring ${more - g} more people${p.same || p.dates === 1 ? "" : " to each date"}`, "Time", "You and your guests", "Take deposits before you book. Count people who pay and ignore people who say they would.", q => { q.guests = q.guests.map(x => Math.min(next, Math.round(x * more / g))); });
  if (p.price > 0) { const up = Math.max(1, Math.round(p.price * .2)); add("price", p.type === "retreat" ? `Raise full tuition by ${$(up)}` : `Charge ${$(up)} more a ticket`, "Habit", "Your guests", p.type === "retreat" ? "People with help keep the same share off. Ask those who can to pay more than the full price. This assumes nobody stays away." : "Offer three prices for the same seat, with the full cost printed next to them, and see which one people choose. This assumes nobody stays away.", q => { q.price += up; }); }
  const stay = p.type === "retreat"; // a residential program is built around its length, so a day isn't something to trim
  if (p.dates > 1 && !stay) add("dates-", "Run one date fewer", "Habit", "You", "This assumes the dates left draw the same number each.", q => { q.dates--; });
  if (!p.same) add("dates+", "Run one date more", "Time", "You and your audience", "Only helps if the extra date draws as many people as the others.", q => { q.dates++; });
  if (base < 0) add("funder", "Raise $500 from one funder", "Money", "A funder", "Ask for one named line of this budget, with the numbers attached.", q => { q.income.push({name: "One funder", amount: 500, lo: 1, hi: 1}); });
  return out.sort((a, b) => b.gain - a.gain);
}

// One worked-out way to close the gap: the biggest change first, each next one measured on top of the ones before it.
// It leaves out changes that count on more people coming, and it never uses the same idea twice.
export function combo(p, skip = []) {
  const steps = []; let q = p;
  while (result(q).left < 0 && steps.length < 5) {
    const l = levers(q).find(l => !["more", "dates+", "dates-", "funder", ...skip].includes(l.key) && !steps.some(s => s.key === l.key || s.key.replace(/^\w+ /, "") === l.key.replace(/^\w+ /, "")));
    if (!l) break; steps.push({key: l.key, text: l.text, gain: l.gain}); q = l.plan;
  }
  return {steps, plan: q, left: result(q).left};
}
// The same changes applied again from a starting plan; ones that no longer make sense are dropped.
export function apply(p, keys) {
  const kept = []; let q = p; for (const k of keys) { const l = levers(q).find(l => l.key === k); if (l) { q = l.plan; kept.push({key: k, text: l.text, gain: l.gain}); } }
  return {plan: q, kept};
}

// Things the sums can't settle, worth reading before signing anything.
export function notes(p) {
  const out = [], r = result(p), pay = p.lines.filter(l => l.kind === "work" && !l.by).reduce((s, l) => s + amount(p, l), 0), room = p.lines.find(l => l.kind === "space" && l.per === "date" && !l.by);
  if (p.type === "retreat") {
    const lost = tickets(p) * (p.price - paid(p)), made = trade(p); if (lost >= 1) out.push(`Scholarships and tuition-free places come to ${$(lost)} that you are giving people. If a donor covers any of it, add that under "Money that isn't tickets".`);
    if (made && p.comp > 0) { const wage = made.worth / made.hours; out.push(`A work-study place is worth ${$(p.price)} in tuition, about ${Math.round(p.price / wage)} hours at ${$(wage)} an hour. That helps when you agree on the work.`); }
    if (p.lines.some(l => l.per === "stay" && l.kind === "space" && !l.by) && nights(p) >= 5) out.push("Beds are priced by the person and the night. Many places rent whole by the week for less: ask, then enter it as one line paid once.");
  }
  if (r.cash > p.money && r.sales + r.income > 0) out.push(p.type === "retreat" ? `The place usually wants a deposit long before tuition arrives. Until people pay you may need to find up to ${$(r.cash)} yourself.` : `Ticket sellers often pay out after the event. Until then you may need to find up to ${$(r.cash)} yourself, and deposits are usually due first.`);
  if (pay >= 1) out.push(`Pay is shown without employer costs. If these people are employees, add 7.65% for payroll tax (about ${$(pay * .0765)}) plus workers' compensation.`);
  if (p.lines.some(l => l.kind === "work" && l.by && l.by !== "You" && l.by !== MAKERS)) out.push("Someone other than you is working unpaid here. For-profit businesses generally can't use volunteers in the US, so check the rules first.");
  if (room && p.dates >= 4) out.push(`This pays the day rate ${p.dates} times. Ask for a weekly rate, which is often much lower.`);
  if (r.hours >= 1) out.push("Unpaid hours are priced for planning. Don't use the full cost in accounts or as a grant match without checking what the funder accepts.");
  return out;
}

export function warnings(p) {
  const out = [], g = p.guests[1], room = paidRoom(p);
  if (room && !roomFor(room, g)) out.push(`${g} guests is more than the biggest room we have a price for (${room.sizes[room.sizes.length - 1][0]}). Get a real quote for the room.`);
  if (p.most && g > p.most) out.push(`There are beds for ${p.most} participants and you have ${g}. Find more beds or take fewer people.`);
  const j = jumps(p).at.find(x => x.guest > g && x.guest <= Math.max(g + 2, g * 1.1)); if (j) out.push(`Guest ${j.guest} costs about ${$(j.extra)} on their own, because of this line: ${j.why.toLowerCase()}.`);
  if (g > 500) out.push("These prices were collected for events under about 500 people.");
  return out;
}
