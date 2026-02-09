-- =============================================
-- MUSIC DBMS PROJECT - DATABASE SCHEMA
-- =============================================

CREATE DATABASE IF NOT EXISTS music_system;
USE music_system;

-- =============================================
-- TABLE: User
-- Stores user information with verification
-- =============================================
CREATE TABLE User (
    UserID INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(100) NOT NULL,
    DateOfBirth DATE NOT NULL,
    City VARCHAR(50) NOT NULL,
    PhoneNumber VARCHAR(15) UNIQUE NOT NULL,
    VerificationHash VARCHAR(255) NOT NULL,
    ReputationScore INT DEFAULT 0 CHECK (ReputationScore >= 0),
    INDEX idx_phone (PhoneNumber),
    INDEX idx_city (City)
);

-- =============================================
-- TABLE: Zone
-- Represents different zones (Campus, Hostel, etc.)
-- =============================================
CREATE TABLE Zone (
    ZoneID INT AUTO_INCREMENT PRIMARY KEY,
    ZoneName VARCHAR(100) UNIQUE NOT NULL,
    ZoneType ENUM('Campus','Hostel','Community','Event','Place') NOT NULL,
    Description TEXT,
    INDEX idx_zone_type (ZoneType)
);

-- =============================================
-- TABLE: UserZone (M:N Relationship)
-- Links users to zones they belong to
-- =============================================
CREATE TABLE UserZone (
    UserID INT,
    ZoneID INT,
    JoinedDate TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (UserID, ZoneID),
    FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneID) REFERENCES Zone(ZoneID) ON DELETE CASCADE
);

-- =============================================
-- TABLE: Room
-- Music rooms hosted in zones
-- =============================================
CREATE TABLE Room (
    RoomID INT AUTO_INCREMENT PRIMARY KEY,
    RoomName VARCHAR(100) NOT NULL,
    HostID INT NOT NULL,
    ZoneID INT NOT NULL,
    Capacity INT NOT NULL CHECK (Capacity > 0),
    VisibilityFlag ENUM('ZoneOnly','Global') NOT NULL DEFAULT 'ZoneOnly',
    Status ENUM('Active','Full','Closed') DEFAULT 'Active',
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (HostID) REFERENCES User(UserID) ON DELETE CASCADE,
    FOREIGN KEY (ZoneID) REFERENCES Zone(ZoneID) ON DELETE CASCADE,
    INDEX idx_host (HostID),
    INDEX idx_status (Status)
);

-- =============================================
-- TABLE: Track
-- Music tracks available in the system
-- =============================================
CREATE TABLE Track (
    TrackID INT AUTO_INCREMENT PRIMARY KEY,
    Title VARCHAR(150) NOT NULL,
    ArtistName VARCHAR(100) NOT NULL,
    Album VARCHAR(150),
    Genre VARCHAR(50),
    Duration INT CHECK (Duration > 0), -- Duration in seconds
    ReleaseYear INT,
    INDEX idx_artist (ArtistName),
    INDEX idx_genre (Genre)
);

-- =============================================
-- TABLE: Queue
-- Tracks queued in rooms with voting
-- =============================================
CREATE TABLE Queue (
    QueueID INT AUTO_INCREMENT PRIMARY KEY,
    RoomID INT NOT NULL,
    TrackID INT NOT NULL,
    AddedByUserID INT NOT NULL,
    Upvotes INT DEFAULT 0 CHECK (Upvotes >= 0),
    Downvotes INT DEFAULT 0 CHECK (Downvotes >= 0),
    AddedTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    QueuePosition INT,
    UNIQUE (RoomID, TrackID),
    FOREIGN KEY (RoomID) REFERENCES Room(RoomID) ON DELETE CASCADE,
    FOREIGN KEY (TrackID) REFERENCES Track(TrackID) ON DELETE CASCADE,
    FOREIGN KEY (AddedByUserID) REFERENCES User(UserID) ON DELETE CASCADE,
    INDEX idx_room_queue (RoomID, QueuePosition)
);

-- =============================================
-- TABLE: RoomParticipant
-- Tracks users currently in rooms
-- =============================================
CREATE TABLE RoomParticipant (
    ParticipantID INT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NOT NULL,
    RoomID INT NOT NULL,
    JoinTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    LeaveTime TIMESTAMP NULL,
    IsActive BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
    FOREIGN KEY (RoomID) REFERENCES Room(RoomID) ON DELETE CASCADE,
    INDEX idx_room_participants (RoomID, IsActive),
    INDEX idx_user_room_active (UserID, RoomID, IsActive)
);

-- =============================================
-- TABLE: Vote
-- User votes on queued tracks
-- =============================================
CREATE TABLE Vote (
    VoteID INT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NOT NULL,
    QueueID INT NOT NULL,
    VoteType ENUM('Upvote','Downvote') NOT NULL,
    VoteTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (UserID, QueueID),
    FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE,
    FOREIGN KEY (QueueID) REFERENCES Queue(QueueID) ON DELETE CASCADE
);

-- =============================================
-- TABLE: QueueHistory
-- Archive of removed tracks
-- =============================================
CREATE TABLE QueueHistory (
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
);

-- =============================================
-- TABLE: Playlist (Optional Enhancement)
-- User-created playlists
-- =============================================
CREATE TABLE Playlist (
    PlaylistID INT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NOT NULL,
    PlaylistName VARCHAR(100) NOT NULL,
    Description TEXT,
    IsPublic BOOLEAN DEFAULT FALSE,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (UserID) REFERENCES User(UserID) ON DELETE CASCADE
);

-- =============================================
-- TABLE: PlaylistTrack
-- Tracks in playlists
-- =============================================
CREATE TABLE PlaylistTrack (
    PlaylistID INT,
    TrackID INT,
    TrackOrder INT,
    AddedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (PlaylistID, TrackID),
    FOREIGN KEY (PlaylistID) REFERENCES Playlist(PlaylistID) ON DELETE CASCADE,
    FOREIGN KEY (TrackID) REFERENCES Track(TrackID) ON DELETE CASCADE
);
