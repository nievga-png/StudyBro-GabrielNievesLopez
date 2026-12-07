
// Import the database package
const Database = require("better-sqlite3");

// Create or open the database file
const db = new Database("studybro.db");

// Create the Users table if it does not exist
db.prepare(`
    CREATE TABLE IF NOT EXISTS Users
    (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
    )
`).run();

// Create the Tasks table if it does not exist
db.prepare(`
    CREATE TABLE IF NOT EXISTS Tasks
    (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        completed INTEGER DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES Users(id)
    )
`).run();

// Export the database so other files can use it
module.exports = db;
