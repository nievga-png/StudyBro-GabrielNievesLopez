
// get the main page elements
const logoutButton = document.querySelector("#logoutButton");
const taskForm = document.querySelector("#taskForm");
const taskList = document.querySelector("#taskList");
const summarizeButton = document.querySelector("#summarizeButton");
const aiResult = document.querySelector("#aiResult");


// handle button clicks and form submissions
logoutButton.addEventListener("click", function()
{
    logoutUser();
});

taskForm.addEventListener("submit", function(event)
{
    event.preventDefault();
    addTask();
});

summarizeButton.addEventListener("click", function()
{
    summarizeNotes();
});


// load the tasks when the page opens
loadTasks();


// log out the user
async function logoutUser()
{
    const response = await fetch("/logout",
    {
        method: "POST"
    });

    if (response.ok)
    {
        window.location.href = "/";
    }
    else
    {
        alert("Something went wrong while logging out.");
    }
}


// get all the user's tasks from the server
async function loadTasks()
{
    const response = await fetch("/api/tasks");

    if (!response.ok)
    {
        window.location.href = "/";
        return;
    }

    const tasks = await response.json();

    taskList.innerHTML = "";

    if (tasks.length === 0)
    {
        taskList.textContent = "You haven't added any tasks yet.";
        return;
    }

    // show each task on the page
    for (let i = 0; i < tasks.length; i++)
    {
        const task = tasks[i];

        const taskContainer = document.createElement("div");
        taskContainer.classList.add("task");

        const taskTitle = document.createElement("h3");

        taskTitle.textContent = task.title;

        if (task.completed === 1)
        {
            taskTitle.textContent = task.title + " (Completed)";
        }

        const taskNotes = document.createElement("p");
        taskNotes.textContent = task.notes;

        const completeButton = document.createElement("button");

        if (task.completed === 1)
        {
            completeButton.textContent = "Mark as Unfinished";
        }
        else
        {
            completeButton.textContent = "Complete";
        }

        completeButton.addEventListener("click", function()
        {
            completeTask(task.id);
        });

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";

        editButton.addEventListener("click", function()
        {
            editTask(task.id, task.title, task.notes);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function()
        {
            deleteTask(task.id);
        });

        // add the task information and buttons
        taskContainer.appendChild(taskTitle);
        taskContainer.appendChild(taskNotes);
        taskContainer.appendChild(completeButton);
        taskContainer.appendChild(editButton);
        taskContainer.appendChild(deleteButton);

        taskList.appendChild(taskContainer);
    }
}


// add a new task
async function addTask()
{
    const title = document.querySelector("#taskTitle").value;
    const notes = document.querySelector("#taskNotes").value;

    const response = await fetch("/api/tasks",
    {
        method: "POST",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            title: title,
            notes: notes
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        taskForm.reset();
        loadTasks();
    }
    else
    {
        alert(result.message);
    }
}


// mark a task as complete or unfinished
async function completeTask(taskId)
{
    const response = await fetch("/api/tasks/" + taskId + "/complete",
    {
        method: "PUT"
    });

    const result = await response.json();

    if (response.ok)
    {
        loadTasks();
    }
    else
    {
        alert(result.message);
    }
}


// let the user edit a task
async function editTask(taskId, oldTitle, oldNotes)
{
    const newTitle = prompt("Enter the new task title:", oldTitle);

    if (newTitle === null)
    {
        return;
    }

    const newNotes = prompt("Enter the new task notes:", oldNotes);

    if (newNotes === null)
    {
        return;
    }

    const response = await fetch("/api/tasks/" + taskId,
    {
        method: "PUT",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            title: newTitle,
            notes: newNotes
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        loadTasks();
    }
    else
    {
        alert(result.message);
    }
}


// delete a task after asking the user
async function deleteTask(taskId)
{
    const confirmation = confirm("Are you sure you want to delete this task?");

    if (confirmation === false)
    {
        return;
    }

    const response = await fetch("/api/tasks/" + taskId,
    {
        method: "DELETE"
    });

    const result = await response.json();

    if (response.ok)
    {
        loadTasks();
    }
    else
    {
        alert(result.message);
    }
}


// ask Gemini to summarize the unfinished tasks
async function summarizeNotes()
{
    summarizeButton.disabled = true;
    aiResult.textContent = "Preparing your study notes...";

    try
    {
        const response = await fetch("/api/summarize",
        {
            method: "POST"
        });

        const result = await response.json();

        if (!response.ok)
        {
            aiResult.textContent = result.message || "Could not summarize your notes.";
            return;
        }

        if (!result.data || typeof result.data.overview !== "string")
        {
            aiResult.textContent = "Received incomplete summary data from the server.";
            return;
        }

        aiResult.innerHTML = "";

        const heading = document.createElement("h4");
        heading.textContent = "Overview (" + result.unfinishedCount + " unfinished tasks)";

        const overviewPara = document.createElement("p");
        overviewPara.textContent = result.data.overview;

        aiResult.appendChild(heading);
        aiResult.appendChild(overviewPara);

        // show the key topics if there are any
        if (Array.isArray(result.data.keyTopics) && result.data.keyTopics.length > 0)
        {
            const topicsHeading = document.createElement("h4");
            topicsHeading.textContent = "Key Topics";

            const topicsList = document.createElement("ul");

            for (let i = 0; i < result.data.keyTopics.length; i++)
            {
                const li = document.createElement("li");
                li.textContent = result.data.keyTopics[i];

                topicsList.appendChild(li);
            }

            aiResult.appendChild(topicsHeading);
            aiResult.appendChild(topicsList);
        }

        // show the suggested study focus if there are any
        if (Array.isArray(result.data.focusRecommendations) && result.data.focusRecommendations.length > 0)
        {
            const focusHeading = document.createElement("h4");
            focusHeading.textContent = "Suggested Focus";

            const focusList = document.createElement("ul");

            for (let i = 0; i < result.data.focusRecommendations.length; i++)
            {
                const li = document.createElement("li");
                li.textContent = result.data.focusRecommendations[i];

                focusList.appendChild(li);
            }

            aiResult.appendChild(focusHeading);
            aiResult.appendChild(focusList);
        }
    }
    catch (error)
    {
        aiResult.textContent = "Network error while contacting the server.";
    }
    finally
    {
        summarizeButton.disabled = false;
    }
}
