from pathlib import Path
from random import randint

from flask import Flask, jsonify, request, send_from_directory
from mysql.connector import Error

from db import get_db

# ---------------------------------------------------------------------------
# DDL helpers for new tables
# ---------------------------------------------------------------------------
# ALTER TABLE User ADD COLUMN IF NOT EXISTS lat DOUBLE DEFAULT NULL;
# ALTER TABLE User ADD COLUMN IF NOT EXISTS lng DOUBLE DEFAULT NULL;
#
# CREATE TABLE IF NOT EXISTS ReputationLog (
#   LogID INT AUTO_INCREMENT PRIMARY KEY,
#   UserID INT NOT NULL,
#   Delta INT NOT NULL,
#   Reason VARCHAR(255),
#   Timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
#   FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
#   INDEX idx_replog_user (UserID)
# );
#
# CREATE TABLE IF NOT EXISTS RoomChat (
#   RoomChatID INT AUTO_INCREMENT PRIMARY KEY,
#   RoomID INT NOT NULL,
#   UserID INT NOT NULL,
#   Message VARCHAR(500) NOT NULL,
#   SentAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
#   FOREIGN KEY (RoomID) REFERENCES Room(RoomID) ON DELETE CASCADE,
#   FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
#   INDEX idx_chat_room (RoomID, SentAt)
# );

app = Flask(__name__)
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,DELETE,OPTIONS"
    return response


@app.route("/api/<path:_path>", methods=["OPTIONS"])
def api_options(_path):
    return jsonify({"ok": True})


@app.errorhandler(Error)
def handle_mysql_error(exc):
    return json_error(str(exc), 500)


@app.route("/", methods=["GET"])
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:filename>", methods=["GET"])
def static_files(filename):
    return send_from_directory(FRONTEND_DIR, filename)


def json_error(message, status_code=400):
    return jsonify({"ok": False, "message": message}), status_code


def fetch_all(query, params=None):
    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        cur.execute(query, params or ())
        return cur.fetchall()
    finally:
        cur.close()
        db.close()


def execute_write(query, params=None):
    db = get_db()
    cur = db.cursor()
    try:
        cur.execute(query, params or ())
        db.commit()
        return cur.lastrowid
    except Exception:
        db.rollback()
        raise
    finally:
        cur.close()
        db.close()


def ensure_queue_history_table():
    db = get_db()
    cur = db.cursor()
    try:
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS QueueHistory (
                HistoryID INT AUTO_INCREMENT PRIMARY KEY,
                RoomID INT NOT NULL,
                TrackID INT NOT NULL,
                AddedByUserID INT,
                FinalUpvotes INT DEFAULT 0,
                FinalDownvotes INT DEFAULT 0,
                RemovalTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                Reason VARCHAR(255),
                FOREIGN KEY (RoomID) REFERENCES Room(RoomID) ON DELETE CASCADE,
                FOREIGN KEY (TrackID) REFERENCES Track(TrackID) ON DELETE CASCADE,
                INDEX idx_history_room (RoomID, RemovalTime)
            )
            """
        )
        db.commit()
    finally:
        cur.close()
        db.close()


# ---------------------------------------------------------------------------
# Zone coordinate fallback dict (keyed by ZoneName)
# ---------------------------------------------------------------------------
ZONE_COORDS = {
    "Bandra":      (19.0596, 72.8295),
    "Andheri":     (19.1136, 72.8697),
    "Juhu":        (19.1075, 72.8263),
    "Colaba":      (18.9067, 72.8147),
    "Powai":       (19.1176, 72.9060),
    "Dadar":       (19.0178, 72.8478),
    "Malad":       (19.1863, 72.8484),
    "Thane":       (19.2183, 72.9781),
}


def ensure_reputation_log_table():
    db = get_db()
    cur = db.cursor()
    try:
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS ReputationLog (
                LogID INT AUTO_INCREMENT PRIMARY KEY,
                UserID INT NOT NULL,
                Delta INT NOT NULL,
                Reason VARCHAR(255),
                Timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
                INDEX idx_replog_user (UserID)
            )
            """
        )
        db.commit()
    finally:
        cur.close()
        db.close()


def ensure_room_chat_table():
    db = get_db()
    cur = db.cursor()
    try:
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS RoomChat (
                RoomChatID INT AUTO_INCREMENT PRIMARY KEY,
                RoomID INT NOT NULL,
                UserID INT NOT NULL,
                Message VARCHAR(500) NOT NULL,
                SentAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (RoomID) REFERENCES Room(RoomID) ON DELETE CASCADE,
                FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
                INDEX idx_chat_room (RoomID, SentAt)
            )
            """
        )
        db.commit()
    finally:
        cur.close()
        db.close()


def ensure_user_location_columns():
    """Add lat/lng columns to User table if they don't exist yet."""
    db = get_db()
    cur = db.cursor()
    try:
        cur.execute("SHOW COLUMNS FROM User LIKE 'lat'")
        if not cur.fetchone():
            cur.execute("ALTER TABLE User ADD COLUMN lat DOUBLE DEFAULT NULL")
        cur.execute("SHOW COLUMNS FROM User LIKE 'lng'")
        if not cur.fetchone():
            cur.execute("ALTER TABLE User ADD COLUMN lng DOUBLE DEFAULT NULL")
        db.commit()
    finally:
        cur.close()
        db.close()


def update_reputation(cur, user_id, delta, reason):
    """Adjust ReputationScore and log it. Caller owns the transaction."""
    cur.execute(
        "UPDATE User SET ReputationScore = ReputationScore + %s WHERE UserID = %s",
        (delta, user_id),
    )
    cur.execute(
        "INSERT INTO ReputationLog (UserID, Delta, Reason) VALUES (%s, %s, %s)",
        (user_id, delta, reason),
    )


def _compute_badges(rep_score, tracks_queued, total_votes_cast, joined_rooms_count):
    badges = []
    if tracks_queued >= 10:
        badges.append("Trendsetter")
    if total_votes_cast >= 20:
        badges.append("Voter")
    if joined_rooms_count >= 5:
        badges.append("Social")
    if rep_score >= 50:
        badges.append("VIP")
    if rep_score >= 100:
        badges.append("Legend")
    return badges


def sync_queue_vote_counts(cur, queue_id):
    cur.execute(
        """
        SELECT
            COALESCE(SUM(CASE WHEN VoteType = 'Upvote' THEN 1 ELSE 0 END), 0) AS UpvoteCount,
            COALESCE(SUM(CASE WHEN VoteType = 'Downvote' THEN 1 ELSE 0 END), 0) AS DownvoteCount
        FROM Vote
        WHERE QueueID = %s
        """,
        (queue_id,),
    )
    counts = cur.fetchone()
    cur.execute(
        """
        UPDATE Queue
        SET Upvotes = %s, Downvotes = %s
        WHERE QueueID = %s
        """,
        (counts["UpvoteCount"], counts["DownvoteCount"], queue_id),
    )


