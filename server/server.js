// Load the private settings from our .env file
require("dotenv").config();

// Import the packages we installed
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

// Import our database
const db = require("./database");

// Initialize Gemini client (reads GEMINI_API_KEY from environment)
const ai = new GoogleGenAI({});

// Validate and normalize the parsed JSON returned by Gemini
function parseAndValidateStudySummary(rawText)
{
    if (!rawText || typeof rawText !== "string")
    {
        return null;
    }

    const cleaned = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

    let parsed;

    try
    {
        parsed = JSON.parse(cleaned);
    }
    catch (error)
    {
        return null;
    }

    if (
        !parsed ||
        typeof parsed !== "object" ||
        typeof parsed.overview !== "string" ||
        !Array.isArray(parsed.keyTopics) ||
        !Array.isArray(parsed.focusRecommendations)
    )
    {
        return null;
    }

    const keyTopics = parsed.keyTopics
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim());

    const focusRecommendations = parsed.focusRecommendations
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim());

    if (focusRecommendations.length === 0)
    {
        return null;
    }

    return {
        overview: parsed.overview.trim(),
        keyTopics: keyTopics,
        focusRecommendations: focusRecommendations
    };
}

// Create the test account if it does not already exist
async function createTestAccount()
{
    const existingUser = db.prepare(
        "SELECT * FROM Users WHERE username = ?"
    ).get("test");

    if (!existingUser)
    {
        const hashedPassword = await bcrypt.hash("test", 10);

        db.prepare(`
            INSERT INTO Users (username, email, password)
            VALUES (?, ?, ?)
        `).run("test", "test@example.com", hashedPassword);

        console.log("Test account created!");
    }
}

// Create the Express application
const app = express();

// Set the port number
const PORT = process.env.PORT || 3000;

// Allow the server to read JSON data
app.use(express.json());

// Allow the server to read form data
app.use(express.urlencoded({ extended: true }));

// Trust the hosting service's secure HTTPS connection
app.set("trust proxy", 1);

// Set up login sessions
app.use(session(
{
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie:
    {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production"
    }
}));

// Show the signup and login page
app.get("/", function(req, res)
{
    res.sendFile(path.join(__dirname, "../public/index.html"));
});

// Only allow logged-in users to open the home page
app.get("/home.html", function(req, res)
{
    if (req.session.userId)
    {
        res.sendFile(path.join(__dirname, "../public/home.html"));
    }
    else
    {
        res.redirect("/");
    }
});

// Make the other public files available to the browser
app.use(express.static(path.join(__dirname, "../public")));

// Create a new account
app.post("/signup", async function(req, res)
{
    try
    {
        const username = req.body.username;
        const email = req.body.email;
        const password = req.body.password;

        // Check that all fields were entered
        if (!username || !email || !password)
        {
            return res.status(400).json(
            {
                message: "Please fill in all fields."
            });
        }

        // Check the password length
        if (password.length < 8)
        {
            return res.status(400).json(
            {
                message: "Your password must be at least 8 characters."
            });
        }

        // Check whether the username is already registered
        const existingUsername = db.prepare(
            "SELECT * FROM Users WHERE username = ?"
        ).get(username.trim());

        // Check whether the email is already registered
        const existingEmail = db.prepare(
            "SELECT * FROM Users WHERE email = ?"
        ).get(email.trim().toLowerCase());

        // Show an error if the username already exists
        if (existingUsername)
        {
            return res.status(400).json(
            {
                message: "This username is already taken."
            });
        }

        // Show an error if the email already exists
        if (existingEmail)
        {
            return res.status(400).json(
            {
                message: "This email is already registered."
            });
        }

        // Turn the password into a secure hash
        const hashedPassword = await bcrypt.hash(password, 10);

        // Save the new account in the database
        const result = db.prepare(`
            INSERT INTO Users (username, email, password)
            VALUES (?, ?, ?)
        `).run(username.trim(), email.trim().toLowerCase(), hashedPassword);

        // Create a new session for the user
        req.session.regenerate(function(error)
        {
            if (error)
            {
                return res.status(500).json(
                {
                    message: "Could not start your session."
                });
            }

            req.session.userId = result.lastInsertRowid;

            req.session.save(function(error)
            {
                if (error)
                {
                    return res.status(500).json(
                    {
                        message: "Could not save your session."
                    });
                }

                res.json(
                {
                    message: "Account created successfully!"
                });
            });
        });
    }
    catch (error)
    {
        // Show the error in the server terminal
        console.log("Signup error:", error);

        // Send an error message to the browser
        res.status(500).json(
        {
            message: "Something went wrong while creating your account."
        });
    }
});

