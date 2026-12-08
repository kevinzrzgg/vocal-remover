"use client";

import { AccountAreaView, useAccount } from "@/components/AccountArea";
import { rich } from "@/lib/rich";

/** The account page's panel: who is signed in and where to manage the plan (client, the account is read in the browser). */
export function AccountPanel() {
  const account = useAccount();
  return (
    <div className="account-panel">
      <AccountAreaView account={account} />
      <p className="account-manage">{rich("Manage or cancel the plan in the [billing portal](/api/pay/portal).")}</p>
    </div>
  );
}
