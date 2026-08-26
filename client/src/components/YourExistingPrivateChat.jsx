import React from "react";

export default function YourExistingPrivateChat({
  activeId,
  messages,
  messageText,
  setMessageText,
  handleSendMessage,
}) {
  return (
    <div className="private-chat">
      <div className="messages">
        {messages.map((message) => (
          <div key={message._id}>{message.text}</div>
        ))}
      </div>

      <div className="message-input">
        <input
          type="text"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder="Type a message..."
        />

        <button type="button" onClick={handleSendMessage}>
          Send
        </button>
      </div>
    </div>
  );
}
