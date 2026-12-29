import { Link } from "react-router";

// The two halves of Analytics. Stores without Live Carts never see this and get the reports page as it always was.
export default function AnalyticsTabs({ current }) {
  const tab = (key, to, label) => (
    <Link to={to} aria-current={current === key ? "page" : undefined} style={{ flex: "1 1 140px", textAlign: "center", padding: "13px 14px", borderRadius: 12, border: "1px solid #1f2a33", textDecoration: "none", fontWeight: 700, fontSize: 16, background: current === key ? "#1f2a33" : "#fff", color: current === key ? "#fff" : "#1f2a33" }}>{label}</Link>
  );
  return (
    <nav aria-label="Analytics" style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 16px" }}>
      {tab("carts", "/app/carts", "Live Carts (beta)")}
      {tab("reports", "/app/analytics", "Auction Reports")}
    </nav>
  );
}