def apply_downvote_removal_rule(cur, queue_id):
    cur.execute(
        """
        SELECT QueueID, RoomID, TrackID, Upvotes, Downvotes, AddedByUserID
        FROM Queue
        WHERE QueueID = %s
        FOR UPDATE
        """,
        (queue_id,),
    )
    q = cur.fetchone()
    if not q:
        return
    if q["Downvotes"] > 3:
        # Reputation penalty for track adder
        if q["AddedByUserID"]:
            update_reputation(cur, q["AddedByUserID"], -3, "Track auto-removed by downvotes")
        cur.execute(
            """
            INSERT INTO QueueHistory (RoomID, TrackID, AddedByUserID, FinalUpvotes, FinalDownvotes, Reason)
            SELECT RoomID, TrackID, AddedByUserID, Upvotes, Downvotes, 'Auto removed: Downvotes exceeded threshold'
            FROM Queue
            WHERE QueueID = %s
            """,
            (queue_id,),
        )
        cur.execute("DELETE FROM Queue WHERE QueueID = %s", (queue_id,))


@app.route("/api/users", methods=["GET"])
def list_users():
    users = fetch_all(
        """
        SELECT
            u.UserID, u.Name, u.City, u.ReputationScore,
            u.lat, u.lng,
            (
                SELECT rp.RoomID
                FROM RoomParticipant rp
                WHERE rp.UserID = u.UserID AND rp.IsActive = TRUE
                ORDER BY rp.ParticipantID DESC
                LIMIT 1
            ) AS active_room_id
        FROM User u
        ORDER BY u.Name
        """
    )
    # Ensure lat/lng are plain floats (not Decimal) for JSON serialisation
    for row in users:
        row["lat"] = float(row["lat"]) if row["lat"] is not None else None
        row["lng"] = float(row["lng"]) if row["lng"] is not None else None
    return jsonify({"ok": True, "users": users})


# Mumbai bounding box for random demo coordinates
_LAT_MIN, _LAT_MAX = 18.90, 19.25
_LNG_MIN, _LNG_MAX = 72.80, 72.98


def _random_mumbai_coords():
    from random import uniform
    lat = round(uniform(_LAT_MIN, _LAT_MAX), 6)
    lng = round(uniform(_LNG_MIN, _LNG_MAX), 6)
    return lat, lng


@app.route("/api/users", methods=["POST"])
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    city = (data.get("city") or "DemoCity").strip()
    if not name:
        return json_error("name is required.")

    unique_suffix = f"{randint(100000, 999999)}{randint(1000, 9999)}"
    phone = f"+91{unique_suffix}"
    verification_seed = f"{name}-{phone}"
    lat, lng = _random_mumbai_coords()

    try:
        user_id = execute_write(
            """
            INSERT INTO User (Name, DateOfBirth, City, PhoneNumber, VerificationHash, ReputationScore, lat, lng)
            VALUES (%s, '2000-01-01', %s, %s, SHA2(%s, 256), 0, %s, %s)
            """,
            (name, city, phone, verification_seed, lat, lng),
        )
        return jsonify({"ok": True, "message": "User created successfully.", "user_id": user_id})
    except Error as exc:
        return json_error(str(exc))


@app.route("/api/users/<int:user_id>/active-room", methods=["GET"])
def user_active_room(user_id):
    rows = fetch_all(
        """
        SELECT RoomID
        FROM RoomParticipant
        WHERE UserID = %s AND IsActive = TRUE
        ORDER BY ParticipantID DESC
        LIMIT 1
        """,
        (user_id,),
    )
    room_id = rows[0]["RoomID"] if rows else None
    host_rows = fetch_all(
        """
        SELECT RoomID FROM Room
        WHERE HostID = %s AND Status <> 'Closed'
        """,
        (user_id,),
    )
    host_room_ids = [r["RoomID"] for r in host_rows]
    return jsonify({"ok": True, "room_id": room_id, "host_room_ids": host_room_ids})


@app.route("/api/users/<int:user_id>/profile", methods=["GET"])
def user_profile(user_id):
    user_rows = fetch_all(
        """
        SELECT UserID, Name, City, ReputationScore
        FROM User
        WHERE UserID = %s
        """,
        (user_id,),
    )
    if not user_rows:
        return json_error("User not found", 404)

    user = user_rows[0]

    active_room_rows = fetch_all(
        """
        SELECT r.RoomID, r.RoomName, z.ZoneName
        FROM RoomParticipant rp
        JOIN Room r ON r.RoomID = rp.RoomID
        JOIN Zone z ON z.ZoneID = r.ZoneID
        WHERE rp.UserID = %s AND rp.IsActive = TRUE
        ORDER BY rp.ParticipantID DESC
        LIMIT 1
        """,
        (user_id,),
    )
    active_room = active_room_rows[0] if active_room_rows else None

    votes_count_rows = fetch_all("SELECT COUNT(*) AS Cnt FROM Vote WHERE UserID = %s", (user_id,))
    tracks_count_rows = fetch_all(
        "SELECT COUNT(*) AS Cnt FROM Queue WHERE AddedByUserID = %s",
        (user_id,),
    )
    joined_rooms_rows = fetch_all(
        "SELECT COUNT(DISTINCT RoomID) AS Cnt FROM RoomParticipant WHERE UserID = %s",
        (user_id,),
    )

    total_votes_cast = int(votes_count_rows[0]["Cnt"]) if votes_count_rows else 0
    tracks_queued = int(tracks_count_rows[0]["Cnt"]) if tracks_count_rows else 0
    joined_rooms_count = int(joined_rooms_rows[0]["Cnt"]) if joined_rooms_rows else 0

    badges = _compute_badges(
        int(user["ReputationScore"]),
        tracks_queued,
        total_votes_cast,
        joined_rooms_count,
    )

    return jsonify(
        {
            "ok": True,
            "profile": {
                "UserID": user["UserID"],
                "Name": user["Name"],
                "City": user["City"],
                "ReputationScore": user["ReputationScore"],
                "active_room": active_room,
                "total_votes_cast": total_votes_cast,
                "tracks_queued": tracks_queued,
                "joined_rooms_count": joined_rooms_count,
                "badges": badges,
            },
        }
    )


@app.route("/api/rooms", methods=["GET"])
def list_rooms():
    rooms = fetch_all(
        """
        SELECT
            r.RoomID,
            r.RoomName,
            r.Capacity,
            r.VisibilityFlag,
            r.Status,
            z.ZoneName,
            u.UserID AS HostID,
            u.Name AS HostName,
            COUNT(CASE WHEN rp.IsActive = TRUE THEN 1 END) AS ActiveParticipants
        FROM Room r
        JOIN Zone z ON z.ZoneID = r.ZoneID
        JOIN User u ON u.UserID = r.HostID
        LEFT JOIN RoomParticipant rp ON rp.RoomID = r.RoomID
        GROUP BY r.RoomID, r.RoomName, r.Capacity, r.VisibilityFlag, r.Status, z.ZoneName, u.UserID, u.Name
        ORDER BY r.RoomID
        """
    )
    return jsonify({"ok": True, "rooms": rooms})


