import { NextResponse, type NextRequest } from "next/server";

const privateExtension =
  /\.(?:bak|sql|dump|zip|map|log|pem|key|pfx|p12|sqlite3?|bundle|old|orig)(?:$|\/)/i;
const debugPath = /^\/(?:api\/)?(?:debug|_debug|__debug__|__debugger__|phpinfo\.php)(?:$|\/)/i;

function isPrivatePath(pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname).replaceAll("\\", "/");
  } catch {
    return true;
  }

  // Only the root discovery directory is public. Hidden files inside it are not.
  const hidden = path
    .split("/")
    .some((part, index) => part.startsWith(".") && !(index === 1 && part === ".well-known"));
  return hidden || privateExtension.test(path) || debugPath.test(path);
}

export function proxy(request: NextRequest) {
  if (isPrivatePath(request.nextUrl.pathname)) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  }
  return NextResponse.next();
}

// Skip compiled asset requests. Production source maps are disabled at build time.
export const config = {
  matcher: ["/((?!_next/static/|_next/image).*)", "/_next/static/:path*.map"],
};
