import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Chat from "./pages/Chat";

// ==========================================
// PROTECTED ROUTE
// ==========================================

function ProtectedRoute({ children }) {
  const token = localStorage.getItem("token");

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// ==========================================
// APP
// ==========================================

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* ==================================
            DEFAULT
        ================================== */}

        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* ==================================
            LOGIN
        ================================== */}

        <Route path="/login" element={<Login />} />

        {/* ==================================
            REGISTER
        ================================== */}

        <Route path="/register" element={<Register />} />

        {/* ==================================
            CHAT
        ================================== */}

        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <Chat />
            </ProtectedRoute>
          }
        />

        {/* ==================================
            UNKNOWN ROUTE
        ================================== */}

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
