// Variable Return & Risk Terms shown before deposit wallets are revealed
// (spec 1.3). The version accepted is system_settings.risk_terms_version;
// change the version whenever this text changes so investors re-accept.
// DRAFT COPY: have it reviewed by counsel before launch.

export const RISK_TERMS: { title: string; body: string }[] = [
  {
    title: "Returns are variable targets",
    body: "Each tier states a target return per cycle. It is a target the trading desk works toward, not a promised or guaranteed amount. Actual daily credits can be lower, and the daily rate may be adjusted by the desk.",
  },
  {
    title: "Your capital is at risk",
    body: "Digital asset trading carries risk, including the loss of some or all of the capital you deposit. Past performance does not guarantee future results.",
  },
  {
    title: "Trading can be paused",
    body: "In extreme volatility or poor market conditions the desk may pause trading. Paused days earn nothing and do not count toward your cycle, so a cycle can take longer than its number of active days.",
  },
  {
    title: "Principal is locked",
    body: "Deposited principal stays locked and rolls into each new cycle. Profit unlocks to your withdrawable balance at the end of each cycle. To take principal out you request a capital exit, which is released after your tier's notice period.",
  },
  {
    title: "Deposits are verified manually",
    body: "Send only the coin and network shown for each wallet. Your deposit counts from the amount actually received, as confirmed on-chain by our team. Funds sent on the wrong network or to the wrong address may not be recoverable.",
  },
  {
    title: "BTC and ETH are valued in USD",
    body: "For VIP tiers, BTC and ETH deposits are converted to USD at a spot rate locked when you submit the deposit. Your principal is held and reported in USD from then on.",
  },
  {
    title: "Identity verification",
    body: "We verify your identity before your first withdrawal and before you can fund a VIP tier. We may hold or refuse a deposit or withdrawal while a check is outstanding.",
  },
];
