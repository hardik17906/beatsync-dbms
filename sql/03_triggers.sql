
USE music_system;

DELIMITER $$

DROP TRIGGER IF EXISTS trg_capacity_constraint$$
DROP TRIGGER IF EXISTS trg_vote_update_queue$$
DROP TRIGGER IF EXISTS trg_room_status_after_join$$
DROP TRIGGER IF EXISTS trg_room_status_after_leave$$

CREATE TRIGGER trg_capacity_constraint
BEFORE INSERT ON RoomParticipant
FOR EACH ROW
BEGIN
    DECLARE active_count INT;
    DECLARE room_capacity INT;
    IF NEW.IsActive = TRUE THEN
        SELECT COUNT(*) INTO active_count
        FROM RoomParticipant
        WHERE RoomID = NEW.RoomID AND IsActive = TRUE;

        SELECT Capacity INTO room_capacity
        FROM Room
        WHERE RoomID = NEW.RoomID;

        IF active_count >= room_capacity THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Room Full';
        END IF;
    END IF;
END$$


CREATE TRIGGER trg_vote_update_queue
AFTER INSERT ON Vote
FOR EACH ROW
BEGIN
    DECLARE downvote_threshold INT DEFAULT 3;
    DECLARE curr_downvotes INT DEFAULT 0;
    DECLARE q_room_id INT;
    DECLARE q_track_id INT;

    IF NEW.VoteType = 'Upvote' THEN
        UPDATE Queue SET Upvotes = Upvotes + 1 WHERE QueueID = NEW.QueueID;
    ELSE
        UPDATE Queue SET Downvotes = Downvotes + 1 WHERE QueueID = NEW.QueueID;
    END IF;

    SELECT RoomID, TrackID, Downvotes INTO q_room_id, q_track_id, curr_downvotes
    FROM Queue
    WHERE QueueID = NEW.QueueID;

    IF curr_downvotes > downvote_threshold THEN
        INSERT INTO QueueHistory (RoomID, TrackID, Reason)
        VALUES (q_room_id, q_track_id, 'Auto removed: Downvotes exceeded threshold');

        DELETE FROM Queue
        WHERE QueueID = NEW.QueueID;
    END IF;
END$$

CREATE TRIGGER trg_room_status_after_join
AFTER INSERT ON RoomParticipant
FOR EACH ROW
BEGIN
    DECLARE active_count INT;
    DECLARE room_capacity INT;

    SELECT COUNT(*) INTO active_count
    FROM RoomParticipant
    WHERE RoomID = NEW.RoomID AND IsActive = TRUE;

    SELECT Capacity INTO room_capacity
    FROM Room
    WHERE RoomID = NEW.RoomID;

    IF active_count >= room_capacity THEN
        UPDATE Room SET Status = 'Full' WHERE RoomID = NEW.RoomID;
    ELSE
        UPDATE Room SET Status = 'Active' WHERE RoomID = NEW.RoomID;
    END IF;
END$$

CREATE TRIGGER trg_room_status_after_leave
AFTER UPDATE ON RoomParticipant
FOR EACH ROW
BEGIN
    DECLARE active_count INT;
    DECLARE room_capacity INT;

    IF OLD.IsActive = TRUE AND NEW.IsActive = FALSE THEN
        SELECT COUNT(*) INTO active_count
        FROM RoomParticipant
        WHERE RoomID = NEW.RoomID AND IsActive = TRUE;

        SELECT Capacity INTO room_capacity
        FROM Room
        WHERE RoomID = NEW.RoomID;

        IF active_count = 0 THEN
            UPDATE Room SET Status = 'Closed' WHERE RoomID = NEW.RoomID;
        ELSEIF active_count < room_capacity THEN
            UPDATE Room SET Status = 'Active' WHERE RoomID = NEW.RoomID;
        END IF;
    END IF;
END$$

DELIMITER ;
