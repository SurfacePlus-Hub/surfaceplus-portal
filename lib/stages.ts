import { factDate, hedgeDate } from "@/lib/format";
import type { FulfillmentMethod, StageId } from "@/lib/types";

export const STAGE_LABEL: Record<StageId, string> = {
  quoting: "Quote in progress",
  quote_sent: "Quote sent",
  ordered: "Ordered",
  at_warehouse: "Arrived at our warehouse",
  in_shop: "In our cabinet shop",
  delivery_scheduled: "Delivery scheduled",
  delivered: "Delivered",
};

export function stageLabel(stage: StageId, method: FulfillmentMethod | null): string {
  if (stage === "delivery_scheduled" && method === "pickup") return "Pickup scheduled";
  return STAGE_LABEL[stage];
}

function planSentence(label: string, method: FulfillmentMethod | null): string {
  const day = label.match(/around\s+(\d{1,2}\/\d{1,2})/i)?.[1];
  if (day) {
    const noun = method === "pickup" ? "Pickup" : "Delivery";
    return `${noun} is expected around ${day}.`;
  }
  if (label === "Timing is being confirmed") return "Timing is being confirmed.";
  return "The date is not set yet.";
}

export function describeStage(input: {
  stage: StageId;
  expectedLabel: string;
  method: FulfillmentMethod | null;
  note: string | null;
}): string {
  const plan = planSentence(input.expectedLabel, input.method);
  const place =
    input.method === "pickup"
      ? "This one is set for pickup at our Sacramento warehouse."
      : input.method === "delivery"
        ? "This one is set for delivery."
        : "";
  const caution = "We don't promise an exact arrival time.";
  let text: string;
  switch (input.stage) {
    case "quoting":
      text = `We're preparing the quote. Nothing is ordered until you approve it. ${plan}`;
      break;
    case "quote_sent":
      text = `The quote is with you. Nothing is ordered until you approve it. ${plan} We don't lock a date until the quote is accepted.`;
      break;
    case "ordered":
      text = `This is ordered. We'll update you when it reaches our warehouse. ${plan} ${place} ${caution}`;
      break;
    case "at_warehouse":
      text = `It's at our warehouse on Dry Creek Rd. ${place || "We'll schedule delivery or pickup with you."} ${plan} ${caution}`;
      break;
    case "in_shop":
      text = `Our cabinet shop is preparing this. ${plan} We'll confirm before it leaves the shop. ${caution}`;
      break;
    case "delivery_scheduled":
      text = `${place || "It's on the board."} ${plan} ${caution} We'll confirm before it goes out.`;
      break;
    case "delivered":
      text = "This has been delivered. Call us if something needs attention.";
      break;
    default:
      text = plan;
  }
  const extra = input.note?.trim();
  return [text.replace(/\s+/g, " ").trim(), extra].filter(Boolean).join(" ");
}

export function presentTiming(input: {
  stage: StageId;
  expectedIso: string | null;
  deliveredIso: string | null;
  now?: Date;
}): { expectedLabel: string; deliveredLabel: string | null } {
  if (input.stage === "delivered") {
    const day = factDate(input.deliveredIso);
    return {
      expectedLabel: day ? `Delivered ${day}` : "Delivered",
      deliveredLabel: day ? `Delivered ${day}` : "Delivered",
    };
  }
  return { expectedLabel: hedgeDate(input.expectedIso, input.now), deliveredLabel: null };
}