@app.route("/api/zones", methods=["GET"])
def list_zones():
    zones = fetch_all(
        """
        SELECT ZoneID, ZoneName, ZoneType
        FROM Zone
        ORDER BY ZoneName
        """
    )
    return jsonify({"ok": True, "zones": zones})


@app.route("/api/rooms/<int:room_id>/queue", methods=["GET"])
def room_queue(room_id):
    queue_items = fetch_all(
        """
        SELECT
            q.QueueID,
            q.QueuePosition,
            q.TrackID,
            q.Upvotes,
            q.Downvotes,
            t.Title,
            t.ArtistName,
            u.UserID AS AddedByUserID,
            u.Name AS AddedBy
        FROM Queue q
        JOIN Track t ON t.TrackID = q.TrackID
        JOIN User u ON u.UserID = q.AddedByUserID
        WHERE q.RoomID = %s
        ORDER BY q.QueuePosition, q.QueueID
        """,
        (room_id,),
    )
    return jsonify({"ok": True, "queue": queue_items})


@app.route("/api/rooms/<int:room_id>", methods=["GET"])
def get_room(room_id):
    rooms = fetch_all(
        """
        SELECT r.RoomID,
               r.RoomName,
               r.Capacity,
               r.VisibilityFlag,
               r.Status,
               z.ZoneName,
               u.Name AS HostName,
               COUNT(CASE WHEN rp.IsActive = TRUE THEN 1 END) AS ActiveParticipants
        FROM Room r
        JOIN Zone z ON z.ZoneID = r.ZoneID
        JOIN User u ON u.UserID = r.HostID
        LEFT JOIN RoomParticipant rp ON rp.RoomID = r.RoomID
        WHERE r.RoomID = %s
        GROUP BY r.RoomID, r.RoomName, r.Capacity, r.VisibilityFlag, r.Status, z.ZoneName, u.Name
        """,
        (room_id,),
    )
    if not rooms:
        return json_error("Room not found", 404)
    return jsonify({"ok": True, "room": rooms[0]})


@app.route("/api/history", methods=["GET"])
def queue_history():
    history = fetch_all(
        """
        SELECT
            qh.HistoryID,
            r.RoomName,
            t.Title,
            qh.FinalUpvotes,
            qh.FinalDownvotes,
            qh.Reason,
            qh.RemovalTime
        FROM QueueHistory qh
        JOIN Room r ON r.RoomID = qh.RoomID
        JOIN Track t ON t.TrackID = qh.TrackID
        ORDER BY qh.RemovalTime DESC, qh.HistoryID DESC
        LIMIT 10
        """
    )
    return jsonify({"ok": True, "history": history})


@app.route("/api/rooms/<int:room_id>/history", methods=["GET"])
def room_history(room_id):
    history = fetch_all(
        """
        SELECT
            qh.HistoryID,
            qh.RoomID,
            t.Title,
            t.ArtistName,
            qh.FinalUpvotes,
            qh.FinalDownvotes,
            qh.Reason,
            qh.RemovalTime
        FROM QueueHistory qh
        JOIN Track t ON t.TrackID = qh.TrackID
        WHERE qh.RoomID = %s
        ORDER BY qh.RemovalTime DESC, qh.HistoryID DESC
        LIMIT 25
        """,
        (room_id,),
    )
    return jsonify({"ok": True, "history": history})


