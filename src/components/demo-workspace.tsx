"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { z } from "zod";
import DemoRequestMap from "./demo-request-map";
import { Brand } from "@/components/brand";
import "./demo-workspace.css";

const roleSchema = z.enum(["Customer", "Technician"]);
type Role = z.infer<typeof roleSchema>;
const jobSchema = z.object({
  id: z.string(),
  problem: z.string(),
  area: z.string(),
  address: z.string(),
  pin: z
    .object({
      latitude: z.number().min(-85).max(85),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  status: z.enum(["Pending", "Accepted", "Declined"]),
  messages: z.array(z.object({ role: roleSchema, text: z.string() })),
});
type Job = z.infer<typeof jobSchema>;
const seed: Job[] = [
  {
    id: "sample",
    problem: "Furnace blows cold air",
    area: "North Park",
    address: "12 Sample Lane",
    pin: { latitude: 41.98134, longitude: -87.71346 },
    status: "Pending",
    messages: [
      { role: "Customer", text: "The fan starts, but the air stays cold." },
    ],
  },
];
const key = "2yourhouse.demo.v1";
// AI-assisted demo: store fictional visits in this tab, separate from real accounts.
function restore(): Job[] {
  try {
    const result = z
      .array(jobSchema)
      .nonempty()
      .safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null"));
    return result.success ? result.data : seed;
  } catch {
    return seed;
  }
}
const subscribe = () => () => {};
export default function DemoWorkspace({ role }: { role: Role }) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return ready ? (
    <Desk role={role} />
  ) : (
    <main className="site-container">
      <p>Opening demo…</p>
    </main>
  );
}

function Desk({ role }: { role: Role }) {
  const [jobs, setJobs] = useState<Job[]>(restore);
  const [selected, setSelected] = useState(jobs[0].id);
  const [notice, setNotice] = useState("");
  const job = jobs.find((item) => item.id === selected) ?? jobs[0];
  const customer = role === "Customer";
  function save(next: Job[], feedback: string) {
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      setNotice(
        "This tab could not save the change. Enable browser storage and try again.",
      );
      return false;
    }
    setJobs(next);
    setNotice(feedback);
    return true;
  }
  function update(changed: Job, feedback: string) {
    return save(
      jobs.map((item) => (item.id === changed.id ? changed : item)),
      feedback,
    );
  }
  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const problem = field("problem"),
      area = field("area"),
      address = field("address");
    if (!problem || !area || !address) {
      setNotice("Enter a problem, area and sample address.");
      return;
    }
    const latitude = Number(field("latitude"));
    const longitude = Number(field("longitude"));
    if (
      !field("latitude") ||
      !field("longitude") ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 85 ||
      Math.abs(longitude) > 180
    ) {
      setNotice(
        "Enter a latitude from -85 to 85 and a longitude from -180 to 180.",
      );
      return;
    }
    const request: Job = {
      id: crypto.randomUUID(),
      problem,
      area,
      address,
      pin: { latitude, longitude },
      status: "Pending",
      messages: [{ role, text: problem }],
    };
    if (save([request, ...jobs], "Request sent to the technician.")) {
      setSelected(request.id);
      form.reset();
    }
  }
  function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = String(new FormData(form).get("reply") ?? "").trim();
    if (!text) {
      setNotice("Enter a message first.");
      return;
    }
    if (
      update(
        { ...job, messages: [...job.messages, { role, text }] },
        "Message sent.",
      )
    )
      form.reset();
  }
  return (
    <div className="demo">
      <header className="site-header">
        <div className="site-container header-row">
          <Brand />
          <Link className="text-link" href="/">
            Home
          </Link>
        </div>
      </header>
      <main className="site-container demo-main">
        <p className="eyebrow">House-call demo</p>
        <h1>{customer ? "Customer requests" : "Technician inbox"}</h1>
        <p>
          Use fictional details. Switch roles in this tab to see the other side
          of a visit.
        </p>
        <nav aria-label="Demo role" className="demo-roles">
          {(["Customer", "Technician"] as const).map((name) => (
            <Link
              key={name}
              href={"/demo/" + name.toLowerCase()}
              aria-current={name === role ? "page" : undefined}
            >
              {name} view
            </Link>
          ))}
        </nav>
        {customer && (
          <details className="demo-compose" open>
            <summary>New house call</summary>
            <form onSubmit={submitRequest}>
              <label>
                What needs repair?
                <textarea
                  name="problem"
                  required
                  maxLength={500}
                  placeholder="The AC runs but the upstairs stays warm."
                />
              </label>
              <div className="demo-fields">
                <label>
                  City or neighborhood
                  <input
                    name="area"
                    required
                    maxLength={80}
                    placeholder="North Park"
                  />
                </label>
                <label>
                  Sample street address
                  <input
                    name="address"
                    required
                    maxLength={150}
                    placeholder="12 Sample Lane"
                  />
                </label>
              </div>
              <fieldset className="demo-pin-fields">
                <legend>Map pin</legend>
                <p>
                  Enter coordinates for your fictional visit, or use the North
                  Park sample pin for Chicago (41.98134, -87.71346).
                </p>
                <div className="demo-fields">
                  <label>
                    Latitude
                    <input
                      name="latitude"
                      type="number"
                      step="any"
                      min="-85"
                      max="85"
                      required
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      name="longitude"
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      required
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="text-link"
                  onClick={(event) => {
                    const form = event.currentTarget.form;
                    if (!form) return;
                    for (const [name, value] of Object.entries({
                      area: "North Park, Chicago",
                      latitude: "41.98134",
                      longitude: "-87.71346",
                    })) {
                      const input = form.elements.namedItem(name);
                      if (input instanceof HTMLInputElement)
                        input.value = value;
                    }
                  }}
                >
                  Use North Park sample pin
                </button>
              </fieldset>
              <button className="button button-primary">Send request</button>
            </form>
          </details>
        )}
        <p role="status" className="demo-feedback">
          {notice}
        </p>
        <div className="demo-grid">
          <aside>
            <h2>{customer ? "Your requests" : "Incoming requests"}</h2>
            <ul>
              {jobs.map((item) => (
                <li key={item.id}>
                  <button
                    aria-pressed={job.id === item.id}
                    onClick={() => {
                      setSelected(item.id);
                      setNotice("");
                    }}
                  >
                    <strong>{item.problem}</strong>
                    <span>
                      {item.area} · {item.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
          <section className="demo-detail" aria-label="Selected house call">
            <p className="eyebrow">{job.status}</p>
            <h2>{job.problem}</h2>
            <p>
              <strong>Service location</strong>
              <br />
              {job.area}
              {customer || job.status === "Accepted"
                ? " · " + job.address
                : " · Street address available after acceptance"}
            </p>
            {!customer && (
              <DemoRequestMap
                pin={job.pin}
                area={job.area}
                accepted={job.status === "Accepted"}
              />
            )}
            {!customer && job.status === "Pending" && (
              <div className="demo-actions">
                {(["Accepted", "Declined"] as const).map((status) => (
                  <button
                    className={
                      status === "Accepted"
                        ? "button button-primary"
                        : "text-link"
                    }
                    key={status}
                    onClick={() =>
                      update(
                        { ...job, status },
                        "Visit " + status.toLowerCase() + ".",
                      )
                    }
                  >
                    {status === "Accepted" ? "Accept job" : "Decline job"}
                  </button>
                ))}
              </div>
            )}
            <h3>Conversation</h3>
            <ol aria-label="Messages">
              {job.messages.map((message, index) => (
                <li key={index}>
                  <strong>{message.role}</strong>
                  <p>{message.text}</p>
                </li>
              ))}
            </ol>
            <form key={job.id} onSubmit={reply}>
              <label>
                Message
                <textarea name="reply" required maxLength={1000} />
              </label>
              <button className="button">Send message</button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
