const BASE = "/api";

type ApiEnvelope<T> = { ok: boolean } & T;

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await res.text();
    throw new Error(`Unexpected response from ${BASE}${path}. ${text.slice(0, 120)}`);
  }

  const data = (await res.json()) as ApiEnvelope<T> | { ok: false; message?: string };
  if (!res.ok || (data as any).ok === false) {
    throw new Error((data as any).message || `Request failed: ${path}`);
  }
  return data as any as T;
}

export const api = {
  users: {
    list: () => apiRequest<{ users: any[] }>("/users").then((r) => r.users),
    create: (payload: { name: string; city?: string }) =>
      apiRequest<{ message: string; user_id: number }>("/users", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    activeRoom: (userId: number) =>
      apiRequest<{ room_id: number | null; host_room_ids?: number[] }>(`/users/${userId}/active-room`),
    profile: (userId: number) => apiRequest<{ profile: any }>(`/users/${userId}/profile`).then((r) => r.profile),
    updateReputation: (userId: number, delta: number, reason: string) =>
      apiRequest<{ ok: boolean; new_score: number }>(`/users/${userId}/reputation/update`, {
        method: "POST",
        body: JSON.stringify({ delta, reason }),
      }),
  },
  zones: {
    list: () => apiRequest<{ zones: any[] }>("/zones").then((r) => r.zones),
    rooms: (zoneId: number) =>
      apiRequest<{ zone: any; rooms: any[] }>(`/zones/${zoneId}/rooms`),
  },
  tracks: {
    list: () => apiRequest<{ tracks: any[] }>("/tracks").then((r) => r.tracks),
  },
  map: {
    data: () => apiRequest<{ users: any[]; zones: any[] }>("/map/data"),
  },
  rooms: {
    list: () => apiRequest<{ rooms: any[] }>("/rooms").then((r) => r.rooms),
    get: (roomId: number) => apiRequest<{ room: any }>(`/rooms/${roomId}`).then((r) => r.room),
    create: (payload: {
      room_name: string;
      host_id: number;
      zone_id: number;
      capacity: number;
      visibility: "ZoneOnly" | "Global";
    }) =>
      apiRequest<{ message: string; room_id: number }>("/rooms", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    join: (payload: { user_id: number; room_id: number }) =>
      apiRequest<{ message: string }>("/rooms/join", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    leave: (payload: { user_id: number; room_id: number }) =>
      apiRequest<{ message: string }>("/rooms/leave", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    queue: (roomId: number) =>
      apiRequest<{ queue: any[] }>(`/rooms/${roomId}/queue`).then((r) => r.queue),
    history: (roomId: number) =>
      apiRequest<{ history: any[] }>(`/rooms/${roomId}/history`).then((r) => r.history),
    participants: (roomId: number) =>
      apiRequest<{ participants: any[] }>(`/rooms/${roomId}/participants`).then((r) => r.participants),
    userVotes: (roomId: number, userId: number) =>
      apiRequest<{ votes: Record<number, "Upvote" | "Downvote"> | any }>(`/rooms/${roomId}/user-votes?user_id=${userId}`).then(
        (r) => r.votes as Record<number, "Upvote" | "Downvote">
      ),
    chat: (roomId: number, sinceId?: number) =>
      apiRequest<{ messages: any[] }>(
        `/rooms/${roomId}/chat${sinceId != null && sinceId > 0 ? `?since_id=${sinceId}` : ""}`
      ).then((r) => r.messages),
    sendChat: (roomId: number, payload: { user_id: number; message: string }) =>
      apiRequest<{ ok: boolean; chat_id: number }>(`/rooms/${roomId}/chat`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
  votes: {
    cast: (payload: { user_id: number; queue_id: number; vote_type: "Upvote" | "Downvote" }) =>
      apiRequest<{ message: string }>("/votes", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
  queue: {
    add: (payload: { room_id: number; track_id: number; user_id: number }) =>
      apiRequest<{ message: string; queue_id: number; title: string; artist: string; added_by: string; priority: boolean }>("/queue", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    skip: (payload: { queue_id: number; room_id: number; user_id: number }) =>
      apiRequest<{ ok: boolean; message: string }>("/queue/skip", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
  history: {
    global: () => apiRequest<{ history: any[] }>("/history").then((r) => r.history),
  },
  simulations: {
    normalVote: (payload: { user_id: number; queue_id: number }) =>
      apiRequest<any>("/simulations/normal-vote", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    concurrentVotes: (payload: { queue_id: number }) =>
      apiRequest<any>("/simulations/concurrent-votes", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    concurrentVotesLocked: (payload: { queue_id: number }) =>
      apiRequest<any>("/simulations/concurrent-votes-locked", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    concurrentRoomJoin: (payload: { room_id: number; user_a: number; user_b: number }) =>
      apiRequest<any>("/simulations/concurrent-room-join", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    reset: (payload: { queue_id: number; room_id?: number; user_a?: number; user_b?: number }) =>
      apiRequest<any>("/simulations/reset", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
};