// Log in to an existing account
app.post("/login", async function(req, res)
{
    try
    {
        const email = req.body.email;
        const password = req.body.password;

        // Check that both fields were entered
        if (!email || !password)
        {
            return res.status(400).json(
            {
                message: "Please enter your email and password."
            });
        }

        const user = db.prepare(
            "SELECT * FROM Users WHERE email = ? OR username = ?"
        ).get(email.trim().toLowerCase(), email.trim());

        // Check whether the account exists
        if (!user)
        {
            return res.status(401).json(
            {
                message: "Incorrect email or password."
            });
        }

        // Compare the entered password with the saved password hash
        const passwordMatches = await bcrypt.compare(password, user.password);

        if (!passwordMatches)
        {
            return res.status(401).json(
            {
                message: "Incorrect email or password."
            });
        }

        // Create a new session for the user
        req.session.regenerate(function(error)
        {
            if (error)
            {
                return res.status(500).json(
                {
                    message: "Could not start your session."
                });
            }

            req.session.userId = user.id;

            req.session.save(function(error)
            {
                if (error)
                {
                    return res.status(500).json(
                    {
                        message: "Could not save your session."
                    });
                }

                res.json(
                {
                    message: "Login successful!"
                });
            });
        });
    }
    catch (error)
    {
        // Show the error in the server terminal
        console.log("Login error:", error);

        // Send an error message to the browser
        res.status(500).json(
        {
            message: "Something went wrong while logging in."
        });
    }
});

// Log out of the account
app.post("/logout", function(req, res)
{
    req.session.destroy(function(error)
    {
        if (error)
        {
            return res.status(500).json(
            {
                message: "Could not log out."
            });
        }

        res.clearCookie("connect.sid");

        res.json(
        {
            message: "Logged out successfully."
        });
    });
});

// Check whether someone is logged in
app.get("/api/session", function(req, res)
{
    if (req.session.userId)
    {
        res.json(
        {
            loggedIn: true
        });
    }
    else
    {
        res.json(
        {
            loggedIn: false
        });
    }
});

// Get all tasks belonging to the logged-in user
app.get("/api/tasks", function(req, res)
{
    // Check whether the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // Find this user's tasks in the database
    const tasks = db.prepare(`
        SELECT * FROM Tasks
        WHERE user_id = ?
        ORDER BY id DESC
    `).all(req.session.userId);

    res.json(tasks);
});

// Add a new task
app.post("/api/tasks", function(req, res)
{
    // Check whether the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // Get the task information
    const title = req.body.title;
    const notes = req.body.notes;

    // Check whether a title was entered
    if (!title || !title.trim())
    {
        return res.status(400).json(
        {
            message: "Please enter a task title."
        });
    }

    // Save the task in the database
    const result = db.prepare(`
        INSERT INTO Tasks (user_id, title, notes)
        VALUES (?, ?, ?)
    `).run(req.session.userId, title.trim(), notes || "");

    res.json(
    {
        message: "Task added successfully!",
        taskId: result.lastInsertRowid
    });
});

