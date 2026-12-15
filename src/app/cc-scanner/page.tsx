import type { Metadata } from "next";
import { ScannerFrame } from "@/components/ScannerFrame";

export const metadata: Metadata = {
  title: "CC Scanner // CSP-Nirvana",
  description: "Daily covered-call screen of 100 large U.S. stocks with a paper-trade record. Not investment advice.",
};

export default function CcScannerPage() {
  return (
    <div className="space-y-3">
      <p className="text-xs text-desk-secondary">
        Covered-call screen and paper trades from the{" "}
        <a href="https://github.com/amitra123456/cc-scanner" className="text-desk-accent hover:underline">
          cc-scanner
        </a>{" "}
        project, refreshed after each market close. It is separate from the cash-secured put signals on this site.{" "}
        <a href="/cc/index.html" target="_blank" rel="noreferrer" className="text-desk-accent hover:underline">
          Open on its own page
        </a>
      </p>
      <ScannerFrame />
    </div>
  );
}
