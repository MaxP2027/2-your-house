"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";

const MapboxLocation = dynamic(() => import("./marketplace/location-map"), {
  ssr: false,
});

export default function DemoRequestMap({
  pin,
  area,
  accepted,
}: {
  pin?: { latitude: number; longitude: number };
  area: string;
  accepted: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const useFallback = useCallback(() => setFailed(true), []);
  // Only the displayed precision goes to either map provider.
  const latitude =
    pin && (accepted ? pin.latitude : Number(pin.latitude.toFixed(2)));
  const longitude =
    pin && (accepted ? pin.longitude : Number(pin.longitude.toFixed(2)));
  const points = useMemo(
    () =>
      latitude === undefined || longitude === undefined
        ? []
        : [
            {
              id: "selected",
              label: area,
              approximate: !accepted,
              latitude,
              longitude,
            },
          ],
    [area, accepted, latitude, longitude],
  );

  if (latitude === undefined || longitude === undefined) {
    return (
      <p>
        This older demo request has no pin.{" "}
        <a
          className="text-link"
          href={
            "https://www.openstreetmap.org/search?query=" +
            encodeURIComponent(area)
          }
          target="_blank"
          rel="noreferrer"
        >
          Search its area in OpenStreetMap
        </a>
      </p>
    );
  }
  const zoom = accepted ? 16 : 13;
  const radius = accepted ? 0.004 : 0.025;
  const bounds = [
    Math.max(-180, longitude - radius),
    Math.max(-85, latitude - radius),
    Math.min(180, longitude + radius),
    Math.min(85, latitude + radius),
  ];
  const params = new URLSearchParams({
    bbox: bounds.join(","),
    layer: "mapnik",
    marker: latitude + "," + longitude,
  });
  const href =
    "https://www.openstreetmap.org/?mlat=" +
    latitude +
    "&mlon=" +
    longitude +
    "#map=" +
    zoom +
    "/" +
    latitude +
    "/" +
    longitude;
  return (
    <section className="demo-request-map" aria-label="Request location map">
      <h3>{accepted ? "Accepted job location" : "Approximate area"}</h3>
      <p>
        {area} · {latitude}, {longitude}
      </p>
      {process.env.NEXT_PUBLIC_MAPBOX_TOKEN && !failed ? (
        <MapboxLocation
          maxZoom={zoom}
          points={points}
          onUnavailable={useFallback}
        />
      ) : (
        <iframe
          title="Request pin on OpenStreetMap"
          loading="lazy"
          src={"https://www.openstreetmap.org/export/embed.html?" + params}
        />
      )}
      <a className="text-link" href={href} target="_blank" rel="noreferrer">
        Open location in OpenStreetMap
      </a>
    </section>
  );
}
