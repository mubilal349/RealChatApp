import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import "./stylesheets/Chat.css";
import "./styles.css";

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
// AUDIO URL HELPER
// ==========================================

const getAudioUrl = (audioUrl) => {
  if (!audioUrl) {
    return "";
  }

  // Already a complete URL
  if (
    audioUrl.startsWith("http://") ||
    audioUrl.startsWith("https://") ||
    audioUrl.startsWith("blob:")
  ) {
    return audioUrl;
  }

  // Make sure there is a leading slash
  const normalizedUrl = audioUrl.startsWith("/") ? audioUrl : `/${audioUrl}`;

  return `http://localhost:8000${normalizedUrl}`;
};

// ==========================================
// AVATAR URL HELPER
// ==========================================

const getAvatarUrl = (avatar) => {
  if (!avatar) return "";

  if (avatar.startsWith("http://") || avatar.startsWith("https://")) {
    return avatar;
  }

  return `http://localhost:8000${avatar}`;
};

// ==========================================
// CHAT
// ==========================================

export default function Chat() {
  const navigate = useNavigate();

  // ========================================
  // CHAT STATE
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
  // MOBILE SIDEBAR
  // ========================================

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showUserSearch, setShowUserSearch] = useState(false);

  // ========================================
  // VOICE RECORDING
  // ========================================

  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState(null);

  // ========================================
  // VOICE CALL
  // ========================================

  const [callStatus, setCallStatus] = useState("idle");

  const [isMuted, setIsMuted] = useState(false);

  const [incomingCall, setIncomingCall] = useState(null);
  const [callPeerId, setCallPeerId] = useState(null);

  // ========================================
  // REFS
  // ========================================

  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const listEndRef = useRef(null);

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
  // ACTIVE CONTACT
  // ========================================

  const activeContact = contacts.find((contact) => {
    const contactUserId = getUserId(contact?.user);

    return contactUserId === String(activeId);
  });

  // ========================================
  // VOICE MESSAGE RECORDING
  // ========================================

  const startRecording = async () => {
    if (!activeId) {
      setError("Please select a conversation first.");
      return;
    }

    if (isRecording) {
      return;
    }

    try {
      setError("");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      let mimeType = "audio/webm";

      // Check browser support
      if (!MediaRecorder.isTypeSupported("audio/webm")) {
        if (MediaRecorder.isTypeSupported("audio/ogg")) {
          mimeType = "audio/ogg";
        } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        }
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
      });

      const chunks = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);

        stream.getTracks().forEach((track) => track.stop());

        setIsRecording(false);
        setMediaRecorder(null);

        setError("Voice recording failed.");
      };

      recorder.onstop = async () => {
        try {
          const audioBlob = new Blob(chunks, {
            type: mimeType,
          });

          console.log("🎤 Voice recording complete");
          console.log("🎤 Audio type:", audioBlob.type);
          console.log("🎤 Audio size:", audioBlob.size);

          stream.getTracks().forEach((track) => track.stop());

          if (audioBlob.size === 0) {
            throw new Error("Voice recording is empty.");
          }

          await sendVoiceMessage(audioBlob);
        } catch (error) {
          console.error("Voice recording stop error:", error);

          setError(error.message || "Failed to process voice recording.");
        }
      };

      recorder.start();

      setMediaRecorder(recorder);
      setIsRecording(true);

      console.log("🎤 Recording started");
    } catch (error) {
      console.error("Microphone permission error:", error);

      setError(
        "Unable to access your microphone. Please allow microphone permission.",
      );
    }
  };

  // ========================================
  // STOP RECORDING
  // ========================================

  const stopRecording = () => {
    if (!mediaRecorder) {
      return;
    }

    if (mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }

    setIsRecording(false);
    setMediaRecorder(null);

    console.log("⏹ Recording stopped");
  };

  // ========================================
  // SEND VOICE MESSAGE
  // ========================================

  const sendVoiceMessage = async (audioBlob) => {
    try {
      if (!activeId) {
        throw new Error("Please select a conversation first.");
      }

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Authentication required. Please login again.");
      }

      console.log("================================");
      console.log("🎤 SENDING VOICE MESSAGE");
      console.log("Receiver:", activeId);
      console.log("Audio type:", audioBlob.type);
      console.log("Audio size:", audioBlob.size);
      console.log("================================");

      // ======================================
      // FIND CONVERSATION
      // ======================================

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      // Create conversation if necessary
      if (!conversationId) {
        console.log("No conversation ID. Creating conversation...");

        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;

        if (!conversationId) {
          throw new Error("Conversation ID was not returned by server.");
        }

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

      console.log("💬 Conversation ID:", conversationId);

      // ======================================
      // UPLOAD AUDIO FILE
      // ======================================

      const formData = new FormData();

      let extension = "webm";

      if (audioBlob.type.includes("ogg")) {
        extension = "ogg";
      }

      if (audioBlob.type.includes("mp4")) {
        extension = "mp4";
      }

      formData.append("audio", audioBlob, `voice-${Date.now()}.${extension}`);

      console.log("📤 Uploading voice file...");

      const uploadResponse = await fetch(
        "http://localhost:8000/api/messages/upload-audio",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );

      const uploadText = await uploadResponse.text();

      console.log("📡 Upload status:", uploadResponse.status);

      console.log("📡 Upload response:", uploadText);

      let uploadData;

      try {
        uploadData = JSON.parse(uploadText);
      } catch {
        throw new Error(`Invalid upload response: ${uploadText}`);
      }

      if (!uploadResponse.ok) {
        throw new Error(uploadData.message || "Audio upload failed.");
      }

      const audioUrl =
        uploadData.audioUrl ||
        uploadData.data?.audioUrl ||
        uploadData.url ||
        uploadData.data?.url;

      if (!audioUrl) {
        throw new Error("Server did not return audioUrl.");
      }

      console.log("✅ Audio uploaded:", audioUrl);

      // ======================================
      // CREATE VOICE MESSAGE IN DATABASE
      // ======================================

      console.log("📨 Creating voice message in MongoDB...");

      const voiceResponse = await fetch(
        "http://localhost:8000/api/messages/voice",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            conversationId,
            receiver: activeId,

            // IMPORTANT
            // Your Message model previously required text.
            // We send an empty value for voice messages.
            text: "",

            messageType: "voice",

            audioUrl,

            audioDuration: 0,
          }),
        },
      );

      const voiceText = await voiceResponse.text();

      console.log("📡 Voice status:", voiceResponse.status);

      console.log("📡 Voice response:", voiceText);

      let voiceData;

      try {
        voiceData = JSON.parse(voiceText);
      } catch {
        throw new Error(`Invalid voice response: ${voiceText}`);
      }

      if (!voiceResponse.ok) {
        throw new Error(voiceData.message || "Failed to create voice message.");
      }

      console.log("✅ Voice message created:", voiceData);

      // ======================================
      // GET CREATED MESSAGE
      // ======================================

      const newMessage = voiceData.data || voiceData.message || voiceData;

      if (!newMessage || typeof newMessage !== "object") {
        throw new Error("Invalid voice message returned from server.");
      }

      // ======================================
      // ADD TO SENDER UI
      // ======================================

      setMessages((previousMessages) => [...previousMessages, newMessage]);

      // ======================================
      // UPDATE SIDEBAR
      // ======================================

      setContacts((previousContacts) =>
        previousContacts.map((item) => {
          if (getUserId(item?.user) === String(activeId)) {
            return {
              ...item,

              conversationId,

              lastMessage: "🎤 Voice message",

              lastMessageAt: newMessage?.createdAt || new Date().toISOString(),

              unreadCount: 0,
            };
          }

          return item;
        }),
      );

      console.log("🎉 VOICE MESSAGE SENT SUCCESSFULLY");

      // ======================================
      // REFRESH SIDEBAR
      // ======================================

      try {
        const refreshed = await getConversations();

        if (Array.isArray(refreshed)) {
          setContacts(refreshed);
        }
      } catch (refreshError) {
        console.error("Conversation refresh error:", refreshError);
      }
    } catch (error) {
      console.error("❌ VOICE MESSAGE ERROR:", error);

      setError(error.message || "Failed to send voice message.");
    }
  };

  // ========================================
  // SEND VIDO MESSAGE
  // ========================================

  const sendVideoMessage = async (file) => {
    try {
      if (!activeId) {
        throw new Error("Please select a conversation first.");
      }

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Authentication required.");
      }

      // Find conversation
      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      // Create conversation if needed
      if (!conversationId) {
        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;
      }

      const formData = new FormData();

      formData.append("file", file);
      formData.append("conversationId", conversationId);
      formData.append("receiver", activeId);
      formData.append("messageType", "video");

      const response = await fetch(
        "http://localhost:8000/api/messages/upload-file",
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${token}`,
          },

          body: formData,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to send video");
      }

      const newMessage = data.data;

      setMessages((previousMessages) => [...previousMessages, newMessage]);

      console.log("🎥 Video sent successfully");
    } catch (error) {
      console.error("Video message error:", error);

      setError(error.message || "Failed to send video");
    }
  };

  // ========================================
  // SEND DOCUMENTS
  // ========================================
  const sendDocument = async (file) => {
    try {
      if (!activeId) {
        throw new Error("Please select a conversation first.");
      }

      const token = localStorage.getItem("token");

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      if (!conversationId) {
        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;
      }

      const formData = new FormData();

      formData.append("file", file);

      formData.append("conversationId", conversationId);

      formData.append("receiver", activeId);

      formData.append("messageType", "file");

      const response = await fetch(
        "http://localhost:8000/api/messages/upload-file",
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${token}`,
          },

          body: formData,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to send document");
      }

      setMessages((previousMessages) => [...previousMessages, data.data]);
    } catch (error) {
      console.error("Document error:", error);

      setError(error.message || "Failed to send document");
    }
  };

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
      if (!event.candidate) {
        return;
      }

      socket.emit("ice-candidate", {
        receiverId,
        candidate: event.candidate,
      });
    };

    peerConnection.ontrack = (event) => {
      console.log("🔊 Remote call audio received");

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = event.streams[0];

        remoteAudioRef.current.play().catch((error) => {
          console.warn("Remote audio autoplay blocked:", error);
        });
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

  // ========================================
  // START VOICE CALL
  // ========================================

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

      cleanupCall();

      setError(
        "Unable to access your microphone. Please allow microphone permission.",
      );
    }
  };

  // ========================================
  // ACCEPT CALL
  // ========================================

  const acceptVoiceCall = async () => {
    if (!incomingCall) {
      return;
    }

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

      cleanupCall();
    }
  };

  // ========================================
  // DECLINE CALL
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
  // END CALL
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
  // MUTE CALL
  // ========================================

  const toggleMute = () => {
    if (!localStreamRef.current) {
      return;
    }

    const audioTrack = localStreamRef.current.getAudioTracks()[0];

    if (!audioTrack) {
      return;
    }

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

    cleanupCall();

    if (socket.connected) {
      socket.disconnect();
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

      await deleteMessage(messageId);

      setMessages((previousMessages) =>
        previousMessages.filter(
          (message) => String(message._id) !== String(messageId),
        ),
      );
    } catch (error) {
      console.error("Delete message error:", error);

      setError(error.message || "Failed to delete message");
    }
  };

  // ========================================
  // LOAD CONVERSATIONS
  // ========================================

  const loadConversations = async (selectFirst = false) => {
    try {
      setLoadingContacts(true);
      setError("");

      const data = await getConversations();

      const conversationList = Array.isArray(data) ? data : [];

      setContacts(conversationList);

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
  // LOAD MESSAGES
  // ========================================

  const loadMessages = async (userId) => {
    try {
      setLoadingMessages(true);
      setError("");

      const response = await getMessages(userId);

      const messageList = normalizeMessages(response);

      console.log("Messages received:", messageList);

      setMessages(messageList);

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
  // SOCKET CONNECTION
  // ========================================

  useEffect(() => {
    if (!currentUserId) {
      return;
    }

    socket.connect();

    socket.emit("register", currentUserId);

    console.log("🔌 Socket registered:", currentUserId);

    return () => {
      cleanupCall();

      if (socket.connected) {
        socket.disconnect();
      }
    };
  }, [currentUserId]);

  // ========================================
  // SOCKET - INCOMING CALL
  // ========================================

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

  // ========================================
  // SOCKET - CALL ANSWER
  // ========================================

  useEffect(() => {
    const handleCallAnswer = async ({ answer }) => {
      console.log("✅ Call answered");

      if (!peerConnectionRef.current) {
        return;
      }

      try {
        await peerConnectionRef.current.setRemoteDescription(
          new RTCSessionDescription(answer),
        );
      } catch (error) {
        console.error("Set remote answer error:", error);
      }
    };

    socket.on("call-answer", handleCallAnswer);

    return () => {
      socket.off("call-answer", handleCallAnswer);
    };
  }, []);

  // ========================================
  // SOCKET - ICE CANDIDATE
  // ========================================

  useEffect(() => {
    const handleIceCandidate = async ({ candidate }) => {
      if (!peerConnectionRef.current) {
        return;
      }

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
  // SOCKET - CALL FAILED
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
  // SOCKET - CALL ENDED
  // ========================================

  useEffect(() => {
    const handleCallEnded = () => {
      console.log("📴 Call ended by other user");

      cleanupCall();
    };

    socket.on("call-ended", handleCallEnded);

    return () => {
      socket.off("call-ended", handleCallEnded);
    };
  }, []);

  // ========================================
  // INITIAL CONVERSATIONS
  // ========================================

  useEffect(() => {
    loadConversations();
  }, []);

  // ========================================
  // LOAD WHEN ACTIVE USER CHANGES
  // ========================================

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }

    loadMessages(activeId);
  }, [activeId]);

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

    setSidebarOpen(false);
    setError("");
    setMessages([]);
  };

  // ========================================
  // OPEN CONVERSATION
  // ========================================

  const openConversationWithUser = async (user) => {
    try {
      setError("");

      const userId = getUserId(user);

      if (!userId) {
        throw new Error("Selected user ID is missing");
      }

      const conversation = await createConversation(userId);

      const conversationId = conversation?._id || conversation?.id;

      if (!conversationId) {
        throw new Error("Conversation ID was not returned by server");
      }

      const newContact = {
        conversationId,
        user,
        lastMessage: conversation?.lastMessage || "",
        lastMessageAt: conversation?.lastMessageAt || null,
        unreadCount: conversation?.unreadCount || 0,
      };

      setContacts((previousContacts) => {
        const existingIndex = previousContacts.findIndex(
          (contact) => getUserId(contact?.user) === userId,
        );

        if (existingIndex !== -1) {
          return previousContacts.map((contact, index) => {
            if (index !== existingIndex) {
              return contact;
            }

            return {
              ...contact,
              ...newContact,
            };
          });
        }

        return [newContact, ...previousContacts];
      });

      setActiveId(userId);

      setShowUserSearch(false);
      setSidebarOpen(false);
    } catch (error) {
      console.error("Create conversation error:", error);

      setError(error.message || "Failed to create conversation");
    }
  };

  // ========================================
  // SEND TEXT MESSAGE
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

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      if (!conversationId) {
        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;

        if (!conversationId) {
          throw new Error("Conversation ID is missing");
        }
      }

      const response = await sendMessage({
        conversationId,
        receiver: activeId,
        text,
        messageType: "text",
      });

      const newMessage = response?.data || response?.message || response;

      if (!newMessage || typeof newMessage !== "object") {
        throw new Error("Invalid message returned from server");
      }

      setMessages((previousMessages) => [...previousMessages, newMessage]);

      setDraft("");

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

      try {
        const refreshed = await getConversations();

        if (Array.isArray(refreshed)) {
          setContacts(refreshed);
        }
      } catch (refreshError) {
        console.error("Refresh conversations error:", refreshError);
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
  // SIDEBAR
  // ========================================

  const handleOpenSidebar = () => {
    setSidebarOpen(true);
  };

  const handleCloseSidebar = () => {
    setSidebarOpen(false);
  };

  // ========================================
  // RENDER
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
            <button
              type="button"
              className="menu-btn"
              onClick={handleOpenSidebar}
              aria-label="Open contact list"
              aria-expanded={sidebarOpen}
            >
              ☰
            </button>

            {activeContact && (
              <div className="avatar">
                {activeContact.user?.avatar ? (
                  <img
                    src={getAvatarUrl(activeContact.user.avatar)}
                    alt={
                      activeContact.user?.name ||
                      activeContact.user?.username ||
                      "User"
                    }
                    className="chat-header-avatar"
                  />
                ) : (
                  initials(
                    activeContact.user?.name ||
                      activeContact.user?.username ||
                      activeContact.user?.email ||
                      "User",
                  )
                )}
              </div>
            )}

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
                <div className="chat-header-status">Online</div>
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
            INCOMING CALL
        ================================== */}

        {callStatus === "incoming" && incomingCall && (
          <div className="incoming-call-overlay">
            <div className="incoming-call-box">
              <div className="incoming-call-icon">📞</div>

              <h2>Incoming Voice Call</h2>

              <p>Someone is calling you.</p>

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

        {/* ==================================
            ACTIVE CALL
        ================================== */}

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
              >
                {isMuted ? "🔇 Unmute" : "🔊 Mute"}
              </button>

              <button
                type="button"
                className="end-call-btn"
                onClick={endVoiceCall}
              >
                🔴 End
              </button>
            </div>
          </div>
        )}

        {/* CALL AUDIO */}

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
            MESSAGE LIST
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

              const isVoice =
                message?.messageType === "voice" || Boolean(message?.audioUrl);

              const audioUrl = getAudioUrl(message?.audioUrl);

              return (
                <div
                  key={message._id || `${message.createdAt}-${Math.random()}`}
                  className={`message-row ${mine ? "mine" : ""}`}
                >
                  <div className="message-bubble-wrapper">
                    {/* =================================
                          VOICE MESSAGE
                      ================================= */}

                    {isVoice ? (
                      <div className="message-bubble voice-message-bubble">
                        <div className="voice-message-content">
                          <span className="voice-message-microphone">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                              width="22"
                              height="22"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect x="9" y="2" width="6" height="12" rx="3" />

                              <path d="M5 10a7 7 0 0 0 14 0" />

                              <path d="M12 19v3" />

                              <path d="M8 22h8" />
                            </svg>
                          </span>

                          <div className="voice-message-player">
                            {audioUrl ? (
                              <audio
                                controls
                                preload="metadata"
                                src={audioUrl}
                                className="voice-audio-player"
                              >
                                Your browser does not support audio playback.
                              </audio>
                            ) : (
                              <span>Audio unavailable</span>
                            )}
                          </div>
                        </div>

                        <div className="voice-message-footer">
                          <span className="voice-label">Voice message</span>

                          <span className="message-time">
                            {formatTime(message.createdAt)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      /* =================================
                           TEXT MESSAGE
                        ================================= */

                      <div className="message-bubble">
                        {message.messageType === "text" && (
                          <span>{message.text}</span>
                        )}

                        {message.messageType === "voice" && (
                          <audio
                            controls
                            preload="metadata"
                            src={getAudioUrl(message.audioUrl)}
                            className="voice-message-player"
                          />
                        )}

                        {message.messageType === "video" && (
                          <video
                            controls
                            preload="metadata"
                            className="chat-video"
                            src={
                              message.videoUrl
                                ? getAudioUrl(message.videoUrl)
                                : getAudioUrl(message.fileUrl)
                            }
                          />
                        )}

                        {message.messageType === "file" && (
                          <a
                            href={getAudioUrl(message.fileUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="document-message"
                          >
                            📄 {message.fileName || "Document"}
                          </a>
                        )}

                        <span className="message-time">
                          {formatTime(message.createdAt)}
                        </span>
                      </div>
                    )}

                    {/* DELETE */}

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
            disabled={!activeContact || sending || isRecording}
          />

          <label
            htmlFor="video-input"
            className="attachment-btn"
            title="Send video"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 10l4.5-3A1 1 0 0 1 21 7.8v8.4a1 1 0 0 1-1.5.8L15 14" />
              <rect x="3" y="5" width="12" height="14" rx="2" />
            </svg>
          </label>

          <label
            htmlFor="document-input"
            className="attachment-btn"
            title="Send document"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <line x1="10" y1="9" x2="10" y2="9" />
            </svg>
          </label>

          <input
            type="file"
            accept="video/*"
            id="video-input"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                sendVideoMessage(file);
              }

              event.target.value = "";
            }}
          />

          <input
            type="file"
            id="document-input"
            hidden
            accept="
    .pdf,
    .doc,
    .docx,
    .xls,
    .xlsx,
    .ppt,
    .pptx,
    .txt
  "
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                sendDocument(file);
              }

              event.target.value = "";
            }}
          />

          {/* VOICE RECORD BUTTON */}

          <button
            type="button"
            className={`voice-message-btn ${isRecording ? "recording" : ""}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={!activeContact || sending}
            title={isRecording ? "Stop recording" : "Record voice message"}
            aria-label={isRecording ? "Stop recording" : "Record voice message"}
          >
            {isRecording ? (
              // Stop recording icon
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              // WhatsApp-style microphone icon
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="9" y="2" width="6" height="12" rx="3" />

                <path d="M5 10a7 7 0 0 0 14 0" />

                <path d="M12 19v3" />

                <path d="M8 22h8" />
              </svg>
            )}
          </button>

          {/* SEND BUTTON */}

          <button
            className="send-btn"
            type="submit"
            disabled={!draft.trim() || !activeContact || sending || isRecording}
          >
            {sending ? "..." : "➤"}
          </button>
        </form>
      </section>
    </div>
  );
}
