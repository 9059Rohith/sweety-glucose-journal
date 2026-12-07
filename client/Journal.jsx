import React, { useEffect, useState } from "react";
import { slots, periods, validDate } from "../shared/journal";
import { api, formatDay } from "./api";
import { Editor } from "./Editor";
import { Trend } from "./Trend";

function daysInReport(report) {
  const grouped = new Map();
  for (const r of report.readings) {
    const day = grouped.get(r.day) || { sum: 0, count: 0 };
    day.sum += r.value;
    day.count++;
    grouped.set(r.day, day);
  }
  const result = [];
  const cursor = new Date(report.start + "T12:00:00Z");
  while (cursor.toISOString().slice(0, 10) <= report.finish) {
    const key = cursor.toISOString().slice(0, 10);
    const item = grouped.get(key);
    result.push({
      day: key,
      label: String(cursor.getUTCDate()),
      count: item?.count || 0,
      value: item ? Number((item.sum / item.count).toFixed(1)) : null,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function Journal({ today }) {
  const [day, setDay] = useState(today);
  const [period, setPeriod] = useState("daily");
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [editor, setEditor] = useState(null);
  const [message, setMessage] = useState("");
  const key = [day, period, version].join("/");
  const report = key === result?.key ? result.report : null;
  const error = key === result?.key ? result.error : "";
  useEffect(() => {
    const controller = new AbortController();
    api(
      "/reports?date=" + day + "&period=" + period,
      "GET",
      undefined,
      controller.signal,
    )
      .then((report) => setResult({ key, report }))
      .catch((err) => {
        if (!controller.signal.aborted) setResult({ key, error: err.message });
      });
    return () => controller.abort();
  }, [key, day, period]);

  const daily = period === "daily";
  const bySlot = Object.fromEntries(
    (report?.readings || []).map((r) => [r.slot, r]),
  );
  function add(slot) {
    setEditor({ day, slot, value: "" });
  }
  const monthDays = report && !daily ? daysInReport(report) : [];
  const points = daily
    ? Object.keys(slots).map((s, i) => ({
        label: ["Fasting", "Breakfast", "Lunch", "Dinner"][i],
        value: bySlot[s]?.value,
      }))
    : monthDays;
  const range = report
    ? formatDay(report.start) +
      (report.start === report.finish ? "" : " – " + formatDay(report.finish))
    : "";
  function openDay(selected) {
    setDay(selected);
    setPeriod("daily");
    setMessage("");
  }

  return (
    <main className="journal">
      <div className="title-row">
        <h1>Glucose journal</h1>
        <button
          className="primary add"
          onClick={() =>
            add(
              daily
                ? Object.keys(slots).find((s) => !bySlot[s]) || "fasting"
                : "fasting",
            )
          }
        >
          <span aria-hidden="true">＋</span> Add reading
        </button>
      </div>
      <div className="controls">
        <label className="date-control">
          <span className="sr">Report date</span>
          <input
            type="date"
            aria-label="Report date"
            required
            max={today}
            value={day}
            onChange={(e) => {
              if (validDate(e.target.value) && e.target.value <= today) {
                setDay(e.target.value);
                setMessage("");
              }
            }}
          />
        </label>
        <div className="periods" role="group" aria-label="Report period">
          {Object.entries(periods).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={id === period}
              onClick={() => {
                setPeriod(id);
                setMessage("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div role="status" className={message ? "notice" : "sr"}>
        {message}
      </div>
      {!report &&
        (error ? (
          <p className="error" role="alert">
            {error}{" "}
            <button onClick={() => setVersion((v) => v + 1)}>Retry</button>
          </p>
        ) : (
          <p role="status">Loading report…</p>
        ))}
      {report && (
        <>
          <dl
            className="metrics"
            aria-label={periods[period] + " report for " + range}
          >
            {[
              ["Average", report.average?.toFixed(1)],
              ["Highest", report.highest],
              ["Lowest", report.lowest],
              ["Readings", report.count],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {value ?? "—"}
                  <small>
                    {label === "Readings"
                      ? daily
                        ? "of 4 slots"
                        : "recorded"
                      : "mg/dl"}
                  </small>
                </dd>
              </div>
            ))}
          </dl>
          <div className="panels">
            <section className="panel table-panel">
              <h2>{daily ? "Daily readings" : "Readings by day"}</h2>
              <p className="subtitle">{range}</p>
              {!report.count && (
                <p className="empty">
                  No readings for this period. Add a reading to begin your
                  journal.
                </p>
              )}
              {daily ? (
                <table>
                  <thead>
                    <tr>
                      <th>Time slot</th>
                      <th>mg/dl</th>
                      <th>
                        <span className="sr">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(slots).map(([s, label]) => {
                      const row = bySlot[s];
                      return (
                        <tr key={s}>
                          <th scope="row">{label}</th>
                          <td className="reading">{row?.value ?? "—"}</td>
                          <td>
                            <button
                              className="table-action"
                              aria-label={(row ? "Edit " : "Add ") + label}
                              onClick={() => (row ? setEditor(row) : add(s))}
                            >
                              {row ? "Edit" : "Add"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                !!report.count && (
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Readings</th>
                        <th>Avg. mg/dl</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthDays
                        .filter((p) => p.count)
                        .reverse()
                        .map((p) => (
                          <tr key={p.day}>
                            <th scope="row">
                              <button
                                className="link"
                                onClick={() => openDay(p.day)}
                              >
                                {formatDay(p.day, {
                                  day: "numeric",
                                  month: "short",
                                })}
                              </button>
                            </th>
                            <td>{p.count}</td>
                            <td>{p.value.toFixed(1)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )
              )}
            </section>
            <section className="panel trend-panel">
              <h2>{daily ? "Daily trend" : "Monthly trend"}</h2>
              <p className="subtitle">
                {daily ? "Glucose by time slot" : "Average glucose by day"} ·
                mg/dl
              </p>
              <Trend points={points} daily={daily} />
            </section>
          </div>
        </>
      )}
      {editor && (
        <Editor
          initial={editor}
          today={today}
          onClose={() => setEditor(null)}
          onSave={(selected, notice) => {
            openDay(selected);
            setVersion((v) => v + 1);
            setMessage(notice);
            setEditor(null);
          }}
        />
      )}
    </main>
  );
}