// Mark a task as completed or unfinished
app.put("/api/tasks/:id/complete", function(req, res)
{
    // Check whether the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // Find the task and make sure it belongs to this user
    const task = db.prepare(`
        SELECT * FROM Tasks
        WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.session.userId);

    if (!task)
    {
        return res.status(404).json(
        {
            message: "Task not found."
        });
    }

    // Change the completion status
    let newStatus = 0;

    if (task.completed === 0)
    {
        newStatus = 1;
    }

    // Save the new status
    db.prepare(`
        UPDATE Tasks
        SET completed = ?
        WHERE id = ? AND user_id = ?
    `).run(newStatus, req.params.id, req.session.userId);

    res.json(
    {
        message: "Task updated successfully!"
    });
});

// Edit a task
app.put("/api/tasks/:id", function(req, res)
{
    // Check whether the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // Get the new task information
    const title = req.body.title;
    const notes = req.body.notes;

    if (!title || !title.trim())
    {
        return res.status(400).json(
        {
            message: "Please enter a task title."
        });
    }

    // Update only a task belonging to this user
    const result = db.prepare(`
        UPDATE Tasks
        SET title = ?, notes = ?
        WHERE id = ? AND user_id = ?
    `).run(title.trim(), notes || "", req.params.id, req.session.userId);

    if (result.changes === 0)
    {
        return res.status(404).json(
        {
            message: "Task not found."
        });
    }

    res.json(
    {
        message: "Task updated successfully!"
    });
});

// Delete a task
app.delete("/api/tasks/:id", function(req, res)
{
    // Check whether the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // Delete only a task belonging to this user
    const result = db.prepare(`
        DELETE FROM Tasks
        WHERE id = ? AND user_id = ?
    `).run(req.params.id, req.session.userId);

    if (result.changes === 0)
    {
        return res.status(404).json(
        {
            message: "Task not found."
        });
    }

    res.json(
    {
        message: "Task deleted successfully!"
    });
});

// Summarize unfinished study notes using the Gemini API
app.post("/api/summarize", async function(req, res)
{
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    try
    {
        const tasks = db.prepare(`
            SELECT title, notes FROM Tasks
            WHERE user_id = ? AND completed = 0
            ORDER BY id DESC
        `).all(req.session.userId);

        let allNotes = "";

        for (let i = 0; i < tasks.length; i++)
        {
            if (tasks[i].notes && tasks[i].notes.trim())
            {
                allNotes += "Task: " + tasks[i].title.trim() + "\n";
                allNotes += "Notes: " + tasks[i].notes.trim() + "\n\n";
            }
        }

        if (!allNotes.trim())
        {
            return res.status(400).json(
            {
                message: "You don't have any notes in your unfinished tasks yet. Add some notes and try again!"
            });
        }

        const prompt =
            "Summarize these unfinished study task notes and suggest what to focus on first.\n\n" +
            "Unfinished task count: " + tasks.length + "\n\n" +
            allNotes;

        const response = await ai.models.generateContent(
        {
            model: "gemini-3.5-flash-lite",
            contents: prompt,
            config:
            {
                systemInstruction:
                    "You are StudyBro, a study assistant. Return ONLY valid JSON with keys: " +
                    '"overview" (short string summary), ' +
                    '"keyTopics" (array of short strings), and ' +
                    '"focusRecommendations" (non-empty array of actionable study focus strings).',
                responseMimeType: "application/json"
            }
        });

        const validated = parseAndValidateStudySummary(response.text);

        if (!validated)
        {
            console.log("Invalid Gemini response format:", response.text);
            return res.status(502).json(
            {
                message: "Received an unexpected response format from the AI service. Please try again."
            });
        }

        return res.json(
        {
            unfinishedCount: tasks.length,
            data: validated
        });
    }
    catch (error)
    {
        console.log("Gemini summarize error:", error);

        const statusCode =
            error && (error.status === 429 || error.statusCode === 429) ? 429 : 500;

        return res.status(statusCode).json(
        {
            message:
                statusCode === 429
                    ? "AI rate limit reached. Please wait a moment and try again."
                    : "Could not generate your study summary right now. Please try again."
        });
    }
});

// Create the test account and start the server
createTestAccount().then(function()
{
    app.listen(PORT, function()
    {
        console.log("StudyBro server is running!");
        console.log("Server is listening on port " + PORT);
    });
}).catch(function(error)
{
    console.log("Could not start StudyBro:", error);
});