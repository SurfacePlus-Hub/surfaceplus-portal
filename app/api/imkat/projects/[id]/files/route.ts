import { PayloadTooLarge, readLimitedBytes, UPLOAD_BODY_LIMIT } from "@/lib/body";
import { appPortal } from "@/lib/imkat-app";
import { json, requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await context.params;
  let bytes: Uint8Array;
  try {
    bytes = await readLimitedBytes(request, UPLOAD_BODY_LIMIT);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "That file is too large." }, 413);
    return json({ error: "That file didn't upload. Retry." }, 400);
  }
  const name = (request.headers.get("x-file-name") || "upload.bin").slice(0, 120);
  const stageId = request.headers.get("x-stage-id");
  try {
    await appPortal().addFile(
      { id: user.contactId, name: user.name, role: user.role, clientId: user.companyId },
      id,
      stageId,
      "",
      name,
      request.headers.get("content-type") || "application/octet-stream",
      bytes,
    );
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error && error.message === "not_found" ? "Not found." : "That file didn't upload. Retry.";
    return json({ error: message }, error instanceof Error && error.message === "not_found" ? 404 : 400);
  }
}
