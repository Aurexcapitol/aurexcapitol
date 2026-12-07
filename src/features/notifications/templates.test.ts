import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-templates";
import { formatAlert } from "./telegram-format";

const opts = { appUrl: "https://app.example.com", appName: "Aurex Capitol" };

describe("renderEmail", () => {
  it("renders auth links (confirm sign-up, reset password) inside the app", () => {
    const link = "/auth/confirm?token_hash=abc&type=signup&next=%2Fdashboard";
    const m = renderEmail("confirm_signup", { link, name: "Ada <x>" }, opts);
    expect(m.subject).toBe("Confirm your Aurex Capitol email");
    expect(m.text).toContain("Welcome, Ada <x>.");
    expect(m.html).toContain("Welcome, Ada &lt;x&gt;.");
    expect(m.html).toContain(`href="https://app.example.com${link.replace(/&/g, "&amp;")}"`);

    const r = renderEmail(
      "reset_password",
      { link: "/auth/confirm?token_hash=z&type=recovery" },
      opts,
    );
    expect(r.subject).toBe("Reset your Aurex Capitol password");
    expect(r.text).toContain("https://app.example.com/auth/confirm?token_hash=z&type=recovery");
  });

  it("renders a withdrawal request with amounts, wallet and an absolute link", () => {
    const m = renderEmail(
      "withdrawal_requested",
      {
        usd: 100,
        fee: 1,
        net: 99,
        coin: "USDT",
        network: "TRC20",
        wallet_tail: "abc123",
        link: "/dashboard/withdrawals",
      },
      opts,
    );
    expect(m.subject).toBe("Withdrawal requested");
    expect(m.text).toContain("You receive: $99.00");
    expect(m.text).toContain("USDT on TRC20, ending abc123");
    expect(m.text).toContain("https://app.example.com/dashboard/withdrawals");
    expect(m.html).toContain('href="https://app.example.com/dashboard/withdrawals"');
  });

  it("escapes user-controlled text in HTML", () => {
    const m = renderEmail(
      "ticket_reply",
      { subject: "<script>x</script>", excerpt: 'a "quote" & <b>', link: "/dashboard/support/1" },
      opts,
    );
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).toContain("a &quot;quote&quot; &amp; &lt;b&gt;");
  });

  it("never links outside the app from a queued path", () => {
    const m = renderEmail("kyc_approved", { link: "//evil.example/phish" }, opts);
    expect(m.html).toContain('href="https://app.example.com/dashboard"');
  });

  it("only links an https block explorer", () => {
    const paid = (explorer_url: string) =>
      renderEmail(
        "withdrawal_paid",
        { net: 99, txid: "T".repeat(64), explorer_url, link: "/dashboard/withdrawals" },
        opts,
      );
    expect(paid("https://tronscan.org/#/transaction/abc").html).toContain("View on block explorer");
    expect(paid("javascript:alert(1)").html).not.toContain("javascript:");
  });

  it("mentions a confirmed amount that differs from the claimed one", () => {
    const m = renderEmail("deposit_approved", { usd: 1498.5, claimed_usd: 1500 }, opts);
    expect(m.text).toContain("You reported $1,500.00");
  });

  it("falls back to the queued title and body for unknown templates", () => {
    const m = renderEmail("something_new", { title: "Heads up", body: "Body text" }, opts);
    expect(m.subject).toBe("Heads up");
    expect(m.text).toContain("Body text");
  });
});

describe("formatAlert", () => {
  it("formats a new deposit with the investor and TXID", () => {
    const t = formatAlert(
      "NEW_DEPOSIT",
      {
        user_name: "Nia",
        user_email: "nia@x.dev",
        usd: 1500,
        coin_amount: 1500,
        coin: "USDT",
        network: "TRC20",
        package: "Growth",
        txid: "ABC",
      },
      "https://app.example.com/",
    );
    expect(t).toContain("<b>💰 New deposit to review</b>");
    expect(t).toContain("Nia (nia@x.dev)");
    expect(t).toContain("<code>ABC</code>");
    expect(t).toContain('href="https://app.example.com/admin"');
  });

  it("escapes HTML in operator alerts", () => {
    const t = formatAlert("NEW_TICKET", { subject: "<i>hi</i>", category: "OTHER" }, "https://a.b");
    expect(t).toContain("&lt;i&gt;hi&lt;/i&gt;");
  });
});
