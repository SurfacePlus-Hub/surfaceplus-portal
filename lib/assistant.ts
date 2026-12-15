import { PAY_URL, PHONE_DISPLAY } from "@/lib/policy";
import { formatMoney } from "@/lib/format";
import type { InvoiceState, StageId } from "@/lib/types";

export type AssistantOrder = {
  number: string;
  job: string;
  stage: StageId;
  stageLabel: string;
  expectedLabel: string;
  deliveredLabel: string | null;
  invoice: InvoiceState;
  openBalanceCents: number;
  totalCents: number;
  method: "delivery" | "pickup" | null;
  blurb: string;
};

export type AssistantResult = {
  text: string;
  handoff: boolean;
  reorderOrderNumber: string | null;
};

const STOP = new Set([
  "reorder",
  "order",
  "again",
  "same",
  "please",
  "want",
  "need",
  "delivery",
  "about",
  "this",
  "that",
  "with",
  "from",
  "your",
  "have",
  "what",
  "when",
  "where",
  "does",
  "will",
  "would",
  "could",
  "should",
  "there",
  "their",
  "them",
  "just",
  "like",
  "into",
  "items",
  "materials",
]);

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

const OTHER_STOP = new Set([
  ...STOP,
  "show",
  "orders",
  "account",
  "accounts",
  "company",
  "customer",
  "customers",
  "builder",
  "builders",
  "status",
  "open",
  "only",
  "mine",
]);

function mentionsOtherCustomer(message: string, orders: AssistantOrder[], companyName: string): boolean {
  if (/\b(other customer|another customer|someone else|their orders|another builder|another company|other company)\b/i.test(message)) {
    return true;
  }
  if (!/\b(show|see|pull up|look up)\b/i.test(message) || !/\b(orders?|accounts?|jobs?)\b/i.test(message)) return false;
  const haystack = `${companyName} ${orders.map((order) => `${order.job} ${order.blurb} ${order.number}`).join(" ")}`.toLowerCase();
  const leftovers = message
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !OTHER_STOP.has(word) && !haystack.includes(word));
  return leftovers.length > 0;
}

function timingSentence(order: AssistantOrder): string {
  const how = order.method === "pickup" ? "Pickup" : "Delivery";
  const around = order.expectedLabel.match(/around\s+(\d{1,2}\/\d{1,2})/i);
  let when = order.expectedLabel.endsWith(".") ? order.expectedLabel : `${order.expectedLabel}.`;
  if (around) when = `${how} is expected around ${around[1]}.`;
  else if (/date to be confirmed/i.test(order.expectedLabel)) when = "The date isn't set yet.";
  else if (/timing is being confirmed/i.test(order.expectedLabel)) when = "Timing is being confirmed.";
  else if (order.deliveredLabel) when = `${order.deliveredLabel}.`;
  return `${order.number} — ${when} ${order.stageLabel}. We don't promise an exact arrival time.`;
}

function asksHidden(message: string): boolean {
  return /\b(margin|markup|wholesale|vendor|vendors|supplier|suppliers|manufacturer)\b/i.test(message) ||
    /\b(your cost|our cost|cost price|what do you pay|internal price)\b/i.test(message);
}

function orderNumber(message: string): string | null {
  const match = message.toUpperCase().match(/S\d{4,6}/);
  return match ? match[0] : null;
}

function matchOrders(message: string, orders: AssistantOrder[]): AssistantOrder[] {
  const number = orderNumber(message);
  if (number) return orders.filter((order) => order.number.toUpperCase() === number);
  const words = message
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !STOP.has(word));
  if (!words.length) return [];
  return orders.filter((order) => {
    const haystack = `${order.job} ${order.blurb} ${order.number} ${order.stageLabel}`.toLowerCase();
    return words.some((word) => haystack.includes(word));
  });
}

function listOrders(orders: AssistantOrder[]): string {
  if (!orders.length) return "I don't see any orders on your account yet.";
  return orders
    .slice(0, 6)
    .map((order) => {
      const where = order.job ? `${order.job} — ` : "";
      return `${order.number} — ${where}${order.stageLabel}. ${order.expectedLabel}.`;
    })
    .join("\n");
}

function balanceReply(orders: AssistantOrder[]): string {
  const due = orders.filter((order) => order.openBalanceCents > 0);
  const total = due.reduce((sum, order) => sum + order.openBalanceCents, 0);
  if (total <= 0) return "There's no open balance on your account.";
  const lines = due.map((order) => `${order.number}: ${formatMoney(order.openBalanceCents)} open`).join("\n");
  return `Your open balance is ${formatMoney(total)}.\n${lines}\nYou can pay at ${PAY_URL}.`;
}

