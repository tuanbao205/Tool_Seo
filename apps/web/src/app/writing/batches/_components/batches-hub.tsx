"use client";

import { useState } from "react";
import { SlidingTabs } from "../../../_components/sliding-tabs";
import { BatchList } from "../../_components/batch-list";
import { CampaignList } from "./campaign-list";

type TabId = "campaigns" | "legacy";

export function BatchesHub() {
  const [tab, setTab] = useState<TabId>("campaigns");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs
          label="Chế độ viết theo lô"
          value={tab}
          onChange={setTab}
          className="max-w-md"
          tabs={[
            { id: "campaigns", label: "Chiến dịch đa site" },
            { id: "legacy", label: "Lô viết cũ" },
          ]}
        />
      </div>

      {tab === "campaigns" ? <CampaignList /> : <BatchList />}
    </div>
  );
}
