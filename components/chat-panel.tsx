"use client";

import { useState } from "react";
import Link from "next/link";

type Message = { role: "user" | "assistant"; body: string; href?: string };

const PROMPTS = ["Where's my order?", "When is delivery?", "What do I owe?"];

export function ChatPanel({ initial }: { initial: Message[] }) {
  const [messages, setMessages] = useState<Message[]>(initial);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);

  async function send(value: string) {
    const message = value.trim();
    if (!message || pending) return;
    setText("");
    setPending(true);
    setMessages((current) => [...current, { role: "user", body: message }]);
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const body = (await response.json()) as { reply?: string; href?: string; error?: string };
    setPending(false);
    setMessages((current) => [
      ...current,
      { role: "assistant", body: body.reply || body.error || "I couldn't answer that.", href: body.href },
    ]);
  }

  return (
    <>
      <div className="chips">
        {PROMPTS.map((prompt) => (
          <button key={prompt} className="button secondary" type="button" onClick={() => void send(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <div className="chat-log">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`bubble ${message.role}`}>
            {message.body}
            {message.href ? (
              <div>
                <Link href={message.href}>Review the reorder</Link>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Ask about your orders"
          maxLength={1000}
          aria-label="Message"
        />
        <button className="button" type="submit" disabled={pending}>
          Send
        </button>
      </form>
    </>
  );
}
