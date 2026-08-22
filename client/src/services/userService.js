const API_URL = "http://localhost:8000/api";

const getAuthHeaders = () => {
  const token = localStorage.getItem("token");

  console.log("Token being sent:", token);

  if (!token) {
    throw new Error("Authentication required");
  }

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
};

export const searchUsers = async (query) => {
  try {
    const response = await fetch(
      `${API_URL}/users/search?q=${encodeURIComponent(query)}`,
      {
        method: "GET",
        headers: getAuthHeaders(),
      },
    );

    const data = await response.json();

    console.log("Search status:", response.status);
    console.log("Search response:", data);

    if (!response.ok) {
      throw new Error(data.message || "Failed to search users");
    }

    return data.data || [];
  } catch (error) {
    console.error("Search users error:", error);
    throw error;
  }
};
