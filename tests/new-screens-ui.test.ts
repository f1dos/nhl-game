import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
const window = new Window({ url: "http://localhost:5173" });
for (const key of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLInputElement",
  "Node",
  "MutationObserver",
  "localStorage",
  "getComputedStyle",
])
  Object.defineProperty(globalThis, key, {
    value: key === "window" ? window : (window as any)[key],
    configurable: true,
  });
Object.assign(globalThis, { indexedDB, IDBKeyRange });
const React = await import("react");
const { render, screen, fireEvent, cleanup, within } = await import("@testing-library/react");
const { default: DraftCenter } = await import("../src/ui/DraftCenter");
const { default: StaffCenter } = await import("../src/ui/StaffCenter");
const { default: TradeCenter } = await import("../src/ui/TradeCenter");
const { default: LeagueCenter } = await import("../src/ui/LeagueCenter");
const { newGame } = await import("../src/engine/database");
const { ensureDraft } = await import("../src/engine/draft");
const { ensureManagementState } = await import("../src/engine/management");
const { ensureFranchiseWorld } = await import("../src/engine/franchiseWorld");
type Game = import("../src/engine/types").Game;

function harness(game: Game) {
  const state = { game };
  const edit = (fn: (g: Game) => void) => {
    const copy = structuredClone(state.game);
    fn(copy);
    state.game = copy;
  };
  return { state, edit };
}

const career = () => {
  const g = newGame("TOR", 260027, "en");
  ensureManagementState(g);
  ensureFranchiseWorld(g);
  ensureDraft(g);
  return g;
};
const tr = (_ru: string, en: string) => en;

test("academy charges use the same gross cost as roster moves", async () => {
  const { WorldAcademy } = await import("../src/ui/WorldAcademy");
  const game = newGame("PAR", 49175, "en");
  ensureManagementState(game);
  const team = game.teams.find(t => t.id === game.user)!;
  const subban = team.players.find(p => p.name === "Malcolm Subban")!;
  assert.equal(subban.salary, 0.0975);
  // Keep the comparison deterministic even in clubs with no reserve goalies.
  const backup = team.players.find(p => p.pos === "G" && p !== subban)!;
  assert.ok(backup);
  team.players = team.players.filter(p => p !== backup);
  team.farm = [backup];
  const { edit } = harness(game);
  try {
    const page = render(React.createElement(WorldAcademy, { game, edit, onClub() {}, onPlayer() {} }));
    const tabs = within(page.container.querySelector<HTMLElement>(".hmac-tabs")!);
    fireEvent.click(tabs.getByText("First team"));
    const goalie = screen.getByText(subban.name).closest<HTMLElement>(".hmac-player")!;
    assert.equal(within(goalie).getByText("Cap hit").nextElementSibling?.textContent, "€115,000");
    fireEvent.click(tabs.getByText("Reserves"));
    const reserve = screen.getByText(backup.name).closest<HTMLElement>(".hmac-player")!;
    assert.ok(within(reserve).getByText("On call-up"));
    fireEvent.click(within(reserve).getByLabelText("Compare replacements"));
    const option = page.container.querySelector<HTMLOptionElement>(`.hmac-exchange option[value="${subban.id}"]`);
    assert.ok(option?.text.endsWith("€115,000"));
  } finally { cleanup(); }
});

test("draft center: open a real prospect, ask questions and see the answers", () => {
  const { state, edit } = harness(career());
  const view = () => React.createElement(DraftCenter, { game: state.game, edit, tr });
  const { rerender } = render(view());
  assert(screen.getByText("Draft & scouting center"));
  const first = state.game.draft!.prospects
    .filter((p) => p.source === "real")
    .sort((a, b) => state.game.draft!.reports[b.player.id].estimatedPotential - state.game.draft!.reports[a.player.id].estimatedPotential)[0];
  fireEvent.click(screen.getAllByText(first.player.name)[0]);
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByText(/Interview/));
  fireEvent.click(within(dialog).getByText("Tell me about yourself"));
  rerender(view());
  const meeting = state.game.draft!.interviews![first.player.id];
  assert(meeting, "interview recorded");
  assert.equal(meeting.transcript[0].speaker, "manager");
  assert(within(screen.getByRole("dialog")).getByText("Tell me about yourself", { selector: "p" }));
  cleanup();
});

