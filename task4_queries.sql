-- TASK 4 QUERIES - Music DBMS
USE music_system;

-- Q1: Active rooms with participant count
SELECT r.RoomID, r.RoomName, u.Name AS Host, COUNT(rp.ParticipantID) AS Participants
FROM Room r
JOIN User u ON r.HostID = u.UserID
LEFT JOIN RoomParticipant rp ON r.RoomID = rp.RoomID
WHERE r.Status = 'Active'
GROUP BY r.RoomID, r.RoomName, u.Name;

-- Q2: Top tracks by upvotes
SELECT t.Title, t.ArtistName, SUM(q.Upvotes) AS TotalUpvotes
FROM Track t
JOIN Queue q ON t.TrackID = q.TrackID
GROUP BY t.TrackID, t.Title, t.ArtistName
ORDER BY TotalUpvotes DESC
LIMIT 5;

-- Q3: User reputation ranking
SELECT Name, ReputationScore
FROM User
ORDER BY ReputationScore DESC;

-- Q4: Queue with net scores
SELECT r.RoomName, t.Title, (q.Upvotes - q.Downvotes) AS NetScore
FROM Queue q
JOIN Room r ON q.RoomID = r.RoomID
JOIN Track t ON q.TrackID = t.TrackID
ORDER BY NetScore DESC;

-- Q5: Tracks at risk of removal
SELECT r.RoomName, t.Title, q.Downvotes
FROM Queue q
JOIN Room r ON q.RoomID = r.RoomID
JOIN Track t ON q.TrackID = t.TrackID
WHERE q.Downvotes > 3;

-- Q6: Zone activity
SELECT z.ZoneName, COUNT(r.RoomID) AS RoomCount
FROM Zone z
LEFT JOIN Room r ON z.ZoneID = r.ZoneID
GROUP BY z.ZoneID, z.ZoneName;

-- Q7: Genre popularity
SELECT t.Genre, COUNT(q.QueueID) AS QueueCount, SUM(q.Upvotes) AS TotalUpvotes
FROM Track t
JOIN Queue q ON t.TrackID = q.TrackID
GROUP BY t.Genre
ORDER BY TotalUpvotes DESC;

-- Q8: Users in multiple zones
SELECT u.Name, COUNT(uz.ZoneID) AS ZoneCount
FROM User u
JOIN UserZone uz ON u.UserID = uz.UserID
GROUP BY u.UserID, u.Name
HAVING COUNT(uz.ZoneID) > 1;

-- Q9: Room capacity status
SELECT r.RoomName, COUNT(rp.ParticipantID) AS Current, r.Capacity,
       (r.Capacity - COUNT(rp.ParticipantID)) AS Remaining
FROM Room r
LEFT JOIN RoomParticipant rp ON r.RoomID = rp.RoomID
GROUP BY r.RoomID, r.RoomName, r.Capacity;

-- Q10: Voting patterns
SELECT u.Name,
       SUM(CASE WHEN v.VoteType = 'Upvote' THEN 1 ELSE 0 END) AS Upvotes,
       SUM(CASE WHEN v.VoteType = 'Downvote' THEN 1 ELSE 0 END) AS Downvotes
FROM User u
JOIN Vote v ON u.UserID = v.UserID
GROUP BY u.UserID, u.Name;

-- Q11: Top users contributing most tracks to queues
SELECT u.Name, COUNT(q.QueueID) AS TracksQueued
FROM User u
JOIN Queue q ON u.UserID = q.AddedByUserID
GROUP BY u.UserID, u.Name
ORDER BY TracksQueued DESC
LIMIT 5;

-- Q12: Average capacity of rooms per zone
SELECT z.ZoneName, z.ZoneType, AVG(r.Capacity) AS AvgCapacity
FROM Zone z
JOIN Room r ON z.ZoneID = r.ZoneID
GROUP BY z.ZoneID, z.ZoneName, z.ZoneType;

-- Q13: Users with their playlist counts and total playlist tracks
SELECT u.Name, COUNT(DISTINCT p.PlaylistID) AS TotalPlaylists, COUNT(pt.TrackID) AS TotalTracks
FROM User u
LEFT JOIN Playlist p ON u.UserID = p.UserID
LEFT JOIN PlaylistTrack pt ON p.PlaylistID = pt.PlaylistID
GROUP BY u.UserID, u.Name;

-- Q14: Find rooms that are completely full
SELECT r.RoomName, r.Capacity, COUNT(rp.ParticipantID) AS CurrentParticipants
FROM Room r
JOIN RoomParticipant rp ON r.RoomID = rp.RoomID AND rp.IsActive = TRUE
GROUP BY r.RoomID, r.RoomName, r.Capacity
HAVING CurrentParticipants >= r.Capacity;

-- Q15: Most controversial tracks (high upvotes and high downvotes)
SELECT t.Title, t.ArtistName, q.RoomID, q.Upvotes, q.Downvotes
FROM Queue q
JOIN Track t ON q.TrackID = t.TrackID
WHERE q.Upvotes > 0 AND q.Downvotes > 0
ORDER BY (q.Upvotes + q.Downvotes) DESC;

-- Q16: Average track duration per active room queue
SELECT r.RoomName, AVG(t.Duration) AS AvgTrackDurationSeconds
FROM Room r
JOIN Queue q ON r.RoomID = q.RoomID
JOIN Track t ON q.TrackID = t.TrackID
WHERE r.Status = 'Active'
GROUP BY r.RoomID, r.RoomName;

-- Q17: Users currently active in 'Campus' zones
SELECT DISTINCT u.Name, z.ZoneName
FROM User u
JOIN RoomParticipant rp ON u.UserID = rp.UserID
JOIN Room r ON rp.RoomID = r.RoomID
JOIN Zone z ON r.ZoneID = z.ZoneID
WHERE rp.IsActive = TRUE AND z.ZoneType = 'Campus';

-- Q18: Archive of tracks removed from queue (Queue History analysis)
SELECT qh.RemovalTime, r.RoomName, t.Title, qh.FinalUpvotes, qh.FinalDownvotes, qh.Reason
FROM QueueHistory qh
JOIN Room r ON qh.RoomID = r.RoomID
JOIN Track t ON qh.TrackID = t.TrackID
ORDER BY qh.RemovalTime DESC
LIMIT 10;

