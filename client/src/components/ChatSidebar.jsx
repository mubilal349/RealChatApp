import React, { useEffect, useState } from "react";
import {
  getConversations,
  deleteConversation,
} from "../services/messageService";
import "./ChatSidebar.css";

const API_URL = "http://localhost:8000/api";

// ==========================================
// HELPERS
// ==========================================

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

// ==========================================
// COMPONENT
// ==========================================

export default function ChatSidebar({
  activeId,
  sidebarOpen,
  onCloseSidebar,
  onSelectChat,
  onNewChat,
  onLogout,
}) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // SETTINGS
  const [showSettings, setShowSettings] = useState(false);

  // PROFILE
  const [profile, setProfile] = useState({
    username: "",
    bio: "",
    description: "",
  });

  // PASSWORD
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [settingsMessage, setSettingsMessage] = useState("");
  const [settingsError, setSettingsError] = useState("");

  // ==========================================
  // GET USER FROM CONVERSATION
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
  // LOAD USER
  // ==========================================

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");

      if (storedUser) {
        const user = JSON.parse(storedUser);

        setProfile({
          username: user.username || "",
          bio: user.bio || "",
          description: user.description || "",
        });
      }
    } catch (error) {
      console.error("Failed to load user:", error);
    }
  }, []);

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
  // SELECT CHAT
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
  // AUTH HEADERS
  // ==========================================

  const getAuthHeaders = () => {
    const token = localStorage.getItem("token");

    if (!token) {
      throw new Error("Authentication required");
    }

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  // ==========================================
  // DELETE CONVERSATION
  // ==========================================

  const handleDeleteConversation = async (conversation) => {
    const conversationId = conversation?.conversationId || conversation?._id;

    const user = getUser(conversation);

    const userId = getId(user);

    const name = user?.name || user?.username || user?.email || "this user";

    // Make sure conversation ID exists
    if (!conversationId) {
      console.error("Conversation ID missing:", conversation);

      setError("Conversation ID is missing.");

      return;
    }

    // Confirm deletion
    const confirmed = window.confirm(`Delete your conversation with ${name}?`);

    if (!confirmed) {
      return;
    }

    try {
      setError("");

      console.log("Deleting conversation:", conversationId);

      // Call backend
      await deleteConversation(conversationId);

      // Remove conversation from sidebar immediately
      setConversations((previous) =>
        previous.filter((item) => {
          const itemId = item?.conversationId || item?._id;

          return String(itemId) !== String(conversationId);
        }),
      );

      // If this conversation is currently open,
      // clear the active chat
      if (userId && String(activeId) === String(userId)) {
        onSelectChat(null, null);
      }

      console.log("Conversation deleted successfully:", conversationId);
    } catch (error) {
      console.error("Delete conversation error:", error);

      setError(error.message || "Failed to delete conversation");
    }
  };

  // ==========================================
  // PROFILE INPUT
  // ==========================================

  const handleProfileChange = (e) => {
    const { name, value } = e.target;

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSettingsMessage("");
    setSettingsError("");
  };

  // ==========================================
  // PASSWORD INPUT
  // ==========================================

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;

    setPasswords((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSettingsMessage("");
    setSettingsError("");
  };

  // ==========================================
  // SAVE PROFILE
  // ==========================================

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (!profile.username.trim()) {
      setSettingsError("Username is required.");
      return;
    }

    try {
      setSavingProfile(true);

      setSettingsError("");
      setSettingsMessage("");

      const response = await fetch(`${API_URL}/users/profile`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          username: profile.username.trim(),
          bio: profile.bio.trim(),
          description: profile.description.trim(),
        }),
      });

      const raw = await response.text();

      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("Server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Failed to update profile.",
        );
      }

      // Update localStorage
      const storedUser = localStorage.getItem("user");

      if (storedUser) {
        const user = JSON.parse(storedUser);

        const updatedUser = {
          ...user,
          ...(data.user || {}),
          username: profile.username.trim(),
          bio: profile.bio.trim(),
          description: profile.description.trim(),
        };

        localStorage.setItem("user", JSON.stringify(updatedUser));
      }

      setSettingsMessage("Profile updated successfully.");
    } catch (error) {
      console.error("Profile update error:", error);

      setSettingsError(error.message || "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  // ==========================================
  // CHANGE PASSWORD
  // ==========================================

  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (!passwords.currentPassword) {
      setSettingsError("Enter your current password.");

      return;
    }

    if (!passwords.newPassword) {
      setSettingsError("Enter your new password.");

      return;
    }

    if (passwords.newPassword.length < 8) {
      setSettingsError("New password must be at least 8 characters.");

      return;
    }

    if (passwords.newPassword !== passwords.confirmPassword) {
      setSettingsError("New passwords do not match.");

      return;
    }

    try {
      setChangingPassword(true);

      setSettingsError("");
      setSettingsMessage("");

      const response = await fetch(`${API_URL}/users/change-password`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });

      const raw = await response.text();

      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("Server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Failed to change password.",
        );
      }

      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setSettingsMessage("Password changed successfully.");
    } catch (error) {
      console.error("Password change error:", error);

      setSettingsError(error.message || "Failed to change password.");
    } finally {
      setChangingPassword(false);
    }
  };

  // ==========================================
  // DELETE ACCOUNT
  // ==========================================

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete your account?",
    );

    if (!confirmed) {
      return;
    }

    const secondConfirm = window.confirm(
      "All your conversations and messages may be deleted. Continue?",
    );

    if (!secondConfirm) {
      return;
    }

    try {
      setDeletingAccount(true);

      setSettingsError("");

      const response = await fetch(`${API_URL}/users/me`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const raw = await response.text();

      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("Server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Failed to delete account.",
        );
      }

      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("activeChat");

      if (onLogout) {
        onLogout();
      }
    } catch (error) {
      console.error("Delete account error:", error);

      setSettingsError(error.message || "Failed to delete account.");
    } finally {
      setDeletingAccount(false);
    }
  };

  // ==========================================
  // SETTINGS PAGE
  // ==========================================

  if (showSettings) {
    return (
      <>
        {sidebarOpen && (
          <div
            className="sidebar-overlay"
            onClick={onCloseSidebar}
            aria-hidden="true"
          />
        )}

        <aside
          className={`chat-sidebar ${sidebarOpen ? "chat-sidebar-open" : ""}`}
        >
          {/* SETTINGS HEADER */}

          <div className="settings-header">
            <button
              type="button"
              className="settings-back-btn"
              onClick={() => {
                setShowSettings(false);
                setSettingsError("");
                setSettingsMessage("");
              }}
            >
              ←
            </button>

            <div>
              <h2>Settings</h2>

              <span>Manage your account</span>
            </div>
          </div>

          {/* SETTINGS CONTENT */}

          <div className="settings-content">
            {settingsMessage && (
              <div className="settings-success">✓ {settingsMessage}</div>
            )}

            {settingsError && (
              <div className="settings-error">{settingsError}</div>
            )}

            {/* PROFILE */}

            <form onSubmit={handleSaveProfile}>
              <div className="settings-section">
                <h3>Profile</h3>

                <div className="settings-field">
                  <label>Username</label>

                  <input
                    type="text"
                    name="username"
                    value={profile.username}
                    onChange={handleProfileChange}
                    placeholder="Your username"
                  />
                </div>

                <div className="settings-field">
                  <label>Bio</label>

                  <input
                    type="text"
                    name="bio"
                    value={profile.bio}
                    onChange={handleProfileChange}
                    placeholder="Tell people about yourself"
                    maxLength={120}
                  />

                  <small>{profile.bio.length}/120</small>
                </div>

                <div className="settings-field">
                  <label>Description</label>

                  <textarea
                    name="description"
                    value={profile.description}
                    onChange={handleProfileChange}
                    placeholder="Write something about yourself..."
                    rows={4}
                    maxLength={500}
                  />

                  <small>{profile.description.length}/500</small>
                </div>

                <button
                  type="submit"
                  className="settings-save-btn"
                  disabled={savingProfile}
                >
                  {savingProfile ? "Saving..." : "Save profile"}
                </button>
              </div>
            </form>

            {/* SECURITY */}

            <form onSubmit={handleChangePassword}>
              <div className="settings-section">
                <h3>Security</h3>

                <div className="settings-field">
                  <label>Current password</label>

                  <input
                    type="password"
                    name="currentPassword"
                    value={passwords.currentPassword}
                    onChange={handlePasswordChange}
                    placeholder="Current password"
                  />
                </div>

                <div className="settings-field">
                  <label>New password</label>

                  <input
                    type="password"
                    name="newPassword"
                    value={passwords.newPassword}
                    onChange={handlePasswordChange}
                    placeholder="At least 8 characters"
                  />
                </div>

                <div className="settings-field">
                  <label>Confirm new password</label>

                  <input
                    type="password"
                    name="confirmPassword"
                    value={passwords.confirmPassword}
                    onChange={handlePasswordChange}
                    placeholder="Repeat new password"
                  />
                </div>

                <button
                  type="submit"
                  className="settings-password-btn"
                  disabled={changingPassword}
                >
                  {changingPassword
                    ? "Changing password..."
                    : "Change password"}
                </button>
              </div>
            </form>

            {/* DANGER ZONE */}

            <div className="settings-section danger-section">
              <h3>Danger zone</h3>

              <p>Deleting your account is permanent and cannot be undone.</p>

              <button
                type="button"
                className="delete-account-btn"
                onClick={handleDeleteAccount}
                disabled={deletingAccount}
              >
                {deletingAccount ? "Deleting..." : "Delete account"}
              </button>
            </div>
          </div>

          {/* SETTINGS FOOTER */}

          <div className="settings-footer">
            <button
              type="button"
              className="settings-logout-btn"
              onClick={onLogout}
            >
              <span>↪</span>
              Log out
            </button>
          </div>
        </aside>
      </>
    );
  }

  // ==========================================
  // NORMAL SIDEBAR
  // ==========================================

  return (
    <aside className="chat-sidebar">
      {/* HEADER */}

      <div className="chat-sidebar-header">
        <div>
          <h2>Messages</h2>

          <span>{conversations.length} conversations</span>
        </div>

        <div className="sidebar-actions">
          <button
            type="button"
            onClick={onNewChat}
            className="new-chat-btn"
            title="New chat"
          >
            +
          </button>
        </div>
      </div>

      {/* CONVERSATIONS */}

      <div className="sidebar-conversations">
        {loading && (
          <div className="sidebar-state">Loading conversations...</div>
        )}

        {error && !loading && (
          <div className="sidebar-error">
            <p>{error}</p>

            <button type="button" onClick={loadConversations}>
              Retry
            </button>
          </div>
        )}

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

              const name =
                user?.name || user?.username || user?.email || "User";

              const lastMessage =
                conversation?.lastMessage || "No messages yet";

              const conversationId =
                conversation?.conversationId || conversation?._id;

              return (
                <div
                  key={conversationId || userId}
                  className={`conversation-wrapper ${
                    String(activeId) === String(userId) ? "active" : ""
                  }`}
                >
                  {/* CHAT BUTTON */}

                  <button
                    type="button"
                    className="conversation-item"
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

                  {/* DELETE CONVERSATION BUTTON */}

                  <button
                    type="button"
                    className="delete-conversation-btn"
                    onClick={(event) => {
                      event.stopPropagation();

                      handleDeleteConversation(conversation);
                    }}
                    title={`Delete conversation with ${name}`}
                    aria-label={`Delete conversation with ${name}`}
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
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==========================================
          BOTTOM PROFILE / SETTINGS
      ========================================== */}

      <div className="sidebar-bottom">
        {/* PROFILE */}

        <div className="sidebar-profile">
          <div className="sidebar-profile-avatar">
            {initials(profile.username || "User")}
          </div>

          <div className="sidebar-profile-info">
            <strong>{profile.username || "User"}</strong>

            <span>{profile.bio || "Available"}</span>
          </div>
        </div>

        {/* SETTINGS */}

        <button
          type="button"
          className="sidebar-bottom-btn"
          onClick={() => {
            setShowSettings(true);

            setSettingsError("");

            setSettingsMessage("");
          }}
        >
          <span className="sidebar-bottom-icon">⚙️</span>

          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
