import React, { useEffect, useRef, useState } from "react";
import "./styles.css";

const DEFAULT_CONTACTS = [
  { id: 1, name: "Amara Osei", preview: "Sent over the files", signal: 4 },
  { id: 2, name: "Devon Ray", preview: "Sounds good, see you then", signal: 3 },
  { id: 3, name: "Priya Nair", preview: "Typing…", signal: 0 },
  { id: 4, name: "Liam Foster", preview: "Thanks!", signal: 0 },
];

const DEFAULT_MESSAGES = {
  1: [
    { id: "m1", from: "them", text: "Hey! Got a minute?", time: "09:14" },
    { id: "m2", from: "me", text: "Sure, what's up?", time: "09:15" },
    {
      id: "m3",
      from: "them",
      text: "Sent over the files for review.",
      time: "09:16",
    },
  ],
  2: [
    {
      id: "m1",
      from: "them",
      text: "Sounds good, see you then.",
      time: "08:02",
    },
  ],
  3: [
    {
      id: "m1",
      from: "me",
      text: "Let me know when you're free.",
      time: "Yesterday",
    },
  ],
  4: [{ id: "m1", from: "them", text: "Thanks!", time: "Mon" }],
};

function initials(name) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function SignalBars({ strength = 0 }) {
  return (
    <div className={`signal-bars strength-${strength}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

/**
 * Chat
 * Props:
 *  - contacts: optional array of { id, name, preview, signal (0-4) }
 *  - initialMessages: optional map of contactId -> message[]
 *  - currentUserName: optional label for header context
 */
export default function Chat({
  contacts = DEFAULT_CONTACTS,
  initialMessages = DEFAULT_MESSAGES,
  currentUserName = "You",
}) {
  const [activeId, setActiveId] = useState(contacts[0]?.id ?? null);
  const [messagesByContact, setMessagesByContact] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const listEndRef = useRef(null);

  const activeContact = contacts.find((c) => c.id === activeId) || contacts[0];
  const activeMessages =
    (activeContact && messagesByContact[activeContact.id]) || [];
  const activeOnline = (activeContact?.signal ?? 0) > 0;

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "end" });
  }, [activeMessages, activeId]);

  function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeContact) return;

    const newMessage = {
      id: `m${Date.now()}`,
      from: "me",
      text,
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setMessagesByContact((prev) => ({
      ...prev,
      [activeContact.id]: [...(prev[activeContact.id] || []), newMessage],
    }));
    setDraft("");
  }

  function selectContact(id) {
    setActiveId(id);
    setSidebarOpen(false);
  }

  return (
    <div className="chat-screen">
      <aside className={`chat-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <h2 className="sidebar-title">Messages</h2>
          <p className="sidebar-subtitle">
            <span className="freq-dot" />
            {currentUserName} · on air
          </p>
        </div>
        <div className="dial-line" />
        <ul className="contact-list">
          {contacts.map((c) => (
            <li
              key={c.id}
              className={`contact-item ${activeContact?.id === c.id ? "active" : ""}`}
              onClick={() => selectContact(c.id)}
            >
              <div className="avatar">{initials(c.name)}</div>
              <div className="contact-meta">
                <div className="contact-name">{c.name}</div>
                <div className="contact-preview">{c.preview}</div>
              </div>
              <SignalBars strength={c.signal} />
            </li>
          ))}
        </ul>
      </aside>

      <section className="chat-main">
        <header className="chat-header">
          <div className="chat-header-info">
            <button
              className="menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle contact list"
            >
              ☰
            </button>
            {activeContact && (
              <div className="avatar">{initials(activeContact.name)}</div>
            )}
            <div>
              <div className="chat-header-name">
                {activeContact ? activeContact.name : "Select a contact"}
              </div>
              {activeContact && (
                <div
                  className={`chat-header-status ${activeOnline ? "is-online" : ""}`}
                >
                  {activeOnline ? (
                    <>
                      <span className="mini-wave">
                        <span style={{ height: "40%", animationDelay: "0s" }} />
                        <span
                          style={{ height: "100%", animationDelay: "0.15s" }}
                        />
                        <span
                          style={{ height: "65%", animationDelay: "0.3s" }}
                        />
                      </span>
                      Receiving clearly
                    </>
                  ) : (
                    "Off air"
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="message-list">
          {activeMessages.map((m) => (
            <div
              key={m.id}
              className={`message-row ${m.from === "me" ? "mine" : ""}`}
            >
              <div className="message-bubble">
                {m.text}
                <span className="message-time">{m.time}</span>
              </div>
            </div>
          ))}
          <div ref={listEndRef} />
        </div>

        <form className="chat-input-bar" onSubmit={handleSend}>
          <input
            className="chat-input"
            type="text"
            placeholder="> type your message_"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="send-btn" type="submit" disabled={!draft.trim()}>
            ➤
          </button>
        </form>
      </section>
    </div>
  );
}
