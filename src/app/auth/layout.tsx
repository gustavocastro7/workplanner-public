export const dynamic = "force-dynamic"

// The root layout owns <html>/<body>. Rendering another html/body pair here
// produced invalid nested documents and a React hydration mismatch on every
// /auth/* page.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: "100svh",
        display: "flex",
        flexDirection: "column",
        fontFamily: "var(--font)",
        background: "var(--ground)",
        color: "var(--text)",
      }}
    >
      {children}
    </div>
  )
}
