"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#faf8f5",
          color: "#1c1917",
        }}
      >
        <main style={{ maxWidth: 460, padding: 32, textAlign: "center" }}>
          <p style={{ fontSize: 48, fontWeight: 700, margin: 0 }}>500</p>
          <h1 style={{ fontSize: 22, marginTop: 12 }}>
            Something went wrong
          </h1>
          <p style={{ color: "#57534e", lineHeight: 1.6 }}>
            The page could not be loaded. Please try again.
          </p>
          {error.digest && (
            <p style={{ color: "#a8a29e", fontSize: 12 }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            onClick={reset}
            style={{
              marginTop: 16,
              borderRadius: 9999,
              border: "none",
              background: "#1c1917",
              color: "#fff",
              padding: "10px 24px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
