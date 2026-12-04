import { fetchCloudbetOdds } from "./cloudbet.server";
export type CloudbetDashboardSelection={bookmaker:string;outcome:string;price:number;point:number|null;marketKey:string;updatedAt:string|null};
export type CloudbetDashboardEvent={id:string;name:string;competition:string;home:string;away:string;status:string;phase:"PRE-LIVE"|"AO VIVO";startTime:string|null;selections:CloudbetDashboardSelection[];source:"cloudbet"};
const day=(ms:number)=>new Date(ms).toISOString().slice(0,10);
type Fixture={matchId:string;league:string;home:string;away:string;kickoff:number};
export async function fetchCloudbetDashboardFeed(){
 const key=process.env["ISPORTS_API_KEY"];
 if(!key)return{configured:false,updatedAt:null,events:[],error:"Configure ISPORTS_API_KEY nos Secrets do servidor."};
 const now=Date.now(),date=day(now);
 try{
  const response=await fetch(`https://api.isportsapi.com/sport/football/schedule/basic?date=${date}&api_key=${encodeURIComponent(key)}`,{signal:AbortSignal.timeout(8000),redirect:"manual"});
  if(!response.ok)throw new Error(`iSports Schedule respondeu HTTP ${response.status}.`);
  const payload=await response.json() as {code?:number;data?:unknown[]};
  if(payload.code!==0||!Array.isArray(payload.data))throw new Error("Calendário iSports inválido ou sem acesso ao endpoint.");
  const fixtures:Fixture[]=payload.data.flatMap(raw=>{if(!raw||typeof raw!=="object")return[];const x=raw as Record<string,unknown>,matchId=String(x["matchId"]??""),home=String(x["homeName"]??""),away=String(x["awayName"]??""),kickoff=Number(x["matchTime"])*1000;if(!matchId||!home||!away||!Number.isFinite(kickoff)||kickoff<now-2*3600000||kickoff>now+24*3600000)return[];return[{matchId,league:String(x["leagueName"]??"Competição não informada"),home,away,kickoff}];});
  const result=await fetchCloudbetOdds(fixtures.map(f=>({id:f.matchId,home:f.home,away:f.away,kickoff:f.kickoff})));
  const events=fixtures.flatMap(f=>{const odds=result.odds[f.matchId];if(!odds)return[];const selections=odds.lines.flatMap(line=>line.picks.map(p=>({bookmaker:"Cloudbet",outcome:p.label,price:p.price,point:null,marketKey:line.key==="1x2"?"h2h":line.key==="goals"?"totals":line.key==="ah"?"spreads":line.key==="corners"?"corners":"btts",updatedAt:new Date(odds.updatedAt).toISOString()})));return[{id:String(odds.eventId),name:f.home+" x "+f.away,competition:f.league,home:f.home,away:f.away,status:odds.live?"IN_PLAY":"UPCOMING",phase:odds.live?"AO VIVO" as const:"PRE-LIVE" as const,startTime:new Date(f.kickoff).toISOString(),selections,source:"cloudbet" as const}];});
  return{configured:true,updatedAt:result.fetchedAt,events,health:result.health,error:result.error};
 }catch(error){return{configured:true,updatedAt:null,events:[],error:error instanceof Error?error.message:"Cloudbet indisponível."};}
}