export function answerQuestion(message: string, orders: AssistantOrder[], companyName: string): AssistantResult {
  const text = clean(message);
  const lower = text.toLowerCase();
  if (!text) {
    return {
      text: `I can look up orders, delivery timing, and the open balance for ${companyName}. I can also start a reorder for you to review.`,
      handoff: false,
      reorderOrderNumber: null,
    };
  }
  if (mentionsOtherCustomer(text, orders, companyName)) {
    return {
      text: `I can only see ${companyName} from this sign-in.`,
      handoff: false,
      reorderOrderNumber: null,
    };
  }
  if (asksHidden(text)) {
    return {
      text: "I can only share your prices, your balance, and where your order stands. I can't share supplier details or our costs.",
      handoff: false,
      reorderOrderNumber: null,
    };
  }
  if (/^(hi|hello|hey|help|what can you do)\b/.test(lower)) {
    return {
      text: `Ask me where an order is, when delivery is planned, or what you owe. I can also start a reorder from something you've bought before. I only see ${companyName}.`,
      handoff: false,
      reorderOrderNumber: null,
    };
  }

  const named = orderNumber(text);
  const namedOrder = named ? orders.find((order) => order.number.toUpperCase() === named) : undefined;
  if (named && !namedOrder) {
    return {
      text: `I don't see ${named} on the ${companyName} account. If that number looks right, we'll have someone check.`,
      handoff: true,
      reorderOrderNumber: null,
    };
  }

  const wantsReorder = /\bre-?order|order again|same as last|order the same|usual\b/i.test(text);
  const wantsBalance = /\b(owe|balance|invoice|unpaid|pay)\b/i.test(lower) || /\bhow much\b/i.test(lower);
  const wantsWhen = /\b(when|delivery|deliver|arrive|arrival|schedule|pickup|pick up|what time|eta)\b/i.test(lower);
  const wantsWhere = /\b(where|status|stage|track|update|order)\b/i.test(lower);

  if (wantsReorder) {
    let matches = matchOrders(text, orders);
    if (!matches.length) {
      const open = orders.filter((order) => order.stage !== "delivered" && order.stage !== "quoting");
      if (open.length === 1) matches = open;
    }
    if (matches.length === 1) {
      return {
        text: `I started a reorder from ${matches[0].number} for you to review. Change the quantities before you send it. This is not a confirmed order — Surface Plus will confirm pricing and the date.`,
        handoff: false,
        reorderOrderNumber: matches[0].number,
      };
    }
    if (matches.length > 1) {
      return {
        text: `Which order should I copy?\n${matches.map((order) => order.number).join(", ")}`,
        handoff: false,
        reorderOrderNumber: null,
      };
    }
    return {
      text: "I can start a reorder once you tell me the order number, like S06167.",
      handoff: false,
      reorderOrderNumber: null,
    };
  }

  if (wantsBalance && !wantsWhen) {
    if (namedOrder && namedOrder.openBalanceCents <= 0) {
      return {
        text: `There's no open balance on ${namedOrder.number}. Your price on that order is ${formatMoney(namedOrder.totalCents)}.`,
        handoff: false,
        reorderOrderNumber: null,
      };
    }
    return { text: balanceReply(namedOrder ? [namedOrder] : orders), handoff: false, reorderOrderNumber: null };
  }

  if (wantsWhen) {
    if (namedOrder?.stage === "delivered") {
      return {
        text: `${namedOrder.number} — ${namedOrder.deliveredLabel ?? "Delivered"}.`,
        handoff: false,
        reorderOrderNumber: null,
      };
    }
    const open = namedOrder ? [namedOrder] : orders.filter((order) => order.stage !== "delivered");
    const pool = open.filter((order) => order.stage !== "quoting" && order.stage !== "quote_sent");
    const quotes = open.filter((order) => order.stage === "quoting" || order.stage === "quote_sent");
    if (!pool.length && quotes.length) {
      return {
        text: quotes
          .map((order) => `${order.number} is still a quote, so there isn't a delivery date yet. We don't promise an exact arrival time.`)
          .join("\n"),
        handoff: false,
        reorderOrderNumber: null,
      };
    }
    if (!pool.length) {
      const last = orders.find((order) => order.stage === "delivered");
      return {
        text: last
          ? `I don't see an open delivery. The last one I have is ${last.number}, ${last.deliveredLabel ?? "delivered"}.`
          : "I don't see a delivery on your account yet.",
        handoff: false,
        reorderOrderNumber: null,
      };
    }
    const lines = pool.map(timingSentence);
    return { text: lines.join("\n"), handoff: false, reorderOrderNumber: null };
  }

  if (wantsWhere || namedOrder) {
    const pool = namedOrder ? [namedOrder] : orders;
    return { text: listOrders(pool), handoff: false, reorderOrderNumber: null };
  }

  return {
    text: `I can help with order status, delivery timing, your balance, or a reorder. For anything else, we'll have someone from Surface Plus reach out. If it's urgent, call ${PHONE_DISPLAY}.`,
    handoff: true,
    reorderOrderNumber: null,
  };
}
