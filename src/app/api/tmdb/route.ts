import { NextRequest, NextResponse } from "next/server";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 const key=process.env.TMDB_API_KEY;
 if(!key)return NextResponse.json({code:"TMDB_NOT_CONFIGURED",error:"TMDB_API_KEY is not configured."},{status:503});
 const p=req.nextUrl.searchParams,type=p.get("type")||"movie",query=(p.get("query")||"").trim().slice(0,100),id=p.get("id"),media=p.get("mediaType")==="tv"?"tv":"movie";
 let path:string;
 if(type==="details"){if(!id||!/^\\d+$/.test(id))return NextResponse.json({error:"Valid title ID required."},{status:400});path="/"+media+"/"+id;}
 else if(type==="movie"||type==="tv")path=query?"/search/"+type:"/"+type+"/popular";
 else return NextResponse.json({error:"Unsupported catalogue request."},{status:400});
 const url=new URL("https://api.themoviedb.org/3"+path);url.searchParams.set("api_key",key);url.searchParams.set("language","en-US");url.searchParams.set("region","AE");if(query)url.searchParams.set("query",query);if(type==="details")url.searchParams.set("append_to_response","watch/providers");
 try{const r=await fetch(url,{headers:{Accept:"application/json"},next:{revalidate:type==="details"?3600:900}});if(!r.ok)return NextResponse.json({error:"TMDB request failed ("+r.status+")."},{status:r.status===401?502:r.status});return NextResponse.json(await r.json(),{headers:{"Cache-Control":"public, s-maxage=900, stale-while-revalidate=3600"}});}catch{return NextResponse.json({error:"Catalogue temporarily unavailable."},{status:502});}
}