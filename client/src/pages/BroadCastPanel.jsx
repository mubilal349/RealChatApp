import React from "react";

/**
 * BroadcastPanel — the signature visual: an animated equalizer
 * standing in for a live signal, plus the brand mark and a
 * frequency-style ticker line. Shared by Login and Register.
 */
const BAR_COUNT = 24;

export default function BroadcastPanel({ eyebrow, headline, sub }) {
  return (
    <div className="broadcast-panel">
      <div className="broadcast-texture" aria-hidden="true" />

      <div className="broadcast-top">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          Transmit
        </div>
        <p className="broadcast-eyebrow">{eyebrow}</p>
      </div>

      <div className="waveform" aria-hidden="true">
        {Array.from({ length: BAR_COUNT }).map((_, i) => (
          <span
            key={i}
            className="waveform-bar"
            style={{ animationDelay: `${(i % 8) * 0.09}s` }}
          />
        ))}
      </div>

      <div className="broadcast-bottom">
        <h2 className="broadcast-headline">{headline}</h2>
        <p className="broadcast-sub">{sub}</p>
        <div className="freq-ticker">
          <span>087.6</span>
          <span>MHz</span>
          <span className="freq-dot" />
          <span>ON AIR</span>
        </div>
      </div>
    </div>
  );
}
