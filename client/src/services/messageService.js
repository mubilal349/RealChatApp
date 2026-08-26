const API_URL = "http://localhost:8000/api";

// ==========================================
// AUTH
// ==========================================

const getToken = () => {
  const token = localStorage.getItem("token");

  console.log("AUTH TOKEN EXISTS:", Boolean(token));

  if (!token) {
    throw new Error("Authentication required. Please login again.");
  }

  return token;
};

const getAuthHeaders = (includeContentType = false) => {
  const token = getToken();

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };

  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
};

// ==========================================
// SAFE JSON RESPONSE
// ==========================================

const parseResponse = async (response) => {
  const raw = await response.text();

  console.log("API STATUS:", response.status);
  console.log("API RESPONSE:", raw);

  if (!raw.trim()) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    console.error("INVALID JSON RESPONSE:", raw);

    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }
};

// ==========================================
// GET CONVERSATIONS
// ==========================================

export const getConversations = async () => {
  const response = await fetch(`${API_URL}/conversations`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await parseResponse(response);

  console.log("GET CONVERSATIONS:", response.status, data);

  if (!response.ok) {
    throw new Error(data.message || "Failed to load conversations");
  }

  const conversations = data.data || data.conversations || data;

  if (!Array.isArray(conversations)) {
    console.error("Unexpected conversations response:", data);
    return [];
  }

  return conversations;
};

// ==========================================
// CREATE CONVERSATION
// ==========================================

export const createConversation = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const response = await fetch(`${API_URL}/conversations`, {
    method: "POST",

    headers: getAuthHeaders(true),

    body: JSON.stringify({
      userId,
    }),
  });

  const data = await parseResponse(response);

  console.log("CREATE CONVERSATION:", response.status, data);

  if (!response.ok) {
    throw new Error(data.message || "Failed to create conversation");
  }

  return data.data || data.conversation || data;
};

// ==========================================
// GET MESSAGES
// ==========================================

export const getMessages = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const response = await fetch(`${API_URL}/messages/${userId}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await parseResponse(response);

  console.log("GET MESSAGES:", response.status, data);

  if (!response.ok) {
    throw new Error(data.message || "Failed to load messages");
  }

  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data.data)) {
    return data.data;
  }

  if (Array.isArray(data.messages)) {
    return data.messages;
  }

  return [];
};

// ==========================================
// SEND MESSAGE
// ==========================================

export const sendMessage = async ({
  conversationId,
  receiver,
  text,
  messageType = "text",
}) => {
  if (!conversationId) {
    throw new Error("Conversation ID is required");
  }

  if (!receiver) {
    throw new Error("Receiver is required");
  }

  if (!text?.trim()) {
    throw new Error("Message text is required");
  }

  const response = await fetch(`${API_URL}/messages`, {
    method: "POST",

    headers: getAuthHeaders(true),

    body: JSON.stringify({
      conversationId,
      receiver,
      text: text.trim(),
      messageType,
    }),
  });

  const data = await parseResponse(response);

  console.log("SEND MESSAGE:", response.status, data);

  if (!response.ok) {
    throw new Error(data.message || "Failed to send message");
  }

  return data;
};

// ==========================================
// MARK AS READ
// ==========================================

export const markMessagesAsRead = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const response = await fetch(`${API_URL}/messages/read/${userId}`, {
    method: "PUT",
    headers: getAuthHeaders(),
  });

  const data = await parseResponse(response);

  console.log("MARK AS READ:", response.status, data);

  if (!response.ok) {
    throw new Error(data.message || "Failed to mark messages as read");
  }

  return data;
};

// ==========================================
// DELETE MESSAGE
// ==========================================

export const deleteMessage = async (messageId) => {
  if (!messageId) {
    throw new Error("Message ID is required");
  }

  const response = await fetch(`${API_URL}/messages/${messageId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const rawResponse = await response.text();

  console.log("DELETE MESSAGE STATUS:", response.status);
  console.log("DELETE MESSAGE RESPONSE:", rawResponse);

  let data = {};

  try {
    data = rawResponse ? JSON.parse(rawResponse) : {};
  } catch (error) {
    console.error("Invalid JSON from delete endpoint:", rawResponse);

    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }

  if (!response.ok) {
    throw new Error(
      data.message ||
        data.error ||
        `Failed to delete message (${response.status})`,
    );
  }

  return data;
};

// ==========================================
// DELETE CONVERSATION
// ==========================================

export const deleteConversation = async (conversationId) => {
  if (!conversationId) {
    throw new Error("Conversation ID is required");
  }

  const response = await fetch(`${API_URL}/conversations/${conversationId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const raw = await response.text();

  console.log("DELETE CONVERSATION:", response.status, raw);

  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (error) {
    throw new Error(`Server returned an invalid response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.error || "Failed to delete conversation",
    );
  }

  return data;
};