test("staff center: switch role and hire a candidate", () => {
  const { state, edit } = harness(career());
  const view = () => React.createElement(StaffCenter, { game: state.game, edit });
  const { rerender } = render(view());
  fireEvent.click(screen.getByText("Physiotherapist"));
  rerender(view());
  const before = state.game.teams.find((t) => t.id === "TOR")!.staff!.physio!.id;
  const hire = screen.getAllByText("Hire").find((b) => !(b as HTMLButtonElement).disabled)!;
  fireEvent.click(hire);
  rerender(view());
  assert.notEqual(state.game.teams.find((t) => t.id === "TOR")!.staff!.physio!.id, before);
  cleanup();
});

test("trade center team picker lists clubs by division and switches partner", () => {
  const { state, edit } = harness(career());
  render(React.createElement(TradeCenter, { game: state.game, edit }));
  fireEvent.click(screen.getByRole("button", { name: /trade partner|choose club/i }));
  assert(screen.getByText("Metropolitan"));
  fireEvent.click(screen.getByRole("option", { name: /Rangers/ }));
  assert(screen.getAllByText("New York Rangers").length >= 1);
  assert(screen.getByRole("button", { name: /choose club/i }).textContent!.includes("Rangers"));
  cleanup();
});

test("league center shows flags, stats and draft badges", () => {
  const g = career();
  render(React.createElement(LeagueCenter, { game: g, onPlayer: () => {} }));
  fireEvent.click(screen.getByRole("tab", { name: /WHL/ }));
  assert(screen.getAllByText(/DRAFT 2027/).length > 0);
  assert(screen.getAllByText(/GP ·/).length > 0);
  cleanup();
});

test("market picker lists unsigned players and negotiates with the selected identity", async () => {
  const {default: Directory} = await import("../src/ui/PlayerDirectory");
  const g = career();
  const [one,two] = g.teams[0].players.splice(0,2);
  g.freeAgents = [one,two];
  let picked = "";
  const view = render(React.createElement(Directory,{game:g,onNegotiate:p=>{picked=p.id}}));
  fireEvent.change(view.container.querySelector("select")!,{target:{value:two.id}});
  assert.equal(view.container.querySelectorAll(".agent-profile").length,1);
  fireEvent.click(screen.getByText(/Negotiate/));
  assert.equal(picked,two.id);
  cleanup();
});

test("retired player stays searchable, keeps the pre-save archive and can be hired on staff", async () => {
  const {default: Directory} = await import("../src/ui/PlayerDirectory");
  const {default: Card} = await import("../src/ui/PlayerCard");
  const {ensureStaff,hireStaff,alumniStaffId} = await import("../src/engine/staff");
  const {nextSeason} = await import("../src/engine/season");
  const {validateSave} = await import("../src/engine/saves");
  const g = career();
  g.phase = "offseason";
  nextSeason(g);
  ensureStaff(g);
  const p = g.retired!.find(({player}) => player.externalId && g.staffMarket?.some(m => m.id === alumniStaffId(player.id)))!.player;
  hireStaff(g,alumniStaffId(p.id));
  const saved = validateSave(JSON.parse(JSON.stringify(g)));
  render(React.createElement(Directory,{game:saved}));
  fireEvent.change(screen.getByText("Worldwide").closest("select")!,{target:{value:"RET"}});
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:p.name}});
  assert(screen.getByText(p.name));
  cleanup();
  render(React.createElement(Card,{game:saved,player:saved.retired!.find(r=>r.player.id===p.id)!.player,tr,onClose:()=>{},onConversation:()=>{}}));
  assert(await screen.findByText("Career before this save", {}, {timeout: 5000}));
  assert(screen.getByText(/NHL · \d+ GP · \d+ (PTS|W)/));
  assert(screen.getByText(/Retired · 2027/));
  assert.equal(screen.queryByText("Start private meeting"),null);
  fireEvent.click(screen.getByText("Playoffs",{selector:"button"}));
  cleanup();
});

