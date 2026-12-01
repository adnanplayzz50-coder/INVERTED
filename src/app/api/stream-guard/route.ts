import { NextRequest,NextResponse } from "next/server";
export const runtime="nodejs";
const denied=new Set(["localhost","127.0.0.1","0.0.0.0","::1"]);
export async function POST(req:NextRequest){
 try{
  const body=await req.json();const raw=typeof body.url==="string"?body.url.trim():"";
  if(!raw||raw.length>2048)return NextResponse.json({error:"Enter a valid provider embed URL."},{status:400});
  const url=new URL(raw);
  if(url.protocol!=="https:"||url.username||url.password||denied.has(url.hostname.toLowerCase()))return NextResponse.json({error:"Only public HTTPS embed URLs are allowed."},{status:400});
  const configured=(process.env.STREAM_EMBED_HOSTS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!configured.length)return NextResponse.json({error:"No stream providers are allowlisted yet. Add STREAM_EMBED_HOSTS in the server environment."},{status:503});
  const host=url.hostname.toLowerCase();
  const allowed=configured.some(domain=>host===domain||host.endsWith("."+domain));
  if(!allowed)return NextResponse.json({error:"This stream host is not allowlisted."},{status:403});
  url.hash="";
  return NextResponse.json({embedUrl:url.toString(),popupGuard:"sandbox",allowed:true},{headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return NextResponse.json({error:"Invalid request URL."},{status:400});}
}