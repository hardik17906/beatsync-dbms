
USE music_system;
-- =============================================
-- ROOM INDEXES
-- =============================================
CREATE INDEX idx_room_zone ON Room(ZoneID);
CREATE INDEX idx_room_host ON Room(HostID);
CREATE INDEX idx_room_visibility ON Room(VisibilityFlag, Status);

-- =============================================
-- QUEUE INDEXES
-- =============================================
CREATE INDEX idx_queue_room ON Queue(RoomID);
CREATE INDEX idx_queue_track ON Queue(TrackID);
CREATE INDEX idx_queue_votes ON Queue(Upvotes DESC, Downvotes ASC);
CREATE INDEX idx_queue_time ON Queue(AddedTime);

-- =============================================
-- VOTE INDEXES
-- =============================================
CREATE INDEX idx_vote_queue ON Vote(QueueID);
CREATE INDEX idx_vote_user ON Vote(UserID);
CREATE INDEX idx_vote_type ON Vote(VoteType);

-- =============================================
-- USERZONE INDEXES
-- =============================================
CREATE INDEX idx_userzone_user ON UserZone(UserID);
CREATE INDEX idx_userzone_zone ON UserZone(ZoneID);

-- =============================================
-- ROOMPARTICIPANT INDEXES
-- =============================================
CREATE INDEX idx_participant_user ON RoomParticipant(UserID);
CREATE INDEX idx_participant_room_active ON RoomParticipant(RoomID, IsActive);

-- =============================================
-- TRACK INDEXES
-- =============================================
CREATE INDEX idx_track_artist_genre ON Track(ArtistName, Genre);
CREATE INDEX idx_track_title ON Track(Title);

-- =============================================
-- COMPOSITE INDEXES FOR COMPLEX QUERIES
-- =============================================
CREATE INDEX idx_queue_room_position ON Queue(RoomID, QueuePosition);
CREATE INDEX idx_vote_user_queue ON Vote(UserID, QueueID);

-- =============================================
-- SHOW ALL INDEXES
-- =============================================
SELECT 
    TABLE_NAME,
    INDEX_NAME,
    GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS COLUMNS
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = 'music_system'
GROUP BY TABLE_NAME, INDEX_NAME
ORDER BY TABLE_NAME, INDEX_NAME;
