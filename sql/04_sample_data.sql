
USE music_system;

SET FOREIGN_KEY_CHECKS = 0;

TRUNCATE TABLE PlaylistTrack;
TRUNCATE TABLE Vote;
TRUNCATE TABLE QueueHistory;
TRUNCATE TABLE Queue;
TRUNCATE TABLE RoomParticipant;
TRUNCATE TABLE Playlist;
TRUNCATE TABLE Room;
TRUNCATE TABLE UserZone;
TRUNCATE TABLE Track;
TRUNCATE TABLE Zone;
TRUNCATE TABLE User;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------- USERS (IDs 1–7 used by /api/simulations; 8–10 for extra rooms) ----------
INSERT INTO User (Name, DateOfBirth, City, PhoneNumber, VerificationHash, ReputationScore) VALUES
('Rahul Sharma', '2002-05-15', 'Delhi', '+919876543210', SHA2('rahul123', 256), 10),
('Priya Singh', '2003-08-22', 'Mumbai', '+919876543211', SHA2('priya456', 256), 15),
('Amit Kumar', '2001-12-10', 'Bangalore', '+919876543212', SHA2('amit789', 256), 8),
('Sneha Patel', '2002-03-18', 'Pune', '+919876543213', SHA2('sneha321', 256), 12),
('Vikram Reddy', '2003-07-25', 'Hyderabad', '+919876543214', SHA2('vikram654', 256), 5),
('Anjali Bose', '2001-09-02', 'Kolkata', '+919876543215', SHA2('anjali111', 256), 2),
('Rajeev Menon', '2004-01-11', 'Chennai', '+919876543216', SHA2('rajeev222', 256), 25),
('Neha Khanna', '2002-11-20', 'Delhi', '+919876543217', SHA2('neha888', 256), 6),
('Karan Mehta', '2003-04-05', 'Mumbai', '+919876543218', SHA2('karan999', 256), 4),
('Isha Gupta', '2001-06-30', 'Pune', '+919876543219', SHA2('isha000', 256), 7);

-- ---------- ZONES ----------
INSERT INTO Zone (ZoneName, ZoneType, Description) VALUES
('CS Department', 'Campus', 'Computer Science Department'),
('Boys Hostel A', 'Hostel', 'Main boys hostel'),
('Girls Hostel B', 'Hostel', 'Girls hostel'),
('Music Club', 'Community', 'Music club'),
('Central Library', 'Campus', 'Silent reading and lofi beats area'),
('Cafeteria', 'Place', 'Campus cafeteria for loud music');

-- ---------- USER ↔ ZONE ----------
INSERT INTO UserZone (UserID, ZoneID) VALUES
(1, 1), (1, 2),
(2, 1), (2, 3),
(3, 2),
(4, 3), (4, 4),
(5, 1),
(6, 4),
(7, 5), (7, 6),
(8, 4),
(9, 5),
(10, 5);

-- ---------- ROOMS ----------
INSERT INTO Room (RoomName, HostID, ZoneID, Capacity, VisibilityFlag, Status) VALUES
('Study Vibes', 1, 2, 10, 'ZoneOnly', 'Active'),
('Bollywood Mix', 4, 3, 15, 'Global', 'Active'),
('Chill Session', 8, 4, 8, 'ZoneOnly', 'Active'),
('Library Lofi', 9, 5, 2, 'ZoneOnly', 'Active'),
('Party Bangers', 7, 6, 5, 'Global', 'Active');

-- ---------- TRACKS ----------
INSERT INTO Track (Title, ArtistName, Album, Genre, Duration, ReleaseYear) VALUES
('Kesariya', 'Arijit Singh', 'Brahmastra', 'Bollywood', 268, 2022),
('Shape of You', 'Ed Sheeran', 'Divide', 'Pop', 233, 2017),
('Blinding Lights', 'The Weeknd', 'After Hours', 'Pop', 200, 2019),
('Believer', 'Imagine Dragons', 'Evolve', 'Rock', 204, 2017),
('Closer', 'Chainsmokers', 'Collage', 'EDM', 244, 2016),
('Levitating', 'Dua Lipa', 'Future Nostalgia', 'Pop', 203, 2020),
('Tum Hi Ho', 'Arijit Singh', 'Aashiqui 2', 'Bollywood', 262, 2013),
('Lofi Study', 'Chillhop', 'Study Beats', 'Lofi', 180, 2021);