test("profile separates temporary match bonuses from growth and distinguishes playoff games", async () => {
  const { default: Card } = await import("../src/ui/PlayerCard");
  const g=career();
  const p=g.teams.flatMap(t=>t.players).find(p=>p.name==="David Pastrnak")!;
  p.seasonOpeningOverall=91;
  p.potential=92;
  p.potentialBeforeForm=91;
  p.ovr=92;
  p.formAdjustment=1;
  p.moraleOvrBonus=1;
  p.history.push({year:g.year,ovr:91,stats:{...p.stats,gp:84}});
  g.phase="playoffs";
  g.round=84;
  const view=render(React.createElement(Card,{game:g,player:p,tr,onClose:()=>{},onConversation:()=>{}}));
  assert.match(view.container.querySelector(".pc-trend")!.textContent!,/0 this season/);
  assert.match(view.container.querySelector(".pc-trend")!.textContent!,/91 → 91/);
  assert.equal(view.container.querySelector(".pc-dial.ovr b")!.textContent,"91");
  assert.equal(view.container.querySelector(".pc-dial.pot b")!.textContent,"91");
  assert.equal(view.container.querySelector(".pc-match-rating b")!.textContent,"93");
  assert.match(view.container.querySelector(".pc-match-rating")!.textContent!,/Temporarily above POT/);
  const table=view.container.querySelector(".pc-table .current")!;
  assert.match(table.textContent!,/Playoffs/);
  assert.equal(table.querySelectorAll("td")[1].textContent,"91");
  const {AbilityRating}=await import("../src/ui/components");
  const {baseHeadroom,scoutedPotentialFor}=await import("../src/engine/potential");
  assert.equal(baseHeadroom(p),0);
  assert.equal(scoutedPotentialFor(g,p).high,91);
  const rating=render(React.createElement(AbilityRating,{player:p,ru:false}));
  assert.equal(rating.container.querySelector(".rating")!.textContent,"91");
  assert.equal(rating.container.querySelector("sup")!.textContent,"+2");
  const cold={...p,ovr:89,formAdjustment:-2,moraleOvrBonus:0};
  rating.rerender(React.createElement(AbilityRating,{player:cold,ru:true}));
  assert.equal(rating.container.querySelector(".rating")!.textContent,"91");
  assert.equal(rating.container.querySelector("sup")!.textContent,"-2");
  assert.equal(scoutedPotentialFor(g,cold).high,91);
  cleanup();
});

test("contract desk finds a Czech name without accents and keeps loan and transfer terms separate", async () => {
  const {default: Desk} = await import("../src/ui/ContractCenter");
  const {state,edit} = harness(ensureManagementState(newGame("KOM",14491,"en")));
  const view = () => React.createElement(Desk, {game:state.game,edit,onChooseStrategy:()=>{}});
  const page = render(view());
  try {
    const nav = within(page.container.querySelector("nav.dr-nav") as HTMLElement);
    fireEvent.click(nav.getByText("Transfers"));
    // Košťálek now has a protected long-term deal. Test accented search
    // and a completed transfer with a player the selling club will release.
    fireEvent.change(page.container.querySelector('input[type="search"]')!,{target:{value:"Vrablik"}});
    assert.match(page.container.querySelector(".dr-list")!.textContent!,/Vráblík/);
    const confirm=()=>fireEvent.click(page.container.querySelector(".hm-action .hm-submit")!);
    confirm();confirm();
    page.rerender(view());
    assert.ok(state.game.teams.find(t=>t.id===state.game.user)!.players.some(p=>p.name.includes("Vráblík")));
    fireEvent.click(nav.getByText("Loans"));
    assert.equal(page.container.querySelectorAll(".dr-loan-pair strong").length,2);
    const duration=page.container.querySelectorAll<HTMLSelectElement>(".eu-controls select")[2];
    assert.deepEqual(Array.from(duration.options, o=>o.textContent),["Season end","1 month","2 months","3 months","6 months"]);
    fireEvent.change(duration,{target:{value:"2"}});
    // The Czech preseason begins 22 days before the September 15 opener.
    assert.equal(state.game.calendar!.date,"2026-08-24");
    assert.match(page.container.querySelector(".eu-feature")!.textContent!,/Oct 24, 2026/);
    fireEvent.click(screen.getByText("Confirm loan"));
    page.rerender(view());
    const loan=state.game.teams.find(t=>t.id===state.game.user)!.players.find(p=>p.loan)!;
    assert.equal(loan.loan?.returnDate,"2026-10-24");
    const activeLoan=Array.from(page.container.querySelectorAll(".eu-item")).find(row=>row.textContent?.includes(loan.name));
    assert.match(activeLoan?.textContent??"",/Oct 24, 2026/);
    fireEvent.click(nav.getByText("Negotiations"));
    const options=(screen.getByLabelText("Contract player") as HTMLSelectElement).options;
    assert.ok(!Array.from(options).some(option=>option.value===loan.id));
  } finally {cleanup()}
});

