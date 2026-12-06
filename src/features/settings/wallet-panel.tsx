"use client";

import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import { cn, formatUsd } from "@/lib/utils";
import { changePayoutWallet, type SettingsState } from "./actions";
import type { PayoutRail, SettingsData } from "./data";
import { Notice } from "./parts";
import { addressExample, payoutAddressValid } from "./schemas";

const utc = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function WalletPanel({
  wallet,
  rails,
  payoutPending,
  now,
}: {
  wallet: SettingsData["wallet"];
  rails: PayoutRail[];
  payoutPending: boolean;
  now: number;
}) {
  const [editing, setEditing] = useState(!wallet);
  const holding = !!wallet?.unlockedAt && new Date(wallet.unlockedAt).getTime() > now;

  return (
    <div className="flex flex-col gap-5">
      {wallet ? (
        <div>
          <dl className="text-sm">
            <Row label="Coin · network" value={`${wallet.coin} · ${wallet.network}`} />
            <div className="border-rule border-b py-3">
              <dt className="text-ink-3">Address</dt>
              <dd className="text-ink mt-1.5 font-mono text-sm break-all">{wallet.address}</dd>
            </div>
            <Row
              label="Network fee per payout"
              value={
                wallet.railActive
                  ? formatUsd(
                      rails.find((r) => r.coin === wallet.coin && r.network === wallet.network)
                        ?.fee,
                    )
                  : "Paused"
              }
            />
          </dl>
        </div>
      ) : (
        <p className="text-ink-2 text-sm leading-relaxed">
          Profit and capital are paid only to this whitelisted USDT or USDC wallet. Add one before
          your first withdrawal.
        </p>
      )}

      {holding ? (
        <Notice tone="wait" title="Security hold">
          Withdrawals unlock {utc.format(new Date(wallet!.unlockedAt!))} UTC, 24 hours after the
          last wallet change.
        </Notice>
      ) : null}
      {wallet && !wallet.railActive ? (
        <Notice tone="bad" title={`Payouts on ${wallet.coin} ${wallet.network} are paused`}>
          Choose another network to keep receiving payouts.
        </Notice>
      ) : null}

      {payoutPending ? (
        <Notice tone="plain" title="Locked while a payout is in progress">
          You can change your wallet once the payout in progress has been sent.
        </Notice>
      ) : rails.length === 0 ? (
        <Notice tone="plain" title="No payout networks are open">
          Payout networks are being configured. Contact support if you need to withdraw.
        </Notice>
      ) : editing ? (
        <WalletForm
          rails={rails}
          current={wallet}
          onCancel={wallet ? () => setEditing(false) : undefined}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="l-btn l-btn--secondary self-start px-4"
        >
          Change wallet
        </button>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-rule flex items-baseline justify-between gap-4 border-b py-3">
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-ink text-right font-medium">{value}</dd>
    </div>
  );
}

function WalletForm({
  rails,
  current,
  onCancel,
}: {
  rails: PayoutRail[];
  current: SettingsData["wallet"];
  onCancel?: () => void;
}) {
  const [state, action] = useActionState<SettingsState, FormData>(changePayoutWallet, {});
  const initial =
    rails.find((r) => r.coin === current?.coin && r.network === current?.network) ?? rails[0];
  const [rail, setRail] = useState(`${initial.coin}|${initial.network}`);
  const [address, setAddress] = useState("");
  const network = rail.split("|")[1];
  const coin = rail.split("|")[0];
  const shapeOk = address.trim() === "" || payoutAddressValid(network, address.trim());
  const fe = state.fieldErrors ?? {};

  if (state.ok) {
    return <FormMessage message={state.message} ok />;
  }

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={false} />

      <fieldset>
        <legend className="text-ink text-sm font-medium">Coin and network</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {rails.map((r) => {
            const key = `${r.coin}|${r.network}`;
            return (
              <label
                key={key}
                className={cn(
                  "l-btn min-h-10 cursor-pointer px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                  rail === key ? "l-btn--primary" : "l-btn--secondary border-rule-strong",
                )}
              >
                <input
                  type="radio"
                  name="rail"
                  value={key}
                  checked={rail === key}
                  onChange={() => setRail(key)}
                  className="sr-only"
                />
                {r.coin}
                <span className={cn("text-xs", rail === key ? "opacity-70" : "text-ink-3")}>
                  {r.network} · fee {formatUsd(r.fee)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Field
        id="address"
        label={`${coin} address on ${network}`}
        hint={`Must be a ${coin} address on ${network}. Payouts sent on the wrong network can be lost.`}
        error={fe.address ?? (shapeOk ? undefined : `That is not a valid ${network} address`)}
      >
        <Input
          id="address"
          name="address"
          autoComplete="off"
          spellCheck={false}
          placeholder={addressExample(network)}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="font-mono"
          aria-invalid={!!fe.address || !shapeOk}
          required
        />
      </Field>

      <label className="text-ink-2 flex items-start gap-3 text-sm leading-relaxed">
        <input
          type="checkbox"
          name="confirm"
          className="accent-ink mt-1 size-4 shrink-0"
          aria-invalid={!!fe.confirm}
        />
        <span>
          This wallet is mine, and it can receive {coin} on the {network} network.
          {fe.confirm ? (
            <span role="alert" className="text-critical mt-1 block text-xs">
              {fe.confirm}
            </span>
          ) : null}
        </span>
      </label>

      <p className="text-ink-3 text-xs leading-relaxed">
        For your security, saving a wallet pauses withdrawals for 24 hours and we email you about
        every change.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="sm:w-56">
          <SubmitButton pendingLabel="Saving…">
            {current ? "Save new wallet" : "Save wallet"}
          </SubmitButton>
        </div>
        {onCancel ? (
          <button type="button" onClick={onCancel} className="l-btn l-btn--quiet px-4">
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
