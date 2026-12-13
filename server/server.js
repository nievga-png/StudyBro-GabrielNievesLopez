// Load the private settings from the .env. import the packages, and import the database
require("dotenv").config();
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const path = require("path");
const
{
    GoogleGenAI
} = require("@google/genai");

const db = require("./database");

// reads the API key from env 
const ai = new GoogleGenAI(
{
}
);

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

    // Store the valid key topics
    const keyTopics = [];

    for (let i = 0; i < parsed.keyTopics.length; i++)
    {
        if (typeof parsed.keyTopics[i] === "string" && parsed.keyTopics[i].trim() !== "")
        {
            keyTopics.push(parsed.keyTopics[i].trim());
        }
    }

    // Store the valid study recommendations
    const focusRecommendations = [];

    for (let i = 0; i < parsed.focusRecommendations.length; i++)
    {
        if (
            typeof parsed.focusRecommendations[i] === "string" &&
            parsed.focusRecommendations[i].trim() !== ""
        )
        {
            focusRecommendations.push(parsed.focusRecommendations[i].trim());
        }
    }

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

// If it doesent exist then create the test account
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

// create the express application and set the port number
const app = express();
const PORT = process.env.PORT || 3000;

// let the server read json data
app.use(express.json());

// let the server read form data
app.use(express.urlencoded(
{
    extended: true
}));

// let the server know its using the hosting service's https connection
app.set("trust proxy", 1);

// set up login sessions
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

// show the signup and login page
app.get("/", function(req, res)
{
    res.sendFile(path.join(__dirname, "../public/index.html"));
});

// only let logged-in users open the home page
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

// make the other public files available to the browser
app.use(express.static(path.join(__dirname, "../public")));

// create a new account
app.post("/signup", async function(req, res)
{
    try
    {
        const username = req.body.username;
        const email = req.body.email;
        const password = req.body.password;

        // check if all fields were filled in
        if (!username || !email || !password)
        {
            return res.status(400).json(
            {
                message: "Please fill in all fields."
            });
        }

        // make sure the password is at least 8 characters
        if (password.length < 8)
        {
            return res.status(400).json(
            {
                message: "Your password must be at least 8 characters."
            });
        }

        // check if the username is already taken
        const existingUsername = db.prepare(
            "SELECT * FROM Users WHERE username = ?"
        ).get(username.trim());

        // check if the email is already registered
        const existingEmail = db.prepare(
            "SELECT * FROM Users WHERE email = ?"
        ).get(email.trim().toLowerCase());

        // show an error if the username is already taken
        if (existingUsername)
        {
            return res.status(400).json(
            {
                message: "This username is already taken."
            });
        }

        // show an error if the email is already registered
        if (existingEmail)
        {
            return res.status(400).json(
            {
                message: "This email is already registered."
            });
        }

        // turn the password into a secure hash
        const hashedPassword = await bcrypt.hash(password, 10);

        // save the new account in the database
        const result = db.prepare(`
            INSERT INTO Users (username, email, password)
            VALUES (?, ?, ?)
        `).run(username.trim(), email.trim().toLowerCase(), hashedPassword);

        // give the user a new session after creating the account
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
        // show the error in the server terminal
        console.log("Signup error:", error);

        // send an error message to the browser
        res.status(500).json(
        {
            message: "Something went wrong while creating your account."
        });
    }
});

// log in to an existing account
app.post("/login", async function(req, res)
{
    try
    {
        const email = req.body.email;
        const password = req.body.password;

        // check if both fields were filled in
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

        // check if the account exists
        if (!user)
        {
            return res.status(401).json(
            {
                message: "Incorrect email or password."
            });
        }

        // check if the entered password matches the saved password
        const passwordMatches = await bcrypt.compare(password, user.password);

        if (!passwordMatches)
        {
            return res.status(401).json(
            {
                message: "Incorrect email or password."
            });
        }

        // give the user a new session after logging in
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
        // show the error in the server terminal
        console.log("Login error:", error);

        // send an error message to the browser
        res.status(500).json(
        {
            message: "Something went wrong while logging in."
        });
    }
});

// log out of the account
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

// check if someone is logged in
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

// get all tasks belonging to the logged-in user
app.get("/api/tasks", function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // find this user's tasks in the database
    const tasks = db.prepare(`
        SELECT * FROM Tasks
        WHERE user_id = ?
        ORDER BY id DESC
    `).all(req.session.userId);

    res.json(tasks);
});

// add a new task
app.post("/api/tasks", function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // get the task information
    const title = req.body.title;
    const notes = req.body.notes;

    // make sure a title was entered
    if (!title || !title.trim())
    {
        return res.status(400).json(
        {
            message: "Please enter a task title."
        });
    }

    // save the task in the database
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

// mark a task as completed or unfinished
app.put("/api/tasks/:id/complete", function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // find the task and make sure it belongs to this user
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

    // switch the task between completed and unfinished
    let newStatus = 0;

    if (task.completed === 0)
    {
        newStatus = 1;
    }

    // save the new status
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

// edit a task
app.put("/api/tasks/:id", function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // get the new task information
    const title = req.body.title;
    const notes = req.body.notes;

    if (!title || !title.trim())
    {
        return res.status(400).json(
        {
            message: "Please enter a task title."
        });
    }

    // update only a task belonging to this user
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

// delete a task
app.delete("/api/tasks/:id", function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    // delete only a task belonging to this user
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

// make a summary of the notes in unfinished tasks using gemini
app.post("/api/summarize", async function(req, res)
{
    // check if the user is logged in
    if (!req.session.userId)
    {
        return res.status(401).json(
        {
            message: "Please log in first."
        });
    }

    try
    {
        // get all unfinished tasks from this user
        const tasks = db.prepare(`
            SELECT title, notes FROM Tasks
            WHERE user_id = ? AND completed = 0
            ORDER BY id DESC
        `).all(req.session.userId);

        // collect the notes from all unfinished tasks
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

        // put the notes together into a prompt for gemini
        const prompt =
            "Summarize these unfinished study task notes and suggest what to focus on first.\n\n" +
            "Unfinished task count: " + tasks.length + "\n\n" +
            allNotes;

        // send the notes to gemini and ask for a study summary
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

        // check if gemini returned the information in the correct format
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

        // choose the error message based on what went wrong
        let statusCode = 500;
        let errorMessage = "Could not generate your study summary right now. Please try again.";

        if (error && (error.status === 429 || error.statusCode === 429))
        {
            statusCode = 429;
            errorMessage = "AI rate limit reached. Please wait a moment and try again.";
        }

        return res.status(statusCode).json(
        {
            message: errorMessage
        });
    }
});

// create the test account and start the server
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
