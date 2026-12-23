import {sensitiveApiDenial} from '@/lib/security/api-authorization';
import { NextResponse } from "next/server";

export async function POST(request: Request) {
 const denial=await sensitiveApiDenial(request);if(denial)return denial;
 // Legacy arbitrary prompts could bypass the new privacy policy. Use offline curated planner.
 return NextResponse.json({offline:true,message:"Use the offline trip planner or explicit account AI."},{headers:{"Cache-Control":"no-store"}});
}
