
// Import the SQLite package
// Open the database file
const Database = require("better-sqlite3");
const db = new Database("studybro.db");

// if it doesent exist then create the users table
    // the information for each user is stored here
db.prepare
(`
    CREATE TABLE IF NOT EXISTS Users
    (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
    )
`).run();

// if it doesent exist then create the tasks table
    // the tasks for each user are stored here
    // Make the database usable to other files
db.prepare
(`
    CREATE TABLE IF NOT EXISTS Tasks
    (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES Users(id)
    )
`).run();

module.exports = db;