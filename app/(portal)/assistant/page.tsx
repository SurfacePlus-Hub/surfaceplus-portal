import { ChatPanel } from "@/components/chat-panel";
import { recentChat } from "@/lib/store";
import { getPortalContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const context = await getPortalContext();
  if (!context) return null;
  const history = context.preview ? [] : await recentChat(context.user.contactId);
  return (
    <>
      <h1>Assistant</h1>
      <p className="lede">
        Ask where an order is, when delivery is planned, or what you owe. I only see {context.companyName}. I won&apos;t
        promise an exact arrival time.
      </p>
      <ChatPanel
        initial={
          history.length
            ? history.map((message) => ({ role: message.role === "user" ? "user" : "assistant", body: message.body }))
            : [{ role: "assistant", body: `I can help with ${context.companyName} orders, delivery plans, balances, and reorders.` }]
        }
      />
    </>
  );
}
