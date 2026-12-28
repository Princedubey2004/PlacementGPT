import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { isGeminiConfigured } from "@/lib/gemini";

/**
 * Reports whether the Gemini integration is configured on this deployment.
 * Used by the app (and by anyone checking the deployment) to tell the
 * difference between "AI questions unavailable" and "AI questions failed".
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    configured: isGeminiConfigured(),
    model: process.env.GEMINI_MODEL || "gemini-1.5-pro-latest",
    provider: "google-generative-ai-rest",
  });
}
