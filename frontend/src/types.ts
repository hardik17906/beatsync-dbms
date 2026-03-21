export interface User {
  UserID: number;
  Name: string;
  City?: string;
  ReputationScore: number;
}

export interface Zone {
  ZoneID: number;
  ZoneName: string;
  ZoneType: string;
}

export interface Room {
  RoomID: number;
  RoomName: string;
  Capacity: number;
  VisibilityFlag: "ZoneOnly" | "Global" | number;
  Status: "Active" | "Full" | "Closed";
  ZoneName: string;
  HostID: number;
  HostName: string;
  ActiveParticipants: number;
}

export interface Track {
  TrackID: number;
  Title: string;
  ArtistName: string;
  Album?: string | null;
  Genre?: string | null;
  Duration?: number;
  ReleaseYear?: number | null;
}

export interface QueueItem {
  QueueID: number;
  QueuePosition: number;
  Upvotes: number;
  Downvotes: number;
  TrackID?: number;
  Title: string;
  ArtistName: string;
  AddedBy: string;
  AddedByUserID?: number;
}

export interface QueueHistoryItem {
  HistoryID: number;
  RoomID: number;
  Title: string;
  ArtistName: string;
  FinalUpvotes: number;
  FinalDownvotes: number;
  Reason: string;
  RemovalTime: string;
}

export interface Participant {
  UserID: number;
  Name: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: "TRIGGER" | "TRANSACTION" | "SYSTEM" | "ERROR";
  message: string;
}

export interface UserActiveRoom {
  RoomID: number;
  RoomName: string;
  ZoneName: string;
}

export interface UserProfile {
  UserID: number;
  Name: string;
  City: string;
  ReputationScore: number;
  active_room: UserActiveRoom | null;
  total_votes_cast: number;
  tracks_queued: number;
  joined_rooms_count: number;
  badges: string[];
}

export interface ChatMessage {
  ChatID: number;
  UserID: number;
  Name: string;
  Message: string;
  SentAt: string;
}

export interface MapUserPin {
  UserID: number;
  Name: string;
  lat: number;
  lng: number;
  active_room_id: number | null;
  active_room_name: string | null;
}

export interface MapZoneData {
  ZoneID: number;
  ZoneName: string;
  ZoneType: string;
  lat: number;
  lng: number;
  total_participants: number;
}

export interface PendingJoin {
  type: "JOIN";
  roomId: number;
}

export interface PendingVote {
  type: "VOTE";
  queueId: number;
  voteType: "Upvote" | "Downvote";
}

export interface PendingAddTrack {
  type: "ADD_TRACK";
  roomId: number;
  trackId: number;
}

export type PendingChange = PendingJoin | PendingVote | PendingAddTrack;

export interface TransactionState {
  isActive: boolean;
  status: "IDLE" | "PENDING" | "COMMITTED" | "ROLLED_BACK";
  pendingChanges: PendingChange[];
}
