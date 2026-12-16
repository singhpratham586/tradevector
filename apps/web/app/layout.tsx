import "@fontsource-variable/inter";
import "./terminal.css";
import "./markets.css";
export const metadata = {
  title: "TradeVector · Markets",
  description: "Paper trading, analytics and strategy research",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
