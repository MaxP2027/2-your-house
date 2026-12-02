"use client";
import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Bucket = "technician-licenses" | "visit-photos";
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function ImagePicker({
  bucket = "visit-photos",
  onChange,
}: {
  bucket?: Bucket;
  onChange: (path: string | null, blocked: boolean) => void;
}) {
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  return (
    <label>
      Attach an image (JPEG, PNG or WebP, up to 5 MB)
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={async (event) => {
          const current = ++sequence.current;
          const file = event.target.files?.[0];
          const input = event.currentTarget;
          onChange(null, Boolean(file));
          setNotice("");
          if (!file) return;
          try {
            if (
              !extensions[file.type] ||
              file.size === 0 ||
              file.size > 5242880
            )
              throw Error("Choose a JPEG, PNG or WebP image up to 5 MB.");
            setNotice("Uploading image…");
            const client = createSupabaseBrowserClient();
            if (!client) throw Error("Image uploads are unavailable.");
            const { data } = await client.auth.getUser();
            if (!data.user) throw Error("Sign in again to attach an image.");
            const path =
              data.user.id +
              "/" +
              crypto.randomUUID() +
              "." +
              extensions[file.type];
            const result = await client.storage
              .from(bucket)
              .upload(path, file, { contentType: file.type, upsert: false });
            if (result.error)
              throw Error(
                "Upload failed. Choose the image again or clear the selection.",
              );
            if (current === sequence.current) {
              onChange(path, false);
              setNotice("Image ready.");
            }
          } catch (error) {
            if (current === sequence.current) {
              input.value = "";
              onChange(null, false);
              setNotice(
                error instanceof Error ? error.message : "Unable to upload.",
              );
            }
          }
        }}
      />
      <span role="status">{notice}</span>
    </label>
  );
}

export function PrivateImage({
  path,
  bucket = "visit-photos",
}: {
  path: string;
  bucket?: Bucket;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  return (
    <div>
      <button
        type="button"
        className="subtle"
        onClick={async () => {
          try {
            const result = await createSupabaseBrowserClient()
              ?.storage.from(bucket)
              .createSignedUrl(path, 60);
            if (!result?.data?.signedUrl) throw Error();
            setUrl(result.data.signedUrl);
            setError("");
          } catch {
            setError("Image unavailable. Try opening it again.");
          }
        }}
      >
        View private image
      </button>
      {url && (
        <a href={url} target="_blank" rel="noreferrer">
          Open image
        </a>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