test("draft rights tab signs a pick with a single identity and removes his unsigned row",async()=>{
  const {default: Desk}=await import("../src/ui/ContractCenter");
  const {nextSeason}=await import("../src/engine/season");
  const g=ensureManagementState(newGame("MIN",14491,"en"));
  g.phase="offseason";nextSeason(g);
  const {state,edit}=harness(ensureManagementState(g));
  const view=()=>React.createElement(Desk,{game:state.game,edit,onChooseStrategy:()=>{}});
  const page=render(view());
  try{
    fireEvent.click(screen.getByText("Draft rights"));
    const before=page.container.querySelectorAll(".dr-list button").length;
    // The highest-rated unsigned player can be a CHL junior. Test both
    // destinations explicitly instead of assuming row one can play in Iowa.
    const {entryQuote,juniorRestriction}=await import("../src/engine/dealRules");
    const club=state.game.teams.find(team=>team.id===state.game.user)!;
    const pool=club.prospects!.filter(p=>p.draftOverall);
    const junior=pool.find(p=>juniorRestriction(p,g.year));
    const pick=pool.find(p=>!entryQuote(g,club,p,"AHL").issue);
    assert.ok(junior && pick);
    const list=within(page.container.querySelector<HTMLElement>(".dr-list")!);
    fireEvent.click(list.getByText(junior.name));
    fireEvent.click(screen.getByText(/AHL · Iowa Wild/));
    assert.ok(screen.getByText("NHL or junior team only before age 20"));
    assert.equal(screen.getByText("Sign ELC").closest("button")!.disabled,true);
    fireEvent.click(list.getByText(pick.name));
    assert.equal(screen.getByText("Sign ELC").closest("button")!.disabled,false);
    fireEvent.click(screen.getByText("Sign ELC"));
    page.rerender(view());
    assert.equal(page.container.querySelectorAll(".dr-list button").length,before-1);
    const t=state.game.teams.find(team=>team.id===state.game.user)!;
    assert.equal(t.farm!.filter(p=>p.id===pick.id&&p.contractType==="ELC").length,1);
    assert.ok(!t.prospects!.some(p=>p.id===pick.id));
  }finally{cleanup()}
});

test("foreign scouting hides the price from the offer form and the skills from the profile until verified", async () => {
  const {default: Market}=await import("../src/ui/InternationalMarket");
  const {default: Profile}=await import("../src/ui/PlayerCard");
  const g=ensureManagementState(newGame("KOM",14491,"en"));
  const c=g.internationalMarket!.find(x=>x.transferStatus==="release-required")!;
  g.internationalMarket=[c];
  const {state,edit}=harness(g);
  const view=()=>React.createElement(Market,{game:state.game,edit});
  const market=render(view());
  const press=(sel:string)=>{
    const el=market.container.querySelector(sel);
    assert.ok(el,sel);
    fireEvent.click(el);
    market.rerender(view());
  };
  press(".im-tabs button:nth-child(2)");
  assert.match(market.container.querySelector(".im-grade strong")!.textContent!,/–/);
  assert.equal(market.container.querySelector(".sc-facts, .sc-skills, .im-terms"),null);
  const profile=render(React.createElement(Profile,{
    player:c.player, game:g, tr:(_ru:string,en:string)=>en,onConversation:()=>{},onClose:()=>{},
  }));
  assert.ok(profile.container.querySelector(".sc-profile"));
  assert.equal(profile.container.querySelector(".pc-hero,.sc-facts,.sc-skills"),null);
  profile.unmount();
  press(".sc-local");
  assert.equal(market.container.querySelectorAll(".sc-skills>div>div").length,3);
  press(".im-actions .primary");
  const fee=()=>market.container.querySelectorAll<HTMLInputElement>('.im-terms input[type="number"]')[2];
  assert.equal(fee().value,"0");
  assert.equal(fee().min,"0");
  assert.doesNotMatch(market.container.textContent!,/Minimum release fee|Appeal/);
  press(".sc-expert");
  assert.equal(market.container.querySelector(".im-grade strong")!.textContent,String(c.player.ovr));
  const salary=market.container.querySelector<HTMLInputElement>('.im-terms input[type="number"]')!;
  assert.equal(salary.valueAsNumber,Math.round(c.desiredSalary*1e6));
  const {internationalFee}=await import("../src/engine/international");
  const euros=Math.round(internationalFee(c)*1e6);
  assert.equal(fee().valueAsNumber,euros);
  const raise=salary.valueAsNumber+1000;
  fireEvent.change(salary,{target:{value:String(raise)}});
  fireEvent.change(fee(),{target:{value:String(euros+500)}});
  press(".im-actions .primary");
  const offer=state.game.internationalOffers?.find(o=>o.playerId===c.player.id);
  assert.ok(offer);
  assert.equal(offer.salary,raise/1e6);
  assert.equal(offer.transferFee,(euros+500)/1e6);
  press(".im-tabs button:last-child");
  assert.equal(market.container.querySelectorAll(".im-row").length,1);
  assert.equal(market.container.querySelector(".im-row .im-ovr")!.textContent,String(c.player.ovr));
  cleanup();
});

