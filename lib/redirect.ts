export function seeOther(path: string): Response {
  const safe = path.startsWith("/") && !path.startsWith("//") ? path : "/login";
  return new Response(null, { status: 303, headers: { Location: safe } });
}
