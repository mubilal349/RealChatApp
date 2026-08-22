import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./stylesheets/Chat.css";

import {
  getConversations,
  getMessages,
  sendMessage,
  markMessagesAsRead,
  createConversation,
  deleteMessage,
} from "../services/messageService";

import ChatSidebar from "../components/ChatSidebar";
import UserSearch from "../components/UserSearch";

import "./styles.css";

// ==========================================
// HELPERS
// ==========================================

function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function getUserId(user) {
  if (!user) return null;

  return String(user._id || user.id || "");
}

function normalizeMessages(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  if (Array.isArray(data?.messages)) {
    return data.messages;
  }

  return [];
}

// ==========================================
// CHAT
// ==========================================

export default function Chat() {
  const navigate = useNavigate();
  // ========================================
  // STATE
  // ========================================

  const [contacts, setContacts] = useState([]);

  const [activeId, setActiveId] = useState(null);

  const [messages, setMessages] = useState([]);

  const [draft, setDraft] = useState("");

  const [loadingContacts, setLoadingContacts] = useState(true);

  const [loadingMessages, setLoadingMessages] = useState(false);

  const [sending, setSending] = useState(false);

  const [error, setError] = useState("");

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [showUserSearch, setShowUserSearch] = useState(false);

  const listEndRef = useRef(null);

  // logout function
  const handleLogout = () => {
    const confirmed = window.confirm("Are you sure you want to logout?");

    if (!confirmed) return;

    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("activeChat");

    navigate("/login", { replace: true });
  };

  // ========================================
  // DELETE MESSAGE
  // ========================================

  const handleDeleteMessage = async (messageId) => {
    if (!messageId) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this message?",
    );

    if (!confirmed) {
      return;
    }

    try {
      setError("");

      console.log("Deleting message:", messageId);

      await deleteMessage(messageId);

      // Remove message immediately from UI
      setMessages((previousMessages) =>
        previousMessages.filter(
          (message) => String(message._id) !== String(messageId),
        ),
      );

      console.log("Message deleted successfully");
    } catch (error) {
      console.error("Delete message error:", error);

      setError(error.message || "Failed to delete message");
    }
  };

  // ========================================
  // CURRENT USER
  // ========================================

  const getCurrentUser = () => {
    try {
      const storedUser = localStorage.getItem("user");

      if (!storedUser) {
        return null;
      }

      return JSON.parse(storedUser);
    } catch (error) {
      console.error("Failed to parse stored user:", error);

      return null;
    }
  };

  const currentUser = getCurrentUser();

  const currentUserId = getUserId(currentUser);

  // ========================================
  // LOAD CONVERSATIONS
  // ========================================

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async (selectFirst = false) => {
    try {
      setLoadingContacts(true);

      setError("");

      const data = await getConversations();

      console.log("Conversations received:", data);

      const conversationList = Array.isArray(data) ? data : [];

      setContacts(conversationList);

      // --------------------------------------
      // Automatically select first conversation
      // --------------------------------------

      if (selectFirst && conversationList.length > 0) {
        const firstUser = conversationList[0]?.user;

        const firstUserId = getUserId(firstUser);

        if (firstUserId) {
          setActiveId(firstUserId);
        }
      }
    } catch (error) {
      console.error("Conversation loading error:", error);

      setError(error.message || "Failed to load conversations");

      setContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  };

  // ========================================
  // ACTIVE CONTACT
  // ========================================

  const activeContact = contacts.find((contact) => {
    const contactUserId = getUserId(contact?.user);

    return contactUserId === String(activeId);
  });

  // ========================================
  // LOAD MESSAGES
  // ========================================

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }

    loadMessages(activeId);
  }, [activeId]);

  const loadMessages = async (userId) => {
    try {
      setLoadingMessages(true);

      setError("");

      const response = await getMessages(userId);

      console.log("Messages received:", response);

      const messageList = normalizeMessages(response);

      setMessages(messageList);

      // --------------------------------------
      // Mark messages as read
      // --------------------------------------

      try {
        await markMessagesAsRead(userId);
      } catch (readError) {
        console.error("Mark messages read error:", readError);
      }
    } catch (error) {
      console.error("Message loading error:", error);

      setMessages([]);

      setError(error.message || "Failed to load messages");
    } finally {
      setLoadingMessages(false);
    }
  };

  // ========================================
  // AUTO SCROLL
  // ========================================

  useEffect(() => {
    listEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  // ========================================
  // SELECT CONTACT
  // ========================================

  const selectContact = (userId) => {
    if (!userId) {
      return;
    }

    setActiveId(String(userId));

    setSidebarOpen(false);

    setError("");

    setMessages([]);
  };

  // ========================================
  // CREATE / OPEN CONVERSATION
  // ========================================

  const openConversationWithUser = async (user) => {
    try {
      setError("");

      const userId = getUserId(user);

      if (!userId) {
        throw new Error("Selected user ID is missing");
      }

      // --------------------------------------
      // Create OR find existing conversation
      // --------------------------------------

      console.log("Creating/finding conversation with:", userId);

      const conversation = await createConversation(userId);

      console.log("Conversation:", conversation);

      const conversationId = conversation?._id || conversation?.id;

      if (!conversationId) {
        throw new Error("Conversation ID was not returned by server");
      }

      // --------------------------------------
      // Build sidebar contact
      // --------------------------------------

      const newContact = {
        conversationId,

        user,

        lastMessage: conversation?.lastMessage || "",

        lastMessageAt: conversation?.lastMessageAt || null,

        unreadCount: conversation?.unreadCount || 0,
      };

      // --------------------------------------
      // Add to contacts if not already there
      // --------------------------------------

      setContacts((previousContacts) => {
        const existingIndex = previousContacts.findIndex((contact) => {
          const existingUserId = getUserId(contact?.user);

          return existingUserId === userId;
        });

        // Existing contact
        if (existingIndex !== -1) {
          return previousContacts.map((contact, index) => {
            if (index !== existingIndex) {
              return contact;
            }

            return {
              ...contact,

              conversationId,

              user,

              lastMessage: contact.lastMessage || "",

              lastMessageAt: contact.lastMessageAt || null,

              unreadCount: contact.unreadCount || 0,
            };
          });
        }

        // New contact
        return [newContact, ...previousContacts];
      });

      // --------------------------------------
      // Open chat
      // --------------------------------------

      setActiveId(userId);

      // --------------------------------------
      // Close search
      // --------------------------------------

      setShowUserSearch(false);

      setSidebarOpen(false);

      console.log("Conversation opened:", conversationId);
    } catch (error) {
      console.error("Create conversation error:", error);

      setError(error.message || "Failed to create conversation");
    }
  };

  // ========================================
  // SEND MESSAGE
  // ========================================

  const handleSend = async (event) => {
    event.preventDefault();

    const text = draft.trim();

    if (!text) {
      return;
    }

    if (!activeId) {
      setError("Please select a conversation first.");

      return;
    }

    if (sending) {
      return;
    }

    try {
      setSending(true);

      setError("");

      // --------------------------------------
      // Find active contact
      // --------------------------------------

      let contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      // --------------------------------------
      // Make sure conversation exists
      // --------------------------------------

      let conversationId = contact?.conversationId;

      if (!conversationId) {
        console.log("No conversation ID. Creating conversation...");

        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;

        if (!conversationId) {
          throw new Error("Conversation ID is missing");
        }

        // Update contact
        setContacts((previousContacts) =>
          previousContacts.map((item) => {
            if (getUserId(item?.user) === String(activeId)) {
              return {
                ...item,
                conversationId,
              };
            }

            return item;
          }),
        );
      }

      // --------------------------------------
      // SEND
      // --------------------------------------

      const response = await sendMessage({
        conversationId,

        receiver: activeId,

        text,

        messageType: "text",
      });

      console.log("Send message response:", response);

      // --------------------------------------
      // Extract message
      // --------------------------------------

      const newMessage = response?.data || response?.message || response;

      if (!newMessage || typeof newMessage !== "object") {
        throw new Error("Invalid message returned from server");
      }

      // --------------------------------------
      // Add message to UI
      // --------------------------------------

      setMessages((previousMessages) => [...previousMessages, newMessage]);

      // --------------------------------------
      // Clear input
      // --------------------------------------

      setDraft("");

      // --------------------------------------
      // Update sidebar
      // --------------------------------------

      setContacts((previousContacts) =>
        previousContacts.map((item) => {
          if (getUserId(item?.user) === String(activeId)) {
            return {
              ...item,

              conversationId,

              lastMessage: text,

              lastMessageAt: newMessage?.createdAt || new Date().toISOString(),

              unreadCount: 0,
            };
          }

          return item;
        }),
      );

      // --------------------------------------
      // Reload conversations from MongoDB
      // --------------------------------------

      const refreshed = await getConversations();

      if (Array.isArray(refreshed)) {
        setContacts(refreshed);
      }
    } catch (error) {
      console.error("Send message error:", error);

      setError(error.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  // ========================================
  // MESSAGE SENDER
  // ========================================

  const isMyMessage = (message) => {
    const senderId =
      message?.sender?._id || message?.sender?.id || message?.sender;

    return String(senderId || "") === String(currentUserId || "");
  };

  // ========================================
  // FORMAT TIME
  // ========================================

  const formatTime = (date) => {
    if (!date) {
      return "";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "";
    }

    return parsedDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ========================================
  // UI
  // ========================================

  return (
    <div className="chat-screen">
      {/* ====================================
          SIDEBAR
      ==================================== */}

      <ChatSidebar
        activeId={activeId}
        onSelectChat={(userId, conversation) => {
          console.log("Sidebar selected:", userId, conversation);

          selectContact(userId);
        }}
        onNewChat={() => {
          setShowUserSearch(true);
        }}
      />

      {/* ====================================
          USER SEARCH
      ==================================== */}

      {showUserSearch && (
        <UserSearch
          onClose={() => {
            setShowUserSearch(false);
          }}
          onSelectUser={openConversationWithUser}
        />
      )}

      {/* ====================================
          MAIN CHAT
      ==================================== */}

      <section className="chat-main">
        {/* ==================================
            HEADER
        ================================== */}

        <header className="chat-header">
          <div className="chat-header-info">
            <button
              className="menu-btn"
              onClick={() => setSidebarOpen((value) => !value)}
              aria-label="Toggle contact list"
            >
              ☰
            </button>

            {activeContact && (
              <div className="avatar">
                {initials(
                  activeContact.user?.name ||
                    activeContact.user?.email ||
                    "User",
                )}
              </div>
            )}

            <div>
              <div className="chat-header-name">
                {activeContact
                  ? activeContact.user?.name ||
                    activeContact.user?.email ||
                    "User"
                  : "Select a contact"}
              </div>

              {activeContact && (
                <div className="chat-header-status">Receiving clearly</div>
              )}
            </div>
          </div>

          {/* LOGOUT */}
          <button type="button" className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </header>

        {/* ==================================
            ERROR
        ================================== */}

        {error && (
          <div className="chat-error">
            <span>{error}</span>

            <button type="button" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}

        {/* ==================================
            MESSAGES
        ================================== */}

        <div className="message-list">
          {loadingMessages ? (
            <div className="chat-loading">Loading messages...</div>
          ) : !activeContact ? (
            <div className="empty-chat">
              <h3>Select a conversation</h3>

              <p>Search for a user or choose someone from the sidebar.</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-chat">
              <h3>No messages yet</h3>

              <p>Send a message to start the conversation.</p>
            </div>
          ) : (
            messages.map((message) => {
              const mine = isMyMessage(message);

              return (
                <div
                  key={message._id}
                  className={`message-row ${mine ? "mine" : ""}`}
                >
                  <div className="message-bubble-wrapper">
                    <div className="message-bubble">
                      <span>{message.text}</span>

                      <span className="message-time">
                        {formatTime(message.createdAt)}
                      </span>
                    </div>

                    {mine && (
                      <button
                        type="button"
                        className="delete-message-btn"
                        onClick={() => handleDeleteMessage(message._id)}
                        title="Delete message"
                        aria-label="Delete message"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 6h18" />
                          <path d="M8 6V4h8v2" />
                          <path d="M19 6l-1 14H6L5 6" />
                          <path d="M10 11v5" />
                          <path d="M14 11v5" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}

          <div ref={listEndRef} />
        </div>

        {/* ==================================
            INPUT
        ================================== */}

        <form className="chat-input-bar" onSubmit={handleSend}>
          <input
            className="chat-input"
            type="text"
            placeholder="> type your message_"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={!activeContact || sending}
          />

          <button
            className="send-btn"
            type="submit"
            disabled={!draft.trim() || !activeContact || sending}
          >
            {sending ? "..." : "➤"}
          </button>
        </form>
      </section>
    </div>
  );
}