test("contract desk saves a named foreign club and an exact euro amount for next year", async () => {
  const {default: Desk}=await import("../src/ui/ContractCenter");
  const {state,edit}=harness(ensureManagementState(newGame("KOM",14491,"en")));
  const view=()=>React.createElement(Desk,{game:state.game,edit,onChooseStrategy:()=>{}});
  const page=render(view());
  try {
    fireEvent.click(within(page.container.querySelector("nav.dr-nav") as HTMLElement).getByText("Negotiations"));
    const id=(screen.getByLabelText("Contract player") as HTMLSelectElement).value;
    const field=(s:string)=>page.container.querySelector<HTMLInputElement|HTMLSelectElement>('[aria-label="'+s+'"]')!;
    const set=(s:string,value:string)=>fireEvent.change(field(s),{target:{value}});
    set("Release clause","club");
    set("League","SHL");
    set("Club","FBK");
    set("Release fee","175001");
    assert.equal(field("Club").value,"FBK");
    fireEvent.click(page.container.querySelector(".neg-actions .neg-primary")!);
    page.rerender(view());
    const p=state.game.teams.find(t=>t.id===state.game.user)!.players.find(x=>x.id===id)!;
    assert.deepEqual(p.extension?.releaseClause,{scope:"club",target:"FBK",fee:.175001});
    assert.equal(p.releaseClause,undefined);
  } finally {cleanup()}
});

test("NHL renewal desk shows the required clubs, enforces them and saves the negotiated list",async()=>{
  const {default: Desk}=await import("../src/ui/ContractCenter");
  const {state,edit}=harness(ensureManagementState(newGame("PIT",260027,"en")));
  const view=()=>React.createElement(Desk,{game:state.game,edit,onChooseStrategy:()=>{}});
  const page=render(view());
  try {
    const club=()=>state.game.teams.find(t=>t.id==="PIT")!;
    const p=club().players.find(x=>x.name==="Evgeni Malkin")!;
    fireEvent.click(within(page.container.querySelector("nav.dr-nav") as HTMLElement).getByText("Negotiations"));
    fireEvent.change(screen.getByLabelText("Contract player"),{target:{value:p.id}});
    const submit=()=>page.container.querySelector<HTMLButtonElement>(".neg-actions .neg-primary")!;
    assert.ok(submit().disabled);
    fireEvent.click(page.container.querySelector(".nt-ask button")!);
    assert.equal(page.container.querySelectorAll(".nt-clubs button").length,31);
    const chosen=page.container.querySelector<HTMLButtonElement>('.nt-clubs [aria-pressed="true"]')!;
    fireEvent.click(chosen);
    assert.ok(submit().disabled);
    fireEvent.click(chosen);
    assert.ok(!submit().disabled);
    fireEvent.click(submit());
    const ext=club().players.find(x=>x.id===p.id)!.extension!;
    assert.equal(ext.tradeProtection?.kind,"M-NTC");
    assert.ok(ext.tradeProtection!.teams.includes(chosen.textContent!));
  } finally {cleanup()}
});
test("incoming trade opens the exact counteroffer and requires explicit confirmation",async()=>{
  const {generateInboxEvents}=await import("../src/engine/inbox");
  const {openCalls}=await import("../src/engine/tradeCalls");
  const {state,edit}=harness(ensureManagementState(newGame("TOR",5150,"en")));
  const g=state.game;
  g.calendar!.date="2026-11-22";g.calendar!.day=72;
  for(const t of g.teams)if(t.id!==g.user)t.aiProfile!.strategy="stanley-cup";
  generateInboxEvents(g);
  const event=openCalls(g)[0],b=event.bid;
  const before=g.transactions?.length??0;
  const view=()=>React.createElement(TradeCenter,{game:state.game,edit});
  const page=render(view());
  try{
    const click=(selector:string)=>{
      const el=page.container.querySelector(selector);
      assert.ok(el,selector);
      fireEvent.click(el);
    };
    click(".fo-counter");
    const names=g.teams.flatMap(t=>t.players.filter(p=>p.id===b.take||p.id===b.give).map(p=>p.name));
    const contents=page.container.querySelector(".trade-offer-card")!.textContent!;
    for(const n of names)assert.ok(contents.includes(n));
    for(const id of b.picks){
      const pick=g.draftAssets!.find(p=>p.id===id)!;
      assert.ok(contents.includes(pick.year+" R"+pick.round));
    }
    click(".fo-accept");
    assert.equal(state.game.transactions?.length??0,before);
    click(".fo-confirm");
    page.rerender(view());
    assert.equal(state.game.transactions?.length,before+1);
    assert.equal(page.container.querySelector(".call-desk"),null);
  }finally{cleanup()}
});
