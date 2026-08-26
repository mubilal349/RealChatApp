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

import {
  getGroups,
  createGroup,
  addMember,
  getGroupMessages,
  sendGroupMessage,
} from "../services/groupService";

import { searchUsers } from "../services/userService";

import ChatSidebar from "../components/ChatSidebar";
import UserSearch from "../components/UserSearch";
import YourExistingPrivateChat from "../components/YourExistingPrivateChat.jsx";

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

function getMessagePreview(message, messageType = "text") {
  if (messageType === "voice") {
    return "🎤 Voice message";
  }

  if (messageType === "video") {
    return "🎥 Video message";
  }

  if (messageType === "file") {
    return "📄 Document";
  }

  return message || "New message";
}

// ==========================================
// AUDIO URL
// ==========================================

const getAudioUrl = (audioUrl) => {
  if (!audioUrl) {
    return "";
  }

  if (
    audioUrl.startsWith("http://") ||
    audioUrl.startsWith("https://") ||
    audioUrl.startsWith("blob:")
  ) {
    return audioUrl;
  }

  const normalizedUrl = audioUrl.startsWith("/") ? audioUrl : `/${audioUrl}`;

  return `http://localhost:8000${normalizedUrl}`;
};

// ==========================================
// AVATAR URL
// ==========================================

