export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav
      className="breadcrumb"
      aria-label="Navegação"
      style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "var(--fs-small)", color: "var(--muted)", marginBottom: "16px", flexWrap: "wrap" }}
    >
      {items.map((item, i) => (
        <span key={i} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {i > 0 && <span style={{ color: "var(--faint)" }}>/</span>}
          {item.href ? (
            <a href={item.href} style={{ color: "var(--muted)", transition: "color var(--t-hover) ease" }}>{item.label}</a>
          ) : (
            <span style={{ color: "var(--text)", fontWeight: 500 }}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}