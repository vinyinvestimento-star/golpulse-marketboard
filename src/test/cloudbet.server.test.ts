import { afterEach,describe,expect,it,vi } from "vitest";
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetModules();});
describe("The Odds API adapter",()=>{
 it("normalizes events, bookmakers and decimal prices",async()=>{
  vi.stubEnv("THE_ODDS_API_KEY","test-secret");vi.stubEnv("THE_ODDS_API_SPORT_KEYS","soccer_epl");
  const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify([{id:"e1",sport_key:"soccer_epl",sport_title:"EPL",commence_time:new Date(Date.now()+3600000).toISOString(),home_team:"Home FC",away_team:"Away FC",bookmakers:[{key:"bk",title:"Book A",markets:[{key:"h2h",last_update:new Date().toISOString(),outcomes:[{name:"Home FC",price:1.8},{name:"Away FC",price:2.1},{name:"Draw",price:3.2}]},{key:"totals",last_update:new Date().toISOString(),outcomes:[{name:"Over",price:1.9,point:2.5}]}]}]}]),{status:200,headers:{"x-requests-remaining":"400","x-requests-used":"100"}}));
  vi.stubGlobal("fetch",fetchMock);const{fetchOddsApiFeed}=await import("@/lib/odds-api.server");const r=await fetchOddsApiFeed();
  expect(r.configured).toBe(true);expect(r.events).toHaveLength(1);expect(r.events[0]?.phase).toBe("PRE-LIVE");expect(r.events[0]?.selections.map(x=>x.price)).toEqual([1.8,2.1,3.2,1.9]);expect(r.events[0]?.selections[0]?.bookmaker).toBe("Book A");expect(String(fetchMock.mock.calls[0]?.[0])).toContain("markets=h2h%2Cspreads%2Ctotals");expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({"x-api-key":"test-secret"});expect(r.requestsRemaining).toBe(400);
 });
 it("does not call API without server key",async()=>{vi.stubEnv("THE_ODDS_API_KEY","");const f=vi.fn();vi.stubGlobal("fetch",f);const{fetchOddsApiFeed}=await import("@/lib/odds-api.server");const r=await fetchOddsApiFeed();expect(r.configured).toBe(false);expect(r.events).toEqual([]);expect(f).not.toHaveBeenCalled();});
 it("classifies events whose start time passed as live",async()=>{vi.stubEnv("THE_ODDS_API_KEY","x");vi.stubEnv("THE_ODDS_API_SPORT_KEYS","soccer_epl");vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json([{id:"live",commence_time:new Date(Date.now()-60000).toISOString(),home_team:"A",away_team:"B",bookmakers:[]}])));const{fetchOddsApiFeed}=await import("@/lib/odds-api.server");const r=await fetchOddsApiFeed();expect(r.events[0]?.phase).toBe("AO VIVO");});
});