-- ---------- ACTIVE PARTICIPANTS (one active room per user) ----------
INSERT INTO RoomParticipant (UserID, RoomID, IsActive) VALUES
-- Room 1: Study Vibes
(1, 1, TRUE),
(5, 1, TRUE),
-- Room 2: Bollywood Mix
(4, 2, TRUE),
(6, 2, TRUE),
-- Room 3: Chill Session
(8, 3, TRUE),
-- Room 4: Library Lofi (full)
(9, 4, TRUE),
(10, 4, TRUE),
-- Room 5: Party Bangers (simulation baseline 2, 3, 7)
(2, 5, TRUE),
(3, 5, TRUE),
(7, 5, TRUE);

-- ---------- QUEUE----------
INSERT INTO Queue (RoomID, TrackID, AddedByUserID, Upvotes, Downvotes, QueuePosition) VALUES
-- Room 1
(1, 4, 1, 0, 0, 1),
(1, 2, 5, 0, 0, 2),
-- Room 2
(2, 1, 4, 0, 0, 1),
(2, 3, 6, 0, 0, 2),
-- Room 3
(3, 8, 8, 0, 0, 1),
-- Room 4
(4, 8, 9, 0, 0, 1),
-- Room 5
(5, 5, 7, 0, 0, 1),
(5, 6, 2, 0, 0, 2);

-- ---------- VOTES (QueueIDs 1–8 match INSERT order above; keep downvotes ≤ 3 per queue) ----------
INSERT INTO Vote (UserID, QueueID, VoteType) VALUES
(1, 1, 'Upvote'),
(5, 1, 'Upvote'),
(1, 2, 'Upvote'),
(4, 3, 'Upvote'),
(6, 3, 'Upvote'),
(4, 4, 'Upvote'),
(8, 5, 'Upvote'),
(9, 6, 'Upvote'),
(10, 6, 'Upvote'),
(2, 7, 'Upvote'),
(3, 7, 'Upvote'),
(7, 7, 'Downvote'),
(2, 8, 'Upvote'),
(3, 8, 'Upvote'),
(7, 8, 'Downvote');
SET SESSION sql_safe_updates = 0;

UPDATE Queue q
INNER JOIN (
    SELECT
        QueueID,
        SUM(CASE WHEN VoteType = 'Upvote' THEN 1 ELSE 0 END) AS UpvoteCount,
        SUM(CASE WHEN VoteType = 'Downvote' THEN 1 ELSE 0 END) AS DownvoteCount
    FROM Vote
    GROUP BY QueueID
) v ON v.QueueID = q.QueueID
SET
    q.Upvotes = v.UpvoteCount,
    q.Downvotes = v.DownvoteCount;

SET SESSION sql_safe_updates = 1;

-- ---------- QUEUE HISTORY (sample archive) ----------
INSERT INTO QueueHistory (RoomID, TrackID, AddedByUserID, FinalUpvotes, FinalDownvotes, RemovalTime, Reason) VALUES
(1, 7, 1, 5, 1, DATE_SUB(NOW(), INTERVAL 1 HOUR), 'Played'),
(2, 2, 4, 2, 2, DATE_SUB(NOW(), INTERVAL 2 HOUR), 'Skipped by Host'),
(5, 1, 7, 4, 1, DATE_SUB(NOW(), INTERVAL 30 MINUTE), 'Played');

-- ---------- PLAYLISTS ----------
INSERT INTO Playlist (UserID, PlaylistName, Description, IsPublic) VALUES
(4, 'My Bollywood Favs', 'Best collection', TRUE),
(9, 'Late Night Code', 'Lofi and chill', FALSE);

INSERT INTO PlaylistTrack (PlaylistID, TrackID, TrackOrder) VALUES
(1, 1, 1),
(1, 7, 2),
(2, 8, 1),
(2, 3, 2);