const getAvatarUrl = (avatar) => {
  if (!avatar) return "";

  if (
    avatar.startsWith("http://") ||
    avatar.startsWith("https://") ||
    avatar.startsWith("blob:")
  ) {
    return avatar;
  }

  const normalizedAvatar = avatar.startsWith("/") ? avatar : `/${avatar}`;

  return `http://localhost:8000${normalizedAvatar}`;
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
  // MESSAGE NOTIFICATION
  // ========================================

  const [notifications, setNotifications] = useState([]);
  const [notificationCount, setNotificationCount] = useState(0);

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
  // VIDEO CALL
  // ========================================

  const [videoCallStatus, setVideoCallStatus] = useState("idle");
  const [isCameraOff, setIsCameraOff] = useState(false);

  const [incomingVideoCall, setIncomingVideoCall] = useState(null);
  const [videoCallPeerId, setVideoCallPeerId] = useState(null);

  // ========================================
  // GROUPS
  // ========================================

  const [showCreateGroup, setShowCreateGroup] = useState(false);

  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      alert("Please enter a group name");
      return;
    }

    try {
      setCreatingGroup(true);

      const group = await createGroup({
        name: groupName.trim(),
        description: groupDescription.trim(),
      });

      console.log("GROUP CREATED:", group);

      setShowCreateGroup(false);
      setGroupName("");
      setGroupDescription("");

      // Reload sidebar groups
      window.location.reload();
    } catch (error) {
      console.error("Create group error:", error);
      alert(error.message || "Failed to create group");
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleNewGroup = () => {
    console.log("Opening create group");
    setShowCreateGroup(true);
  };

  const [selectedGroup, setSelectedGroup] = useState(null);
  const [showAddMembers, setShowAddMembers] = useState(false);

  const handleSelectGroup = async (group) => {
    console.log("SELECTED GROUP:", group);

    setSelectedGroup(group);
    setShowAddMembers(false);

    try {
      setGroupMessagesLoading(true);

      const messages = await getGroupMessages(group._id);

      console.log("GROUP MESSAGES:", messages);

      setGroupMessages(messages);
    } catch (error) {
      console.error("LOAD GROUP MESSAGES ERROR:", error);
      setGroupMessages([]);
    } finally {
      setGroupMessagesLoading(false);
    }
  };

  // ========================================
  // ADDING MEMEBERS
  // ========================================

  const [userSearch, setUserSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [addingMember, setAddingMember] = useState(false);

  const handleSearchUsers = async (value) => {
    setUserSearch(value);

    if (!value.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const users = await searchUsers(value);

      setSearchResults(users || []);
    } catch (error) {
      console.error("User search error:", error);
      setSearchResults([]);
    }
  };

  // ADD MEMBER FUNCTION

  const handleAddMember = async (userId) => {
    if (!selectedGroup?._id) {
      console.error("Group ID is missing");
      return;
    }

    try {
      console.log("ADDING MEMBER:", {
        groupId: selectedGroup._id,
        userId,
      });

      const updatedGroup = await addMember(selectedGroup._id, userId);

      console.log("MEMBER ADDED:", updatedGroup);

      setSelectedGroup(updatedGroup);
    } catch (error) {
      console.error("ADD MEMBER ERROR:", error);
    }
  };

  // ========================================
  // GROUPS MESSAGES
  // ========================================

  const [groupMessages, setGroupMessages] = useState([]);
  const [groupMessageText, setGroupMessageText] = useState("");
  const [groupMessagesLoading, setGroupMessagesLoading] = useState(false);

  // ========================================
  // GROUP CHAT
  // ========================================

  const [chatType, setChatType] = useState("private");

  const handleSelectChat = (userId, conversation) => {
    setChatType("private");

    setSelectedGroup(null);

    selectContact(userId);
  };

  const [messageText, setMessageText] = useState("");

  const handleSendGroupMessage = async () => {
    if (!selectedGroup) {
      return;
    }

    if (!groupMessage.trim()) {
      return;
    }

    try {
      const newMessage = await sendGroupMessage(
        selectedGroup._id,
        groupMessage.trim(),
      );

      setGroupMessages((previous) => [...previous, newMessage]);

      setGroupMessage("");
    } catch (error) {
      console.error("Failed to send group message:", error);
    }
  };

  // ========================================
  // REFS
  // ========================================

  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);

  const remoteAudioRef = useRef(null);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const listEndRef = useRef(null);

  const pendingIceCandidatesRef = useRef([]);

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
  // UPDATE CONTACT PREVIEW
  // ========================================

  const updateContactPreview = (
    senderId,
    messageText,
    messageType = "text",
    conversationId = null,
    incrementUnread = false,
  ) => {
    const preview = getMessagePreview(messageText, messageType);

    setContacts((previousContacts) => {
      const senderIdString = String(senderId);

      const exists = previousContacts.some(
        (contact) => getUserId(contact?.user) === senderIdString,
      );

      if (!exists) {
        return previousContacts;
      }

      return previousContacts.map((contact) => {
        if (getUserId(contact?.user) !== senderIdString) {
          return contact;
        }

        const currentUnread = Number(contact?.unreadCount) || 0;

        return {
          ...contact,

          conversationId: contact?.conversationId || conversationId,

          lastMessage: preview,

          lastMessageAt: new Date().toISOString(),

          unreadCount: incrementUnread ? currentUnread + 1 : 0,
        };
      });
    });
  };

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

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      if (!conversationId) {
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

      const formData = new FormData();

      let extension = "webm";

      if (audioBlob.type.includes("ogg")) {
        extension = "ogg";
      }

      if (audioBlob.type.includes("mp4")) {
        extension = "mp4";
      }

      formData.append("audio", audioBlob, `voice-${Date.now()}.${extension}`);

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
            text: "",
            messageType: "voice",
            audioUrl,
            audioDuration: 0,
          }),
        },
      );

      const voiceText = await voiceResponse.text();

      let voiceData;

      try {
        voiceData = JSON.parse(voiceText);
      } catch {
        throw new Error(`Invalid voice response: ${voiceText}`);
      }

      if (!voiceResponse.ok) {
        throw new Error(voiceData.message || "Failed to create voice message.");
      }

      const newMessage = voiceData.data || voiceData.message || voiceData;

      if (!newMessage || typeof newMessage !== "object") {
        throw new Error("Invalid voice message returned from server.");
      }

      setMessages((previousMessages) => [...previousMessages, newMessage]);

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

      console.log("🎤 Voice message sent successfully");
    } catch (error) {
      console.error("❌ VOICE MESSAGE ERROR:", error);

      setError(error.message || "Failed to send voice message.");
    }
  };

  // ========================================
  // SEND VIDEO MESSAGE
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

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      if (!conversationId) {
        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;

        if (!conversationId) {
          throw new Error("Conversation ID is missing.");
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

      const responseText = await response.text();

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(`Invalid server response: ${responseText}`);
      }

      if (!response.ok) {
        throw new Error(data.message || "Failed to send video");
      }

      const newMessage = data.data;

      if (newMessage) {
        setMessages((previousMessages) => [...previousMessages, newMessage]);
      }

      setContacts((previousContacts) =>
        previousContacts.map((item) => {
          if (getUserId(item?.user) === String(activeId)) {
            return {
              ...item,
              conversationId,
              lastMessage: "🎥 Video message",
              lastMessageAt: newMessage?.createdAt || new Date().toISOString(),
              unreadCount: 0,
            };
          }

          return item;
        }),
      );

      console.log("🎥 Video sent successfully");
    } catch (error) {
      console.error("Video message error:", error);

      setError(error.message || "Failed to send video");
    }
  };

  // ========================================
  // SEND DOCUMENT
  // ========================================

  const sendDocument = async (file) => {
    try {
      if (!activeId) {
        throw new Error("Please select a conversation first.");
      }

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Authentication required.");
      }

      const contact = contacts.find(
        (item) => getUserId(item?.user) === String(activeId),
      );

      let conversationId = contact?.conversationId;

      if (!conversationId) {
        const conversation = await createConversation(activeId);

        conversationId = conversation?._id || conversation?.id;

        if (!conversationId) {
          throw new Error("Conversation ID is missing.");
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

      const responseText = await response.text();

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(`Invalid server response: ${responseText}`);
      }

      if (!response.ok) {
        throw new Error(data.message || "Failed to send document");
      }

      const newMessage = data.data;

      if (newMessage) {
        setMessages((previousMessages) => [...previousMessages, newMessage]);
      }

      setContacts((previousContacts) =>
        previousContacts.map((item) => {
          if (getUserId(item?.user) === String(activeId)) {
            return {
              ...item,
              conversationId,
              lastMessage: "📄 Document",
              lastMessageAt: newMessage?.createdAt || new Date().toISOString(),
              unreadCount: 0,
            };
          }

          return item;
        }),
      );

      console.log("📄 Document sent successfully");
    } catch (error) {
      console.error("Document error:", error);

      setError(error.message || "Failed to send document");
    }
  };

  // ========================================
  // CLEANUP MEDIA
  // ========================================

  const stopLocalStream = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());

      localStreamRef.current = null;
    }
  };

  // ========================================
  // VOICE CALL CLEANUP
  // ========================================

  const cleanupCall = () => {
    console.log("📴 Cleaning voice call");

    stopLocalStream();

    if (peerConnectionRef.current) {
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.onconnectionstatechange = null;

      peerConnectionRef.current.close();

      peerConnectionRef.current = null;
    }

    pendingIceCandidatesRef.current = [];

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    setIncomingCall(null);
    setCallPeerId(null);
    setCallStatus("idle");
    setIsMuted(false);
  };

  // ========================================
  // VIDEO CALL CLEANUP
  // ========================================

  const cleanupVideoCall = () => {
    console.log("🎥 Cleaning video call");

    stopLocalStream();

    if (peerConnectionRef.current) {
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.onconnectionstatechange = null;

      peerConnectionRef.current.close();

      peerConnectionRef.current = null;
    }

    pendingIceCandidatesRef.current = [];

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    setIncomingVideoCall(null);
    setVideoCallPeerId(null);
    setVideoCallStatus("idle");
    setIsCameraOff(false);
  };

  // ========================================
  // CREATE VOICE PEER CONNECTION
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

      console.log("🧊 Sending voice ICE candidate");

      socket.emit("ice-candidate", {
        receiverId,
        candidate: event.candidate,
      });
    };

    peerConnection.ontrack = (event) => {
      console.log("🔊 Remote voice received");

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = event.streams[0];

        remoteAudioRef.current.play().catch((error) => {
          console.warn("Remote audio autoplay blocked:", error);
        });
      }
    };

    peerConnection.onconnectionstatechange = () => {
      console.log("Voice WebRTC:", peerConnection.connectionState);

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
  // CREATE VIDEO PEER CONNECTION
  // ========================================

  const createVideoPeerConnection = (receiverId) => {
    console.log("🎥 Creating video peer connection:", receiverId);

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

      console.log("🧊 Sending video ICE candidate");

      socket.emit("ice-candidate", {
        receiverId,
        candidate: event.candidate,
      });
    };

    peerConnection.ontrack = (event) => {
      console.log("🎥 Remote video/audio track received");

      const remoteStream = event.streams?.[0];

      if (remoteVideoRef.current && remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;

        remoteVideoRef.current.play().catch((error) => {
          console.warn("Remote video autoplay blocked:", error);
        });
      }
    };

    peerConnection.onconnectionstatechange = () => {
      console.log("🎥 Video WebRTC:", peerConnection.connectionState);

      if (peerConnection.connectionState === "connected") {
        console.log("✅ VIDEO CALL CONNECTED");

        setVideoCallStatus("connected");
      }

      if (
        peerConnection.connectionState === "failed" ||
        peerConnection.connectionState === "disconnected"
      ) {
        console.log("❌ VIDEO CONNECTION LOST");

        cleanupVideoCall();
      }

      if (peerConnection.connectionState === "closed") {
        cleanupVideoCall();
      }
    };

    return peerConnection;
  };

  // ========================================
  // FLUSH PENDING ICE
  // ========================================

  const flushPendingIceCandidates = async () => {
    if (!peerConnectionRef.current) {
      return;
    }

    if (!peerConnectionRef.current.remoteDescription) {
      return;
    }

    const pending = pendingIceCandidatesRef.current;

    pendingIceCandidatesRef.current = [];

    for (const candidate of pending) {
      try {
        await peerConnectionRef.current.addIceCandidate(
          new RTCIceCandidate(candidate),
        );

        console.log("🧊 Added pending ICE candidate");
      } catch (error) {
        console.error("Pending ICE error:", error);
      }
    }
  };

  // ========================================
  // START VIDEO CALL
  // ========================================

  const startVideoCall = async () => {
    if (!activeId) {
      setError("Please select a contact first.");
      return;
    }

    if (videoCallStatus !== "idle" || callStatus !== "idle") {
      return;
    }

    try {
      setError("");

      console.log("================================");
      console.log("🎥 STARTING VIDEO CALL");
      console.log("Receiver:", activeId);
      console.log("================================");

      setVideoCallPeerId(String(activeId));
      setVideoCallStatus("calling");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });

      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const peerConnection = createVideoPeerConnection(activeId);

      peerConnectionRef.current = peerConnection;

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      const offer = await peerConnection.createOffer();

      await peerConnection.setLocalDescription(offer);

      console.log("📤 Sending VIDEO call offer");

      socket.emit("call-user", {
        receiverId: String(activeId),
        offer,
        callType: "video",
      });

      console.log("📞 Video call request sent");
    } catch (error) {
      console.error("❌ Start video call error:", error);

      cleanupVideoCall();

      setError(
        "Unable to access your camera or microphone. Please allow camera and microphone permission.",
      );
    }
  };

  // ========================================
  // ACCEPT VIDEO CALL
  // ========================================

  const acceptVideoCall = async () => {
    if (!incomingVideoCall) {
      return;
    }

    const { callerId, offer } = incomingVideoCall;

    try {
      console.log("================================");
      console.log("🎥 ACCEPTING VIDEO CALL");
      console.log("Caller:", callerId);
      console.log("================================");

      setError("");

      setVideoCallPeerId(String(callerId));

      setVideoCallStatus("connecting");

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Camera and microphone access is not supported by this browser.",
        );
      }

      const devices = await navigator.mediaDevices.enumerateDevices();

      const camera = devices.find((device) => device.kind === "videoinput");

      const microphone = devices.find((device) => device.kind === "audioinput");

      if (!camera) {
        throw new Error("No camera was detected. Please connect a camera.");
      }

      if (!microphone) {
        throw new Error(
          "No microphone was detected. Please connect a microphone.",
        );
      }

      let stream;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: true,
        });
      } catch (mediaError) {
        console.error("❌ getUserMedia FAILED");

        console.error("Name:", mediaError.name);

        console.error("Message:", mediaError.message);

        if (mediaError.name === "NotAllowedError") {
          throw new Error(
            "Camera/microphone permission was denied. Allow camera and microphone access in your browser.",
          );
        }

        if (mediaError.name === "NotFoundError") {
          throw new Error("Camera or microphone was not found.");
        }

        if (mediaError.name === "NotReadableError") {
          throw new Error(
            "Camera or microphone is already being used by another application or browser tab.",
          );
        }

        if (mediaError.name === "OverconstrainedError") {
          throw new Error(
            "The selected camera does not support the requested settings.",
          );
        }

        if (mediaError.name === "SecurityError") {
          throw new Error("Browser security blocked camera/microphone access.");
        }

        throw new Error(
          `Unable to start camera: ${mediaError.message || mediaError.name}`,
        );
      }

      console.log("✅ Camera + microphone started");

      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;

        try {
          await localVideoRef.current.play();
        } catch (error) {
          console.warn("Local video play warning:", error);
        }
      }

      const peerConnection = createVideoPeerConnection(String(callerId));

      peerConnectionRef.current = peerConnection;

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(offer),
      );

      await flushPendingIceCandidates();

      const answer = await peerConnection.createAnswer();

      await peerConnection.setLocalDescription(answer);

      socket.emit("call-accepted", {
        callerId: String(callerId),
        answer,
        callType: "video",
      });

      setIncomingVideoCall(null);
      setVideoCallStatus("connecting");

      console.log("✅ VIDEO CALL ANSWER SENT");
    } catch (error) {
      console.error("❌ Accept video call error:", error);

      cleanupVideoCall();

      setError(error.message || "Unable to access your camera or microphone.");
    }
  };

  // ========================================
  // DECLINE VIDEO CALL
  // ========================================

  const declineVideoCall = () => {
    console.log("❌ Declining video call");

    if (incomingVideoCall?.callerId) {
      socket.emit("end-call", {
        receiverId: String(incomingVideoCall.callerId),
      });
    }

    cleanupVideoCall();
  };

  // ========================================
  // END VIDEO CALL
  // ========================================

  const endVideoCall = () => {
    const receiverId = videoCallPeerId || activeId;

    console.log("📴 Ending video call:", receiverId);

    if (receiverId) {
      socket.emit("end-call", {
        receiverId: String(receiverId),
      });
    }

    cleanupVideoCall();
  };

  // ========================================
  // TOGGLE CAMERA
  // ========================================

  const toggleCamera = () => {
    if (!localStreamRef.current) {
      return;
    }

    const videoTrack = localStreamRef.current.getVideoTracks()[0];

    if (!videoTrack) {
      return;
    }

    videoTrack.enabled = !videoTrack.enabled;

    setIsCameraOff(!videoTrack.enabled);
  };

  // ========================================
  // START VOICE CALL
  // ========================================

  const startVoiceCall = async () => {
    if (!activeId) {
      setError("Please select a contact first.");

      return;
    }

    if (callStatus !== "idle" || videoCallStatus !== "idle") {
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
        receiverId: String(activeId),
        offer,
        callType: "voice",
      });

      console.log("📞 Voice call request sent");
    } catch (error) {
      console.error("Voice call error:", error);

      cleanupCall();

      setError(
        "Unable to access your microphone. Please allow microphone permission.",
      );
    }
  };

  // ========================================
  // ACCEPT VOICE CALL
  // ========================================

  const acceptVoiceCall = async () => {
    if (!incomingCall) {
      return;
    }

    try {
      const { callerId, offer } = incomingCall;

      setCallPeerId(String(callerId));
      setCallStatus("connecting");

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

      await flushPendingIceCandidates();

      const answer = await peerConnection.createAnswer();

      await peerConnection.setLocalDescription(answer);

      socket.emit("call-accepted", {
        callerId: String(callerId),
        answer,
        callType: "voice",
      });

      setIncomingCall(null);
      setCallStatus("connected");
    } catch (error) {
      console.error("Accept call error:", error);

      cleanupCall();

      setError(error.message || "Unable to accept voice call.");
    }
  };

  // ========================================
  // DECLINE VOICE CALL
  // ========================================

  const declineVoiceCall = () => {
    if (incomingCall?.callerId) {
      socket.emit("end-call", {
        receiverId: String(incomingCall.callerId),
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
        receiverId: String(receiverId),
      });
    }

    cleanupCall();
  };

  // ========================================
  // MUTE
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

    if (videoCallStatus !== "idle") {
      endVideoCall();
    } else if (callStatus !== "idle") {
      endVoiceCall();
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

      const normalizedContacts = conversationList.map((contact) => ({
        ...contact,

        unreadCount: Number(contact?.unreadCount) || 0,

        lastMessage: contact?.lastMessage || "",

        lastMessageAt: contact?.lastMessageAt || null,
      }));

      setContacts(normalizedContacts);

      if (selectFirst && normalizedContacts.length > 0) {
        const firstUser = normalizedContacts[0]?.user;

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

      setMessages(messageList);

      try {
        await markMessagesAsRead(userId);

        // ==================================
        // RESET UNREAD COUNT LOCALLY
        // ==================================

        setContacts((previousContacts) =>
          previousContacts.map((contact) => {
            if (getUserId(contact?.user) === String(userId)) {
              return {
                ...contact,
                unreadCount: 0,
              };
            }

            return contact;
          }),
        );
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
  // SOCKET - CALL SIGNALING
  // ========================================

  useEffect(() => {
    const handleIncomingCall = ({ callerId, offer, callType = "voice" }) => {
      console.log("📞 INCOMING CALL RECEIVED", {
        callerId,
        callType,
      });

      if (!callerId || !offer) {
        console.error("Invalid incoming call payload");
        return;
      }

      if (callType === "video") {
        console.log("🎥 INCOMING VIDEO CALL");

        setIncomingCall(null);
        setCallStatus("idle");

        setIncomingVideoCall({
          callerId,
          offer,
        });

        setVideoCallPeerId(String(callerId));

        setVideoCallStatus("incoming");

        return;
      }

      console.log("📞 INCOMING VOICE CALL");

      setIncomingVideoCall(null);
      setVideoCallStatus("idle");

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
    const handleCallAnswer = async ({ answer, callType }) => {
      console.log("📥 CALL ANSWER RECEIVED", {
        callType,
      });

      if (!answer) {
        console.error("No answer received");
        return;
      }

      const peerConnection = peerConnectionRef.current;

      if (!peerConnection) {
        console.error("❌ No peer connection available for answer");
        return;
      }

      try {
        await peerConnection.setRemoteDescription(
          new RTCSessionDescription(answer),
        );

        console.log("✅ Remote description set");

        await flushPendingIceCandidates();

        if (callType === "video" || videoCallStatus === "calling") {
          console.log("🎥 VIDEO CALL ANSWER ACCEPTED");

          setVideoCallStatus("connected");
        } else {
          console.log("📞 VOICE CALL ANSWER ACCEPTED");

          setCallStatus("connected");
        }
      } catch (error) {
        console.error("❌ Set remote answer error:", error);
      }
    };

    socket.on("call-answer", handleCallAnswer);

    return () => {
      socket.off("call-answer", handleCallAnswer);
    };
  }, [videoCallStatus]);

  // ========================================
  // SOCKET CONNECTION
  // ========================================

  useEffect(() => {
    if (!currentUserId) {
      console.log("❌ Socket: currentUserId is missing");
      return;
    }

    const userId = String(currentUserId);

    console.log("👤 Socket user ID:", userId);

    const handleConnect = () => {
      console.log("=================================");

      console.log("🔌 SOCKET CONNECTED");

      console.log("Socket ID:", socket.id);

      console.log("User ID:", userId);

      console.log("=================================");

      socket.emit("user_online", userId);

      console.log("📡 USER ONLINE EVENT SENT:", userId);
    };

    socket.on("connect", handleConnect);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off("connect", handleConnect);
    };
  }, [currentUserId]);

  // ========================================
  // SOCKET - NEW MESSAGE NOTIFICATION
  // ========================================

  useEffect(() => {
    if (!currentUserId) {
      return;
    }

    const handleNewMessageNotification = (notification) => {
      console.log("🔔 NEW MESSAGE NOTIFICATION:", notification);

      if (!notification) {
        return;
      }

      const {
        senderId,
        senderName,
        message,
        text,
        messageType = "text",
        conversationId,
        newMessage,
      } = notification;

      if (!senderId) {
        console.warn("Notification has no senderId:", notification);
        return;
      }

      const senderIdString = String(senderId);

      const actualMessage =
        newMessage ||
        notification.messageData ||
        notification.data?.message ||
        null;

      const messageText =
        text ||
        (typeof message === "string" ? message : actualMessage?.text) ||
        "";

      const actualMessageType =
        actualMessage?.messageType || messageType || "text";

      const preview = getMessagePreview(messageText, actualMessageType);

      const isCurrentChat = senderIdString === String(activeId);

      console.log("📨 Message sender:", senderIdString);

      console.log("💬 Active chat:", activeId);

      console.log("📌 Is current chat:", isCurrentChat);

      // ==========================================
      // UPDATE CURRENT OPEN CHAT
      // ==========================================

      if (isCurrentChat && actualMessage && typeof actualMessage === "object") {
        setMessages((previousMessages) => {
          const messageId = actualMessage?._id;

          if (
            messageId &&
            previousMessages.some(
              (item) => String(item?._id) === String(messageId),
            )
          ) {
            return previousMessages;
          }

          return [...previousMessages, actualMessage];
        });

        // Automatically mark messages
        // from currently open chat as read.
        markMessagesAsRead(senderId).catch((readError) => {
          console.error("Failed to mark incoming message as read:", readError);
        });
      }

      // ==========================================
      // UPDATE SIDEBAR
      // ==========================================

      setContacts((previousContacts) => {
        const exists = previousContacts.some(
          (contact) => getUserId(contact?.user) === senderIdString,
        );

        if (!exists) {
          console.warn("Sender not found in contacts:", senderIdString);

          return previousContacts;
        }

        return previousContacts.map((contact) => {
          if (getUserId(contact?.user) !== senderIdString) {
            return contact;
          }

          const currentUnread = Number(contact?.unreadCount) || 0;

          return {
            ...contact,

            conversationId: contact?.conversationId || conversationId,

            lastMessage: preview,

            lastMessageAt: actualMessage?.createdAt || new Date().toISOString(),

            unreadCount: isCurrentChat ? 0 : currentUnread + 1,
          };
        });
      });

      // ==========================================
      // CURRENT CHAT = NO TOAST
      // ==========================================

      if (isCurrentChat) {
        return;
      }

      // ==========================================
      // CREATE TOAST
      // ==========================================

      const newNotification = {
        id: `${Date.now()}-${Math.random()}`,
        senderId,
        senderName: senderName || actualMessage?.sender?.name || "Someone",
        message: messageText || "You have a new message",
        messageType: actualMessageType,
        conversationId,
      };

      setNotifications((previous) => [...previous, newNotification]);

      setNotificationCount((previous) => previous + 1);

      // ==========================================
      // BROWSER NOTIFICATION
      // ==========================================

      if (
        document.hidden &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(`New message from ${newNotification.senderName}`, {
          body: preview,
          icon: "/favicon.ico",
        });
      }

      // ==========================================
      // REMOVE TOAST
      // ==========================================

      setTimeout(() => {
        setNotifications((previous) =>
          previous.filter((item) => item.id !== newNotification.id),
        );
      }, 5000);
    };

    socket.on("new-message-notification", handleNewMessageNotification);

    return () => {
      socket.off("new-message-notification", handleNewMessageNotification);
    };
  }, [currentUserId, activeId]);

  // ========================================
  // MESSAGE SEEN
  // ========================================

  useEffect(() => {
    const handleMessagesRead = ({ messageIds = [] }) => {
      console.log("🔵 Messages read:", messageIds);

      setMessages((previousMessages) =>
        previousMessages.map((message) => {
          const wasRead = messageIds.some(
            (id) => String(id) === String(message._id),
          );

          if (!wasRead) {
            return message;
          }

          return {
            ...message,
            seen: true,
          };
        }),
      );
    };

    socket.on("messages-read", handleMessagesRead);

    return () => {
      socket.off("messages-read", handleMessagesRead);
    };
  }, []);

  // ========================================
  // BROWSER NOTIFICATION PERMISSION
  // ========================================

  useEffect(() => {
    if (!("Notification" in window)) {
      return;
    }

    if (Notification.permission === "default") {
      Notification.requestPermission()
        .then((permission) => {
          console.log("🔔 Notification permission:", permission);
        })
        .catch((error) => {
          console.error("Notification permission error:", error);
        });
    }
  }, []);

  // ========================================
  // SOCKET - ICE CANDIDATE
  // ========================================

  useEffect(() => {
    const handleIceCandidate = async ({ candidate }) => {
      if (!candidate) {
        return;
      }

      console.log("🧊 ICE candidate received");

      const peerConnection = peerConnectionRef.current;

      if (!peerConnection) {
        console.warn("No peer connection. Saving ICE candidate.");

        pendingIceCandidatesRef.current.push(candidate);

        return;
      }

      if (!peerConnection.remoteDescription) {
        console.log("🧊 Saving ICE candidate until remote description exists");

        pendingIceCandidatesRef.current.push(candidate);

        return;
      }

      try {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));

        console.log("✅ ICE candidate added");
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
      console.error("❌ Call failed:", message);

      setError(message || "User is offline.");

      if (videoCallStatus !== "idle") {
        cleanupVideoCall();
      }

      if (callStatus !== "idle") {
        cleanupCall();
      }
    };

    socket.on("call-failed", handleCallFailed);

    return () => {
      socket.off("call-failed", handleCallFailed);
    };
  }, [videoCallStatus, callStatus]);

  // ========================================
  // SOCKET - CALL ENDED
  // ========================================

  useEffect(() => {
    const handleCallEnded = () => {
      console.log("📴 Call ended by other user");

      if (videoCallStatus !== "idle") {
        cleanupVideoCall();
      }

      if (callStatus !== "idle") {
        cleanupCall();
      }
    };

    socket.on("call-ended", handleCallEnded);

    return () => {
      socket.off("call-ended", handleCallEnded);
    };
  }, [videoCallStatus, callStatus]);

  // ========================================
  // INITIAL CONVERSATIONS
  // ========================================

  useEffect(() => {
    loadConversations();
  }, []);

  // ========================================
  // LOAD ACTIVE MESSAGES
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

    const selectedId = String(userId);

    setActiveId(selectedId);

    // ==================================
    // CLEAR UNREAD COUNT IMMEDIATELY
    // ==================================

    setContacts((previousContacts) =>
      previousContacts.map((contact) => {
        if (getUserId(contact?.user) === selectedId) {
          return {
            ...contact,
            unreadCount: 0,
          };
        }

        return contact;
      }),
    );

    // ==================================
    // CLEAR NOTIFICATION TOASTS
    // ==================================

    setNotifications((previous) =>
      previous.filter(
        (notification) => String(notification.senderId) !== selectedId,
      ),
    );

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

        unreadCount: 0,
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

      console.log("✅ Text message sent successfully");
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
          MESSAGE NOTIFICATIONS
      ==================================== */}

      <div className="message-notifications">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className="message-notification"
            onClick={() => {
              if (notification.senderId) {
                selectContact(notification.senderId);
              }

              setNotifications((previous) =>
                previous.filter((item) => item.id !== notification.id),
              );
            }}
          >
            <div className="notification-icon">💬</div>

            <div className="notification-content">
              <strong>{notification.senderName || "New message"}</strong>

              <span>
                {notification.messageType === "voice"
                  ? "🎤 Voice message"
                  : notification.messageType === "video"
                    ? "🎥 Video message"
                    : notification.messageType === "file"
                      ? "📄 Document"
                      : notification.message}
              </span>
            </div>

            <button
              type="button"
              className="notification-close"
              onClick={(event) => {
                event.stopPropagation();

                setNotifications((previous) =>
                  previous.filter((item) => item.id !== notification.id),
                );
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* ====================================
          SIDEBAR
      ==================================== */}

      <ChatSidebar
        activeId={activeId}
        sidebarOpen={sidebarOpen}
        onCloseSidebar={handleCloseSidebar}
        onNewGroup={handleNewGroup}
        onSelectGroup={handleSelectGroup}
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

          {/* CALL ACTIONS */}

          <div className="chat-header-actions">
            {activeContact && (
              <>
                {/* VOICE CALL */}

                <button
                  type="button"
                  className="voice-call-btn"
                  onClick={startVoiceCall}
                  disabled={callStatus !== "idle" || videoCallStatus !== "idle"}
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

                {/* VIDEO CALL */}

                <button
                  type="button"
                  className="video-call-btn"
                  onClick={startVideoCall}
                  disabled={callStatus !== "idle" || videoCallStatus !== "idle"}
                  title="Video call"
                  aria-label="Video call"
                >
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
                  >
                    <path d="M15 10l4.5-3A1 1 0 0 1 21 7.8v8.4a1 1 0 0 1-1.5.8L15 14" />
                    <rect x="3" y="5" width="12" height="14" rx="2" />
                  </svg>
                </button>
              </>
            )}

            <button type="button" className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        {/* ==================================
            INCOMING VOICE CALL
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
            INCOMING VIDEO CALL
        ================================== */}

        {videoCallStatus === "incoming" && incomingVideoCall && (
          <div className="incoming-call-overlay">
            <div className="incoming-call-box video-incoming-box">
              <div className="incoming-call-icon">🎥</div>

              <h2>Incoming Video Call</h2>

              <p>Someone is calling you with video.</p>

              <div className="call-actions">
                <button
                  type="button"
                  className="decline-call-btn"
                  onClick={declineVideoCall}
                >
                  ❌ Decline
                </button>

                <button
                  type="button"
                  className="accept-call-btn"
                  onClick={acceptVideoCall}
                >
                  🎥 Accept
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================================
            ACTIVE VIDEO CALL
        ================================== */}

        {(videoCallStatus === "calling" || videoCallStatus === "connected") && (
          <div className="video-call-panel">
            <div className="video-call-header">
              <div>
                <strong>
                  {activeContact?.user?.name ||
                    activeContact?.user?.username ||
                    activeContact?.user?.email ||
                    "Video call"}
                </strong>

                <span>
                  {videoCallStatus === "calling" ? "Calling..." : "Connected"}
                </span>
              </div>
            </div>

            <div className="video-call-container">
              <video
                ref={remoteVideoRef}
                className="remote-video"
                autoPlay
                playsInline
              />

              <video
                ref={localVideoRef}
                className="local-video"
                autoPlay
                muted
                playsInline
              />

              {videoCallStatus === "calling" && (
                <div className="video-call-waiting">
                  <div className="video-call-spinner">⏳</div>

                  <span>Calling...</span>
                </div>
              )}
            </div>

            <div className="video-call-controls">
              <button
                type="button"
                className={`video-control-btn ${isMuted ? "active" : ""}`}
                onClick={toggleMute}
                title={isMuted ? "Unmute microphone" : "Mute microphone"}
              >
                {isMuted ? "🔇" : "🎙️"}
              </button>

              <button
                type="button"
                className={`video-control-btn ${isCameraOff ? "active" : ""}`}
                onClick={toggleCamera}
                title={isCameraOff ? "Turn camera on" : "Turn camera off"}
              >
                {isCameraOff ? "📷" : "🎥"}
              </button>

              <button
                type="button"
                className="video-end-call-btn"
                onClick={endVideoCall}
                title="End video call"
              >
                ☎
              </button>
            </div>
          </div>
        )}

        {/* ==================================
            ACTIVE VOICE CALL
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

        {/* ==================================
            REMOTE AUDIO
        ================================== */}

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
            messages.map((message, index) => {
              const mine = isMyMessage(message);

              const isVoice =
                message?.messageType === "voice" || Boolean(message?.audioUrl);

              const audioUrl = getAudioUrl(message?.audioUrl);

              const messageKey =
                message?._id || `${message?.createdAt || "message"}-${index}`;

              return (
                <div
                  key={messageKey}
                  className={`message-row ${mine ? "mine" : ""}`}
                >
                  <div className="message-bubble-wrapper">
                    {isVoice ? (
                      <div className="message-bubble voice-message-bubble">
                        <div className="voice-message-content">
                          <span
                            className="voice-message-microphone"
                            aria-label="Voice message"
                          >
                            <svg
                              width="22"
                              height="22"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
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

                            {mine && (
                              <span
                                className={`message-ticks ${message.seen ? "read" : ""}`}
                              >
                                ✓✓
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="message-bubble">
                        {message.messageType === "text" && (
                          <span>{message.text}</span>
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

                          {mine && (
                            <span
                              className={`message-ticks ${message.seen ? "read" : ""}`}
                            >
                              ✓✓
                            </span>
                          )}
                        </span>
                      </div>
                    )}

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
            GROUPS
        ================================== */}

        {showCreateGroup && (
          <div className="create-group-modal">
            <div className="create-group-box">
              <h2>Create New Group</h2>

              <input
                type="text"
                placeholder="Group name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />

              <textarea
                placeholder="Group description"
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
              />

              <button
                type="button"
                onClick={() => {
                  setShowCreateGroup(false);
                  setGroupName("");
                  setGroupDescription("");
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={creatingGroup}
              >
                {creatingGroup ? "Creating..." : "Create Group"}
              </button>
            </div>
          </div>
        )}

        {/* ==================================
            SHOW GROUPS MEMBERS AND ADD
        ================================== */}

        {showAddMembers && selectedGroup && (
          <div className="group-members-modal">
            <div className="group-members-box">
              {/* HEADER */}
              <div className="group-members-header">
                <div>
                  <h2>{selectedGroup.name}</h2>
                  <span>{selectedGroup.members?.length || 0} members</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAddMembers(false);
                    setUserSearch("");
                    setSearchResults([]);
                  }}
                >
                  ×
                </button>
              </div>

              {/* ==============================
          CURRENT MEMBERS
      ============================== */}

              <div className="current-group-members">
                <h3>Members</h3>

                {selectedGroup.members?.length > 0 ? (
                  selectedGroup.members.map((member) => {
                    const user = member.user;

                    const name =
                      user?.name || user?.username || user?.email || "User";

                    return (
                      <div
                        key={user?._id || member._id}
                        className="group-member-item"
                      >
                        {/* AVATAR */}

                        <div className="conversation-avatar">
                          {user?.avatar ? (
                            <img src={getAvatarUrl(user.avatar)} alt={name} />
                          ) : (
                            initials(name)
                          )}
                        </div>

                        {/* USER INFO */}

                        <div className="group-member-info">
                          <strong>{name}</strong>

                          <span>@{user?.username || "user"}</span>
                        </div>

                        {/* ROLE */}

                        <span
                          className={`group-member-role ${
                            member.role === "admin" ? "admin" : ""
                          }`}
                        >
                          {member.role === "admin" ? "Admin" : "Member"}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p>No members found.</p>
                )}
              </div>

              {/* ==============================
          SEARCH USERS
      ============================== */}

              <div className="add-members-section">
                <h3>Add Members</h3>

                <input
                  type="text"
                  placeholder="Search users..."
                  value={userSearch}
                  onChange={(event) => handleSearchUsers(event.target.value)}
                />

                <div className="group-search-results">
                  {searchResults.map((user) => {
                    // Check if already a member
                    const alreadyMember = selectedGroup.members?.some(
                      (member) =>
                        String(member.user?._id || member.user) ===
                        String(user._id),
                    );

                    return (
                      <div key={user._id} className="group-user-result">
                        <div className="conversation-avatar">
                          {user.avatar ? (
                            <img
                              src={getAvatarUrl(user.avatar)}
                              alt={user.name}
                            />
                          ) : (
                            initials(user.name || user.username)
                          )}
                        </div>

                        <div>
                          <strong>{user.name || user.username}</strong>

                          <span>@{user.username}</span>
                        </div>

                        {alreadyMember ? (
                          <span className="already-member">Already added</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddMember(user._id)}
                            disabled={addingMember}
                          >
                            {addingMember ? "Adding..." : "Add"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {chatType === "group" && selectedGroup ? (
          <div className="group-chat">
            {/* HEADER */}

            <div className="chat-header">
              <div className="conversation-avatar">
                {selectedGroup.avatar ? (
                  <img
                    src={getAvatarUrl(selectedGroup.avatar)}
                    alt={selectedGroup.name}
                  />
                ) : (
                  "👥"
                )}
              </div>

              <div>
                <strong>{selectedGroup.name}</strong>

                <span>{selectedGroup.members?.length || 0} members</span>
              </div>
            </div>

            {/* MESSAGES */}

            <div className="messages-container">
              {groupMessages.map((message) => {
                const mine =
                  String(message.sender?._id) === String(currentUserId);

                return (
                  <div
                    key={message._id}
                    className={mine ? "message mine" : "message"}
                  >
                    {!mine && (
                      <strong>
                        {message.sender?.name || message.sender?.username}
                      </strong>
                    )}

                    <div className="message-text">{message.text}</div>

                    <span className="message-time">
                      {formatTime(message.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* INPUT */}

            <form
              onSubmit={async (event) => {
                event.preventDefault();

                if (!groupMessageText.trim()) {
                  return;
                }

                try {
                  const message = await sendGroupMessage(
                    selectedGroup._id,
                    groupMessageText,
                  );

                  setGroupMessages((previous) => [...previous, message]);

                  setGroupMessageText("");
                } catch (error) {
                  console.error("SEND GROUP MESSAGE ERROR:", error);
                }
              }}
            >
              <input
                type="text"
                value={groupMessageText}
                onChange={(event) => setGroupMessageText(event.target.value)}
                placeholder="Type a message..."
              />

              <button type="submit">Send</button>
            </form>
          </div>
        ) : (
          // YOUR EXISTING PRIVATE CHAT
          <YourExistingPrivateChat
            messages={messages}
            messageText={messageText}
            setMessageText={setMessageText}
            handleSendMessage={handleSendGroupMessage}
          />
        )}

        {/* ==================================
            INPUT
        ================================== */}

        <form className="chat-input-bar" onSubmit={handleSend}>
          <div className="chat-input-wrapper">
            {/* DOCUMENT */}

            <label
              htmlFor="document-input"
              className="input-attachment-btn"
              title="Send document"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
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
              </svg>
            </label>

            {/* VIDEO */}

            <label
              htmlFor="video-input"
              className="input-attachment-btn"
              title="Send video"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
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

            {/* TEXT INPUT */}

            <input
              className="chat-input"
              type="text"
              placeholder="Message..."
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={!activeContact || sending || isRecording}
            />
          </div>

          {/* HIDDEN VIDEO INPUT */}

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

          {/* HIDDEN DOCUMENT INPUT */}

          <input
            type="file"
            id="document-input"
            hidden
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                sendDocument(file);
              }

              event.target.value = "";
            }}
          />

          {/* VOICE MESSAGE */}

          <button
            type="button"
            className={`voice-message-btn ${isRecording ? "recording" : ""}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={!activeContact || sending}
            title={isRecording ? "Stop recording" : "Record voice message"}
            aria-label={isRecording ? "Stop recording" : "Record voice message"}
          >
            {isRecording ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="currentColor"
              >
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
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
              >
                <rect x="9" y="2" width="6" height="12" rx="3" />

                <path d="M5 10a7 7 0 0 0 14 0" />

                <path d="M12 19v3" />

                <path d="M8 22h8" />
              </svg>
            )}
          </button>

          {/* SEND */}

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
