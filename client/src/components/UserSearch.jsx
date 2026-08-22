import React, { useEffect, useState } from "react";
import { searchUsers } from "../services/userService";
import "./UserSearch.css";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function UserSearch({ onSelectUser, onClose }) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // SEARCH
  // ==========================================

  useEffect(() => {
    if (!query.trim()) {
      setUsers([]);
      setError("");
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");

        const results = await searchUsers(query);

        console.log("Found users:", results);

        setUsers(Array.isArray(results) ? results : []);
      } catch (error) {
        console.error("Search error:", error);

        setUsers([]);
        setError(error.message || "Failed to search users");
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [query]);

  // ==========================================
  // SELECT USER
  // ==========================================

  const handleSelectUser = (user) => {
    console.log("Selected user:", user);

    onSelectUser(user);
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="user-search-overlay">
      <div className="user-search-modal">
        {/* HEADER */}

        <div className="user-search-header">
          <div>
            <p className="user-search-eyebrow">New conversation</p>

            <h2>Find a user</h2>
          </div>

          <button type="button" className="user-search-close" onClick={onClose}>
            ×
          </button>
        </div>

        {/* SEARCH */}

        <div className="user-search-input-wrapper">
          <span>🔍</span>

          <input
            type="text"
            value={query}
            placeholder="Search name, username or email..."
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setUsers([]);
              }}
            >
              ×
            </button>
          )}
        </div>

        {/* RESULTS */}

        <div className="user-search-results">
          {/* EMPTY */}

          {!query.trim() && (
            <div className="user-search-state">
              <div className="search-large-icon">🔍</div>

              <h3>Find someone</h3>

              <p>Search by name, username or email.</p>
            </div>
          )}

          {/* LOADING */}

          {loading && (
            <div className="user-search-state">
              <div className="search-large-icon">⏳</div>

              <h3>Searching...</h3>
            </div>
          )}

          {/* ERROR */}

          {error && !loading && (
            <div className="user-search-error">
              <strong>Search Error</strong>

              <p>{error}</p>
            </div>
          )}

          {/* NO USERS */}

          {!loading && !error && query.trim() && users.length === 0 && (
            <div className="user-search-state">
              <div className="search-large-icon">👤</div>

              <h3>No users found</h3>

              <p>No users match "{query}".</p>
            </div>
          )}

          {/* USERS */}

          {!loading && users.length > 0 && (
            <div className="user-results-list">
              {users.map((user) => (
                <button
                  key={user._id}
                  type="button"
                  className="user-result"
                  onClick={() => handleSelectUser(user)}
                >
                  {/* AVATAR */}

                  <div className="user-result-avatar">
                    {user.avatar ? (
                      <img src={user.avatar} alt={user.name} />
                    ) : (
                      getInitials(user.name || user.username || "User")
                    )}

                    {user.isOnline && <span className="online-dot" />}
                  </div>

                  {/* INFORMATION */}

                  <div className="user-result-info">
                    <div className="user-result-name">{user.name}</div>

                    <div className="user-result-username">@{user.username}</div>

                    <div className="user-result-email">{user.email}</div>
                  </div>

                  <div className="user-result-arrow">→</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
