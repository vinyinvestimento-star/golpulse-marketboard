import { RequestWork } from "./request-work.server";
const BASE="https://api.the-odds-api.com/v4";
const DEFAULT_SPORTS=["soccer_brazil_campeonato","soccer_epl","soccer_spain_la_liga","soccer_italy_serie_a","soccer_germany_bundesliga","soccer_france_ligue_one","soccer_uefa_champs_league"];
const CACHE_MS=60_000,MARKETS="h2h,spreads,totals";
export type OddsSelection={bookmaker:string;outcome:string;price:number;point:number|null;marketKey:string;updatedAt:string|null};
export type OddsEvent={id:string;name:string;competition:string;home:string;away:string;status:string;phase:"PRE-LIVE"|"AO VIVO";startTime:string|null;selections:OddsSelection[];source:"the-odds-api"};
export type OddsFeed={configured:boolean;updatedAt:number|null;events:OddsEvent[];requestsRemaining:number|null;requestsUsed:number|null;error?:string};
const work=new RequestWork<OddsEvent[]>();let cache:{at:number;events:OddsEvent[];remaining:number|null;used:number|null}|undefined;
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"?v as Record<string,unknown>:{};
const str=(v:unknown)=>typeof v==="string"||typeof v==="number"?String(v):"";
const num=(v:unknown):number|null=>{const n=Number(v);return Number.isFinite(n)?n:null};
function sports(){return(process.env["THE_ODDS_API_SPORT_KEYS"]||DEFAULT_SPORTS.join(",")).split(",").map(x=>x.trim()).filter(x=>x.startsWith("soccer_"))}
function normalize(raw:unknown,now:number):OddsEvent|null{
 const e=obj(raw),id=str(e["id"]),home=str(e["home_team"]),away=str(e["away_team"]);if(!id||!home||!away)return null;
 const startTime=str(e["commence_time"])||null,kickoff=startTime?Date.parse(startTime):NaN,phase=Number.isFinite(kickoff)&&kickoff<=now?"AO VIVO":"PRE-LIVE",selections:OddsSelection[]=[];
 for(const b0 of Array.isArray(e["bookmakers"])?e["bookmakers"]:[]){const b=obj(b0),bookmaker=str(b["title"])||str(b["key"])||"Casa não identificada";
  for(const m0 of Array.isArray(b["markets"])?b["markets"]:[]){const m=obj(m0),marketKey=str(m["key"]);if(!["h2h","spreads","totals"].includes(marketKey))continue;
   const updatedAt=str(m["last_update"])||null,last=updatedAt?Date.parse(updatedAt):NaN;if(Number.isFinite(last)&&now-last>600000)continue;
   for(const o0 of Array.isArray(m["outcomes"])?m["outcomes"]:[]){const o=obj(o0),price=num(o["price"]);if(price===null||price<=1)continue;selections.push({bookmaker,outcome:str(o["name"]),price,point:num(o["point"]),marketKey,updatedAt});}
  }
 }
 return{id,name:`${home} x ${away}`,competition:str(e["sport_title"])||str(e["sport_key"]),home,away,status:phase==="AO VIVO"?"IN_PLAY_BY_START_TIME":"UPCOMING",phase,startTime,selections,source:"the-odds-api"};
}
async function one(key:string,sport:string,regions:string){const p=new URLSearchParams({regions,markets:MARKETS,oddsFormat:"decimal",dateFormat:"iso"});const r=await fetch(`${BASE}/sports/${encodeURIComponent(sport)}/odds?${p}`,{headers:{"x-api-key":key,Accept:"application/json"},signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error(`The Odds API (${sport}) respondeu HTTP ${r.status}`);const data:unknown=await r.json();return{rows:Array.isArray(data)?data:[],remaining:num(r.headers.get("x-requests-remaining")),used:num(r.headers.get("x-requests-used"))};}
export async function fetchOddsApiFeed():Promise<OddsFeed>{
 const key=process.env["THE_ODDS_API_KEY"];if(!key)return{configured:false,updatedAt:null,events:[],requestsRemaining:null,requestsUsed:null,error:"Configure THE_ODDS_API_KEY nos Secrets do servidor."};
 if(cache&&Date.now()-cache.at<CACHE_MS)return{configured:true,updatedAt:cache.at,events:cache.events,requestsRemaining:cache.remaining,requestsUsed:cache.used};
 try{const keys=sports();if(!keys.length)throw new Error("Configure THE_ODDS_API_SPORT_KEYS com chaves soccer_ válidas.");
  const result=await work.run("the-odds-api-soccer",async()=>{const responses=await Promise.all(keys.map(s=>one(key,s,process.env["THE_ODDS_API_REGIONS"]||"eu,uk,au,us"))),map=new Map<string,OddsEvent>(),now=Date.now();for(const response of responses)for(const row of response.rows){const e=normalize(row,now);if(!e)continue;const old=map.get(e.id);if(old)old.selections.push(...e.selections);else map.set(e.id,e);}const rem=responses.map(x=>x.remaining).filter((x):x is number=>x!==null),used=responses.map(x=>x.used).filter((x):x is number=>x!==null);return{events:[...map.values()],remaining:rem.length?Math.min(...rem):null,used:used.length?Math.max(...used):null};});
  cache={at:Date.now(),events:result.events,remaining:result.remaining,used:result.used};return{configured:true,updatedAt:cache.at,events:cache.events,requestsRemaining:cache.remaining,requestsUsed:cache.used};
 }catch(e){return{configured:true,updatedAt:null,events:[],requestsRemaining:null,requestsUsed:null,error:e instanceof Error?e.message:"Falha ao consultar The Odds API."};}
}
