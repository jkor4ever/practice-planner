"use client";

import type { CSSProperties } from "react";

export type DiagramPoint = {
  x: number; // 0-100
  y: number; // 0-60
  label?: string;
};

export type DiagramArrow = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color?: string;
  dashed?: boolean;
  label?: string;
};

export type DrillDiagram = {
  field?: "full" | "half" | "grid";
  title?: string;
  cones?: DiagramPoint[];
  players?: DiagramPoint[];
  balls?: DiagramPoint[];
  arrows?: DiagramArrow[];
  notes?: string[];
};

type Props = {
  diagram?: DrillDiagram | null;
};

const wrapStyle: CSSProperties = {
  border: "1px solid #d1d5db",
  borderRadius: 12,
  padding: 12,
  background: "#ffffff",
  marginTop: 12
};

const noteStyle: CSSProperties = {
  fontSize: 12,
  color: "#4b5563",
  marginTop: 8,
  lineHeight: 1.4
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function SoccerDiagram({ diagram }: Props) {
  if (!diagram) return null;

  const fieldType = diagram.field || "grid";
  const cones = diagram.cones || [];
  const players = diagram.players || [];
  const balls = diagram.balls || [];
  const arrows = diagram.arrows || [];
  const notes = diagram.notes || [];

  return (
    <div style={wrapStyle}>
      {diagram.title && (
        <div style={{ fontWeight: 700, marginBottom: 8 }}>{diagram.title}</div>
      )}

      <svg
        viewBox="0 0 100 60"
        width="100%"
        style={{
          display: "block",
          background: "#1c7536",
          borderRadius: 10
        }}
      >
        <defs>
          <marker
            id="arrowhead"
            markerWidth="4"
            markerHeight="4"
            refX="3.2"
            refY="2"
            orient="auto"
          >
            <polygon points="0 0, 4 2, 0 4" fill="#ffffff" />
          </marker>
        </defs>

        {/* Field outline */}
        <rect
          x="2"
          y="2"
          width="96"
          height="56"
          fill="#2f8f46"
          stroke="#ffffff"
          strokeWidth="1"
          rx="1"
        />

        {/* Generic field lines */}
        {fieldType !== "grid" && (
          <>
            <line x1="50" y1="2" x2="50" y2="58" stroke="#ffffff" strokeWidth="0.7" />
            <circle cx="50" cy="30" r="8" fill="none" stroke="#ffffff" strokeWidth="0.7" />
          </>
        )}

        {/* Optional half-field vibe */}
        {fieldType === "half" && (
          <>
            <rect x="72" y="20" width="12" height="20" fill="none" stroke="#ffffff" strokeWidth="0.7" />
            <rect x="84" y="24" width="8" height="12" fill="none" stroke="#ffffff" strokeWidth="0.7" />
          </>
        )}

        {/* Grid overlay if requested */}
        {fieldType === "grid" && (
          <>
            <line x1="35" y1="2" x2="35" y2="58" stroke="#d9f2dd" strokeWidth="0.5" strokeDasharray="2 2" />
            <line x1="65" y1="2" x2="65" y2="58" stroke="#d9f2dd" strokeWidth="0.5" strokeDasharray="2 2" />
            <line x1="2" y1="20" x2="98" y2="20" stroke="#d9f2dd" strokeWidth="0.5" strokeDasharray="2 2" />
            <line x1="2" y1="40" x2="98" y2="40" stroke="#d9f2dd" strokeWidth="0.5" strokeDasharray="2 2" />
          </>
        )}

        {/* Cones */}
        {cones.map((cone, i) => {
          const x = clamp(cone.x, 0, 100);
          const y = clamp(cone.y, 0, 60);

          return (
            <g key={`cone-${i}`}>
              <polygon
                points={`${x},${y - 1.6} ${x - 1.3},${y + 1.2} ${x + 1.3},${y + 1.2}`}
                fill="#ff9f1c"
                stroke="#7c4a03"
                strokeWidth="0.3"
              />
              {cone.label && (
                <text
                  x={x}
                  y={y - 2.5}
                  fontSize="2.4"
                  fill="#ffffff"
                  textAnchor="middle"
                >
                  {cone.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Players */}
        {players.map((player, i) => {
          const x = clamp(player.x, 0, 100);
          const y = clamp(player.y, 0, 60);

          return (
            <g key={`player-${i}`}>
              <circle
                cx={x}
                cy={y}
                r="1.8"
                fill="#1e3a8a"
                stroke="#ffffff"
                strokeWidth="0.35"
              />
              {player.label && (
                <text
                  x={x}
                  y={y + 4}
                  fontSize="2.6"
                  fill="#ffffff"
                  textAnchor="middle"
                >
                  {player.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Balls */}
        {balls.map((ball, i) => {
          const x = clamp(ball.x, 0, 100);
          const y = clamp(ball.y, 0, 60);

          return (
            <g key={`ball-${i}`}>
              <circle
                cx={x}
                cy={y}
                r="1.1"
                fill="#ffffff"
                stroke="#111827"
                strokeWidth="0.25"
              />
              {ball.label && (
                <text
                  x={x}
                  y={y - 2.2}
                  fontSize="2.2"
                  fill="#ffffff"
                  textAnchor="middle"
                >
                  {ball.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Arrows */}
        {arrows.map((arrow, i) => {
          const x1 = clamp(arrow.from.x, 0, 100);
          const y1 = clamp(arrow.from.y, 0, 60);
          const x2 = clamp(arrow.to.x, 0, 100);
          const y2 = clamp(arrow.to.y, 0, 60);

          return (
            <g key={`arrow-${i}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={arrow.color || "#ffffff"}
                strokeWidth="0.8"
                strokeDasharray={arrow.dashed ? "2 2" : undefined}
                markerEnd="url(#arrowhead)"
              />
              {arrow.label && (
                <text
                  x={(x1 + x2) / 2}
                  y={(y1 + y2) / 2 - 1}
                  fontSize="2.3"
                  fill="#ffffff"
                  textAnchor="middle"
                >
                  {arrow.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {notes.length > 0 && (
        <div style={noteStyle}>
          {notes.map((note, i) => (
            <div key={`note-${i}`}>• {note}</div>
          ))}
        </div>
      )}
    </div>
  );
}