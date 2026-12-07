import React from "react";

export function Trend({ points, daily }) {
  const values = points.filter((p) => p.value != null);
  if (!values.length)
    return (
      <p className="empty">
        Your trend will appear here when you log a reading.
      </p>
    );
  const low =
    Math.floor(Math.min(...values.map((p) => p.value)) / 20) * 20 - 10;
  const high =
    Math.ceil(Math.max(...values.map((p) => p.value)) / 20) * 20 + 10;
  const x = (i) => 40 + (i * 337) / Math.max(1, points.length - 1);
  const y = (v) => 160 - ((v - low) / (high - low)) * 133;
  const path = points
    .map((p, i) =>
      p.value == null
        ? ""
        : (i && points[i - 1].value != null ? "L" : "M") +
          x(i) +
          " " +
          y(p.value),
    )
    .join(" ");
  return (
    <svg
      className="chart"
      viewBox="0 0 405 200"
      role="img"
      aria-label={
        daily
          ? "Glucose by time slot, values listed in Daily readings"
          : "Daily mean glucose by date, values listed in Readings by day"
      }
    >
      {[0, 1, 2, 3].map((i) => {
        const value = Math.round(low + (i * (high - low)) / 3);
        return (
          <g key={i}>
            <line
              x1="40"
              x2="377"
              y1={y(value)}
              y2={y(value)}
              stroke="#cdbac7"
            />
            <text x="31" y={y(value) + 4} textAnchor="end">
              {value}
            </text>
          </g>
        );
      })}
      <path
        d={path}
        stroke="#841944"
        strokeWidth="2.6"
        strokeLinejoin="round"
        fill="none"
      />
      {points.map((p, i) => (
        <g key={i}>
          {p.value != null && (
            <circle
              cx={x(i)}
              cy={y(p.value)}
              r={daily ? 5 : 3.4}
              fill="#841944"
              stroke="white"
              strokeWidth="1.3"
            >
              <title>
                {p.label} · {p.value} mg/dl
              </title>
            </circle>
          )}
          {(daily ||
            i === 0 ||
            i === points.length - 1 ||
            (i % 7 === 0 && i < points.length - 2)) && (
            <text x={x(i)} y="187" textAnchor="middle">
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
