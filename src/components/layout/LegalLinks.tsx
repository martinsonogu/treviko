import Link from "next/link";

export default function LegalLinks() {
  return (
    <nav className="legalLinks" aria-label="Legal">
      <Link href="/privacy">Privacy policy</Link>
      <span aria-hidden="true">·</span>
      <Link href="/terms">Terms of use</Link>
    </nav>
  );
}