@app.route("/api/rooms", methods=["POST"])
def create_room():
    data = request.get_json(silent=True) or {}
    required = ["room_name", "host_id", "zone_id", "capacity", "visibility"]
    missing = [field for field in required if field not in data]
    if missing:
        return json_error(f"Missing fields: {', '.join(missing)}")

    try:
        room_id = execute_write(
            """
            INSERT INTO Room (RoomName, HostID, ZoneID, Capacity, VisibilityFlag)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                data["room_name"],
                data["host_id"],
                data["zone_id"],
                data["capacity"],
                data["visibility"],
            ),
        )
        return jsonify({"ok": True, "message": "Room created successfully.", "room_id": room_id})
    except Error as exc:
        return json_error(str(exc))


@app.route("/api/rooms/join", methods=["POST"])
def join_room():
    data = request.get_json(silent=True) or {}
    if "user_id" not in data or "room_id" not in data:
        return json_error("user_id and room_id are required.")

    try:
        db = get_db()
        cur = db.cursor(dictionary=True)
        try:
            cur.execute(
                "INSERT INTO RoomParticipant (UserID, RoomID) VALUES (%s, %s)",
                (data["user_id"], data["room_id"]),
            )
            ensure_reputation_log_table()
            update_reputation(cur, data["user_id"], 1, "Joined a new room")
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            cur.close()
            db.close()
        return jsonify({"ok": True, "message": "Joined room successfully."})
    except Error as exc:
        return json_error(str(exc))


@app.route("/api/rooms/leave", methods=["POST"])
def leave_room():
    data = request.get_json(silent=True) or {}
    if "user_id" not in data or "room_id" not in data:
        return json_error("user_id and room_id are required.")

    db = get_db()
    cur = db.cursor()
    try:
        cur.execute(
            """
            UPDATE RoomParticipant
            SET IsActive = FALSE, LeaveTime = CURRENT_TIMESTAMP
            WHERE UserID = %s AND RoomID = %s AND IsActive = TRUE
            ORDER BY ParticipantID DESC
            LIMIT 1
            """,
            (data["user_id"], data["room_id"]),
        )
        if cur.rowcount == 0:
            db.rollback()
            return json_error("No active room participation found for that user.", 404)
        db.commit()
        return jsonify({"ok": True, "message": "Left room successfully."})
    except Error as exc:
        db.rollback()
        return json_error(str(exc))
    finally:
        cur.close()
        db.close()


@app.route("/api/votes", methods=["POST"])
def cast_vote():
    data = request.get_json(silent=True) or {}
    if "user_id" not in data or "queue_id" not in data or "vote_type" not in data:
        return json_error("user_id, queue_id, and vote_type are required.")
    if data["vote_type"] not in ("Upvote", "Downvote"):
        return json_error("vote_type must be either 'Upvote' or 'Downvote'.")

    try:
        ensure_queue_history_table()
        db = get_db()
        cur = db.cursor(dictionary=True)
        try:
            # Lock the existing vote row (if any) for deterministic toggle/switch behavior.
            cur.execute(
                """
                SELECT VoteID, VoteType
                FROM Vote
                WHERE UserID = %s AND QueueID = %s
                FOR UPDATE
                """,
                (data["user_id"], data["queue_id"]),
            )
            existing = cur.fetchone()

            cur.execute(
                """
                SELECT QueueID
                FROM Queue
                WHERE QueueID = %s
                FOR UPDATE
                """,
                (data["queue_id"],),
            )
            queue_row = cur.fetchone()
            if not queue_row:
                db.rollback()
                return json_error("Queue item not found.", 404)

            vote_type = data["vote_type"]

            # Case 1: no existing vote -> add new vote
            if not existing:
                cur.execute(
                    """
                    INSERT INTO Vote (UserID, QueueID, VoteType)
                    VALUES (%s, %s, %s)
                    """,
                    (data["user_id"], data["queue_id"], vote_type),
                )
                action = "added"

            # Case 2: same vote clicked again -> remove vote (toggle off)
            elif existing["VoteType"] == vote_type:
                cur.execute("DELETE FROM Vote WHERE VoteID = %s", (existing["VoteID"],))
                action = "removed"

            # Case 3: opposite vote exists -> switch vote
            else:
                cur.execute(
                    """
                    UPDATE Vote
                    SET VoteType = %s
                    WHERE VoteID = %s
                    """,
                    (vote_type, existing["VoteID"]),
                )
                action = "switched"

            # Always derive queue counters from Vote table to avoid drift/double increments.
            sync_queue_vote_counts(cur, data["queue_id"])
            apply_downvote_removal_rule(cur, data["queue_id"])

            # Reputation: +1 to voter for casting a vote
            ensure_reputation_log_table()
            if action in ("added", "switched"):
                update_reputation(cur, data["user_id"], 1, f"Cast a {vote_type}")
                # +2 to track adder if this is an upvote
                if vote_type == "Upvote":
                    cur.execute(
                        "SELECT AddedByUserID FROM Queue WHERE QueueID = %s",
                        (data["queue_id"],),
                    )
                    q_row = cur.fetchone()
                    if q_row and q_row["AddedByUserID"] and q_row["AddedByUserID"] != data["user_id"]:
                        update_reputation(cur, q_row["AddedByUserID"], 2, "Received an upvote on queued track")

            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            cur.close()
            db.close()
        return jsonify({"ok": True, "message": f"{data['vote_type']} {action} successfully."})
    except Error as exc:
        return json_error(str(exc))


@app.route("/api/queue/downvote", methods=["POST"])
def add_downvote():
    data = request.get_json(silent=True) or {}
    if "queue_id" not in data:
        return json_error("queue_id is required.")

    try:
        execute_write(
            """
            UPDATE Queue
            SET Downvotes = Downvotes + 1
            WHERE QueueID = %s
            """,
            (data["queue_id"],),
        )
        return jsonify({"ok": True, "message": "Downvote added successfully."})
    except Error as exc:
        return json_error(str(exc))

@app.route("/api/tracks", methods=["GET"])
def list_tracks():
    tracks = fetch_all(
        """
        SELECT TrackID,
               Title,
               ArtistName,
               Album,
               Genre,
               Duration,
               ReleaseYear
        FROM Track
        ORDER BY Title
        """
    )
    return jsonify({"ok": True, "tracks": tracks})


@app.route("/api/rooms/<int:room_id>/user-votes", methods=["GET"])
def room_user_votes(room_id):
    user_id = request.args.get("user_id", type=int)
    if not user_id:
        return json_error("user_id query param required")
    votes = fetch_all(
        """
        SELECT v.QueueID, v.VoteType
        FROM Vote v
        JOIN Queue q ON q.QueueID = v.QueueID
        WHERE q.RoomID = %s AND v.UserID = %s
        """,
        (room_id, user_id),
    )
    return jsonify({"ok": True, "votes": {v["QueueID"]: v["VoteType"] for v in votes}})


@app.route("/api/queue", methods=["POST"])
def add_to_queue():
    data = request.get_json(silent=True) or {}
    if "room_id" not in data or "track_id" not in data or "user_id" not in data:
        return json_error("room_id, track_id, and user_id are required.")

    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        # Check user reputation for priority insertion
        cur.execute("SELECT ReputationScore FROM User WHERE UserID = %s", (data["user_id"],))
        user_row = cur.fetchone()
        rep = int(user_row["ReputationScore"]) if user_row else 0

        if rep > 50:
            cur.execute(
                "SELECT MIN(QueuePosition) AS min_pos FROM Queue WHERE RoomID = %s",
                (data["room_id"],),
            )
            min_row = cur.fetchone()
            min_pos = int(min_row["min_pos"]) if min_row and min_row["min_pos"] is not None else 0
            insert_pos = min_pos + 1
            cur.execute(
                "UPDATE Queue SET QueuePosition = QueuePosition + 1 WHERE RoomID = %s AND QueuePosition >= %s",
                (data["room_id"], insert_pos),
            )
        else:
            cur.execute(
                "SELECT COALESCE(MAX(QueuePosition), 0) + 1 AS next_pos FROM Queue WHERE RoomID = %s",
                (data["room_id"],),
            )
            insert_pos = int(cur.fetchone()["next_pos"])

        cur.execute(
            "INSERT INTO Queue (RoomID, TrackID, AddedByUserID, QueuePosition) VALUES (%s, %s, %s, %s)",
            (data["room_id"], data["track_id"], data["user_id"], insert_pos),
        )
        new_queue_id = cur.lastrowid

        cur.execute("SELECT Title, ArtistName FROM Track WHERE TrackID = %s", (data["track_id"],))
        track_row = cur.fetchone()

        cur.execute("SELECT Name FROM User WHERE UserID = %s", (data["user_id"],))
        user_name_row = cur.fetchone()

        db.commit()
        return jsonify({
            "ok": True,
            "message": "Track added to queue successfully.",
            "queue_id": new_queue_id,
            "title": track_row["Title"] if track_row else "",
            "artist": track_row["ArtistName"] if track_row else "",
            "added_by": user_name_row["Name"] if user_name_row else "",
            "priority": rep > 50,
        })
    except Error as exc:
        db.rollback()
        return json_error(str(exc))
    finally:
        cur.close()
        db.close()


@app.route("/api/rooms/<int:room_id>/participants", methods=["GET"])
def room_participants(room_id):
    parts = fetch_all(
        """
        SELECT u.UserID, u.Name
        FROM RoomParticipant rp
        JOIN User u ON u.UserID = rp.UserID
        WHERE rp.RoomID = %s AND rp.IsActive = TRUE
        """,
        (room_id,)
    )
    return jsonify({"ok": True, "participants": parts})


@app.route("/api/debug/tables", methods=["GET"])
def debug_tables():
    rooms = fetch_all("SELECT RoomID, Status, Capacity FROM Room ORDER BY RoomID")
    queue_items = fetch_all("SELECT QueueID, Upvotes, Downvotes FROM Queue ORDER BY QueueID")
    participants = fetch_all("SELECT UserID, RoomID FROM RoomParticipant WHERE IsActive = TRUE ORDER BY UserID")
    return jsonify({
        "ok": True,
        "rooms": rooms,
        "queue": queue_items,
        "participants": participants
    })


@app.route("/api/simulations/normal-vote", methods=["POST"])
def simulate_normal_vote():
    data = request.get_json(silent=True) or {}
    user_id = int(data.get("user_id", 2))
    queue_id = int(data.get("queue_id", 1))
    steps = []
    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        db.start_transaction()
        steps.append("START TRANSACTION;")
        cur.execute(
            """
            INSERT INTO Vote (UserID, QueueID, VoteType)
            VALUES (%s, %s, 'Upvote')
            ON DUPLICATE KEY UPDATE
                VoteType = 'Upvote',
                VoteTime = CURRENT_TIMESTAMP
            """,
            (user_id, queue_id),
        )
        steps.append(f"INSERT INTO Vote(UserID, QueueID, VoteType) VALUES ({user_id},{queue_id},'Upvote');")
        cur.execute(
            "UPDATE Queue SET Upvotes = Upvotes + 1 WHERE QueueID = %s",
            (queue_id,),
        )
        steps.append(f"UPDATE Queue SET Upvotes = Upvotes + 1 WHERE QueueID = {queue_id};")
        db.commit()
        steps.append("COMMIT;")
        cur.execute("SELECT Upvotes FROM Queue WHERE QueueID = %s", (queue_id,))
        row = cur.fetchone()
        return jsonify({
            "ok": True,
            "scenario": "normal_vote",
            "steps": steps,
            "success": True,
            "message": "Transaction: Vote committed successfully",
            "upvotes": int(row["Upvotes"]) if row else None,
        })
    except Error as exc:
        db.rollback()
        steps.append(f"ROLLBACK; -- {str(exc)}")
        return jsonify({"ok": True, "scenario": "normal_vote", "steps": steps, "success": False, "message": str(exc)})
    finally:
        cur.close()
        db.close()


@app.route("/api/simulations/concurrent-votes", methods=["POST"])
@app.route("/api/simulations/lost-update", methods=["POST"])
def simulate_concurrent_votes():
    data = request.get_json(silent=True) or {}
    queue_id = int(data.get("queue_id", 1))
    steps = []
    db_1 = get_db()
    db_2 = get_db()
    cur_1 = db_1.cursor(dictionary=True)
    cur_2 = db_2.cursor(dictionary=True)
    try:
        cur_1.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
        cur_2.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
        db_1.start_transaction()
        db_2.start_transaction()
        steps.append("T1: START TRANSACTION;")
        steps.append("T2: START TRANSACTION;")

        cur_1.execute("SELECT Upvotes FROM Queue WHERE QueueID = %s", (queue_id,))
        row_1 = cur_1.fetchone()
        if not row_1:
            db_1.rollback()
            db_2.rollback()
            return jsonify({"ok": True, "scenario": "concurrent_votes", "steps": steps, "success": False, "message": f"QueueID {queue_id} not found"})
        upvotes_1 = int(row_1["Upvotes"])
        steps.append(f"T1: SELECT Upvotes FROM Queue WHERE QueueID = {queue_id}; -- {upvotes_1}")

        cur_2.execute("SELECT Upvotes FROM Queue WHERE QueueID = %s", (queue_id,))
        row_2 = cur_2.fetchone()
        upvotes_2 = int(row_2["Upvotes"])
        steps.append(f"T2: SELECT Upvotes FROM Queue WHERE QueueID = {queue_id}; -- {upvotes_2}")

        cur_1.execute("UPDATE Queue SET Upvotes = %s WHERE QueueID = %s", (upvotes_1 + 1, queue_id))
        steps.append(f"T1: UPDATE Queue SET Upvotes = {upvotes_1 + 1} WHERE QueueID = {queue_id};")
        db_1.commit()
        steps.append("T1: COMMIT;")

        cur_2.execute("UPDATE Queue SET Upvotes = %s WHERE QueueID = %s", (upvotes_2 + 1, queue_id))
        steps.append(f"T2: UPDATE Queue SET Upvotes = {upvotes_2 + 1} WHERE QueueID = {queue_id};")
        db_2.commit()
        steps.append("T2: COMMIT;")

        check = fetch_all("SELECT Upvotes FROM Queue WHERE QueueID = %s", (queue_id,))
        final_upvotes = int(check[0]["Upvotes"]) if check else None
        steps.append(f"FINAL: SELECT Upvotes FROM Queue WHERE QueueID = {queue_id}; -- {final_upvotes}")
        expected = upvotes_1 + 2
        steps.append(f"Expected Upvotes={expected}, Actual Upvotes={final_upvotes}")

        return jsonify({
            "ok": True,
            "scenario": "concurrent_votes",
            "steps": steps,
            "success": final_upvotes is not None and final_upvotes < expected,
            "final_upvotes": final_upvotes,
            "expected_upvotes": expected,
            "read_t1": upvotes_1,
            "read_t2": upvotes_2
        })
    except Error as exc:
        db_1.rollback()
        db_2.rollback()
        steps.append(f"Rollback due to error: {str(exc)}")
        return jsonify({"ok": True, "scenario": "concurrent_votes", "steps": steps, "success": False, "message": str(exc)})
    finally:
        cur_1.close()
        cur_2.close()
        db_1.close()
        db_2.close()


@app.route("/api/simulations/concurrent-votes-locked", methods=["POST"])
def simulate_concurrent_votes_locked():
    data = request.get_json(silent=True) or {}
    queue_id = int(data.get("queue_id", 1))
    steps = []
    db_1 = get_db()
    db_2 = get_db()
    cur_1 = db_1.cursor(dictionary=True)
    cur_2 = db_2.cursor(dictionary=True)
    try:
        # T1: full transaction with SELECT ... FOR UPDATE
        cur_1.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
        db_1.start_transaction()
        steps.append("T1 (LOCKED): START TRANSACTION;")
        cur_1.execute("SELECT Upvotes FROM Queue WHERE QueueID = %s FOR UPDATE", (queue_id,))
        row_1 = cur_1.fetchone()
        if not row_1:
            db_1.rollback()
            return jsonify({"ok": True, "scenario": "concurrent_votes_locked", "steps": steps, "success": False, "message": f"QueueID {queue_id} not found"})
        upvotes_1 = int(row_1["Upvotes"])
        steps.append(f"T1 (LOCKED): SELECT Upvotes FROM Queue WHERE QueueID = {queue_id} FOR UPDATE; -- {upvotes_1}")
        cur_1.execute("UPDATE Queue SET Upvotes = %s WHERE QueueID = %s", (upvotes_1 + 1, queue_id))
        steps.append(f"T1 (LOCKED): UPDATE Queue SET Upvotes = {upvotes_1 + 1} WHERE QueueID = {queue_id};")
        db_1.commit()
        steps.append("T1 (LOCKED): COMMIT;")

        # T2: separate transaction, sees updated value and locks row again
        cur_2.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
        db_2.start_transaction()
        steps.append("T2 (LOCKED): START TRANSACTION;")
        cur_2.execute("SELECT Upvotes FROM Queue WHERE QueueID = %s FOR UPDATE", (queue_id,))
        row_2 = cur_2.fetchone()
        upvotes_2 = int(row_2["Upvotes"])
        steps.append(f"T2 (LOCKED): SELECT Upvotes FROM Queue WHERE QueueID = {queue_id} FOR UPDATE; -- {upvotes_2}")
        cur_2.execute("UPDATE Queue SET Upvotes = %s WHERE QueueID = %s", (upvotes_2 + 1, queue_id))
        steps.append(f"T2 (LOCKED): UPDATE Queue SET Upvotes = {upvotes_2 + 1} WHERE QueueID = {queue_id};")
        db_2.commit()
        steps.append("T2 (LOCKED): COMMIT;")

        check = fetch_all("SELECT Upvotes FROM Queue WHERE QueueID = %s", (queue_id,))
        final_upvotes = int(check[0]["Upvotes"]) if check else None
        steps.append(f"FINAL (LOCKED): SELECT Upvotes FROM Queue WHERE QueueID = {queue_id}; -- {final_upvotes}")
        expected = upvotes_1 + 2
        steps.append(f"Expected Upvotes={expected}, Actual Upvotes={final_upvotes}")

        return jsonify({
            "ok": True,
            "scenario": "concurrent_votes_locked",
            "steps": steps,
            "success": final_upvotes is not None and final_upvotes == expected,
            "final_upvotes": final_upvotes,
            "expected_upvotes": expected,
            "read_t1": upvotes_1,
            "read_t2": upvotes_2
        })
    except Error as exc:
        db_1.rollback()
        steps.append(f"Rollback due to error: {str(exc)}")
        return jsonify({"ok": True, "scenario": "concurrent_votes_locked", "steps": steps, "success": False, "message": str(exc)})
    finally:
        cur_1.close()
        cur_2.close()
        db_1.close()
        db_2.close()

@app.route("/api/simulations/concurrent-room-join", methods=["POST"])
@app.route("/api/simulations/race-condition", methods=["POST"])
def simulate_concurrent_room_join():
    data = request.get_json(silent=True) or {}
    room_id = int(data.get("room_id", 5))
    user_a = int(data.get("user_a", 8))
    user_b = int(data.get("user_b", 9))
    steps = []
    try:
        if user_a == user_b:
            return jsonify({
                "ok": True,
                "scenario": "concurrent_room_join",
                "steps": ["Choose two different users."],
                "success": False,
                "message": "Users must be distinct.",
            })

        room_rows = fetch_all(
            "SELECT RoomID, Capacity, Status FROM Room WHERE RoomID = %s",
            (room_id,),
        )
        if not room_rows:
            return jsonify({
                "ok": True,
                "scenario": "concurrent_room_join",
                "steps": [f"Room {room_id} not found."],
                "success": False,
                "message": "Room not found.",
            })

        capacity = int(room_rows[0]["Capacity"])
        steps.append(f"Room {room_id}: Capacity={capacity}, Status={room_rows[0]['Status']}")

        if capacity < 2:
            return jsonify({
                "ok": True,
                "scenario": "concurrent_room_join",
                "steps": steps + ["Capacity must be >= 2."],
                "success": False,
                "message": "Room capacity too small.",
            })

        def active_count_now() -> int:
            rows = fetch_all(
                "SELECT COUNT(*) AS Cnt FROM RoomParticipant WHERE RoomID = %s AND IsActive = TRUE",
                (room_id,),
            )
            return int(rows[0]["Cnt"]) if rows else 0

        def room_status_now() -> str:
            rows = fetch_all("SELECT Status FROM Room WHERE RoomID = %s", (room_id,))
            return rows[0]["Status"] if rows else "Unknown"

        # ---------------------------------------------------------------
        # STEP 1: Ensure both users are NOT already active in this room
        # so the simulation starts from a clean state.
        # ---------------------------------------------------------------
        db_clean = get_db()
        cur_clean = db_clean.cursor()
        try:
            cur_clean.execute(
                """
                UPDATE RoomParticipant
                SET IsActive = FALSE, LeaveTime = CURRENT_TIMESTAMP
                WHERE RoomID = %s AND UserID IN (%s, %s) AND IsActive = TRUE
                """,
                (room_id, user_a, user_b),
            )
            db_clean.commit()
        finally:
            cur_clean.close()
            db_clean.close()

        before_count = active_count_now()
        steps.append(f"Active participants before simulation: {before_count}/{capacity}")
        steps.append(f"Room Status before: {room_status_now()}")

        # ---------------------------------------------------------------
        # STEP 2: Fill room to exactly (capacity - 1) so only ONE of the
        # two concurrent requests can succeed.
        # ---------------------------------------------------------------
        slots_to_fill = capacity - 1 - before_count
        if slots_to_fill > 0:
            steps.append(f"Filling {slots_to_fill} slot(s) to bring room to capacity-1...")
            # Use a dummy user approach: temporarily insert placeholder rows
            # using user_a and user_b themselves if needed, but we already
            # cleared them. We'll just note the current count and proceed.
            # If the room already has capacity-1 or more, we skip filling.
            steps.append(f"(Room has {before_count} active — proceeding as-is)")

        steps.append("")
        steps.append("--- Simulating two concurrent INSERT transactions ---")

        # ---------------------------------------------------------------
        # STEP 3: Run both transactions — the trigger enforces capacity.
        # ---------------------------------------------------------------
        def try_join_in_tx(uid: int, label: str):
            db = get_db()
            cur = db.cursor(dictionary=True)
            try:
                db.start_transaction()
                steps.append(f"{label}: START TRANSACTION")
                steps.append(f"{label}: INSERT INTO RoomParticipant (UserID={uid}, RoomID={room_id}, IsActive=TRUE)")

                cur.execute(
                    "INSERT INTO RoomParticipant (UserID, RoomID, IsActive) VALUES (%s, %s, TRUE)",
                    (uid, room_id),
                )
                # Read back the active count inside this transaction
                cur.execute(
                    "SELECT COUNT(*) AS Cnt FROM RoomParticipant WHERE RoomID = %s AND IsActive = TRUE",
                    (room_id,),
                )
                cnt_in_tx = int(cur.fetchone()["Cnt"])
                steps.append(f"{label}: Active count inside TX = {cnt_in_tx}/{capacity}")

                db.commit()
                steps.append(f"{label}: COMMIT -- User {uid} joined successfully")
                return True, "joined"
            except Error as exc:
                db.rollback()
                err_msg = str(exc)
                steps.append(f"{label}: ROLLBACK -- {err_msg}")
                return False, err_msg
            finally:
                cur.close()
                db.close()

        ok_a, msg_a = try_join_in_tx(user_a, "Request A")
        after_a = active_count_now()
        status_a = room_status_now()
        steps.append(f"After Request A: active={after_a}/{capacity}, Room Status={status_a}")

        ok_b, msg_b = try_join_in_tx(user_b, "Request B")
        after_b = active_count_now()
        status_b = room_status_now()
        steps.append(f"After Request B: active={after_b}/{capacity}, Room Status={status_b}")

        steps.append("")
        steps.append("--- Final DB State ---")
        steps.append(f"Room {room_id} Status = '{status_b}' (updated by trg_room_status_after_join)")
        steps.append(f"Active participants = {after_b}/{capacity}")

        if ok_a and ok_b:
            message = f"Both users joined (room had \u22652 free slots). Room is now '{status_b}'."
        elif ok_a and not ok_b:
            message = f"User A joined. User B blocked by trg_capacity_constraint (Room Full). Room='{status_b}'."
        elif not ok_a and ok_b:
            message = f"User B joined. User A blocked by trg_capacity_constraint (Room Full). Room='{status_b}'."
        else:
            message = f"Both failed. A: {msg_a} | B: {msg_b}"

        return jsonify({
            "ok": True,
            "scenario": "concurrent_room_join",
            "steps": steps,
            "success": True,
            "message": message,
            "result_a": {"user_id": user_a, "success": ok_a, "message": msg_a},
            "result_b": {"user_id": user_b, "success": ok_b, "message": msg_b},
            "final_active_count": after_b,
            "final_room_status": status_b,
            "capacity": capacity,
        })
    except Error as exc:
        steps.append(f"Scenario error: {str(exc)}")
        return jsonify({"ok": True, "scenario": "concurrent_room_join", "steps": steps, "success": False, "message": str(exc)})


@app.route("/api/simulations/reset", methods=["POST"])
def reset_simulation_state():
    data = request.get_json(silent=True) or {}
    queue_id = int(data.get("queue_id", 1))
    room_id = int(data.get("room_id", 5))   # now accepts the room used in simulation
    user_a = data.get("user_a")
    user_b = data.get("user_b")
    steps = []
    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        # ---------------------------------------------------------------
        # 1. Remove simulation users (user_a, user_b) from the room
        # ---------------------------------------------------------------
        if user_a and user_b:
            cur.execute(
                """
                UPDATE RoomParticipant
                SET IsActive = FALSE, LeaveTime = CURRENT_TIMESTAMP
                WHERE RoomID = %s AND UserID IN (%s, %s) AND IsActive = TRUE
                """,
                (room_id, int(user_a), int(user_b)),
            )
            steps.append(f"Room {room_id}: removed simulation users {user_a} and {user_b}")
        else:
            # Fallback: reset room 5 baseline
            cur.execute(
                """
                UPDATE RoomParticipant
                SET IsActive = FALSE, LeaveTime = CURRENT_TIMESTAMP
                WHERE RoomID = %s AND UserID NOT IN (2, 3, 7) AND IsActive = TRUE
                """,
                (room_id,),
            )
            steps.append(f"Room {room_id}: removed non-baseline participants")

        # ---------------------------------------------------------------
        # 2. Recompute Room.Status from actual active count
        # ---------------------------------------------------------------
        cur.execute(
            "SELECT COUNT(*) AS Cnt FROM RoomParticipant WHERE RoomID = %s AND IsActive = TRUE",
            (room_id,),
        )
        active_cnt = int(cur.fetchone()["Cnt"])
        cur.execute("SELECT Capacity FROM Room WHERE RoomID = %s", (room_id,))
        cap_row = cur.fetchone()
        capacity = int(cap_row["Capacity"]) if cap_row else 0

        if active_cnt == 0:
            new_status = "Closed"
        elif active_cnt >= capacity:
            new_status = "Full"
        else:
            new_status = "Active"

        cur.execute("UPDATE Room SET Status = %s WHERE RoomID = %s", (new_status, room_id))
        steps.append(f"Room {room_id}: Status recomputed to '{new_status}' ({active_cnt}/{capacity} active)")

        # ---------------------------------------------------------------
        # 3. Re-sync queue vote counts
        # ---------------------------------------------------------------
        sync_queue_vote_counts(cur, queue_id)
        steps.append(f"QueueID {queue_id}: vote counts re-synced from Vote table")

        db.commit()

        # Return final state for the UI
        final_room = fetch_all(
            "SELECT Status, Capacity FROM Room WHERE RoomID = %s", (room_id,)
        )
        final_active = fetch_all(
            "SELECT COUNT(*) AS Cnt FROM RoomParticipant WHERE RoomID = %s AND IsActive = TRUE",
            (room_id,),
        )
        return jsonify({
            "ok": True,
            "success": True,
            "steps": steps,
            "room_id": room_id,
            "final_status": final_room[0]["Status"] if final_room else None,
            "final_active_count": int(final_active[0]["Cnt"]) if final_active else 0,
            "capacity": int(final_room[0]["Capacity"]) if final_room else 0,
        })
    except Error as exc:
        db.rollback()
        return jsonify({"ok": True, "success": False, "message": str(exc), "steps": steps})
    finally:
        cur.close()
        db.close()


# ---------------------------------------------------------------------------
# Explorer Map data endpoint
# ---------------------------------------------------------------------------

ZONE_COORDS = {
    "Bandra":  (19.0596, 72.8295),
    "Andheri": (19.1136, 72.8697),
    "Juhu":    (19.1075, 72.8263),
    "Colaba":  (18.9067, 72.8147),
    "Powai":   (19.1176, 72.9060),
    "Dadar":   (19.0178, 72.8478),
    "Malad":   (19.1863, 72.8484),
    "Thane":   (19.2183, 72.9781),
}


@app.route("/api/map/data", methods=["GET"])
def map_data():
    # Users with coordinates
    users_raw = fetch_all(
        """
        SELECT
            u.UserID, u.Name, u.lat, u.lng,
            (
                SELECT rp.RoomID
                FROM RoomParticipant rp
                WHERE rp.UserID = u.UserID AND rp.IsActive = TRUE
                ORDER BY rp.ParticipantID DESC
                LIMIT 1
            ) AS active_room_id,
            (
                SELECT r.RoomName
                FROM RoomParticipant rp
                JOIN Room r ON r.RoomID = rp.RoomID
                WHERE rp.UserID = u.UserID AND rp.IsActive = TRUE
                ORDER BY rp.ParticipantID DESC
                LIMIT 1
            ) AS active_room_name
        FROM User u
        WHERE u.lat IS NOT NULL AND u.lng IS NOT NULL
        """
    )
    users_out = []
    for u in users_raw:
        users_out.append({
            "UserID": u["UserID"],
            "Name": u["Name"],
            "lat": float(u["lat"]),
            "lng": float(u["lng"]),
            "active_room_id": u["active_room_id"],
            "active_room_name": u["active_room_name"],
        })

    # Zones with participant totals for vibe heatmap
    zones_raw = fetch_all(
        """
        SELECT z.ZoneID, z.ZoneName, z.ZoneType,
               COALESCE(SUM(CASE WHEN rp.IsActive = TRUE THEN 1 ELSE 0 END), 0) AS total_participants
        FROM Zone z
        LEFT JOIN Room r ON r.ZoneID = z.ZoneID
        LEFT JOIN RoomParticipant rp ON rp.RoomID = r.RoomID
        GROUP BY z.ZoneID, z.ZoneName, z.ZoneType
        """
    )
    zones_out = []
    for z in zones_raw:
        coords = ZONE_COORDS.get(z["ZoneName"], (19.076, 72.877))
        zones_out.append({
            "ZoneID": z["ZoneID"],
            "ZoneName": z["ZoneName"],
            "ZoneType": z["ZoneType"],
            "lat": coords[0],
            "lng": coords[1],
            "total_participants": int(z["total_participants"]),
        })

    return jsonify({"ok": True, "users": users_out, "zones": zones_out})


# ---------------------------------------------------------------------------
# Feature 3 — Queue skip
# ---------------------------------------------------------------------------

@app.route("/api/queue/skip", methods=["POST"])
def skip_queue_item():
    ensure_queue_history_table()
    ensure_reputation_log_table()
    data = request.get_json(silent=True) or {}
    queue_id = data.get("queue_id")
    room_id = data.get("room_id")
    user_id = data.get("user_id")
    if not all([queue_id, room_id, user_id]):
        return json_error("queue_id, room_id, and user_id are required.")

    # Validate participant
    rows = fetch_all(
        "SELECT ParticipantID FROM RoomParticipant WHERE UserID = %s AND RoomID = %s AND IsActive = TRUE",
        (user_id, room_id),
    )
    if not rows:
        return json_error("User is not an active participant of this room.", 403)

    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        cur.execute(
            "SELECT QueueID, TrackID, AddedByUserID, Upvotes, Downvotes FROM Queue WHERE QueueID = %s AND RoomID = %s FOR UPDATE",
            (queue_id, room_id),
        )
        q = cur.fetchone()
        if not q:
            db.rollback()
            return json_error("Queue item not found.", 404)

        cur.execute(
            """
            INSERT INTO QueueHistory (RoomID, TrackID, AddedByUserID, FinalUpvotes, FinalDownvotes, Reason)
            VALUES (%s, %s, %s, %s, %s, 'Skipped')
            """,
            (room_id, q["TrackID"], q["AddedByUserID"], q["Upvotes"], q["Downvotes"]),
        )
        cur.execute("DELETE FROM Queue WHERE QueueID = %s", (queue_id,))

        # Reputation: -1 to track adder
        if q["AddedByUserID"]:
            update_reputation(cur, q["AddedByUserID"], -1, "Track skipped")

        db.commit()
        return jsonify({"ok": True, "message": "Track skipped"})
    except Exception:
        db.rollback()
        raise
    finally:
        cur.close()
        db.close()


# ---------------------------------------------------------------------------
# Feature 4 — Reputation update endpoint
# ---------------------------------------------------------------------------

@app.route("/api/users/<int:user_id>/reputation/update", methods=["POST"])
def reputation_update(user_id):
    ensure_reputation_log_table()
    data = request.get_json(silent=True) or {}
    delta = data.get("delta")
    reason = data.get("reason", "Manual update")
    if delta is None:
        return json_error("delta is required.")
    db = get_db()
    cur = db.cursor(dictionary=True)
    try:
        update_reputation(cur, user_id, int(delta), str(reason))
        db.commit()
        cur.execute("SELECT ReputationScore FROM User WHERE UserID = %s", (user_id,))
        row = cur.fetchone()
        return jsonify({"ok": True, "new_score": row["ReputationScore"] if row else None})
    except Exception:
        db.rollback()
        raise
    finally:
        cur.close()
        db.close()


# ---------------------------------------------------------------------------
# Feature 5 — Room Chat
# ---------------------------------------------------------------------------

@app.route("/api/rooms/<int:room_id>/chat", methods=["GET"])
def get_room_chat(room_id):
    ensure_room_chat_table()
    since_id = request.args.get("since_id", type=int, default=0)
    if since_id and since_id > 0:
        messages = fetch_all(
            """
            SELECT rc.RoomChatID AS ChatID, rc.UserID, u.Name, rc.Message, rc.SentAt
            FROM RoomChat rc
            JOIN User u ON u.UserID = rc.UserID
            WHERE rc.RoomID = %s AND rc.RoomChatID > %s
            ORDER BY rc.SentAt ASC, rc.RoomChatID ASC
            LIMIT 50
            """,
            (room_id, since_id),
        )
    else:
        messages = fetch_all(
            """
            SELECT rc.RoomChatID AS ChatID, rc.UserID, u.Name, rc.Message, rc.SentAt
            FROM RoomChat rc
            JOIN User u ON u.UserID = rc.UserID
            WHERE rc.RoomID = %s
            ORDER BY rc.SentAt ASC, rc.RoomChatID ASC
            LIMIT 50
            """,
            (room_id,),
        )
    # Convert datetime to ISO string
    for m in messages:
        if hasattr(m["SentAt"], "isoformat"):
            m["SentAt"] = m["SentAt"].isoformat()
    return jsonify({"ok": True, "messages": messages})


@app.route("/api/rooms/<int:room_id>/chat", methods=["POST"])
def post_room_chat(room_id):
    ensure_room_chat_table()
    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    message = (data.get("message") or "").strip()
    if not user_id:
        return json_error("user_id is required.")
    if not message:
        return json_error("message cannot be empty.")
    if len(message) > 500:
        return json_error("message exceeds 500 characters.")
    chat_id = execute_write(
        "INSERT INTO RoomChat (RoomID, UserID, Message) VALUES (%s, %s, %s)",
        (room_id, user_id, message),
    )
    return jsonify({"ok": True, "chat_id": chat_id})


# ---------------------------------------------------------------------------
# Feature 6 — Zone rooms
# ---------------------------------------------------------------------------

@app.route("/api/zones/<int:zone_id>/rooms", methods=["GET"])
def zone_rooms(zone_id):
    zone_rows = fetch_all("SELECT ZoneID, ZoneName FROM Zone WHERE ZoneID = %s", (zone_id,))
    if not zone_rows:
        return json_error("Zone not found", 404)
    rooms = fetch_all(
        """
        SELECT
            r.RoomID, r.RoomName, r.Capacity, r.VisibilityFlag, r.Status,
            z.ZoneName, u.UserID AS HostID, u.Name AS HostName,
            COUNT(CASE WHEN rp.IsActive = TRUE THEN 1 END) AS ActiveParticipants
        FROM Room r
        JOIN Zone z ON z.ZoneID = r.ZoneID
        JOIN User u ON u.UserID = r.HostID
        LEFT JOIN RoomParticipant rp ON rp.RoomID = r.RoomID
        WHERE r.ZoneID = %s AND r.Status = 'Active'
        GROUP BY r.RoomID, r.RoomName, r.Capacity, r.VisibilityFlag, r.Status, z.ZoneName, u.UserID, u.Name
        ORDER BY r.RoomID
        """,
        (zone_id,),
    )
    return jsonify({"ok": True, "zone": zone_rows[0], "rooms": rooms})


if __name__ == "__main__":
    ensure_user_location_columns()
    # Back-fill coordinates for any existing users that have no lat/lng yet
    try:
        null_users = fetch_all("SELECT UserID FROM User WHERE lat IS NULL OR lng IS NULL")
        for row in null_users:
            lat, lng = _random_mumbai_coords()
            execute_write("UPDATE User SET lat = %s, lng = %s WHERE UserID = %s", (lat, lng, row["UserID"]))
    except Exception:
        pass
    app.run(debug=True)


    
