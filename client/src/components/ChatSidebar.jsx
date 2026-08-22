import React, { useEffect, useState } from "react";
import { getConversations } from "../services/messageService";
import "./ChatSidebar.css";

function getId(value) {
  if (!value) return null;

  if (typeof value === "string") {
    return value;
  }

  return value._id || value.id || null;
}

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function ChatSidebar({ activeId, onSelectChat, onNewChat }) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==========================================
  // LOAD CONVERSATIONS
  // ==========================================

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getConversations();

      console.log("SIDEBAR CONVERSATIONS:", data);

      setConversations(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Sidebar conversation error:", error);

      setConversations([]);

      setError(error.message || "Failed to load conversations");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // GET USER
  // ==========================================

  const getUser = (conversation) => {
    return (
      conversation?.user ||
      conversation?.participant ||
      conversation?.otherUser ||
      null
    );
  };

  // ==========================================
  // CLICK CHAT
  // ==========================================

  const handleSelect = (conversation) => {
    const user = getUser(conversation);

    const userId = getId(user);

    if (!userId) {
      console.error("Conversation does not contain user ID:", conversation);

      return;
    }

    onSelectChat(userId, conversation);
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <aside className="chat-sidebar">
      {/* HEADER */}

      <div className="chat-sidebar-header">
        <div>
          <h2>Messages</h2>

          <span>{conversations.length} conversations</span>
        </div>

        <button type="button" onClick={onNewChat} className="new-chat-btn">
          +
        </button>
      </div>

      {/* SEARCH / STATUS */}

      {loading && <div className="sidebar-state">Loading conversations...</div>}

      {error && !loading && (
        <div className="sidebar-error">
          <p>{error}</p>

          <button type="button" onClick={loadConversations}>
            Retry
          </button>
        </div>
      )}

      {/* CONVERSATIONS */}

      {!loading && !error && conversations.length === 0 && (
        <div className="sidebar-state">
          <h3>No conversations</h3>

          <p>Click + to search for a user and start chatting.</p>
        </div>
      )}

      {!loading && !error && conversations.length > 0 && (
        <div className="conversation-list">
          {conversations.map((conversation) => {
            const user = getUser(conversation);

            const userId = getId(user);

            const name = user?.name || user?.username || user?.email || "User";

            const lastMessage = conversation?.lastMessage || "No messages yet";

            return (
              <button
                type="button"
                key={conversation._id || conversation.conversationId || userId}
                className={`conversation-item ${
                  activeId === userId ? "active" : ""
                }`}
                onClick={() => handleSelect(conversation)}
              >
                <div className="conversation-avatar">
                  {user?.avatar ? (
                    <img src={user.avatar} alt={name} />
                  ) : (
                    initials(name)
                  )}
                </div>

                <div className="conversation-info">
                  <div className="conversation-top">
                    <strong>{name}</strong>

                    {conversation?.lastMessageAt && (
                      <span>
                        {new Date(
                          conversation.lastMessageAt,
                        ).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>

                  <div className="conversation-bottom">
                    <span>{lastMessage}</span>

                    {conversation?.unreadCount > 0 && (
                      <b>{conversation.unreadCount}</b>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
}
