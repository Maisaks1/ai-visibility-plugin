import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { classifyVisit, sendAiLog } from "./lib/ai-log";

/**
 * Notes visits from AI tools (their crawlers, and people clicking through
 * from an AI answer) in the AI visits sheet. See lib/ai-log.ts.
 * The page is served as usual: the note is sent after the response.
 *
 * Next.js 15 and older: save as middleware.ts and keep the name `middleware`.
 * Next.js 16 and newer: save as proxy.ts and rename the function to `proxy`.
 * If the site already has one of these files, add the two lines inside the
 * existing function instead of replacing it.
 */
export function middleware(request: NextRequest, event: NextFetchEvent) {
  const visit = classifyVisit(request);
  if (visit) event.waitUntil(sendAiLog(visit));
  return NextResponse.next();
}

// Pages only: not the API, Next.js files, or anything with a file ending
// (images, sitemap.xml, robots.txt).
export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
