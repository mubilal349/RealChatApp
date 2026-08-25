import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./stylesheets/Chat.css";

import { socket } from "../socket/socket.js";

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

  // ========================================
  // MOBILE SIDEBAR STATE
  // ========================================

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [showUserSearch, setShowUserSearch] = useState(false);

  // ========================================
  // VOICE CALL STATE
  // ========================================

  const [callStatus, setCallStatus] = useState("idle");
  // idle
  // calling
  // incoming
  // connected

  const [isMuted, setIsMuted] = useState(false);

  const [incomingCall, setIncomingCall] = useState(null);
  const [callPeerId, setCallPeerId] = useState(null);

  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const listEndRef = useRef(null);

  // ========================================
  // VOICE CALL CLEANUP
  // ========================================

  const cleanupCall = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    setIncomingCall(null);
    setCallPeerId(null);
    setCallStatus("idle");
    setIsMuted(false);
  };

  // ========================================
  // CREATE WEBRTC CONNECTION
  // ========================================

  const createPeerConnection = (receiverId) => {
    const peerConnection = new RTCPeerConnection({
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302",
        },
      ],
    });

    peerConnection.onicecandidate = (event) => {
      if (!event.candidate) return;

      socket.emit("ice-candidate", {
        receiverId,
        candidate: event.candidate,
      });
    };

    peerConnection.ontrack = (event) => {
      console.log("Remote audio received");

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = event.streams[0];
      }
    };

    peerConnection.onconnectionstatechange = () => {
      console.log("WebRTC connection:", peerConnection.connectionState);

      if (peerConnection.connectionState === "connected") {
        setCallStatus("connected");
      }

      if (
        peerConnection.connectionState === "failed" ||
        peerConnection.connectionState === "disconnected" ||
        peerConnection.connectionState === "closed"
      ) {
        cleanupCall();
      }
    };

    return peerConnection;
  };

  // vioce call start function
  const startVoiceCall = async () => {
    if (!activeId) {
      setError("Please select a contact first.");
      return;
    }

    try {
      setError("");
      setCallPeerId(String(activeId));
      setCallStatus("calling");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });

      localStreamRef.current = stream;

      const peerConnection = createPeerConnection(activeId);

      peerConnectionRef.current = peerConnection;

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      const offer = await peerConnection.createOffer();

      await peerConnection.setLocalDescription(offer);

      socket.emit("call-user", {
        receiverId: activeId,
        offer,
      });

      console.log("📞 Calling:", activeId);
    } catch (error) {
      console.error("Voice call error:", error);

      setCallStatus("idle");

      setError(
        "Unable to access your microphone. Please allow microphone permission.",
      );
    }
  };

  // Accept call function
  const acceptVoiceCall = async () => {
    if (!incomingCall) return;

    try {
      const { callerId, offer } = incomingCall;
      setCallPeerId(String(callerId));

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });

      localStreamRef.current = stream;

      const peerConnection = createPeerConnection(callerId);

      peerConnectionRef.current = peerConnection;

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(offer),
      );

      const answer = await peerConnection.createAnswer();

      await peerConnection.setLocalDescription(answer);

      socket.emit("call-accepted", {
        callerId,
        answer,
      });

      setIncomingCall(null);
      setCallStatus("connected");
    } catch (error) {
      console.error("Accept call error:", error);

      setCallStatus("idle");
      setIncomingCall(null);
    }
  };

  // ========================================
  // DECLINE INCOMING CALL
  // ========================================

  const declineVoiceCall = () => {
    if (incomingCall?.callerId) {
      socket.emit("end-call", {
        receiverId: incomingCall.callerId,
      });
    }

    cleanupCall();
  };

  // ========================================
  // END VOICE CALL
  // ========================================

  const endVoiceCall = () => {
    const receiverId = callPeerId || activeId;

    if (receiverId) {
      socket.emit("end-call", {
        receiverId,
      });
    }

    cleanupCall();
  };

  // ========================================
  // MUTE / UNMUTE
  // ========================================

  const toggleMute = () => {
    if (!localStreamRef.current) return;

    const audioTrack = localStreamRef.current.getAudioTracks()[0];

    if (!audioTrack) return;

    audioTrack.enabled = !audioTrack.enabled;
    setIsMuted(!audioTrack.enabled);
  };

  // ========================================
  // LOGOUT
  // ========================================

  const handleLogout = () => {
    const confirmed = window.confirm("Are you sure you want to logout?");

    if (!confirmed) {
      return;
    }

    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("activeChat");

    navigate("/login", {
      replace: true,
    });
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

  useEffect(() => {
    if (!currentUserId) return;

    socket.connect();

    socket.emit("register", currentUserId);

    console.log("Socket registered:", currentUserId);

    return () => {
      cleanupCall();
      socket.disconnect();
    };
  }, [currentUserId]);

  const loadConversations = async (selectFirst = false) => {
    try {
      setLoadingContacts(true);

      setError("");

      const data = await getConversations();

      console.log("Conversations received:", data);

      const conversationList = Array.isArray(data) ? data : [];

      setContacts(conversationList);

      // Automatically select first conversation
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

  // recive incomming call useeffect
  useEffect(() => {
    const handleIncomingCall = ({ callerId, offer }) => {
      console.log("📞 Incoming call:", callerId);

      setIncomingCall({
        callerId,
        offer,
      });

      setCallPeerId(String(callerId));
      setCallStatus("incoming");
    };

    socket.on("incoming-call", handleIncomingCall);

    return () => {
      socket.off("incoming-call", handleIncomingCall);
    };
  }, []);

  // Recive the answer useefftct
  useEffect(() => {
    const handleCallAnswer = async ({ answer }) => {
      console.log("✅ Call answered");

      if (!peerConnectionRef.current) return;

      await peerConnectionRef.current.setRemoteDescription(
        new RTCSessionDescription(answer),
      );
    };

    socket.on("call-answer", handleCallAnswer);

    return () => {
      socket.off("call-answer", handleCallAnswer);
    };
  }, []);

  // ICE candidates
  useEffect(() => {
    const handleIceCandidate = async ({ candidate }) => {
      if (!peerConnectionRef.current) return;

      try {
        await peerConnectionRef.current.addIceCandidate(
          new RTCIceCandidate(candidate),
        );
      } catch (error) {
        console.error("ICE candidate error:", error);
      }
    };

    socket.on("ice-candidate", handleIceCandidate);

    return () => {
      socket.off("ice-candidate", handleIceCandidate);
    };
  }, []);

  // ========================================
  // CALL FAILED
  // ========================================

  useEffect(() => {
    const handleCallFailed = ({ message }) => {
      console.error("Call failed:", message);
      setError(message || "User is offline.");
      cleanupCall();
    };

    socket.on("call-failed", handleCallFailed);

    return () => {
      socket.off("call-failed", handleCallFailed);
    };
  }, []);

  // ========================================
  // CALL ENDED BY OTHER USER
  // ========================================

  useEffect(() => {
    const handleCallEnded = () => {
      console.log("📴 Call ended by the other user");
      cleanupCall();
    };

    socket.on("call-ended", handleCallEnded);

    return () => {
      socket.off("call-ended", handleCallEnded);
    };
  }, []);

  // Cleanup when Chat is unmounted.
  useEffect(() => {
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }
    };
  }, []);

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

      // Mark messages as read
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
      setActiveId(null);
      setMessages([]);
      return;
    }

    setActiveId(String(userId));

    // IMPORTANT:
    // Close mobile sidebar after selecting chat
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

      // Create OR find existing conversation
      console.log("Creating/finding conversation with:", userId);

      const conversation = await createConversation(userId);

      console.log("Conversation:", conversation);

      const conversationId = conversation?._id || conversation?.id;

      if (!conversationId) {
        throw new Error("Conversation ID was not returned by server");
      }

      // Build sidebar contact
      const newContact = {
        conversationId,

        user,

        lastMessage: conversation?.lastMessage || "",

        lastMessageAt: conversation?.lastMessageAt || null,

        unreadCount: conversation?.unreadCount || 0,
      };

      // Add to contacts if not already there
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

      // Open chat
      setActiveId(userId);

      // Close search
      setShowUserSearch(false);

      // Close mobile sidebar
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

      // Find active contact
      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      // Make sure conversation exists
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

      // SEND
      const response = await sendMessage({
        conversationId,

        receiver: activeId,

        text,

        messageType: "text",
      });

      console.log("Send message response:", response);

      // Extract message
      const newMessage = response?.data || response?.message || response;

      if (!newMessage || typeof newMessage !== "object") {
        throw new Error("Invalid message returned from server");
      }

      // Add message to UI
      setMessages((previousMessages) => [...previousMessages, newMessage]);

      // Clear input
      setDraft("");

      // Update sidebar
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

      // Reload conversations from MongoDB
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
  // OPEN SIDEBAR
  // ========================================

  const handleOpenSidebar = () => {
    setSidebarOpen(true);
  };

  // ========================================
  // CLOSE SIDEBAR
  // ========================================

  const handleCloseSidebar = () => {
    setSidebarOpen(false);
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
        sidebarOpen={sidebarOpen}
        onCloseSidebar={handleCloseSidebar}
        onSelectChat={(userId, conversation) => {
          console.log("Sidebar selected:", userId, conversation);

          selectContact(userId);
        }}
        onNewChat={() => {
          setShowUserSearch(true);

          // Close sidebar on mobile
          setSidebarOpen(false);
        }}
        onLogout={handleLogout}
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
            {/* MOBILE HAMBURGER */}

            <button
              type="button"
              className="menu-btn"
              onClick={handleOpenSidebar}
              aria-label="Open contact list"
              aria-expanded={sidebarOpen}
            >
              ☰
            </button>

            {/* ACTIVE USER AVATAR */}

            {activeContact && (
              <div className="avatar">
                {initials(
                  activeContact.user?.name ||
                    activeContact.user?.username ||
                    activeContact.user?.email ||
                    "User",
                )}
              </div>
            )}

            {/* USER INFO */}

            <div>
              <div className="chat-header-name">
                {activeContact
                  ? activeContact.user?.name ||
                    activeContact.user?.username ||
                    activeContact.user?.email ||
                    "User"
                  : "Select a contact"}
              </div>

              {activeContact && (
                <div className="chat-header-status">Receiving clearly</div>
              )}
            </div>
          </div>

          {/* CALL + LOGOUT */}

          <div className="chat-header-actions">
            {activeContact && (
              <button
                type="button"
                className="voice-call-btn"
                onClick={startVoiceCall}
                disabled={callStatus !== "idle"}
                title="Voice call"
                aria-label="Voice call"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  className="voice-call-icon"
                  aria-hidden="true"
                >
                  <path d="M6.62 10.79a15.46 15.46 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
                </svg>
              </button>
            )}

            <button type="button" className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        {/* ==================================
            VOICE CALL UI
        ================================== */}

        {callStatus === "incoming" && incomingCall && (
          <div className="incoming-call-overlay">
            <div className="incoming-call-box">
              <div className="incoming-call-icon">📞</div>
              <h2>Incoming Voice Call</h2>
              <p>
                {activeContact?.user?.name ||
                  activeContact?.user?.username ||
                  activeContact?.user?.email ||
                  "Someone"}{" "}
                is calling you.
              </p>

              <div className="call-actions">
                <button
                  type="button"
                  className="decline-call-btn"
                  onClick={declineVoiceCall}
                >
                  ❌ Decline
                </button>

                <button
                  type="button"
                  className="accept-call-btn"
                  onClick={acceptVoiceCall}
                >
                  ✅ Accept
                </button>
              </div>
            </div>
          </div>
        )}

        {(callStatus === "calling" || callStatus === "connected") && (
          <div className="voice-call-panel">
            <div className="voice-call-info">
              <span className="voice-call-icon">📞</span>
              <div>
                <strong>
                  {activeContact?.user?.name ||
                    activeContact?.user?.username ||
                    activeContact?.user?.email ||
                    "Voice call"}
                </strong>
                <span>
                  {callStatus === "calling" ? "Calling..." : "Connected"}
                </span>
              </div>
            </div>

            <div className="call-controls">
              <button
                type="button"
                className={`mute-call-btn ${isMuted ? "muted" : ""}`}
                onClick={toggleMute}
                title={isMuted ? "Unmute microphone" : "Mute microphone"}
              >
                {isMuted ? "🔇 Unmute" : "🎤 Mute"}
              </button>

              <button
                type="button"
                className="end-call-btn"
                onClick={endVoiceCall}
                title="End call"
              >
                🔴 End
              </button>
            </div>
          </div>
        )}

        {/* Remote WebRTC audio. */}
        <audio ref={remoteAudioRef} autoPlay playsInline />

        {/* ==================================
            ERROR
        ================================== */}

        {error && (
          <div className="chat-error">
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Close error"
            >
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

                    {/* DELETE MY MESSAGE */}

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
            placeholder="Message..."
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
