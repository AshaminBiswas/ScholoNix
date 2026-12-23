"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  Headphones,
  MessageSquarePlus,
  PhoneCall,
  Send,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import type { TenantCommsSettingsDTO } from "@scholonix/comms-contracts";
import type { PlatformSchoolEntry } from "@/modules/platform/types";
import { useCommsSocket } from "@/modules/communication/components/realtime/use-comms-socket";

interface PlatformRoom {
  id: string;
  roomType: "SUPPORT" | "BRANCH_INTERNAL" | "OPS_GROUP";
  schoolId: string | null;
  branchCode: string | null;
  title: string;
  lastMessageAt: string | null;
  memberCount: number;
}

interface PlatformMsg {
  id: string;
  senderName: string;
  senderType: string;
  body: string;
  createdAt: string;
}

interface MonitorData {
  realtimeServerUrl: string;
  activeCallsCount: number;
  callsLast24h: number;
  missedCallsLast24h: number;
  supportRoomsCount: number;
  internalRoomsCount: number;
  recentCalls: Array<{
    id: string;
    schoolId: string;
    callType: string;
    scope: string;
    status: string;
    durationSeconds: number;
    startedAt: string;
  }>;
}

export function PlatformCommsPanel({
  schools,
}: {
  schools: PlatformSchoolEntry[];
}) {
  const [subTab, setSubTab] = useState<"monitor" | "support" | "policies">("monitor");
  const [monitor, setMonitor] = useState<MonitorData | null>(null);
  const [liveCallsCount, setLiveCallsCount] = useState<number | null>(null);
  const [liveOnlineUsers, setLiveOnlineUsers] = useState<number | null>(null);

  const [rooms, setRooms] = useState<PlatformRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PlatformMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [newRoomTitle, setNewRoomTitle] = useState("");
  const [newRoomType, setNewRoomType] = useState<"SUPPORT" | "BRANCH_INTERNAL">("SUPPORT");

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(schools[0]?.school.id ?? "");
  const [tenantSettings, setTenantSettings] = useState<TenantCommsSettingsDTO | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const { status: socketStatus } = useCommsSocket({
    surface: "platform",
    onMonitorStats: (stats) => {
      setLiveCallsCount(stats.activeCallsCount);
      setLiveOnlineUsers(stats.onlineUsersCount);
    },
    onMessageNew: ({ roomId, message }) => {
      if (roomId === activeRoomId) {
        setMessages((prev) => [
          ...prev,
          {
            id: message.id,
            senderName: message.senderName,
            senderType: message.senderRole,
            body: message.body,
            createdAt: message.createdAt,
          },
        ]);
      }
    },
  });

  const loadMonitor = useCallback(async () => {
    const res = await fetch("/api/platform/comms/monitor");
    if (!res.ok) return;
    const data = (await res.json()) as { monitor: MonitorData };
    setMonitor(data.monitor);
  }, []);

  const loadRooms = useCallback(async () => {
    const res = await fetch("/api/platform/comms/rooms");
    if (!res.ok) return;
    const data = (await res.json()) as { rooms: PlatformRoom[] };
    setRooms(data.rooms ?? []);
  }, []);

  const loadMessages = useCallback(async (roomId: string) => {
    const res = await fetch(`/api/platform/comms/rooms/${roomId}/messages`);
    if (!res.ok) return;
    const data = (await res.json()) as { messages: PlatformMsg[] };
    setMessages(data.messages ?? []);
  }, []);

  const loadTenantSettings = useCallback(async (schoolId: string) => {
    if (!schoolId) return;
    const res = await fetch(`/api/platform/comms/tenants/${schoolId}/settings`);
    if (!res.ok) return;
    const data = (await res.json()) as { settings: TenantCommsSettingsDTO };
    setTenantSettings(data.settings);
  }, []);

  useEffect(() => {
    if (subTab === "monitor") void loadMonitor();
    if (subTab === "support") void loadRooms();
    if (subTab === "policies") void loadTenantSettings(selectedSchoolId);
  }, [subTab, loadMonitor, loadRooms, loadTenantSettings, selectedSchoolId]);

  useEffect(() => {
    if (activeRoomId) void loadMessages(activeRoomId);
  }, [activeRoomId, loadMessages]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomTitle.trim()) return;
    const res = await fetch("/api/platform/comms/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomType: newRoomType,
        title: newRoomTitle.trim(),
        schoolId: newRoomType === "SUPPORT" && selectedSchoolId ? selectedSchoolId : null,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { room: PlatformRoom };
      setNewRoomTitle("");
      await loadRooms();
      setActiveRoomId(data.room.id);
    }
  };

  const handleSendMessage = async () => {
    if (!activeRoomId || !draft.trim()) return;
    const res = await fetch(`/api/platform/comms/rooms/${activeRoomId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft.trim() }),
    });
    if (res.ok) {
      setDraft("");
      await loadMessages(activeRoomId);
    }
  };

  const handlePatchTenant = async (patch: Partial<TenantCommsSettingsDTO>) => {
    if (!selectedSchoolId) return;
    const res = await fetch(`/api/platform/comms/tenants/${selectedSchoolId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings: TenantCommsSettingsDTO };
      setTenantSettings(data.settings);
      setSavedNotice("Tenant communication policy saved.");
      setTimeout(() => setSavedNotice(null), 2500);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D6DBF0] bg-white p-4 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "monitor", label: "Active Calls & Monitor", icon: Activity },
            { key: "support", label: "Support & Branch Comms", icon: Headphones },
            { key: "policies", label: "Tenant Policies & Quotas", icon: Settings2 },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key as typeof subTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === tab.key
                  ? "bg-gradient-to-r from-[#1535D9] to-[#6815F5] text-white"
                  : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          ))}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            socketStatus === "connected"
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              socketStatus === "connected" ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {socketStatus === "connected" ? "Realtime Stream Live" : "Polling Mode"}
        </span>
      </div>

      {savedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
          {savedNotice}
        </div>
      )}

      {subTab === "monitor" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Active Calls (Live)", value: liveCallsCount ?? monitor?.activeCallsCount ?? 0, icon: PhoneCall },
              { label: "Online Users (Live)", value: liveOnlineUsers ?? 0, icon: Activity },
              { label: "Calls (Last 24h)", value: monitor?.callsLast24h ?? 0, icon: ShieldCheck },
              { label: "Missed (Last 24h)", value: monitor?.missedCallsLast24h ?? 0, icon: Building2 },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[#D6DBF0] bg-white p-4 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]"
              >
                <div className="flex items-center justify-between text-[#4D5072] dark:text-[#9EA4C8]">
                  <span className="text-[11px] font-bold uppercase">{stat.label}</span>
                  <stat.icon className="h-4 w-4 text-[#6815F5] dark:text-cyan-300" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
            <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Cross-Tenant Call Metadata Log (Audited — No Private DM Content)
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DFE3F5] text-[11px] uppercase text-[#4D5072] dark:border-[#232746] dark:text-[#9EA4C8]">
                    <th className="py-2 pr-3">School ID</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Scope</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Duration</th>
                    <th className="py-2">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                  {!monitor || monitor.recentCalls.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#4D5072] dark:text-[#9EA4C8]">
                        No call metadata recorded yet.
                      </td>
                    </tr>
                  ) : (
                    monitor.recentCalls.map((c) => (
                      <tr key={c.id} className="text-[#1B1D45] dark:text-[#DCE1F9]">
                        <td className="py-2 pr-3 font-mono text-[11px]">{c.schoolId.slice(0, 8)}...</td>
                        <td className="py-2 pr-3">{c.callType}</td>
                        <td className="py-2 pr-3">{c.scope}</td>
                        <td className="py-2 pr-3 font-bold">{c.status}</td>
                        <td className="py-2 pr-3">{c.durationSeconds}s</td>
                        <td className="py-2">{new Date(c.startedAt).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === "support" && (
        <div className="grid min-h-[500px] overflow-hidden rounded-2xl border border-[#D6DBF0] bg-white shadow-xs dark:border-[#272B4D] dark:bg-[#141731] lg:grid-cols-[320px_1fr]">
          <aside className="flex flex-col border-b border-[#DFE3F5] p-3 dark:border-[#232746] lg:border-b-0 lg:border-r">
            <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-2 pb-3 border-b border-[#DFE3F5] dark:border-[#232746]">
              <select
                value={newRoomType}
                onChange={(e) => setNewRoomType(e.target.value as "SUPPORT" | "BRANCH_INTERNAL")}
                className="w-full rounded-xl border border-[#CAD0EB] bg-white px-2.5 py-1.5 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
              >
                <option value="SUPPORT">School Support Thread</option>
                <option value="BRANCH_INTERNAL">Branch / Internal Channel</option>
              </select>
              <div className="flex gap-2">
                <input
                  value={newRoomTitle}
                  onChange={(e) => setNewRoomTitle(e.target.value)}
                  placeholder="New channel title..."
                  className="flex-1 rounded-xl border border-[#CAD0EB] bg-white px-2.5 py-1.5 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#6815F5] px-3 py-1.5 text-xs font-bold text-white"
                  aria-label="Create platform room"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                </button>
              </div>
            </form>
            <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
              {rooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setActiveRoomId(r.id)}
                  className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                    activeRoomId === r.id
                      ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                      : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                  }`}
                >
                  <p className="truncate text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">{r.title}</p>
                  <p className="text-[10px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                    {r.roomType}
                  </p>
                </button>
              ))}
            </div>
          </aside>

          <section className="flex flex-col bg-[#F5F7FD] dark:bg-[#090A1A]">
            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {!activeRoomId ? (
                <p className="py-20 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  Select or create a support or branch internal channel.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className="max-w-[80%] rounded-2xl border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs text-[#1B1D45] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#DCE1F9]"
                  >
                    <p className="text-[10px] font-bold text-[#6815F5] dark:text-cyan-300">
                      {m.senderName} • {m.senderType}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))
              )}
            </div>
            {activeRoomId && (
              <div className="flex gap-2 border-t border-[#DFE3F5] bg-white p-3 dark:border-[#232746] dark:bg-[#141731]">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder="Write a reply..."
                  className="flex-1 rounded-full border border-[#CAD0EB] bg-[#F5F7FD] px-4 py-2 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                />
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "policies" && (
        <div className="space-y-4 rounded-2xl border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
              Select Tenant School:
            </label>
            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
            >
              {schools.map((s) => (
                <option key={s.school.id} value={s.school.id}>
                  {s.school.name} ({s.school.slug})
                </option>
              ))}
            </select>
          </div>

          {tenantSettings && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-4 text-xs dark:border-[#232746] dark:bg-[#10122A]">
                <label className="flex items-center justify-between font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                  <span>Max Daily Call Minutes</span>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={tenantSettings.maxDailyCallMinutes}
                    onChange={(e) =>
                      void handlePatchTenant({ maxDailyCallMinutes: Number(e.target.value) })
                    }
                    className="w-24 rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-right dark:border-[#313761] dark:bg-[#090A1A]"
                  />
                </label>
                <label className="flex items-center justify-between font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                  <span>Max Participants Per Call</span>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={tenantSettings.maxParticipantsPerCall}
                    onChange={(e) =>
                      void handlePatchTenant({ maxParticipantsPerCall: Number(e.target.value) })
                    }
                    className="w-24 rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-right dark:border-[#313761] dark:bg-[#090A1A]"
                  />
                </label>
                <label className="flex items-center justify-between font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                  <span>Max Attachment (MB)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={tenantSettings.maxAttachmentMb}
                    onChange={(e) =>
                      void handlePatchTenant({ maxAttachmentMb: Number(e.target.value) })
                    }
                    className="w-24 rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-right dark:border-[#313761] dark:bg-[#090A1A]"
                  />
                </label>
                <label className="flex items-center justify-between font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                  <span>RTC Provider</span>
                  <select
                    value={tenantSettings.rtcProvider}
                    onChange={(e) =>
                      void handlePatchTenant({
                        rtcProvider: e.target.value as TenantCommsSettingsDTO["rtcProvider"],
                      })
                    }
                    className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 dark:border-[#313761] dark:bg-[#090A1A]"
                  >
                    <option value="WEBRTC">WebRTC P2P + TURN</option>
                    <option value="LIVEKIT">LiveKit SFU</option>
                    <option value="AGORA">Agora SFU</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-4 text-xs dark:border-[#232746] dark:bg-[#10122A]">
                {(
                  [
                    ["chatEnabled", "Chat Enabled"],
                    ["audioCallsEnabled", "Audio Calls Enabled"],
                    ["videoCallsEnabled", "Video Calls Enabled"],
                    ["voiceNotesEnabled", "Voice Notes Enabled"],
                    ["studentDmEnabled", "Student-to-Student DMs"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between font-bold text-[#1B1D45] dark:text-[#DCE1F9]"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(tenantSettings[key])}
                      onChange={(e) => void handlePatchTenant({ [key]: e.target.checked })}
                      className="h-4 w-4 accent-[#6815F5]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
